using PremiumAcademy.API.Domain;

namespace PremiumAcademy.API.Infrastructure;

/// <summary>
/// What an admin may do. Endpoints ask for a permission, never for a role, so a new role is one
/// more entry in <see cref="ByRole"/> and nothing else changes.
/// </summary>
public static class Perm
{
    public const string BookingsRead = "bookings.read";
    public const string BookingsWrite = "bookings.write";
    public const string MessagesRead = "messages.read";
    public const string MessagesWrite = "messages.write";
    public const string OrdersRead = "orders.read";
    public const string CatalogRead = "catalog.read";
    public const string CatalogWrite = "catalog.write";
    public const string AuditRead = "audit.read";
    public const string UsersManage = "users.manage";
    public const string SettingsManage = "settings.manage";

    public static readonly string[] All =
        [BookingsRead, BookingsWrite, MessagesRead, MessagesWrite, OrdersRead, CatalogRead, CatalogWrite, AuditRead, UsersManage, SettingsManage];

    /// <summary>
    /// Tutor and Content editor can sign in and manage their own account, but hold no data permissions yet:
    /// a tutor's "own students and lessons" and the editable website content do not exist until later stages,
    /// and until then giving either role anything would be giving it everyone's data.
    /// </summary>
    public static readonly IReadOnlyDictionary<AdminRole, string[]> ByRole = new Dictionary<AdminRole, string[]>
    {
        [AdminRole.Owner] = All,
        [AdminRole.Admin] = [BookingsRead, BookingsWrite, MessagesRead, MessagesWrite, OrdersRead, CatalogRead, CatalogWrite, AuditRead],
        [AdminRole.Finance] = [OrdersRead, CatalogRead],
        [AdminRole.Tutor] = [],
        [AdminRole.ContentEditor] = [],
    };

    public const string ClaimType = "perm";
    public static string Policy(string permission) => "perm:" + permission;

    public static string Name(AdminRole role) => role switch
    {
        AdminRole.Owner => "owner",
        AdminRole.Admin => "admin",
        AdminRole.Finance => "finance",
        AdminRole.Tutor => "tutor",
        _ => "content_editor",
    };

    public static bool TryParseRole(string? value, out AdminRole role)
    {
        foreach (var r in Enum.GetValues<AdminRole>())
            if (Name(r) == value?.Trim().ToLowerInvariant()) { role = r; return true; }
        role = default;
        return false;
    }
}
