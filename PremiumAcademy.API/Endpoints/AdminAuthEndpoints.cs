using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Options;
using PremiumAcademy.API.Contracts;
using PremiumAcademy.API.Domain;
using PremiumAcademy.API.Infrastructure;
using PremiumAcademy.API.Services;

namespace PremiumAcademy.API.Endpoints;

/// <summary>Signing in and out of the admin panel, and each admin's own password and two-factor settings.</summary>
public static class AdminAuthEndpoints
{
    public const string BootstrapHeader = "X-Admin-Key";
    private const string InvalidSignIn = "The email or password is wrong, or the account is temporarily locked.";

    public static void MapAdminAuthEndpoints(this IEndpointRouteBuilder app)
    {
        var auth = app.MapGroup("/api/admin/auth").RequireRateLimiting(WebSetup.LoginLimit).AddEndpointFilter(AdminEndpoints.NoStore);
        auth.MapGet("/status", async (IAdminStore store, CancellationToken ct) => TypedResults.Ok(new { setupRequired = !await store.AnyUsersAsync(ct) }));
        auth.MapPost("/bootstrap", Bootstrap);
        auth.MapPost("/login", Login);
        auth.MapPost("/refresh", Refresh);

        var me = app.MapGroup("/api/admin").RequireRateLimiting(WebSetup.AdminLimit).AddEndpointFilter(AdminEndpoints.NoStore).RequireAuthorization();
        me.MapPost("/auth/logout", Logout);
        me.MapGet("/me", async (ClaimsPrincipal principal, UserManager<AdminUser> users) =>
            await Current(principal, users) is { } user ? Results.Ok(await Me(user, users)) : Results.Unauthorized());
        me.MapPost("/me/password", ChangePassword);
        me.MapPost("/me/2fa/setup", TwoFactorSetupKey);
        me.MapPost("/me/2fa/enable", TwoFactorEnable);
        me.MapPost("/me/2fa/disable", TwoFactorDisable);
    }

    // ---- first account ----
    /// <summary>
    /// Creates the first Owner, and only the first: it needs the secret from the server's environment
    /// and refuses once any admin account exists, so the secret is useless afterwards.
    /// </summary>
    private static async Task<IResult> Bootstrap(BootstrapRequest request, HttpContext http, IOptions<AdminSettings> settings,
        IAdminStore store, UserManager<AdminUser> users, AuditTrail audit, TimeProvider clock, CancellationToken ct)
    {
        var admin = settings.Value;
        if (!admin.IsConfigured)
            return TypedResults.Problem(statusCode: StatusCodes.Status503ServiceUnavailable, title: "First-account setup is not enabled.",
                detail: $"Set Admin__ApiKey to a secret of at least {AdminSettings.MinimumKeyLength} characters.");
        var given = SHA256.HashData(Encoding.UTF8.GetBytes(http.Request.Headers[BootstrapHeader].ToString()));
        var expected = SHA256.HashData(Encoding.UTF8.GetBytes(admin.ApiKey!));
        if (!CryptographicOperations.FixedTimeEquals(given, expected))
            return TypedResults.Problem(statusCode: StatusCodes.Status401Unauthorized, title: $"A valid {BootstrapHeader} header is required.");
        if (await store.AnyUsersAsync(ct))
            return TypedResults.Problem(statusCode: StatusCodes.Status409Conflict, title: "Setup is already complete. Sign in, or ask an Owner for an account.");

        var (user, errors) = await Create(users, request.Email, request.Name, AdminRole.Owner, request.Password, mustChangePassword: false, clock);
        if (user is null) return TypedResults.ValidationProblem(errors!);
        audit.Stage("user.created", "admin_user", user.Id.ToString(), [new("email", null, user.Email), new("role", null, Perm.Name(user.Role))], actor: user);
        await audit.SaveAsync(ct);
        return TypedResults.Json(await View(user, users), statusCode: StatusCodes.Status201Created);
    }

    // ---- sign in ----
    private static async Task<IResult> Login(LoginRequest request, HttpContext http, UserManager<AdminUser> users, IAdminStore store,
        IOptions<AdminSettings> settings, AuditTrail audit, TimeProvider clock, CancellationToken ct)
    {
        var email = (request.Email ?? "").Trim();
        var password = request.Password ?? "";
        if (email.Length is 0 or > 254 || password.Length is 0 or > 200) return Denied(InvalidSignIn);

        var user = await users.FindByEmailAsync(email);
        if (user is null || !user.IsActive || await users.IsLockedOutAsync(user))
        {
            // Spend the same effort as a real check, so the answer's timing says nothing about the account.
            users.PasswordHasher.HashPassword(new AdminUser(), password);
            return await Fail("login.failed", user, email, user is null ? "unknown_account" : !user.IsActive ? "inactive" : "locked");
        }
        if (!await users.CheckPasswordAsync(user, password))
        {
            await users.AccessFailedAsync(user);
            return await Fail("login.failed", user, email, "wrong_password");
        }
        if (await users.GetTwoFactorEnabledAsync(user))
        {
            var code = Digits(request.Code);
            var recovery = (request.RecoveryCode ?? "").Trim();
            if (code.Length == 0 && recovery.Length == 0)
                return TypedResults.Problem(statusCode: StatusCodes.Status401Unauthorized, title: "Enter the code from your authenticator app.",
                    extensions: new Dictionary<string, object?> { ["code"] = "two_factor_required" });
            var ok = code.Length > 0
                ? await users.VerifyTwoFactorTokenAsync(user, TokenOptions.DefaultAuthenticatorProvider, code)
                : (await users.RedeemTwoFactorRecoveryCodeAsync(user, recovery)).Succeeded;
            if (!ok)
            {
                await users.AccessFailedAsync(user);
                audit.Stage("login.failed", "admin_user", user.Id.ToString(), [new("reason", null, "wrong_code")], actor: user);
                await audit.SaveAsync(ct);
                return TypedResults.Problem(statusCode: StatusCodes.Status401Unauthorized, title: "That code is not valid.",
                    extensions: new Dictionary<string, object?> { ["code"] = "two_factor_invalid" });
            }
            if (code.Length == 0) audit.Stage("login.recovery_code_used", "admin_user", user.Id.ToString(), actor: user);
        }

        await users.ResetAccessFailedCountAsync(user);
        var now = clock.GetUtcNow();
        user.LastLoginAtUtc = now;
        await users.UpdateAsync(user);

        var (session, access, refresh) = NewSession(user, settings.Value, now, http);
        await store.AddSessionAsync(session, ct);
        audit.Stage("login.succeeded", "admin_user", user.Id.ToString(), actor: user);
        await audit.SaveAsync(ct);
        return TypedResults.Ok(new SessionResponse(access, refresh, settings.Value.AccessTokenMinutes * 60, await Me(user, users)));

        async Task<IResult> Fail(string action, AdminUser? who, string attempted, string reason)
        {
            audit.Stage(action, "admin_user", who?.Id.ToString() ?? "", [new("reason", null, reason)], actor: who, actorEmail: attempted);
            await audit.SaveAsync(ct);
            return Denied(InvalidSignIn);
        }
    }

    /// <summary>
    /// Swaps a refresh token for a new pair. Each refresh token works once. If one that was already
    /// swapped turns up again, it was copied by someone, so the whole session is ended.
    /// </summary>
    private static async Task<IResult> Refresh(RefreshRequest request, HttpContext http, IAdminStore store, UserManager<AdminUser> users,
        IOptions<AdminSettings> settings, AuditTrail audit, TimeProvider clock, CancellationToken ct)
    {
        var token = (request.RefreshToken ?? "").Trim();
        if (token.Length is < 20 or > 100) return Denied("The session has ended. Sign in again.");
        var hash = AdminTokens.Hash(token);
        var session = await store.FindSessionByRefreshHashAsync(hash, ct);
        var now = clock.GetUtcNow();
        if (session?.User is not { IsActive: true } user || session.RevokedAtUtc is not null) return Denied("The session has ended. Sign in again.");

        if (session.RefreshTokenHash != hash)
        {
            session.RevokedAtUtc = now;
            audit.Stage("session.reuse_detected", "admin_user", user.Id.ToString(), actor: user);
            await audit.SaveAsync(ct);
            return Denied("The session has ended. Sign in again.");
        }
        if (session.RefreshExpiresAtUtc <= now) return Denied("The session has ended. Sign in again.");

        var access = AdminTokens.New();
        var refresh = AdminTokens.New();
        session.PreviousRefreshTokenHash = session.RefreshTokenHash;
        session.RefreshTokenHash = AdminTokens.Hash(refresh);
        session.AccessTokenHash = AdminTokens.Hash(access);
        session.AccessExpiresAtUtc = now.AddMinutes(settings.Value.AccessTokenMinutes);
        session.RefreshExpiresAtUtc = now.AddDays(settings.Value.RefreshTokenDays);
        await store.SaveAsync(ct);
        return TypedResults.Ok(new SessionResponse(access, refresh, settings.Value.AccessTokenMinutes * 60, await Me(user, users)));
    }

    private static async Task<IResult> Logout(ClaimsPrincipal principal, IAdminStore store, AuditTrail audit, TimeProvider clock, CancellationToken ct)
    {
        if (Guid.TryParse(principal.FindFirstValue(AdminBearerHandler.SessionClaim), out var id) && await store.FindSessionAsync(id, ct) is { } session)
        {
            session.RevokedAtUtc = clock.GetUtcNow();
            audit.Stage("logout", "admin_user", principal.FindFirstValue(ClaimTypes.NameIdentifier) ?? "");
            await audit.SaveAsync(ct);
        }
        return TypedResults.NoContent();
    }

    // ---- own account ----
    private static async Task<IResult> ChangePassword(ChangePasswordRequest request, ClaimsPrincipal principal, UserManager<AdminUser> users,
        IAdminStore store, AuditTrail audit, TimeProvider clock, CancellationToken ct)
    {
        if (await Current(principal, users) is not { } user) return TypedResults.Unauthorized();
        var result = await users.ChangePasswordAsync(user, request.CurrentPassword ?? "", request.NewPassword ?? "");
        if (!result.Succeeded) return TypedResults.ValidationProblem(Errors(result, "newPassword", "currentPassword"));
        user.MustChangePassword = false;
        await users.UpdateAsync(user);
        // Every other tab and device is signed out; this one carries on.
        Guid.TryParse(principal.FindFirstValue(AdminBearerHandler.SessionClaim), out var current);
        await store.RevokeSessionsAsync(user.Id, current, clock.GetUtcNow(), ct);
        audit.Stage("user.password_changed", "admin_user", user.Id.ToString());
        await audit.SaveAsync(ct);
        return TypedResults.NoContent();
    }

    private static async Task<IResult> TwoFactorSetupKey(ClaimsPrincipal principal, UserManager<AdminUser> users)
    {
        if (await Current(principal, users) is not { } user) return TypedResults.Unauthorized();
        if (await users.GetTwoFactorEnabledAsync(user))
            return TypedResults.Problem(statusCode: StatusCodes.Status409Conflict, title: "Two-step sign-in is already on. Turn it off first to set it up again.");
        await users.ResetAuthenticatorKeyAsync(user);
        var key = await users.GetAuthenticatorKeyAsync(user) ?? "";
        var uri = $"otpauth://totp/{Uri.EscapeDataString("Taliah Academy")}:{Uri.EscapeDataString(user.Email ?? "")}?secret={key}&issuer={Uri.EscapeDataString("Taliah Academy")}&digits=6";
        return TypedResults.Ok(new TwoFactorSetup(key, uri));
    }

    private static async Task<IResult> TwoFactorEnable(TwoFactorCodeRequest request, ClaimsPrincipal principal, UserManager<AdminUser> users, AuditTrail audit, CancellationToken ct)
    {
        if (await Current(principal, users) is not { } user) return TypedResults.Unauthorized();
        if (string.IsNullOrEmpty(await users.GetAuthenticatorKeyAsync(user)) ||
            !await users.VerifyTwoFactorTokenAsync(user, TokenOptions.DefaultAuthenticatorProvider, Digits(request.Code)))
            return TypedResults.ValidationProblem(new Dictionary<string, string[]> { ["code"] = ["That code is not valid. Check the time on your phone and try the next code."] });
        await users.SetTwoFactorEnabledAsync(user, true);
        var codes = (await users.GenerateNewTwoFactorRecoveryCodesAsync(user, 8))?.ToList() ?? [];
        audit.Stage("user.two_factor_enabled", "admin_user", user.Id.ToString());
        await audit.SaveAsync(ct);
        return TypedResults.Ok(new TwoFactorEnabled(codes));
    }

    private static async Task<IResult> TwoFactorDisable(PasswordConfirmRequest request, ClaimsPrincipal principal, UserManager<AdminUser> users, AuditTrail audit, CancellationToken ct)
    {
        if (await Current(principal, users) is not { } user) return TypedResults.Unauthorized();
        if (!await users.CheckPasswordAsync(user, request.Password ?? ""))
            return TypedResults.ValidationProblem(new Dictionary<string, string[]> { ["password"] = ["The password is wrong."] });
        await users.SetTwoFactorEnabledAsync(user, false);
        await users.ResetAuthenticatorKeyAsync(user);
        audit.Stage("user.two_factor_disabled", "admin_user", user.Id.ToString());
        await audit.SaveAsync(ct);
        return TypedResults.NoContent();
    }

    // ---- shared with the user-management endpoints ----
    public static async Task<AdminUser?> Current(ClaimsPrincipal principal, UserManager<AdminUser> users) =>
        principal.FindFirstValue(ClaimTypes.NameIdentifier) is { } id ? await users.FindByIdAsync(id) : null;

    public static async Task<AdminMe> Me(AdminUser user, UserManager<AdminUser> users) =>
        new(user.Id, user.Email ?? "", user.DisplayName, Perm.Name(user.Role), Perm.ByRole[user.Role], await users.GetTwoFactorEnabledAsync(user), user.MustChangePassword);

    public static async Task<AdminUserView> View(AdminUser user, UserManager<AdminUser> users) =>
        new(user.Id, user.Email ?? "", user.DisplayName, Perm.Name(user.Role), user.IsActive, await users.GetTwoFactorEnabledAsync(user),
            await users.IsLockedOutAsync(user), user.CreatedAtUtc, user.LastLoginAtUtc);

    public static async Task<(AdminUser? User, Dictionary<string, string[]>? Errors)> Create(
        UserManager<AdminUser> users, string? email, string? name, AdminRole role, string? password, bool mustChangePassword, TimeProvider clock)
    {
        email = (email ?? "").Trim();
        name = (name ?? "").Trim();
        var errors = new Dictionary<string, string[]>();
        if (email.Length is 0 or > 254 || !email.Contains('@')) errors["email"] = ["Enter a valid email address."];
        if (name.Length is 0 or > 80) errors["name"] = ["Enter a name of up to 80 characters."];
        if (errors.Count > 0) return (null, errors);

        var user = new AdminUser
        {
            Id = Guid.NewGuid(), UserName = email, Email = email, EmailConfirmed = true, DisplayName = name, Role = role,
            IsActive = true, MustChangePassword = mustChangePassword, CreatedAtUtc = clock.GetUtcNow(),
        };
        var result = await users.CreateAsync(user, password ?? "");
        return result.Succeeded ? (user, null) : (null, Errors(result, "password", "email"));
    }

    /// <summary>Identity's messages, filed under the field each one is about.</summary>
    public static Dictionary<string, string[]> Errors(IdentityResult result, string passwordField, string otherField)
    {
        var map = new Dictionary<string, List<string>>();
        foreach (var error in result.Errors)
        {
            var field = error.Code.StartsWith("Password", StringComparison.Ordinal) && error.Code != "PasswordMismatch" ? passwordField : otherField;
            var text = error.Code == "PasswordMismatch" ? "The current password is wrong." : error.Description;
            (map.TryGetValue(field, out var list) ? list : map[field] = []).Add(text);
        }
        return map.ToDictionary(p => p.Key, p => p.Value.ToArray());
    }

    private static (AdminSession Session, string Access, string Refresh) NewSession(AdminUser user, AdminSettings settings, DateTimeOffset now, HttpContext http)
    {
        var access = AdminTokens.New();
        var refresh = AdminTokens.New();
        var agent = http.Request.Headers.UserAgent.ToString();
        return (new AdminSession
        {
            Id = Guid.NewGuid(), UserId = user.Id,
            AccessTokenHash = AdminTokens.Hash(access), AccessExpiresAtUtc = now.AddMinutes(settings.AccessTokenMinutes),
            RefreshTokenHash = AdminTokens.Hash(refresh), RefreshExpiresAtUtc = now.AddDays(settings.RefreshTokenDays),
            CreatedAtUtc = now, Ip = http.Connection.RemoteIpAddress?.ToString(), UserAgent = agent.Length > 200 ? agent[..200] : agent,
        }, access, refresh);
    }

    private static string Digits(string? value) => new((value ?? "").Where(char.IsAsciiDigit).ToArray());

    private static IResult Denied(string title) => TypedResults.Problem(statusCode: StatusCodes.Status401Unauthorized, title: title);
}
