using Microsoft.AspNetCore.HttpOverrides;
using PremiumAcademy.API.Data;
using PremiumAcademy.API.Endpoints;
using PremiumAcademy.API.Infrastructure;
using PremiumAcademy.API.Services;

var builder = WebApplication.CreateBuilder(args);

builder.WebHost.ConfigureKestrel(kestrel =>
{
    kestrel.AddServerHeader = false;
    kestrel.Limits.MaxRequestBodySize = 64 * 1024; // The largest valid form is a few kilobytes.
});

builder.Services.AddProblemDetails();
// Unreadable JSON is the caller's mistake: answer 400 in every environment, never an exception page.
builder.Services.Configure<Microsoft.AspNetCore.Routing.RouteHandlerOptions>(options => options.ThrowOnBadRequest = false);
builder.Services.Configure<AdminSettings>(builder.Configuration.GetSection("Admin"));
builder.Services.Configure<RateLimitSettings>(builder.Configuration.GetSection("RateLimit"));
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddSingleton<ReferenceGenerator>();
builder.Services.Configure<PayPalSettings>(builder.Configuration.GetSection("PayPal"));
builder.Services.AddSingleton<PayPalTokenCache>();
builder.Services.AddHttpClient<PayPalClient>(client => client.Timeout = TimeSpan.FromSeconds(25));
builder.Services.AddSiteCors();
builder.Services.AddAcademyRateLimiting();
builder.Services.AddAdminAuth();
builder.Services.AddAcademyData();

// Behind a hosting proxy (Render, Azure) the visitor's address and https arrive in forwarded
// headers. Trust them only when the host is known to set them, or anyone could fake an address.
var behindProxy = builder.Configuration.GetValue<bool>("Proxy:TrustForwardedHeaders");
if (behindProxy)
{
    builder.Services.Configure<ForwardedHeadersOptions>(options =>
    {
        options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
        options.ForwardLimit = 1;
        options.KnownIPNetworks.Clear();
        options.KnownProxies.Clear();
    });
}

var app = builder.Build();

if (behindProxy) app.UseForwardedHeaders();
app.UseExceptionHandler();
app.UseStatusCodePages();
if (!app.Environment.IsDevelopment())
{
    app.UseHsts();
    app.UseHttpsRedirection();
}
app.UseSecurityHeaders();
// Nothing under /api/admin may be kept by a browser or a proxy, including refusals.
app.Use((context, next) =>
{
    if (context.Request.Path.StartsWithSegments("/api/admin")) context.Response.Headers.CacheControl = "no-store";
    return next();
});
app.UseCors(WebSetup.SiteCors);
app.UseRateLimiter();
app.UseAuthentication();
app.UseAuthorization();

app.MapPublicEndpoints();
app.MapOrderEndpoints();
app.MapAdminAuthEndpoints();
app.MapAdminUserEndpoints();
app.MapAdminEndpoints();

await app.InitialiseAcademyDataAsync();
app.Run();

public partial class Program;
