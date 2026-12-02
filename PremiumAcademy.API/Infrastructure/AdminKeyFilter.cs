using System.Security.Cryptography;
using System.Text;
using Microsoft.Extensions.Options;

namespace PremiumAcademy.API.Infrastructure;

/// <summary>
/// Guards the tutor-only endpoints with a secret sent in the X-Admin-Key header.
/// There is one tutor and no dashboard, so this stays a single shared secret, not user accounts.
/// </summary>
public sealed class AdminKeyFilter(IOptions<AdminSettings> settings) : IEndpointFilter
{
    public const string HeaderName = "X-Admin-Key";

    public async ValueTask<object?> InvokeAsync(EndpointFilterInvocationContext context, EndpointFilterDelegate next)
    {
        var http = context.HttpContext;
        http.Response.Headers.CacheControl = "no-store";

        var admin = settings.Value;
        if (!admin.IsConfigured)
            return TypedResults.Problem(statusCode: StatusCodes.Status503ServiceUnavailable,
                title: "Admin access is not configured.",
                detail: $"Set Admin__ApiKey to a secret of at least {AdminSettings.MinimumKeyLength} characters.");

        // Compare hashes in constant time so the response time says nothing about the key.
        var given = SHA256.HashData(Encoding.UTF8.GetBytes(http.Request.Headers[HeaderName].ToString()));
        var expected = SHA256.HashData(Encoding.UTF8.GetBytes(admin.ApiKey!));
        if (!CryptographicOperations.FixedTimeEquals(given, expected))
            return TypedResults.Problem(statusCode: StatusCodes.Status401Unauthorized, title: $"A valid {HeaderName} header is required.");

        return await next(context);
    }
}
