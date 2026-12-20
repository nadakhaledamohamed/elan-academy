using Microsoft.AspNetCore.Identity;

namespace PremiumAcademy.API.Domain;

// Staff roles only. Students and tutors are records the staff manage; they never sign in.
public enum AdminRole { Owner, Admin, Finance, ContentEditor }

/// <summary>A person who may sign in to the admin panel. Students never have one of these.</summary>
public sealed class AdminUser : IdentityUser<Guid>
{
    public string DisplayName { get; set; } = "";
    public AdminRole Role { get; set; }
    /// <summary>A deactivated account cannot sign in and its sessions stop working at once.</summary>
    public bool IsActive { get; set; } = true;
    /// <summary>Set when someone else chose this account's password; the panel asks the user to replace it.</summary>
    public bool MustChangePassword { get; set; }
    public DateTimeOffset CreatedAtUtc { get; set; }
    public DateTimeOffset? LastLoginAtUtc { get; set; }
}

/// <summary>
/// One signed-in browser tab. Only hashes of its two tokens are stored. The access token is short-lived;
/// the refresh token is replaced every time it is used, and presenting a replaced one ends the session.
/// </summary>
public sealed class AdminSession
{
    public Guid Id { get; set; }
    public Guid UserId { get; set; }
    public AdminUser? User { get; set; }
    public string AccessTokenHash { get; set; } = "";
    public DateTimeOffset AccessExpiresAtUtc { get; set; }
    public string RefreshTokenHash { get; set; } = "";
    public string? PreviousRefreshTokenHash { get; set; }
    public DateTimeOffset RefreshExpiresAtUtc { get; set; }
    public DateTimeOffset CreatedAtUtc { get; set; }
    public DateTimeOffset? RevokedAtUtc { get; set; }
    public string? Ip { get; set; }
    public string? UserAgent { get; set; }
}

/// <summary>One line of the activity log. Rows are only ever added; the database refuses to change or delete them.</summary>
public sealed class AuditLog
{
    public long Id { get; set; }
    public DateTimeOffset AtUtc { get; set; }
    public Guid? ActorId { get; set; }
    /// <summary>The actor's email when it happened, kept even if the account is later renamed or removed.</summary>
    public string ActorEmail { get; set; } = "";
    /// <summary>What happened, for example "booking.updated" or "login.failed".</summary>
    public string Action { get; set; } = "";
    public string EntityType { get; set; } = "";
    public string EntityId { get; set; } = "";
    /// <summary>JSON object of changed fields: {"status": ["new", "contacted"]}. Never holds passwords or tokens.</summary>
    public string Changes { get; set; } = "{}";
    public string? Ip { get; set; }
}
