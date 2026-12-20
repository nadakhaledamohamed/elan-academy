using System.Globalization;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Cors.Infrastructure;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.Extensions.Options;

namespace PremiumAcademy.API.Infrastructure;

public static class WebSetup
{
    public const string SiteCors = "site";
    public const string FormsLimit = "forms";
    public const string AdminLimit = "admin";
    public const string PaymentsLimit = "payments";
    public const string LoginLimit = "login";

    /// <summary>Only the website's own addresses (Cors:AllowedOrigins) may call the API from a browser.</summary>
    public static IServiceCollection AddSiteCors(this IServiceCollection services)
    {
        services.AddCors();
        services.AddOptions<CorsOptions>().Configure<IConfiguration>((options, config) =>
        {
            var origins = (config.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? [])
                .Select(o => o.Trim().TrimEnd('/')).Where(o => o.Length > 0).ToArray();
            options.AddPolicy(SiteCors, policy => policy.WithOrigins(origins).WithMethods("GET", "POST", "PUT", "PATCH", "DELETE").WithHeaders("Content-Type", "Authorization", "X-Admin-Key"));
        });
        return services;
    }

    /// <summary>Per-address limits: a small one for the public forms, a general one for everything.</summary>
    public static IServiceCollection AddAcademyRateLimiting(this IServiceCollection services)
    {
        services.AddRateLimiter(options =>
        {
            options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
            options.OnRejected = async (context, ct) =>
            {
                if (context.Lease.TryGetMetadata(MetadataName.RetryAfter, out var retry))
                    context.HttpContext.Response.Headers.RetryAfter = ((int)Math.Ceiling(retry.TotalSeconds)).ToString(CultureInfo.InvariantCulture);
                await Results.Problem(statusCode: StatusCodes.Status429TooManyRequests,
                    title: "Too many requests. Please wait a few minutes and try again.").ExecuteAsync(context.HttpContext);
            };

            options.GlobalLimiter = PartitionedRateLimiter.Create<HttpContext, string>(http =>
                RateLimitPartition.GetFixedWindowLimiter(ClientKey(http), _ => new FixedWindowRateLimiterOptions
                {
                    PermitLimit = Math.Max(1, Settings(http).RequestsPerMinute),
                    Window = TimeSpan.FromMinutes(1),
                    QueueLimit = 0,
                }));

            options.AddPolicy(FormsLimit, http =>
                RateLimitPartition.GetFixedWindowLimiter(ClientKey(http), _ => new FixedWindowRateLimiterOptions
                {
                    PermitLimit = Math.Max(1, Settings(http).FormsPerWindow),
                    Window = TimeSpan.FromSeconds(Math.Max(1, Settings(http).WindowSeconds)),
                    QueueLimit = 0,
                }));

            // Starting and completing a payment: a few calls per checkout, with room for retries.
            options.AddPolicy(PaymentsLimit, http =>
                RateLimitPartition.GetFixedWindowLimiter(ClientKey(http), _ => new FixedWindowRateLimiterOptions
                {
                    PermitLimit = Math.Max(1, Settings(http).FormsPerWindow) * 4,
                    Window = TimeSpan.FromSeconds(Math.Max(1, Settings(http).WindowSeconds)),
                    QueueLimit = 0,
                }));

            // Sign-in, refresh and first-account setup: slow enough to make guessing pointless.
            options.AddPolicy(LoginLimit, http =>
                RateLimitPartition.GetFixedWindowLimiter(ClientKey(http), _ => new FixedWindowRateLimiterOptions
                {
                    PermitLimit = Math.Max(1, Settings(http).LoginsPerWindow),
                    Window = TimeSpan.FromMinutes(5),
                    QueueLimit = 0,
                }));

            options.AddPolicy(AdminLimit, http =>
                RateLimitPartition.GetFixedWindowLimiter(ClientKey(http), _ => new FixedWindowRateLimiterOptions
                {
                    PermitLimit = Math.Max(1, Settings(http).AdminRequestsPerMinute),
                    Window = TimeSpan.FromMinutes(1),
                    QueueLimit = 0,
                }));
        });
        return services;
    }

    private static RateLimitSettings Settings(HttpContext http) => http.RequestServices.GetRequiredService<IOptions<RateLimitSettings>>().Value;

    private static string ClientKey(HttpContext http) => http.Connection.RemoteIpAddress?.ToString() ?? "unknown";

    /// <summary>The API only ever returns JSON, so it forbids being framed, sniffed or used as a document.</summary>
    public static IApplicationBuilder UseSecurityHeaders(this IApplicationBuilder app) => app.Use(async (http, next) =>
    {
        var h = http.Response.Headers;
        h.XContentTypeOptions = "nosniff";
        h.XFrameOptions = "DENY";
        h["Referrer-Policy"] = "no-referrer";
        h.ContentSecurityPolicy = "default-src 'none'; frame-ancestors 'none'";
        h["Permissions-Policy"] = "geolocation=(), camera=(), microphone=()";
        await next();
    });
}
