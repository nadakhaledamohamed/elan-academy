using System.Security.Claims;
using System.Text.Json;
using PremiumAcademy.API.Domain;

namespace PremiumAcademy.API.Services;

/// <summary>
/// Writes the activity log. Entries are staged alongside the change they describe and reach the
/// database in the same save, so a change can never be stored without its log line or the reverse.
/// Only the server calls this; there is no endpoint that accepts a log entry.
/// </summary>
public sealed class AuditTrail(IAdminStore store, IHttpContextAccessor http, TimeProvider clock)
{
    /// <summary>Field name, value before, value after.</summary>
    public readonly record struct Change(string Field, object? Before, object? After);

    public void Stage(string action, string entityType, string entityId, IEnumerable<Change>? changes = null, AdminUser? actor = null, string? actorEmail = null)
    {
        var context = http.HttpContext;
        var user = context?.User;
        var changed = (changes ?? []).Where(c => !Equals(c.Before, c.After)).ToDictionary(c => c.Field, c => new[] { c.Before, c.After });
        // An update that changed nothing is not an event: saving a form twice does not fill the log.
        if (changes is not null && changed.Count == 0) return;
        store.StageAudit(new AuditLog
        {
            AtUtc = clock.GetUtcNow(),
            ActorId = actor?.Id ?? (Guid.TryParse(user?.FindFirstValue(ClaimTypes.NameIdentifier), out var id) ? id : null),
            ActorEmail = Truncate(actor?.Email ?? actorEmail ?? user?.FindFirstValue(ClaimTypes.Email) ?? "", 254),
            Action = action,
            EntityType = entityType,
            EntityId = Truncate(entityId, 64),
            Changes = JsonSerializer.Serialize(changed),
            Ip = context?.Connection.RemoteIpAddress?.ToString(),
        });
    }

    public Task SaveAsync(CancellationToken ct) => store.SaveAsync(ct);

    private static string Truncate(string value, int max) => value.Length <= max ? value : value[..max];
}
