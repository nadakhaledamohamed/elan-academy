using PremiumAcademy.API.Contracts;
using PremiumAcademy.API.Domain;
using PremiumAcademy.API.Infrastructure;
using PremiumAcademy.API.Services;

namespace PremiumAcademy.API.Endpoints;

/// <summary>
/// Tutor-only endpoints, all behind the X-Admin-Key header. They exist so the tutor can read
/// requests and set her prices without a dashboard; use them from a tool such as Postman or curl.
/// </summary>
public static class AdminEndpoints
{
    public static void MapAdminEndpoints(this IEndpointRouteBuilder app)
    {
        var admin = app.MapGroup("/api/admin")
            .RequireRateLimiting(WebSetup.AdminLimit)
            .AddEndpointFilter<AdminKeyFilter>();

        admin.MapGet("/trial-bookings", ListBookings);
        admin.MapPatch("/trial-bookings/{reference}", UpdateBooking);
        admin.MapGet("/contact-messages", ListMessages);
        admin.MapPatch("/contact-messages/{id:guid}", UpdateMessage);
        admin.MapGet("/orders", ListOrders);
        admin.MapGet("/plans", ListPlans);
        admin.MapPut("/plans/{code}", UpdatePlan);
    }

    private static async Task<IResult> ListBookings(IAcademyStore store, CancellationToken ct, string? status = null, int page = 1, int pageSize = 25)
    {
        BookingStatus? filter = null;
        if (!string.IsNullOrWhiteSpace(status))
        {
            if (!TryParse<BookingStatus>(status, out var parsed)) return BadChoice<BookingStatus>("status");
            filter = parsed;
        }
        (page, pageSize) = Clamp(page, pageSize);
        var (items, total) = await store.ListBookingsAsync(filter, page, pageSize, ct);
        return TypedResults.Ok(new Page<BookingAdminView>(items.Select(View).ToList(), page, pageSize, total));
    }

    private static async Task<IResult> UpdateBooking(string reference, UpdateBookingRequest request, IAcademyStore store, TimeProvider clock, CancellationToken ct)
    {
        BookingStatus? status = null;
        if (!string.IsNullOrWhiteSpace(request.Status))
        {
            if (!TryParse<BookingStatus>(request.Status, out var parsed)) return BadChoice<BookingStatus>("status");
            status = parsed;
        }
        var note = request.AdminNote?.Trim();
        if (note is { Length: > 1000 }) return TypedResults.ValidationProblem(new Dictionary<string, string[]> { ["adminNote"] = ["Use 1000 characters or fewer."] });
        if (status is null && note is null) return TypedResults.ValidationProblem(new Dictionary<string, string[]> { ["request"] = ["Send a status, an adminNote, or both."] });

        var updated = await store.UpdateBookingAsync(reference.Trim().ToUpperInvariant(), status, note, clock.GetUtcNow(), ct);
        return updated is null ? TypedResults.NotFound() : TypedResults.Ok(View(updated));
    }

    private static async Task<IResult> ListMessages(IAcademyStore store, CancellationToken ct, string? status = null, int page = 1, int pageSize = 25)
    {
        MessageStatus? filter = null;
        if (!string.IsNullOrWhiteSpace(status))
        {
            if (!TryParse<MessageStatus>(status, out var parsed)) return BadChoice<MessageStatus>("status");
            filter = parsed;
        }
        (page, pageSize) = Clamp(page, pageSize);
        var (items, total) = await store.ListContactMessagesAsync(filter, page, pageSize, ct);
        return TypedResults.Ok(new Page<ContactAdminView>(items.Select(View).ToList(), page, pageSize, total));
    }

    private static async Task<IResult> UpdateMessage(Guid id, UpdateContactRequest request, IAcademyStore store, CancellationToken ct)
    {
        if (!TryParse<MessageStatus>(request.Status, out var status)) return BadChoice<MessageStatus>("status");
        var updated = await store.UpdateContactMessageAsync(id, status, ct);
        return updated is null ? TypedResults.NotFound() : TypedResults.Ok(View(updated));
    }

    private static async Task<IResult> ListOrders(IAcademyStore store, CancellationToken ct, string? status = null, int page = 1, int pageSize = 25)
    {
        OrderStatus? filter = status?.Trim().ToLowerInvariant() switch
        {
            null or "" => null,
            "pending_payment" => OrderStatus.PendingPayment,
            "payment_review" => OrderStatus.PaymentReview,
            "paid" => OrderStatus.Paid,
            "cancelled" => OrderStatus.Cancelled,
            _ => (OrderStatus)(-1),
        };
        if (filter is { } f && !Enum.IsDefined(f))
            return TypedResults.ValidationProblem(new Dictionary<string, string[]> { ["status"] = ["Choose one of: pending_payment, payment_review, paid, cancelled."] });
        (page, pageSize) = Clamp(page, pageSize);
        var (items, total) = await store.ListOrdersAsync(filter, page, pageSize, ct);
        return TypedResults.Ok(new Page<OrderAdminView>(items.Select(View).ToList(), page, pageSize, total));
    }

    private static async Task<IResult> ListPlans(IAcademyStore store, CancellationToken ct) =>
        TypedResults.Ok((await store.GetPlansAsync(includeInactive: true, ct)).Select(View).ToList());

    private static async Task<IResult> UpdatePlan(string code, UpdatePlanRequest request, IAcademyStore store, ILoggerFactory logs, CancellationToken ct)
    {
        if (request.MonthlyPriceUsd is null && request.IsActive is null)
            return TypedResults.ValidationProblem(new Dictionary<string, string[]> { ["request"] = ["Send monthlyPriceUsd, isActive, or both."] });
        if (request.MonthlyPriceUsd is { } price && (price <= 0 || price > 10_000 || decimal.Round(price, 2) != price))
            return TypedResults.ValidationProblem(new Dictionary<string, string[]> { ["monthlyPriceUsd"] = ["Use an amount above 0 and up to 10000, with at most two decimal places."] });

        var updated = await store.UpdatePlanAsync(code.Trim().ToLowerInvariant(), request.MonthlyPriceUsd, request.IsActive, ct);
        if (updated is null) return TypedResults.NotFound();
        logs.CreateLogger("Catalog").LogInformation("Plan {Code} updated: price {Price} USD, active {Active}", updated.Code, updated.MonthlyPriceUsd, updated.IsActive);
        return TypedResults.Ok(View(updated));
    }

    // ---- helpers ----
    private static (int Page, int PageSize) Clamp(int page, int pageSize) => (Math.Max(1, page), Math.Clamp(pageSize, 1, 100));

    private static bool TryParse<T>(string? value, out T result) where T : struct, Enum
    {
        // Names only: "2" must not be accepted as a status.
        result = default;
        var v = value?.Trim();
        return !string.IsNullOrEmpty(v) && !char.IsDigit(v[0]) && v[0] != '-' && Enum.TryParse(v, ignoreCase: true, out result) && Enum.IsDefined(result);
    }

    private static IResult BadChoice<T>(string field) where T : struct, Enum =>
        TypedResults.ValidationProblem(new Dictionary<string, string[]> { [field] = [$"Choose one of: {string.Join(", ", Enum.GetNames<T>().Select(n => n.ToLowerInvariant()))}."] });

    private static BookingAdminView View(TrialBooking b) => new(
        b.Reference, b.Status.ToString().ToLowerInvariant(), b.CreatedAtUtc, b.UpdatedAtUtc,
        b.Course?.Slug, b.Plan?.Code, b.Plan?.MonthlyPriceUsd,
        b.StudentName, b.AgeGroup.ToString().ToLowerInvariant(), b.GuardianName, b.Level.ToString().ToLowerInvariant(), b.Goal,
        b.PreferredDays.Split(',', StringSplitOptions.RemoveEmptyEntries).Select(int.Parse).ToArray(),
        b.PreferredTime.ToString().ToLowerInvariant(), b.TimeZone,
        b.Email, b.WhatsApp, b.Language, b.Notes, b.AdminNote);

    private static OrderAdminView View(Order o) => new(
        o.Reference, OrderEndpoints.StatusName(o.Status), o.CreatedAtUtc, o.PaidAtUtc, o.TotalUsd,
        o.Items.Select(i => new OrderLine(i.Course?.Slug ?? "", i.Plan?.Code ?? "", i.Plan?.LessonsPerWeek ?? 0, i.Plan?.DurationMinutes ?? 0, i.PriceUsd)).ToList(),
        o.StudentName, o.AgeGroup.ToString().ToLowerInvariant(), o.GuardianName,
        o.Email, o.WhatsApp, o.TimeZone, o.Language, o.Notes, o.PayPalOrderId, o.PayPalCaptureId);

    private static ContactAdminView View(ContactMessage m) => new(m.Id, m.Status.ToString().ToLowerInvariant(), m.CreatedAtUtc, m.Name, m.Email, m.Message, m.Language);

    private static PlanAdminView View(Plan p) => new(p.Code, p.LessonsPerWeek, p.DurationMinutes, p.MonthlyPriceUsd, p.IsActive);
}
