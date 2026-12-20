using System.Net.Http.Json;
using System.Text.Json;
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
    protected virtual int LoginsPerWindow => 100_000;

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Development");
        builder.UseSetting("ConnectionStrings:Default", _connection);
        builder.UseSetting("Admin:ApiKey", AdminApiKey ?? "");
        builder.UseSetting("RateLimit:FormsPerWindow", FormsPerWindow.ToString());
        builder.UseSetting("RateLimit:RequestsPerMinute", "100000");
        builder.UseSetting("RateLimit:AdminRequestsPerMinute", "100000");
        builder.UseSetting("RateLimit:LoginsPerWindow", LoginsPerWindow.ToString());
        builder.UseSetting("Cors:AllowedOrigins:0", "https://site.example");
    }

    public const string OwnerEmail = "owner@taliah.test";
    public const string Password = "correct horse 42 battery";
    private readonly SemaphoreSlim _gate = new(1, 1);
    private string? _ownerToken;

    /// <summary>A client signed in as the Owner. The first call creates that first account with the setup key.</summary>
    public HttpClient AdminClient() => Authorised(Task.Run(OwnerTokenAsync).GetAwaiter().GetResult());

    public HttpClient Authorised(string accessToken)
    {
        var client = CreateClient();
        client.DefaultRequestHeaders.Authorization = new("Bearer", accessToken);
        return client;
    }

    private async Task<string> OwnerTokenAsync()
    {
        await _gate.WaitAsync();
        try
        {
            if (_ownerToken is not null) return _ownerToken;
            var setup = new HttpRequestMessage(HttpMethod.Post, "/api/admin/auth/bootstrap")
            {
                Content = JsonContent.Create(new { email = OwnerEmail, name = "Owner", password = Password }),
            };
            setup.Headers.Add("X-Admin-Key", AdminKey);
            (await CreateClient().SendAsync(setup)).EnsureSuccessStatusCode();
            return _ownerToken = (await SignInAsync(OwnerEmail)).AccessToken;
        }
        finally { _gate.Release(); }
    }

    public async Task<(string AccessToken, string RefreshToken, JsonElement User)> SignInAsync(string email, string password = Password, string? code = null)
    {
        var response = await CreateClient().PostAsJsonAsync("/api/admin/auth/login", new { email, password, code });
        response.EnsureSuccessStatusCode();
        var body = await response.Content.ReadFromJsonAsync<JsonElement>();
        return (body.GetProperty("accessToken").GetString()!, body.GetProperty("refreshToken").GetString()!, body.GetProperty("user").Clone());
    }

    /// <summary>Creates an account with the given role (the Owner does it) and returns its id and email.</summary>
    public async Task<(string Id, string Email)> CreateUserAsync(string role)
    {
        var email = $"{role}-{Guid.NewGuid():N}@taliah.test";
        var response = await AdminClient().PostAsJsonAsync("/api/admin/users", new { email, name = "Test " + role, role, password = Password });
        response.EnsureSuccessStatusCode();
        return ((await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetString()!, email);
    }

    /// <summary>A client signed in as a new account with the given role.</summary>
    public async Task<HttpClient> ClientForAsync(string role) => Authorised((await SignInAsync((await CreateUserAsync(role)).Email)).AccessToken);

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

public sealed class LimitedLoginsFactory : ApiFactory
{
    protected override int LoginsPerWindow => 3;
}
