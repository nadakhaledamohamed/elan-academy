using PremiumAcademy.API.Domain;

namespace PremiumAcademy.API.Services;

/// <summary>Everything the endpoints need from storage. The PostgreSQL implementation is in Data/.</summary>
public interface IAcademyStore
{
    Task<bool> CanConnectAsync(CancellationToken ct);

    Task<IReadOnlyList<Course>> GetCoursesAsync(CancellationToken ct);
    Task<IReadOnlyList<Plan>> GetPlansAsync(bool includeInactive, CancellationToken ct);
    Task<Plan?> UpdatePlanAsync(string code, decimal? monthlyPriceUsd, bool? isActive, CancellationToken ct);

    Task<bool> BookingReferenceExistsAsync(string reference, CancellationToken ct);
    Task AddBookingAsync(TrialBooking booking, CancellationToken ct);
    Task<(IReadOnlyList<TrialBooking> Items, int Total)> ListBookingsAsync(BookingStatus? status, int page, int pageSize, CancellationToken ct);
    Task<TrialBooking?> UpdateBookingAsync(string reference, BookingStatus? status, string? adminNote, DateTimeOffset now, CancellationToken ct);

    Task<bool> OrderReferenceExistsAsync(string reference, CancellationToken ct);
    Task AddOrderAsync(Order order, CancellationToken ct);
    /// <summary>Loads an order with its items for changing; follow with <see cref="SaveOrderAsync"/>.</summary>
    Task<Order?> FindOrderAsync(string reference, CancellationToken ct);
    Task SaveOrderAsync(Order order, CancellationToken ct);
    Task<(IReadOnlyList<Order> Items, int Total)> ListOrdersAsync(OrderStatus? status, int page, int pageSize, CancellationToken ct);

    Task AddContactMessageAsync(ContactMessage message, CancellationToken ct);
    Task<(IReadOnlyList<ContactMessage> Items, int Total)> ListContactMessagesAsync(MessageStatus? status, int page, int pageSize, CancellationToken ct);
    Task<ContactMessage?> UpdateContactMessageAsync(Guid id, MessageStatus status, CancellationToken ct);
}
