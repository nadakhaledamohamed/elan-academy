using PremiumAcademy.API.Contracts;
using PremiumAcademy.API.Domain;
using PremiumAcademy.API.Infrastructure;
using PremiumAcademy.API.Services;

namespace PremiumAcademy.API.Endpoints;

/// <summary>
/// The admin panel's data endpoints. Every one names the permission it needs, which the server checks
/// from the signed-in account on each request; nothing here trusts what the panel chooses to show.
/// Every change writes an activity-log row in the same save as the change.
/// </summary>
public static class AdminEndpoints
{
    public static void MapAdminEndpoints(this IEndpointRouteBuilder app)
    {
        var admin = app.MapGroup("/api/admin").RequireRateLimiting(WebSetup.AdminLimit).AddEndpointFilter(NoStore);

        admin.MapGet("/trial-bookings", ListBookings).RequireAuthorization(Perm.Policy(Perm.BookingsRead));
        admin.MapPatch("/trial-bookings/{reference}", UpdateBooking).RequireAuthorization(Perm.Policy(Perm.BookingsWrite));
        admin.MapGet("/contact-messages", ListMessages).RequireAuthorization(Perm.Policy(Perm.MessagesRead));
        admin.MapPatch("/contact-messages/{id:guid}", UpdateMessage).RequireAuthorization(Perm.Policy(Perm.MessagesWrite));
        admin.MapGet("/orders", ListOrders).RequireAuthorization(Perm.Policy(Perm.OrdersRead));
        admin.MapGet("/plans", ListPlans).RequireAuthorization(Perm.Policy(Perm.CatalogRead));
        admin.MapPut("/plans/{code}", UpdatePlan).RequireAuthorization(Perm.Policy(Perm.CatalogWrite));
    }

    /// <summary>Admin answers hold personal data and must never sit in a browser or proxy cache.</summary>
    public static async ValueTask<object?> NoStore(EndpointFilterInvocationContext context, EndpointFilterDelegate next)
    {
        context.HttpContext.Response.Headers.CacheControl = "no-store";
        return await next(context);
    }

    public static ListOptions Options(string? search, string? sort, string? dir, int page, int pageSize)
    {
        search = string.IsNullOrWhiteSpace(search) ? null : search.Trim();
        if (search is { Length: > 100 }) search = search[..100];
        return new ListOptions(search, sort?.Trim().ToLowerInvariant(), !string.Equals(dir, "asc", StringComparison.OrdinalIgnoreCase), Math.Max(1, page), Math.Clamp(pageSize, 1, 100));
    }

    private static async Task<IResult> ListBookings(IAcademyStore store, CancellationToken ct, string? status = null, string? search = null, string? sort = null, string? dir = null, int page = 1, int pageSize = 25)
    {
        BookingStatus? filter = null;
        if (!string.IsNullOrWhiteSpace(status))
        {
            if (!TryParse<BookingStatus>(status, out var parsed)) return BadChoice<BookingStatus>("status");
            filter = parsed;
        }
        var options = Options(search, sort, dir, page, pageSize);
        var (items, total) = await store.ListBookingsAsync(filter, options, ct);
        return TypedResults.Ok(new Page<BookingAdminView>(items.Select(View).ToList(), options.Page, options.PageSize, total));
    }

    private static async Task<IResult> UpdateBooking(string reference, UpdateBookingRequest request, IAcademyStore store, AuditTrail audit, TimeProvider clock, CancellationToken ct)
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

        var booking = await store.FindBookingAsync(reference.Trim().ToUpperInvariant(), ct);
        if (booking is null) return TypedResults.NotFound();

        var before = (Status: Lower(booking.Status), Note: booking.AdminNote);
        if (status is { } s) booking.Status = s;
        if (note is not null) booking.AdminNote = note.Length == 0 ? null : note;
        booking.UpdatedAtUtc = clock.GetUtcNow();
        audit.Stage("booking.updated", "trial_booking", booking.Reference, [new("status", before.Status, Lower(booking.Status)), new("adminNote", before.Note, booking.AdminNote)]);
        await store.SaveChangesAsync(ct);
        return TypedResults.Ok(View(booking));
    }

    private static async Task<IResult> ListMessages(IAcademyStore store, CancellationToken ct, string? status = null, string? search = null, string? sort = null, string? dir = null, int page = 1, int pageSize = 25)
    {
        MessageStatus? filter = null;
        if (!string.IsNullOrWhiteSpace(status))
        {
            if (!TryParse<MessageStatus>(status, out var parsed)) return BadChoice<MessageStatus>("status");
            filter = parsed;
        }
        var options = Options(search, sort, dir, page, pageSize);
        var (items, total) = await store.ListContactMessagesAsync(filter, options, ct);
        return TypedResults.Ok(new Page<ContactAdminView>(items.Select(View).ToList(), options.Page, options.PageSize, total));
    }

    private static async Task<IResult> UpdateMessage(Guid id, UpdateContactRequest request, IAcademyStore store, AuditTrail audit, CancellationToken ct)
    {
        if (!TryParse<MessageStatus>(request.Status, out var status)) return BadChoice<MessageStatus>("status");
        var message = await store.FindContactMessageAsync(id, ct);
        if (message is null) return TypedResults.NotFound();
        var before = Lower(message.Status);
        message.Status = status;
        audit.Stage("message.updated", "contact_message", message.Id.ToString(), [new("status", before, Lower(message.Status))]);
        await store.SaveChangesAsync(ct);
        return TypedResults.Ok(View(message));
    }

    private static async Task<IResult> ListOrders(IAcademyStore store, CancellationToken ct, string? status = null, string? search = null, string? sort = null, string? dir = null, int page = 1, int pageSize = 25)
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
        var options = Options(search, sort, dir, page, pageSize);
        var (items, total) = await store.ListOrdersAsync(filter, options, ct);
        return TypedResults.Ok(new Page<OrderAdminView>(items.Select(View).ToList(), options.Page, options.PageSize, total));
    }

    private static async Task<IResult> ListPlans(IAcademyStore store, CancellationToken ct) =>
        TypedResults.Ok((await store.GetPlansAsync(includeInactive: true, ct)).Select(View).ToList());

    private static async Task<IResult> UpdatePlan(string code, UpdatePlanRequest request, IAcademyStore store, AuditTrail audit, CancellationToken ct)
    {
        if (request.MonthlyPriceUsd is null && request.IsActive is null)
            return TypedResults.ValidationProblem(new Dictionary<string, string[]> { ["request"] = ["Send monthlyPriceUsd, isActive, or both."] });
        if (request.MonthlyPriceUsd is { } price && (price <= 0 || price > 10_000 || decimal.Round(price, 2) != price))
            return TypedResults.ValidationProblem(new Dictionary<string, string[]> { ["monthlyPriceUsd"] = ["Use an amount above 0 and up to 10000, with at most two decimal places."] });

        var plan = await store.FindPlanAsync(code.Trim().ToLowerInvariant(), ct);
        if (plan is null) return TypedResults.NotFound();
        var before = (plan.MonthlyPriceUsd, plan.IsActive);
        if (request.MonthlyPriceUsd is { } p) plan.MonthlyPriceUsd = p;
        if (request.IsActive is { } active) plan.IsActive = active;
        audit.Stage("plan.updated", "plan", plan.Code, [new("monthlyPriceUsd", before.MonthlyPriceUsd, plan.MonthlyPriceUsd), new("isActive", before.IsActive, plan.IsActive)]);
        await store.SaveChangesAsync(ct);
        return TypedResults.Ok(View(plan));
    }

    private static string Lower<T>(T value) where T : struct, Enum => value.ToString().ToLowerInvariant();

    // ---- helpers ----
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
