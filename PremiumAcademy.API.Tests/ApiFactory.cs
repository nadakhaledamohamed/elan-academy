using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Npgsql;
using Microsoft.Extensions.DependencyInjection;
using PremiumAcademy.API.Data;

namespace PremiumAcademy.API.Tests;

/// <summary>
/// Starts the real API against a real PostgreSQL server, in a database created for this run and dropped after it.
/// The server comes from ELAN_TEST_DB, or a PostgreSQL on this machine (user and password "postgres") when that is not set.
/// </summary>
public class ApiFactory : WebApplicationFactory<Program>, IAsyncLifetime
{
    public const string AdminKey = "test-only-admin-key-0123456789-abcdefghij";

    private readonly string _connection = new NpgsqlConnectionStringBuilder(
        Infrastructure.PostgresUrl.ToConnectionString(
            Environment.GetEnvironmentVariable("ELAN_TEST_DB") is { Length: > 0 } cs
                ? cs
                : "Host=localhost;Username=postgres;Password=postgres"))
    {
        Database = "elan_tests_" + Guid.NewGuid().ToString("N"),
    }.ConnectionString;

    protected virtual string? AdminApiKey => AdminKey;
    protected virtual int FormsPerWindow => 100_000;

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Development");
        builder.UseSetting("ConnectionStrings:Default", _connection);
        builder.UseSetting("Admin:ApiKey", AdminApiKey ?? "");
        builder.UseSetting("RateLimit:FormsPerWindow", FormsPerWindow.ToString());
        builder.UseSetting("RateLimit:RequestsPerMinute", "100000");
        builder.UseSetting("Cors:AllowedOrigins:0", "https://site.example");
    }

    public HttpClient AdminClient()
    {
        var client = CreateClient();
        client.DefaultRequestHeaders.Add("X-Admin-Key", AdminKey);
        return client;
    }

    public Task InitializeAsync() => Task.CompletedTask;

    async Task IAsyncLifetime.DisposeAsync()
    {
        using (var scope = Services.CreateScope())
            await scope.ServiceProvider.GetRequiredService<AcademyDbContext>().Database.EnsureDeletedAsync();
        await base.DisposeAsync();
    }
}

public sealed class LimitedFormsFactory : ApiFactory
{
    protected override int FormsPerWindow => 2;
}

public sealed class NoAdminKeyFactory : ApiFactory
{
    protected override string? AdminApiKey => null;
}
