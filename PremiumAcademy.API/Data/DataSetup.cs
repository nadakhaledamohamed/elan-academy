using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;
using PremiumAcademy.API.Domain;
using PremiumAcademy.API.Services;

namespace PremiumAcademy.API.Data;

public static class DataSetup
{
    internal const string LocalDb = "Server=(localdb)\\MSSQLLocalDB;Database=ElanAcademy;Trusted_Connection=True;TrustServerCertificate=True";

    public static IServiceCollection AddAcademyData(this IServiceCollection services)
    {
        services.AddDbContext<AcademyDbContext>((provider, options) =>
        {
            var connection = provider.GetRequiredService<IConfiguration>().GetConnectionString("Default");
            if (string.IsNullOrWhiteSpace(connection))
                throw new InvalidOperationException("No database is configured. Set ConnectionStrings__Default to a SQL Server connection string.");
            // Retries cover a free-tier database that is waking from its paused state.
            options.UseSqlServer(connection, sql => sql.EnableRetryOnFailure(5, TimeSpan.FromSeconds(10), null));
        });
        services.AddScoped<IAcademyStore, EfAcademyStore>();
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
            .UseSqlServer(Environment.GetEnvironmentVariable("ConnectionStrings__Default") is { Length: > 0 } cs ? cs : DataSetup.LocalDb)
            .Options);
}
