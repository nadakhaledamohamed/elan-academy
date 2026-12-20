using Microsoft.EntityFrameworkCore;
using PremiumAcademy.API.Domain;
using PremiumAcademy.API.Services;

namespace PremiumAcademy.API.Data;

public sealed class EfAdminStore(AcademyDbContext db) : IAdminStore
{
    public Task<bool> AnyUsersAsync(CancellationToken ct) => db.Users.AnyAsync(ct);

    public Task<int> CountActiveOwnersAsync(CancellationToken ct) => db.Users.CountAsync(u => u.Role == AdminRole.Owner && u.IsActive, ct);

    public async Task<(IReadOnlyList<AdminUser> Items, int Total)> ListUsersAsync(string? search, int page, int pageSize, CancellationToken ct)
    {
        var query = db.Users.AsNoTracking();
        if (search is not null)
        {
            var like = "%" + search.Replace("\\", "\\\\").Replace("%", "\\%").Replace("_", "\\_") + "%";
            query = query.Where(u => EF.Functions.ILike(u.Email!, like) || EF.Functions.ILike(u.DisplayName, like));
        }
        var total = await query.CountAsync(ct);
        var items = await query.OrderBy(u => u.CreatedAtUtc).ThenBy(u => u.Id).Skip((page - 1) * pageSize).Take(pageSize).ToListAsync(ct);
        return (items, total);
    }

    public async Task AddSessionAsync(AdminSession session, CancellationToken ct)
    {
        db.AdminSessions.Add(session);
        await db.SaveChangesAsync(ct);
    }

    public Task<AdminSession?> FindSessionByAccessHashAsync(string hash, CancellationToken ct) =>
        db.AdminSessions.AsNoTracking().Include(s => s.User).FirstOrDefaultAsync(s => s.AccessTokenHash == hash, ct);

    public Task<AdminSession?> FindSessionByRefreshHashAsync(string hash, CancellationToken ct) =>
        db.AdminSessions.Include(s => s.User).FirstOrDefaultAsync(s => s.RefreshTokenHash == hash || s.PreviousRefreshTokenHash == hash, ct);

    public Task<AdminSession?> FindSessionAsync(Guid id, CancellationToken ct) => db.AdminSessions.FirstOrDefaultAsync(s => s.Id == id, ct);

    public Task SaveAsync(CancellationToken ct) => db.SaveChangesAsync(ct);

    public async Task RevokeSessionsAsync(Guid userId, Guid? exceptSessionId, DateTimeOffset now, CancellationToken ct)
    {
        var live = await db.AdminSessions.Where(s => s.UserId == userId && s.RevokedAtUtc == null && s.Id != exceptSessionId).ToListAsync(ct);
        foreach (var session in live) session.RevokedAtUtc = now;
    }

    public void StageAudit(AuditLog entry) => db.AuditLogs.Add(entry);

    public async Task<(IReadOnlyList<AuditLog> Items, int Total)> ListAuditAsync(AuditQuery q, CancellationToken ct)
    {
        var query = db.AuditLogs.AsNoTracking();
        if (q.Action is not null) query = query.Where(a => a.Action.StartsWith(q.Action));
        if (q.EntityType is not null) query = query.Where(a => a.EntityType == q.EntityType);
        if (q.From is { } from) query = query.Where(a => a.AtUtc >= from);
        if (q.To is { } to) query = query.Where(a => a.AtUtc < to);
        if (q.Search is not null)
        {
            var like = "%" + q.Search.Replace("\\", "\\\\").Replace("%", "\\%").Replace("_", "\\_") + "%";
            query = query.Where(a => EF.Functions.ILike(a.ActorEmail, like) || EF.Functions.ILike(a.EntityId, like) || EF.Functions.ILike(a.Action, like));
        }
        var total = await query.CountAsync(ct);
        var items = await query.OrderByDescending(a => a.Id).Skip((q.Page - 1) * q.PageSize).Take(q.PageSize).ToListAsync(ct);
        return (items, total);
    }
}
