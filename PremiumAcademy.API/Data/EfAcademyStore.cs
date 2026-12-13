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

    public async Task<Plan?> UpdatePlanAsync(string code, decimal? monthlyPriceUsd, bool? isActive, CancellationToken ct)
    {
        var plan = await db.Plans.FirstOrDefaultAsync(p => p.Code == code, ct);
        if (plan is null) return null;
        if (monthlyPriceUsd is { } price) plan.MonthlyPriceUsd = price;
        if (isActive is { } active) plan.IsActive = active;
        await db.SaveChangesAsync(ct);
        return plan;
    }

    public Task<bool> BookingReferenceExistsAsync(string reference, CancellationToken ct) =>
        db.TrialBookings.AnyAsync(b => b.Reference == reference, ct);

    public async Task AddBookingAsync(TrialBooking booking, CancellationToken ct)
    {
        db.TrialBookings.Add(booking);
        await db.SaveChangesAsync(ct);
    }

    public async Task<(IReadOnlyList<TrialBooking> Items, int Total)> ListBookingsAsync(BookingStatus? status, int page, int pageSize, CancellationToken ct)
    {
        var query = db.TrialBookings.AsNoTracking();
        if (status is { } s) query = query.Where(b => b.Status == s);
        var total = await query.CountAsync(ct);
        var items = await query.Include(b => b.Course).Include(b => b.Plan)
            .OrderByDescending(b => b.CreatedAtUtc).ThenBy(b => b.Id)
            .Skip((page - 1) * pageSize).Take(pageSize).ToListAsync(ct);
        return (items, total);
    }

    public async Task<TrialBooking?> UpdateBookingAsync(string reference, BookingStatus? status, string? adminNote, DateTimeOffset now, CancellationToken ct)
    {
        var booking = await db.TrialBookings.Include(b => b.Course).Include(b => b.Plan).FirstOrDefaultAsync(b => b.Reference == reference, ct);
        if (booking is null) return null;
        if (status is { } s) booking.Status = s;
        if (adminNote is not null) booking.AdminNote = adminNote.Length == 0 ? null : adminNote;
        booking.UpdatedAtUtc = now;
        await db.SaveChangesAsync(ct);
        return booking;
    }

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

    public async Task<(IReadOnlyList<Order> Items, int Total)> ListOrdersAsync(OrderStatus? status, int page, int pageSize, CancellationToken ct)
    {
        var query = db.Orders.AsNoTracking();
        if (status is { } s) query = query.Where(o => o.Status == s);
        var total = await query.CountAsync(ct);
        var items = await query.Include(o => o.Items).ThenInclude(i => i.Course)
            .Include(o => o.Items).ThenInclude(i => i.Plan)
            .OrderByDescending(o => o.CreatedAtUtc).ThenBy(o => o.Id)
            .Skip((page - 1) * pageSize).Take(pageSize).AsSplitQuery().ToListAsync(ct);
        return (items, total);
    }

    public async Task AddContactMessageAsync(ContactMessage message, CancellationToken ct)
    {
        db.ContactMessages.Add(message);
        await db.SaveChangesAsync(ct);
    }

    public async Task<(IReadOnlyList<ContactMessage> Items, int Total)> ListContactMessagesAsync(MessageStatus? status, int page, int pageSize, CancellationToken ct)
    {
        var query = db.ContactMessages.AsNoTracking();
        if (status is { } s) query = query.Where(m => m.Status == s);
        var total = await query.CountAsync(ct);
        var items = await query.OrderByDescending(m => m.CreatedAtUtc).ThenBy(m => m.Id)
            .Skip((page - 1) * pageSize).Take(pageSize).ToListAsync(ct);
        return (items, total);
    }

    public async Task<ContactMessage?> UpdateContactMessageAsync(Guid id, MessageStatus status, CancellationToken ct)
    {
        var message = await db.ContactMessages.FirstOrDefaultAsync(m => m.Id == id, ct);
        if (message is null) return null;
        message.Status = status;
        await db.SaveChangesAsync(ct);
        return message;
    }
}
