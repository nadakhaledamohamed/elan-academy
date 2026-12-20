using PremiumAcademy.API.Domain;

namespace PremiumAcademy.API.Services;

public sealed record AuditQuery(string? Action, string? EntityType, string? Search, DateTimeOffset? From, DateTimeOffset? To, int Page, int PageSize);

/// <summary>Storage for admin sessions, the admin user list and the activity log.</summary>
public interface IAdminStore
{
    Task<bool> AnyUsersAsync(CancellationToken ct);
    Task<int> CountActiveOwnersAsync(CancellationToken ct);
    Task<(IReadOnlyList<AdminUser> Items, int Total)> ListUsersAsync(string? search, int page, int pageSize, CancellationToken ct);

    Task AddSessionAsync(AdminSession session, CancellationToken ct);
    /// <summary>The session holding this access token, with its user, whatever its state.</summary>
    Task<AdminSession?> FindSessionByAccessHashAsync(string hash, CancellationToken ct);
    /// <summary>The session whose current or previous refresh token has this hash.</summary>
    Task<AdminSession?> FindSessionByRefreshHashAsync(string hash, CancellationToken ct);
    Task<AdminSession?> FindSessionAsync(Guid id, CancellationToken ct);
    Task SaveAsync(CancellationToken ct);
    /// <summary>Ends every live session of a user, optionally sparing one. Staged; call <see cref="SaveAsync"/>.</summary>
    Task RevokeSessionsAsync(Guid userId, Guid? exceptSessionId, DateTimeOffset now, CancellationToken ct);

    /// <summary>Adds an activity-log row to the pending changes; it is written with the next save.</summary>
    void StageAudit(AuditLog entry);
    Task<(IReadOnlyList<AuditLog> Items, int Total)> ListAuditAsync(AuditQuery query, CancellationToken ct);
}
