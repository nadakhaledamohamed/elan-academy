using PremiumAcademy.API.Domain;

namespace PremiumAcademy.API.Services;

/// <summary>Search text, sort column and page for an admin list. Sort names are checked by the store; unknown ones fall back to newest first.</summary>
public sealed record ListOptions(string? Search, string? Sort, bool Descending, int Page, int PageSize);

/// <summary>Everything the endpoints need from storage. The PostgreSQL implementation is in Data/.</summary>
public interface IAcademyStore
{
    Task<bool> CanConnectAsync(CancellationToken ct);

    Task<IReadOnlyList<Course>> GetCoursesAsync(CancellationToken ct);
    Task<IReadOnlyList<Plan>> GetPlansAsync(bool includeInactive, CancellationToken ct);
    /// <summary>Loads a plan for changing; follow with <see cref="SaveChangesAsync"/>.</summary>
    Task<Plan?> FindPlanAsync(string code, CancellationToken ct);
    /// <summary>Writes every pending change, and any staged activity-log rows, in one transaction.</summary>
    Task SaveChangesAsync(CancellationToken ct);

    Task<bool> BookingReferenceExistsAsync(string reference, CancellationToken ct);
    Task AddBookingAsync(TrialBooking booking, CancellationToken ct);
    Task<(IReadOnlyList<TrialBooking> Items, int Total)> ListBookingsAsync(BookingStatus? status, ListOptions options, CancellationToken ct);
    /// <summary>Loads a trial request for changing; follow with <see cref="SaveChangesAsync"/>.</summary>
    Task<TrialBooking?> FindBookingAsync(string reference, CancellationToken ct);

    Task<bool> OrderReferenceExistsAsync(string reference, CancellationToken ct);
    Task AddOrderAsync(Order order, CancellationToken ct);
    /// <summary>Loads an order with its items for changing; follow with <see cref="SaveOrderAsync"/>.</summary>
    Task<Order?> FindOrderAsync(string reference, CancellationToken ct);
    Task SaveOrderAsync(Order order, CancellationToken ct);
    Task<(IReadOnlyList<Order> Items, int Total)> ListOrdersAsync(OrderStatus? status, ListOptions options, CancellationToken ct);

    Task AddContactMessageAsync(ContactMessage message, CancellationToken ct);
    Task<(IReadOnlyList<ContactMessage> Items, int Total)> ListContactMessagesAsync(MessageStatus? status, ListOptions options, CancellationToken ct);
    /// <summary>Loads a contact message for changing; follow with <see cref="SaveChangesAsync"/>.</summary>
    Task<ContactMessage?> FindContactMessageAsync(Guid id, CancellationToken ct);
}
