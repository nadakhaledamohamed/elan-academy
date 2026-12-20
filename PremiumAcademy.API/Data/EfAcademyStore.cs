using Microsoft.EntityFrameworkCore;
using PremiumAcademy.API.Domain;
using PremiumAcademy.API.Services;

namespace PremiumAcademy.API.Data;

public sealed class EfAcademyStore(AcademyDbContext db) : IAcademyStore
{
    public async Task<bool> CanConnectAsync(CancellationToken ct)
    {
        try { return await db.Database.CanConnectAsync(ct); }
        catch (OperationCanceledException) { throw; }
        catch { return false; }
    }

    public async Task<IReadOnlyList<Course>> GetCoursesAsync(CancellationToken ct) =>
        await db.Courses.AsNoTracking().Where(c => c.IsActive).OrderBy(c => c.SortOrder).ToListAsync(ct);

    public async Task<IReadOnlyList<Plan>> GetPlansAsync(bool includeInactive, CancellationToken ct) =>
        await db.Plans.AsNoTracking().Where(p => includeInactive || p.IsActive)
            .OrderBy(p => p.LessonsPerWeek).ThenBy(p => p.DurationMinutes).ToListAsync(ct);

    public Task<Plan?> FindPlanAsync(string code, CancellationToken ct) => db.Plans.FirstOrDefaultAsync(p => p.Code == code, ct);

    public Task SaveChangesAsync(CancellationToken ct) => db.SaveChangesAsync(ct);

    /// <summary>"%" and "_" typed by an admin are searched for literally, not treated as wildcards.</summary>
    private static string Like(string search) => "%" + search.Replace("\\", "\\\\").Replace("%", "\\%").Replace("_", "\\_") + "%";

    public Task<bool> BookingReferenceExistsAsync(string reference, CancellationToken ct) =>
        db.TrialBookings.AnyAsync(b => b.Reference == reference, ct);

    public async Task AddBookingAsync(TrialBooking booking, CancellationToken ct)
    {
        db.TrialBookings.Add(booking);
        await db.SaveChangesAsync(ct);
    }

    public async Task<(IReadOnlyList<TrialBooking> Items, int Total)> ListBookingsAsync(BookingStatus? status, ListOptions o, CancellationToken ct)
    {
        var query = db.TrialBookings.AsNoTracking();
        if (status is { } s) query = query.Where(b => b.Status == s);
        if (o.Search is { } text)
        {
            var like = Like(text);
            query = query.Where(b => EF.Functions.ILike(b.Reference, like) || EF.Functions.ILike(b.StudentName, like) || EF.Functions.ILike(b.Email, like)
                || EF.Functions.ILike(b.WhatsApp, like) || (b.GuardianName != null && EF.Functions.ILike(b.GuardianName, like)));
        }
        var total = await query.CountAsync(ct);
        var ordered = (o.Sort, o.Descending) switch
        {
            ("student", false) => query.OrderBy(b => b.StudentName).ThenBy(b => b.Id),
            ("student", true) => query.OrderByDescending(b => b.StudentName).ThenBy(b => b.Id),
            ("status", false) => query.OrderBy(b => b.Status).ThenByDescending(b => b.CreatedAtUtc),
            ("status", true) => query.OrderByDescending(b => b.Status).ThenByDescending(b => b.CreatedAtUtc),
            (_, false) => query.OrderBy(b => b.CreatedAtUtc).ThenBy(b => b.Id),
            _ => query.OrderByDescending(b => b.CreatedAtUtc).ThenBy(b => b.Id),
        };
        var items = await ordered.Include(b => b.Course).Include(b => b.Plan).Skip((o.Page - 1) * o.PageSize).Take(o.PageSize).ToListAsync(ct);
        return (items, total);
    }

    public Task<TrialBooking?> FindBookingAsync(string reference, CancellationToken ct) =>
        db.TrialBookings.Include(b => b.Course).Include(b => b.Plan).FirstOrDefaultAsync(b => b.Reference == reference, ct);

    public Task<bool> OrderReferenceExistsAsync(string reference, CancellationToken ct) =>
        db.Orders.AnyAsync(o => o.Reference == reference, ct);

    public async Task AddOrderAsync(Order order, CancellationToken ct)
    {
        db.Orders.Add(order);
        await db.SaveChangesAsync(ct);
    }

    public Task<Order?> FindOrderAsync(string reference, CancellationToken ct) =>
        db.Orders.Include(o => o.Items).ThenInclude(i => i.Course)
            .Include(o => o.Items).ThenInclude(i => i.Plan)
            .FirstOrDefaultAsync(o => o.Reference == reference, ct);

    public Task SaveOrderAsync(Order order, CancellationToken ct) => db.SaveChangesAsync(ct);

    public async Task<(IReadOnlyList<Order> Items, int Total)> ListOrdersAsync(OrderStatus? status, ListOptions o, CancellationToken ct)
    {
        var query = db.Orders.AsNoTracking();
        if (status is { } s) query = query.Where(x => x.Status == s);
        if (o.Search is { } text)
        {
            var like = Like(text);
            query = query.Where(x => EF.Functions.ILike(x.Reference, like) || EF.Functions.ILike(x.StudentName, like) || EF.Functions.ILike(x.Email, like)
                || EF.Functions.ILike(x.WhatsApp, like) || (x.PayPalCaptureId != null && EF.Functions.ILike(x.PayPalCaptureId, like)));
        }
        var total = await query.CountAsync(ct);
        var ordered = (o.Sort, o.Descending) switch
        {
            ("total", false) => query.OrderBy(x => x.TotalUsd).ThenBy(x => x.Id),
            ("total", true) => query.OrderByDescending(x => x.TotalUsd).ThenBy(x => x.Id),
            ("student", false) => query.OrderBy(x => x.StudentName).ThenBy(x => x.Id),
            ("student", true) => query.OrderByDescending(x => x.StudentName).ThenBy(x => x.Id),
            ("status", false) => query.OrderBy(x => x.Status).ThenByDescending(x => x.CreatedAtUtc),
            ("status", true) => query.OrderByDescending(x => x.Status).ThenByDescending(x => x.CreatedAtUtc),
            (_, false) => query.OrderBy(x => x.CreatedAtUtc).ThenBy(x => x.Id),
            _ => query.OrderByDescending(x => x.CreatedAtUtc).ThenBy(x => x.Id),
        };
        var items = await ordered.Include(x => x.Items).ThenInclude(i => i.Course).Include(x => x.Items).ThenInclude(i => i.Plan)
            .Skip((o.Page - 1) * o.PageSize).Take(o.PageSize).AsSplitQuery().ToListAsync(ct);
        return (items, total);
    }

    public async Task AddContactMessageAsync(ContactMessage message, CancellationToken ct)
    {
        db.ContactMessages.Add(message);
        await db.SaveChangesAsync(ct);
    }

    public async Task<(IReadOnlyList<ContactMessage> Items, int Total)> ListContactMessagesAsync(MessageStatus? status, ListOptions o, CancellationToken ct)
    {
        var query = db.ContactMessages.AsNoTracking();
        if (status is { } s) query = query.Where(m => m.Status == s);
        if (o.Search is { } text)
        {
            var like = Like(text);
            query = query.Where(m => EF.Functions.ILike(m.Name, like) || EF.Functions.ILike(m.Message, like) || (m.Email != null && EF.Functions.ILike(m.Email, like)));
        }
        var total = await query.CountAsync(ct);
        var ordered = (o.Sort, o.Descending) switch
        {
            ("name", false) => query.OrderBy(m => m.Name).ThenBy(m => m.Id),
            ("name", true) => query.OrderByDescending(m => m.Name).ThenBy(m => m.Id),
            (_, false) => query.OrderBy(m => m.CreatedAtUtc).ThenBy(m => m.Id),
            _ => query.OrderByDescending(m => m.CreatedAtUtc).ThenBy(m => m.Id),
        };
        var items = await ordered.Skip((o.Page - 1) * o.PageSize).Take(o.PageSize).ToListAsync(ct);
        return (items, total);
    }

    public Task<ContactMessage?> FindContactMessageAsync(Guid id, CancellationToken ct) => db.ContactMessages.FirstOrDefaultAsync(m => m.Id == id, ct);
}
