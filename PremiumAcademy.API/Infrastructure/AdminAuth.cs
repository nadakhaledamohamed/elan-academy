using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using System.Text.Encodings.Web;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Options;
using PremiumAcademy.API.Domain;
using PremiumAcademy.API.Services;

namespace PremiumAcademy.API.Infrastructure;

public static class AdminTokens
{
    /// <summary>256 random bits, URL-safe. The server keeps only its hash.</summary>
    public static string New() => Convert.ToBase64String(RandomNumberGenerator.GetBytes(32)).TrimEnd('=').Replace('+', '-').Replace('/', '_');
    public static string Hash(string token) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(token)));
}

/// <summary>
/// Signs a request in from "Authorization: Bearer &lt;access token&gt;". The token is looked up by its hash on
/// every request, so signing out, deactivating an account or changing a password takes effect immediately.
/// </summary>
public sealed class AdminBearerHandler(IOptionsMonitor<AuthenticationSchemeOptions> options, ILoggerFactory logger, UrlEncoder encoder, IAdminStore store, TimeProvider clock)
    : AuthenticationHandler<AuthenticationSchemeOptions>(options, logger, encoder)
{
    public const string SchemeName = "AdminBearer";
    public const string SessionClaim = "sid";

    protected override async Task<AuthenticateResult> HandleAuthenticateAsync()
    {
        var header = Request.Headers.Authorization.ToString();
        if (!header.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase)) return AuthenticateResult.NoResult();
        var token = header["Bearer ".Length..].Trim();
        if (token.Length is < 20 or > 100) return AuthenticateResult.Fail("Malformed token.");

        var session = await store.FindSessionByAccessHashAsync(AdminTokens.Hash(token), Context.RequestAborted);
        var now = clock.GetUtcNow();
        if (session?.User is not { IsActive: true } user || session.RevokedAtUtc is not null || session.AccessExpiresAtUtc <= now)
            return AuthenticateResult.Fail("The session is not valid.");

        var claims = new List<Claim>
        {
            new(ClaimTypes.NameIdentifier, user.Id.ToString()),
            new(ClaimTypes.Email, user.Email ?? ""),
            new(ClaimTypes.Role, Perm.Name(user.Role)),
            new(SessionClaim, session.Id.ToString()),
        };
        claims.AddRange(Perm.ByRole[user.Role].Select(p => new Claim(Perm.ClaimType, p)));
        return AuthenticateResult.Success(new AuthenticationTicket(new ClaimsPrincipal(new ClaimsIdentity(claims, SchemeName)), SchemeName));
    }
}

public static class AdminAuthSetup
{
    public static IServiceCollection AddAdminAuth(this IServiceCollection services)
    {
        services.AddHttpContextAccessor();
        services.AddScoped<AuditTrail>();
        services.AddAuthentication(AdminBearerHandler.SchemeName)
            .AddScheme<AuthenticationSchemeOptions, AdminBearerHandler>(AdminBearerHandler.SchemeName, null);
        services.AddAuthorization(options =>
        {
            foreach (var permission in Perm.All)
                options.AddPolicy(Perm.Policy(permission), policy => policy.RequireAuthenticatedUser().RequireClaim(Perm.ClaimType, permission));
        });
        return services;
    }

    /// <summary>Password and lockout rules for admin accounts. The user store itself is registered with the data layer.</summary>
    public static void ConfigureIdentity(IdentityOptions options)
    {
        options.User.RequireUniqueEmail = true;
        options.Password.RequiredLength = 10;
        options.Password.RequireDigit = true;
        options.Password.RequireLowercase = true;
        options.Password.RequireUppercase = false;
        options.Password.RequireNonAlphanumeric = false;
        options.Lockout.AllowedForNewUsers = true;
        options.Lockout.MaxFailedAccessAttempts = 5;
        options.Lockout.DefaultLockoutTimeSpan = TimeSpan.FromMinutes(15);
    }
}
