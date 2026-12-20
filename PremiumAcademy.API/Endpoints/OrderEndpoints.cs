using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using PremiumAcademy.API.Contracts;
using PremiumAcademy.API.Domain;
using PremiumAcademy.API.Infrastructure;
using PremiumAcademy.API.Services;
using PremiumAcademy.API.Validation;

namespace PremiumAcademy.API.Endpoints;

/// <summary>
/// Enrolment orders and their payment.
///   1. POST /api/orders                      the cart becomes an order; the server prices it.
///   2. POST /api/orders/{ref}/paypal/create  the server opens a PayPal order for that total.
///   3. POST /api/orders/{ref}/paypal/capture after the payer approves, the server takes the money
///      and marks the order paid only if PayPal's answer matches the order.
/// </summary>
public static class OrderEndpoints
{
    public static void MapOrderEndpoints(this IEndpointRouteBuilder app)
    {
        var api = app.MapGroup("/api");
        api.MapGet("/payments/config", (PayPalClient paypal) => TypedResults.Ok(Payment(paypal)));
        api.MapPost("/orders", CreateOrder).RequireRateLimiting(WebSetup.FormsLimit);
        api.MapPost("/orders/{reference}/paypal/create", CreatePayPalOrder).RequireRateLimiting(WebSetup.PaymentsLimit);
        api.MapPost("/orders/{reference}/paypal/capture", CapturePayPalOrder).RequireRateLimiting(WebSetup.PaymentsLimit);
    }

    private static PaymentInfo Payment(PayPalClient paypal) => new(new PayPalInfo(paypal.IsConfigured, paypal.ClientId, paypal.EnvironmentName));

    private static async Task<IResult> CreateOrder(
        OrderRequest request, IAcademyStore store, ReferenceGenerator references, PayPalClient paypal,
        TimeProvider clock, ILoggerFactory logs, CancellationToken ct)
    {
        if (!string.IsNullOrEmpty(request.Website))
            return TypedResults.ValidationProblem(new Dictionary<string, string[]> { ["request"] = ["This request could not be accepted."] });

        var (input, errors) = Validators.Validate(request);
        if (input is null) return TypedResults.ValidationProblem(errors.ToDictionary());

        // Courses, plans and above all prices come from the database, never from the request.
        var courses = await store.GetCoursesAsync(ct);
        var plans = await store.GetPlansAsync(includeInactive: false, ct);
        var items = new List<OrderItem>();
        foreach (var (slug, code) in input.Items)
        {
            var course = courses.FirstOrDefault(c => c.Slug == slug);
            var plan = plans.FirstOrDefault(p => p.Code == code);
            if (course is null) { errors.Add("items", $"Unknown course: {slug}."); continue; }
            if (plan is null) { errors.Add("items", $"Unknown plan: {code}."); continue; }
            items.Add(new OrderItem { CourseId = course.Id, PlanId = plan.Id, PriceUsd = plan.MonthlyPriceUsd });
        }
        if (errors.Any) return TypedResults.ValidationProblem(errors.ToDictionary());

        var reference = references.Next("ORD");
        for (var i = 0; i < 5 && await store.OrderReferenceExistsAsync(reference, ct); i++) reference = references.Next("ORD");

        var token = Convert.ToBase64String(RandomNumberGenerator.GetBytes(32)).TrimEnd('=').Replace('+', '-').Replace('/', '_');
        var now = clock.GetUtcNow();
        var order = new Order
        {
            Id = Guid.NewGuid(),
            Reference = reference,
            Status = OrderStatus.PendingPayment,
            StudentName = input.StudentName,
            AgeGroup = input.AgeGroup,
            GuardianName = input.GuardianName,
            Email = input.Email,
            WhatsApp = input.WhatsApp,
            TimeZone = input.TimeZone,
            Language = input.Language,
            Notes = input.Notes,
            TotalUsd = items.Sum(i => i.PriceUsd),
            PaymentTokenHash = Hash(token),
            CreatedAtUtc = now,
            UpdatedAtUtc = now,
            Items = items,
        };
        await store.AddOrderAsync(order, ct);
        logs.CreateLogger("Orders").LogInformation("Order {Reference} stored: {Count} item(s), {Total} USD", reference, items.Count, order.TotalUsd);

        var lines = items.Select(i =>
        {
            var course = courses.First(c => c.Id == i.CourseId);
            var plan = plans.First(p => p.Id == i.PlanId);
            return new OrderLine(course.Slug, plan.Code, plan.LessonsPerWeek, plan.DurationMinutes, i.PriceUsd);
        }).ToList();
        return TypedResults.Json(
            new OrderReceipt(reference, StatusName(order.Status), "USD", order.TotalUsd, lines, token, Payment(paypal), NotificationState.NoneSent),
            statusCode: StatusCodes.Status201Created);
    }

    private static async Task<IResult> CreatePayPalOrder(
        string reference, PayPalCreateRequest request, IAcademyStore store, PayPalClient paypal,
        TimeProvider clock, ILoggerFactory logs, CancellationToken ct)
    {
        if (!paypal.IsConfigured) return NotConnected();
        var order = await Authorised(store, reference, request.Token, ct);
        if (order is null) return TypedResults.NotFound();
        if (order.Status != OrderStatus.PendingPayment)
            return TypedResults.Problem(statusCode: StatusCodes.Status409Conflict, title: "This order is no longer waiting for payment.");

        string paypalOrderId;
        try { paypalOrderId = await paypal.CreateOrderAsync(order, ct); }
        catch (PayPalException ex) { return PayPalProblem(logs, order.Reference, "create", ex); }

        order.PayPalOrderId = paypalOrderId;
        order.UpdatedAtUtc = clock.GetUtcNow();
        await store.SaveOrderAsync(order, ct);
        return TypedResults.Ok(new PayPalCreateResponse(paypalOrderId));
    }

    private static async Task<IResult> CapturePayPalOrder(
        string reference, PayPalCaptureRequest request, IAcademyStore store, PayPalClient paypal,
        TimeProvider clock, ILoggerFactory logs, AuditTrail audit, CancellationToken ct)
    {
        if (!paypal.IsConfigured) return NotConnected();
        var order = await Authorised(store, reference, request.Token, ct);
        if (order is null) return TypedResults.NotFound();

        // Already settled by an earlier call: answer the same way, take nothing twice.
        if (order.Status is OrderStatus.Paid or OrderStatus.PaymentReview) return TypedResults.Ok(Result(order));
        if (order.Status != OrderStatus.PendingPayment)
            return TypedResults.Problem(statusCode: StatusCodes.Status409Conflict, title: "This order is no longer waiting for payment.");

        // Only the PayPal order this server opened for this order can pay for it.
        if (string.IsNullOrEmpty(order.PayPalOrderId) || !string.Equals(order.PayPalOrderId, request.PaypalOrderId?.Trim(), StringComparison.Ordinal))
            return TypedResults.Problem(statusCode: StatusCodes.Status409Conflict, title: "This payment does not belong to this order.");

        PayPalPayment payment;
        try { payment = await paypal.CaptureOrderAsync(order.PayPalOrderId, ct); }
        catch (PayPalException ex) when (ex.Code == "ORDER_NOT_APPROVED")
        {
            return TypedResults.Problem(statusCode: StatusCodes.Status409Conflict, title: "The payment was not approved in PayPal.");
        }
        catch (PayPalException ex) when (ex.Code == "INSTRUMENT_DECLINED")
        {
            return TypedResults.Problem(statusCode: StatusCodes.Status402PaymentRequired, title: "PayPal declined the payment method.");
        }
        catch (PayPalException ex) { return PayPalProblem(logs, order.Reference, "capture", ex); }

        var log = logs.CreateLogger("Orders");
        var amountMatches = payment.Currency == "USD"
            && decimal.TryParse(payment.Value, NumberStyles.Number, CultureInfo.InvariantCulture, out var paid)
            && paid == order.TotalUsd;
        var belongs = payment.CustomId is null || payment.CustomId == order.Reference;
        if (payment.CaptureId is null || !amountMatches || !belongs)
        {
            // Money may have moved but not as this order expects. Never mark it paid; a person must look.
            log.LogError("Order {Reference}: PayPal capture {Capture} did not match (status {Status}, {Value} {Currency}, custom id {CustomId}); expected {Total} USD",
                order.Reference, payment.CaptureId, payment.CaptureStatus, payment.Value, payment.Currency, payment.CustomId, order.TotalUsd);
            return TypedResults.Problem(statusCode: StatusCodes.Status502BadGateway,
                title: "PayPal's answer did not match this order. It has not been marked as paid; please contact the academy.");
        }

        var now = clock.GetUtcNow();
        if (payment.CaptureStatus == "COMPLETED")
        {
            order.Status = OrderStatus.Paid;
            order.PaidAtUtc = now;
        }
        else if (payment.CaptureStatus == "PENDING")
        {
            order.Status = OrderStatus.PaymentReview;
        }
        else
        {
            log.LogWarning("Order {Reference}: PayPal capture {Capture} ended as {Status}", order.Reference, payment.CaptureId, payment.CaptureStatus);
            return TypedResults.Problem(statusCode: StatusCodes.Status402PaymentRequired, title: "PayPal did not complete the payment.");
        }
        order.PayPalCaptureId = payment.CaptureId;
        order.UpdatedAtUtc = now;
        // Logged by the system, not a person: the payer's browser triggered it and PayPal confirmed it.
        audit.Stage("order.payment_" + (order.Status == OrderStatus.Paid ? "completed" : "under_review"), "order", order.Reference,
            [new("status", StatusName(OrderStatus.PendingPayment), StatusName(order.Status)), new("paypalCaptureId", null, payment.CaptureId), new("amountUsd", null, order.TotalUsd)],
            actorEmail: "system");
        await store.SaveOrderAsync(order, ct);
        log.LogInformation("Order {Reference} is {Status}; PayPal capture {Capture}", order.Reference, order.Status, payment.CaptureId);
        return TypedResults.Ok(Result(order));
    }

    // ---- helpers ----
    /// <summary>Finds the order only when the caller holds the secret issued with it. Unknown and wrong-secret look the same.</summary>
    private static async Task<Order?> Authorised(IAcademyStore store, string reference, string? token, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(token) || token.Length > 100) return null;
        var order = await store.FindOrderAsync(reference.Trim().ToUpperInvariant(), ct);
        if (order is null) return null;
        var given = Encoding.ASCII.GetBytes(Hash(token));
        var expected = Encoding.ASCII.GetBytes(order.PaymentTokenHash);
        return CryptographicOperations.FixedTimeEquals(given, expected) ? order : null;
    }

    private static string Hash(string token) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(token)));

    public static string StatusName(OrderStatus status) => status switch
    {
        OrderStatus.PendingPayment => "pending_payment",
        OrderStatus.PaymentReview => "payment_review",
        OrderStatus.Paid => "paid",
        _ => "cancelled",
    };

    private static OrderPaymentResult Result(Order order) => new(order.Reference, StatusName(order.Status), NotificationState.NoneSent);

    private static IResult NotConnected() =>
        TypedResults.Problem(statusCode: StatusCodes.Status503ServiceUnavailable, title: "Online payment is not connected yet.");

    private static IResult PayPalProblem(ILoggerFactory logs, string reference, string step, PayPalException ex)
    {
        logs.CreateLogger("Orders").LogError("Order {Reference}: PayPal {Step} failed: {Message} (HTTP {Status}, {Code}, debug id {DebugId})",
            reference, step, ex.Message, (int?)ex.Status, ex.Code, ex.DebugId);
        return TypedResults.Problem(statusCode: StatusCodes.Status502BadGateway, title: "PayPal could not process the request. Nothing has been marked as paid.");
    }
}
