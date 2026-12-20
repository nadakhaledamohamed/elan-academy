using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;
using PremiumAcademy.API.Domain;

namespace PremiumAcademy.API.Data;

/// <summary>The academy's tables, plus the admin accounts kept by ASP.NET Core Identity (users, their tokens and claims).</summary>
public sealed class AcademyDbContext(DbContextOptions<AcademyDbContext> options) : IdentityUserContext<AdminUser, Guid>(options)
{
    public DbSet<Course> Courses => Set<Course>();
    public DbSet<Plan> Plans => Set<Plan>();
    public DbSet<TrialBooking> TrialBookings => Set<TrialBooking>();
    public DbSet<ContactMessage> ContactMessages => Set<ContactMessage>();
    public DbSet<Order> Orders => Set<Order>();
    public DbSet<OrderItem> OrderItems => Set<OrderItem>();
    public DbSet<AdminSession> AdminSessions => Set<AdminSession>();
    public DbSet<AuditLog> AuditLogs => Set<AuditLog>();

    protected override void OnModelCreating(ModelBuilder model)
    {
        base.OnModelCreating(model);

        model.Entity<AdminUser>(e =>
        {
            e.ToTable("AdminUsers");
            e.Property(x => x.DisplayName).HasMaxLength(80);
            e.Property(x => x.Role).HasConversion<string>().HasMaxLength(20).IsUnicode(false);
        });
        model.Entity<IdentityUserClaim<Guid>>().ToTable("AdminUserClaims");
        model.Entity<IdentityUserLogin<Guid>>().ToTable("AdminUserLogins");
        model.Entity<IdentityUserToken<Guid>>().ToTable("AdminUserTokens");

        model.Entity<AdminSession>(e =>
        {
            e.Property(x => x.Id).ValueGeneratedNever();
            e.Property(x => x.AccessTokenHash).HasMaxLength(64).IsUnicode(false);
            e.Property(x => x.RefreshTokenHash).HasMaxLength(64).IsUnicode(false);
            e.Property(x => x.PreviousRefreshTokenHash).HasMaxLength(64).IsUnicode(false);
            e.Property(x => x.Ip).HasMaxLength(45).IsUnicode(false);
            e.Property(x => x.UserAgent).HasMaxLength(200);
            e.HasIndex(x => x.AccessTokenHash).IsUnique();
            e.HasIndex(x => x.RefreshTokenHash).IsUnique();
            e.HasIndex(x => x.PreviousRefreshTokenHash);
            e.HasIndex(x => x.UserId);
            e.HasOne(x => x.User).WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        model.Entity<AuditLog>(e =>
        {
            e.Property(x => x.ActorEmail).HasMaxLength(254);
            e.Property(x => x.Action).HasMaxLength(60).IsUnicode(false);
            e.Property(x => x.EntityType).HasMaxLength(40).IsUnicode(false);
            e.Property(x => x.EntityId).HasMaxLength(64);
            e.Property(x => x.Changes).HasColumnType("jsonb");
            e.Property(x => x.Ip).HasMaxLength(45).IsUnicode(false);
            e.HasIndex(x => x.AtUtc);
            e.HasIndex(x => x.Action);
            e.HasIndex(x => new { x.EntityType, x.EntityId });
            e.HasIndex(x => x.ActorId);
        });

        model.Entity<Course>(e =>
        {
            e.Property(x => x.Slug).HasMaxLength(40).IsUnicode(false);
            e.Property(x => x.NameEn).HasMaxLength(120);
            e.Property(x => x.NameAr).HasMaxLength(120);
            e.HasIndex(x => x.Slug).IsUnique();
        });

        model.Entity<Plan>(e =>
        {
            e.Property(x => x.Code).HasMaxLength(16).IsUnicode(false);
            e.Property(x => x.MonthlyPriceUsd).HasPrecision(10, 2);
            e.HasIndex(x => x.Code).IsUnique();
        });

        model.Entity<TrialBooking>(e =>
        {
            e.Property(x => x.Id).ValueGeneratedNever();
            e.Property(x => x.Reference).HasMaxLength(16).IsUnicode(false);
            e.Property(x => x.StudentName).HasMaxLength(80);
            e.Property(x => x.GuardianName).HasMaxLength(80);
            e.Property(x => x.Goal).HasMaxLength(500);
            e.Property(x => x.PreferredDays).HasMaxLength(20).IsUnicode(false);
            e.Property(x => x.TimeZone).HasMaxLength(64).IsUnicode(false);
            e.Property(x => x.Email).HasMaxLength(254);
            e.Property(x => x.WhatsApp).HasMaxLength(20).IsUnicode(false);
            e.Property(x => x.Language).HasMaxLength(2).IsUnicode(false);
            e.Property(x => x.Notes).HasMaxLength(1000);
            e.Property(x => x.AdminNote).HasMaxLength(1000);
            // Stored as words so the table is readable without the code beside it.
            e.Property(x => x.AgeGroup).HasConversion<string>().HasMaxLength(16).IsUnicode(false);
            e.Property(x => x.Level).HasConversion<string>().HasMaxLength(16).IsUnicode(false);
            e.Property(x => x.PreferredTime).HasConversion<string>().HasMaxLength(16).IsUnicode(false);
            e.Property(x => x.Status).HasConversion<string>().HasMaxLength(16).IsUnicode(false);
            e.HasIndex(x => x.Reference).IsUnique();
            e.HasIndex(x => x.CreatedAtUtc);
            e.HasIndex(x => x.Status);
            e.HasOne(x => x.Course).WithMany().HasForeignKey(x => x.CourseId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.Plan).WithMany().HasForeignKey(x => x.PlanId).OnDelete(DeleteBehavior.Restrict);
        });

        model.Entity<Order>(e =>
        {
            e.Property(x => x.Id).ValueGeneratedNever();
            e.Property(x => x.Reference).HasMaxLength(16).IsUnicode(false);
            e.Property(x => x.Status).HasConversion<string>().HasMaxLength(16).IsUnicode(false);
            e.Property(x => x.StudentName).HasMaxLength(80);
            e.Property(x => x.AgeGroup).HasConversion<string>().HasMaxLength(16).IsUnicode(false);
            e.Property(x => x.GuardianName).HasMaxLength(80);
            e.Property(x => x.Email).HasMaxLength(254);
            e.Property(x => x.WhatsApp).HasMaxLength(20).IsUnicode(false);
            e.Property(x => x.TimeZone).HasMaxLength(64).IsUnicode(false);
            e.Property(x => x.Language).HasMaxLength(2).IsUnicode(false);
            e.Property(x => x.Notes).HasMaxLength(1000);
            e.Property(x => x.TotalUsd).HasPrecision(10, 2);
            e.Property(x => x.PaymentTokenHash).HasMaxLength(64).IsUnicode(false);
            e.Property(x => x.PayPalOrderId).HasMaxLength(40).IsUnicode(false);
            e.Property(x => x.PayPalCaptureId).HasMaxLength(40).IsUnicode(false);
            e.HasIndex(x => x.Reference).IsUnique();
            e.HasIndex(x => x.CreatedAtUtc);
            e.HasIndex(x => x.Status);
            e.HasMany(x => x.Items).WithOne().HasForeignKey(i => i.OrderId).OnDelete(DeleteBehavior.Cascade);
        });

        model.Entity<OrderItem>(e =>
        {
            e.Property(x => x.PriceUsd).HasPrecision(10, 2);
            e.HasOne(x => x.Course).WithMany().HasForeignKey(x => x.CourseId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.Plan).WithMany().HasForeignKey(x => x.PlanId).OnDelete(DeleteBehavior.Restrict);
        });

        model.Entity<ContactMessage>(e =>
        {
            e.Property(x => x.Id).ValueGeneratedNever();
            e.Property(x => x.Name).HasMaxLength(80);
            e.Property(x => x.Email).HasMaxLength(254);
            e.Property(x => x.Message).HasMaxLength(2000);
            e.Property(x => x.Language).HasMaxLength(2).IsUnicode(false);
            e.Property(x => x.Status).HasConversion<string>().HasMaxLength(16).IsUnicode(false);
            e.HasIndex(x => x.CreatedAtUtc);
        });
    }
}
