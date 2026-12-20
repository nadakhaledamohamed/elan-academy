using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;
using PremiumAcademy.API.Domain;
using PremiumAcademy.API.Infrastructure;
using PremiumAcademy.API.Services;

namespace PremiumAcademy.API.Data;

public static class DataSetup
{
    /// <summary>Only used by "dotnet ef" to work out the table layout; it is never connected to.</summary>
    internal const string DesignTimeConnection = "Host=localhost;Database=elan_academy;Username=postgres";

    public static IServiceCollection AddAcademyData(this IServiceCollection services)
    {
        services.AddDbContext<AcademyDbContext>((provider, options) =>
        {
            var connection = provider.GetRequiredService<IConfiguration>().GetConnectionString("Default");
            if (string.IsNullOrWhiteSpace(connection))
                throw new InvalidOperationException("No database is configured. Set ConnectionStrings__Default to a PostgreSQL connection string or postgresql:// address.");
            // Retries cover a free-tier database that is waking from its paused state.
            options.UseNpgsql(PostgresUrl.ToConnectionString(connection), pg => pg.EnableRetryOnFailure(5, TimeSpan.FromSeconds(10), null));
        });
        services.AddScoped<IAcademyStore, EfAcademyStore>();
        services.AddScoped<IAdminStore, EfAdminStore>();
        // Admin accounts: ASP.NET Core Identity keeps the users, password hashes, lockout counters and authenticator keys.
        services.AddIdentityCore<AdminUser>(AdminAuthSetup.ConfigureIdentity)
            .AddEntityFrameworkStores<AcademyDbContext>()
            .AddTokenProvider<AuthenticatorTokenProvider<AdminUser>>(TokenOptions.DefaultAuthenticatorProvider);
        return services;
    }

    /// <summary>Brings the database up to date and fills an empty catalogue. Skipped when Database:MigrateOnStartup is false.</summary>
    public static async Task InitialiseAcademyDataAsync(this WebApplication app)
    {
        if (!app.Configuration.GetValue("Database:MigrateOnStartup", true)) return;

        using var scope = app.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AcademyDbContext>();
        await db.Database.MigrateAsync();

        if (!await db.Courses.AnyAsync()) db.Courses.AddRange(CatalogDefaults.Courses());
        if (!await db.Plans.AnyAsync()) db.Plans.AddRange(CatalogDefaults.Plans());
        await db.SaveChangesAsync();
    }
}

/// <summary>Lets "dotnet ef" create migrations without starting the web application.</summary>
public sealed class DesignTimeFactory : IDesignTimeDbContextFactory<AcademyDbContext>
{
    public AcademyDbContext CreateDbContext(string[] args) =>
        new(new DbContextOptionsBuilder<AcademyDbContext>()
            .UseNpgsql(Environment.GetEnvironmentVariable("ConnectionStrings__Default") is { Length: > 0 } cs ? PostgresUrl.ToConnectionString(cs) : DataSetup.DesignTimeConnection)
            .Options);
}
