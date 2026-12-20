using System.Security.Claims;
using System.Text.Json;
using Microsoft.AspNetCore.Identity;
using PremiumAcademy.API.Contracts;
using PremiumAcademy.API.Domain;
using PremiumAcademy.API.Infrastructure;
using PremiumAcademy.API.Services;

namespace PremiumAcademy.API.Endpoints;

/// <summary>Managing admin accounts (Owner only) and reading the activity log.</summary>
public static class AdminUserEndpoints
{
    public static void MapAdminUserEndpoints(this IEndpointRouteBuilder app)
    {
        var admin = app.MapGroup("/api/admin").RequireRateLimiting(WebSetup.AdminLimit).AddEndpointFilter(AdminEndpoints.NoStore);

        var users = admin.MapGroup("/users").RequireAuthorization(Perm.Policy(Perm.UsersManage));
        users.MapGet("/", ListUsers);
        users.MapPost("/", CreateUser);
        users.MapPatch("/{id:guid}", UpdateUser);
        users.MapPost("/{id:guid}/reset-password", ResetPassword);
        users.MapPost("/{id:guid}/unlock", Unlock);
        admin.MapGet("/roles", () => TypedResults.Ok(Perm.ByRole.Select(p => new RoleInfo(Perm.Name(p.Key), p.Value)).ToList()))
            .RequireAuthorization(Perm.Policy(Perm.UsersManage));

        // Read only. There is deliberately no route that adds, changes or removes an entry.
        admin.MapGet("/audit-logs", ListAudit).RequireAuthorization(Perm.Policy(Perm.AuditRead));
    }

    private static async Task<IResult> ListUsers(IAdminStore store, UserManager<AdminUser> users, CancellationToken ct, string? search = null, int page = 1, int pageSize = 25)
    {
        var options = AdminEndpoints.Options(search, null, null, page, pageSize);
        var (items, total) = await store.ListUsersAsync(options.Search, options.Page, options.PageSize, ct);
        var views = new List<AdminUserView>();
        foreach (var user in items) views.Add(await AdminAuthEndpoints.View(user, users));
        return TypedResults.Ok(new Page<AdminUserView>(views, options.Page, options.PageSize, total));
    }

    private static async Task<IResult> CreateUser(CreateAdminUserRequest request, UserManager<AdminUser> users, AuditTrail audit, TimeProvider clock, CancellationToken ct)
    {
        if (!Perm.TryParseRole(request.Role, out var role)) return BadRole();
        // The Owner chose this password, so the new admin is asked to replace it at first sign-in.
        var (user, errors) = await AdminAuthEndpoints.Create(users, request.Email, request.Name, role, request.Password, mustChangePassword: true, clock);
        if (user is null) return TypedResults.ValidationProblem(errors!);
        audit.Stage("user.created", "admin_user", user.Id.ToString(), [new("email", null, user.Email), new("role", null, Perm.Name(role))]);
        await audit.SaveAsync(ct);
        return TypedResults.Json(await AdminAuthEndpoints.View(user, users), statusCode: StatusCodes.Status201Created);
    }

    private static async Task<IResult> UpdateUser(Guid id, UpdateAdminUserRequest request, ClaimsPrincipal principal, UserManager<AdminUser> users,
        IAdminStore store, AuditTrail audit, TimeProvider clock, CancellationToken ct)
    {
        var user = await users.FindByIdAsync(id.ToString());
        if (user is null) return TypedResults.NotFound();
        var before = (user.DisplayName, Role: Perm.Name(user.Role), user.IsActive);

        AdminRole? role = null;
        if (request.Role is not null)
        {
            if (!Perm.TryParseRole(request.Role, out var parsed)) return BadRole();
            role = parsed;
        }
        var name = request.Name?.Trim();
        if (name is { Length: 0 or > 80 }) return TypedResults.ValidationProblem(new Dictionary<string, string[]> { ["name"] = ["Enter a name of up to 80 characters."] });

        var isSelf = principal.FindFirstValue(ClaimTypes.NameIdentifier) == user.Id.ToString();
        var losesOwner = user.Role == AdminRole.Owner && user.IsActive && ((role is { } r && r != AdminRole.Owner) || request.IsActive == false);
        if (isSelf && (role is { } own && own != user.Role || request.IsActive == false))
            return Conflict("You cannot change your own role or deactivate your own account. Ask another Owner.");
        if (losesOwner && await store.CountActiveOwnersAsync(ct) <= 1)
            return Conflict("This is the only active Owner. Make someone else an Owner first.");

        if (name is not null) user.DisplayName = name;
        if (role is { } newRole) user.Role = newRole;
        if (request.IsActive is { } active) user.IsActive = active;
        var result = await users.UpdateAsync(user);
        if (!result.Succeeded) return TypedResults.ValidationProblem(AdminAuthEndpoints.Errors(result, "password", "name"));

        // A new role or a deactivation must bite at once, not when the current token runs out.
        if (before.Role != Perm.Name(user.Role) || (before.IsActive && !user.IsActive))
            await store.RevokeSessionsAsync(user.Id, null, clock.GetUtcNow(), ct);
        audit.Stage("user.updated", "admin_user", user.Id.ToString(),
            [new("name", before.DisplayName, user.DisplayName), new("role", before.Role, Perm.Name(user.Role)), new("isActive", before.IsActive, user.IsActive)]);
        await audit.SaveAsync(ct);
        return TypedResults.Ok(await AdminAuthEndpoints.View(user, users));
    }

    /// <summary>Until email is connected, this is how a forgotten password is fixed: an Owner sets a temporary one.</summary>
    private static async Task<IResult> ResetPassword(Guid id, ResetAdminPasswordRequest request, UserManager<AdminUser> users,
        IAdminStore store, AuditTrail audit, TimeProvider clock, CancellationToken ct)
    {
        var user = await users.FindByIdAsync(id.ToString());
        if (user is null) return TypedResults.NotFound();
        var password = request.NewPassword ?? "";
        foreach (var validator in users.PasswordValidators)
        {
            var check = await validator.ValidateAsync(users, user, password);
            if (!check.Succeeded) return TypedResults.ValidationProblem(AdminAuthEndpoints.Errors(check, "newPassword", "newPassword"));
        }
        user.PasswordHash = users.PasswordHasher.HashPassword(user, password);
        user.MustChangePassword = true;
        await users.UpdateSecurityStampAsync(user);
        await users.ResetAccessFailedCountAsync(user);
        await users.SetLockoutEndDateAsync(user, null);
        await store.RevokeSessionsAsync(user.Id, null, clock.GetUtcNow(), ct);
        audit.Stage("user.password_reset", "admin_user", user.Id.ToString());
        await audit.SaveAsync(ct);
        return TypedResults.NoContent();
    }

    private static async Task<IResult> Unlock(Guid id, UserManager<AdminUser> users, AuditTrail audit, CancellationToken ct)
    {
        var user = await users.FindByIdAsync(id.ToString());
        if (user is null) return TypedResults.NotFound();
        await users.ResetAccessFailedCountAsync(user);
        await users.SetLockoutEndDateAsync(user, null);
        audit.Stage("user.unlocked", "admin_user", user.Id.ToString());
        await audit.SaveAsync(ct);
        return TypedResults.NoContent();
    }

    private static async Task<IResult> ListAudit(IAdminStore store, CancellationToken ct, string? action = null, string? entityType = null, string? search = null,
        DateTimeOffset? from = null, DateTimeOffset? to = null, int page = 1, int pageSize = 25)
    {
        var options = AdminEndpoints.Options(search, null, null, page, pageSize);
        static string? Clean(string? v) => string.IsNullOrWhiteSpace(v) ? null : v.Trim().ToLowerInvariant() is { Length: <= 60 } s ? s : null;
        var (items, total) = await store.ListAuditAsync(new AuditQuery(Clean(action), Clean(entityType), options.Search, from?.ToUniversalTime(), to?.ToUniversalTime(), options.Page, options.PageSize), ct);
        var views = items.Select(a => new AuditView(a.Id, a.AtUtc, a.ActorEmail, a.Action, a.EntityType, a.EntityId, JsonDocument.Parse(a.Changes).RootElement.Clone(), a.Ip)).ToList();
        return TypedResults.Ok(new Page<AuditView>(views, options.Page, options.PageSize, total));
    }

    private static IResult BadRole() =>
        TypedResults.ValidationProblem(new Dictionary<string, string[]> { ["role"] = [$"Choose one of: {string.Join(", ", Enum.GetValues<AdminRole>().Select(Perm.Name))}."] });

    private static IResult Conflict(string title) => TypedResults.Problem(statusCode: StatusCodes.Status409Conflict, title: title);
}
