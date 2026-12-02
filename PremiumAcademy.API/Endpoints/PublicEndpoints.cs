using PremiumAcademy.API.Contracts;
using PremiumAcademy.API.Domain;
using PremiumAcademy.API.Infrastructure;
using PremiumAcademy.API.Services;
using PremiumAcademy.API.Validation;

namespace PremiumAcademy.API.Endpoints;

public static class PublicEndpoints
{
    public static void MapPublicEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapGet("/health", () => TypedResults.Ok(new { status = "ok" }));
        app.MapGet("/health/ready", async (IAcademyStore store, CancellationToken ct) =>
            await store.CanConnectAsync(ct)
                ? Results.Ok(new { status = "ready" })
                : Results.Problem(statusCode: StatusCodes.Status503ServiceUnavailable, title: "The database is not reachable."));

        var api = app.MapGroup("/api");
        api.MapGet("/catalog", GetCatalog);
        api.MapPost("/trial-bookings", CreateTrialBooking).RequireRateLimiting(WebSetup.FormsLimit);
        api.MapPost("/contact-messages", CreateContactMessage).RequireRateLimiting(WebSetup.FormsLimit);
    }

    private static async Task<IResult> GetCatalog(IAcademyStore store, HttpContext http, CancellationToken ct)
    {
        var courses = await store.GetCoursesAsync(ct);
        var plans = await store.GetPlansAsync(includeInactive: false, ct);
        http.Response.Headers.CacheControl = "public, max-age=60";
        return TypedResults.Ok(new CatalogResponse("USD",
            courses.Select(c => new CourseDto(c.Slug, c.NameEn, c.NameAr)).ToList(),
            plans.Select(p => new PlanDto(p.Code, p.LessonsPerWeek, p.DurationMinutes, p.MonthlyPriceUsd)).ToList()));
    }

    private static async Task<IResult> CreateTrialBooking(
        TrialBookingRequest request, IAcademyStore store, ReferenceGenerator references,
        TimeProvider clock, ILoggerFactory logs, CancellationToken ct)
    {
        if (!string.IsNullOrEmpty(request.Website)) return Rejected();

        var (input, errors) = Validators.Validate(request);
        if (input is null) return TypedResults.ValidationProblem(errors.ToDictionary());

        // Course and plan are looked up here; nothing about them (least of all a price) is taken from the browser.
        Course? course = null;
        if (input.CourseSlug != Validators.UnsureCourse)
        {
            course = (await store.GetCoursesAsync(ct)).FirstOrDefault(c => c.Slug == input.CourseSlug);
            if (course is null) errors.Add("course", "Unknown course.");
        }
        Plan? plan = null;
        if (input.PlanCode is not null)
        {
            plan = (await store.GetPlansAsync(includeInactive: false, ct)).FirstOrDefault(p => p.Code == input.PlanCode);
            if (plan is null) errors.Add("plan", "Unknown plan.");
        }
        if (errors.Any) return TypedResults.ValidationProblem(errors.ToDictionary());

        var reference = references.Next();
        for (var i = 0; i < 5 && await store.BookingReferenceExistsAsync(reference, ct); i++) reference = references.Next();

        var now = clock.GetUtcNow();
        var booking = new TrialBooking
        {
            Id = Guid.NewGuid(),
            Reference = reference,
            CourseId = course?.Id,
            PlanId = plan?.Id,
            StudentName = input.StudentName,
            AgeGroup = input.AgeGroup,
            GuardianName = input.GuardianName,
            Level = input.Level,
            Goal = input.Goal,
            PreferredDays = string.Join(',', input.Days),
            PreferredTime = input.Time,
            TimeZone = input.TimeZone,
            Email = input.Email,
            WhatsApp = input.WhatsApp,
            Language = input.Language,
            Notes = input.Notes,
            Status = BookingStatus.New,
            CreatedAtUtc = now,
            UpdatedAtUtc = now,
        };
        await store.AddBookingAsync(booking, ct);

        // Personal details stay out of the logs; the reference is enough to find the row.
        logs.CreateLogger("Bookings").LogInformation("Trial request {Reference} stored", reference);

        return TypedResults.Json(new BookingReceipt(reference, "received", now, NotificationState.NoneSent), statusCode: StatusCodes.Status201Created);
    }

    private static async Task<IResult> CreateContactMessage(
        ContactMessageRequest request, IAcademyStore store, TimeProvider clock, ILoggerFactory logs, CancellationToken ct)
    {
        if (!string.IsNullOrEmpty(request.Website)) return Rejected();

        var (input, errors) = Validators.Validate(request);
        if (input is null) return TypedResults.ValidationProblem(errors.ToDictionary());

        var now = clock.GetUtcNow();
        var message = new ContactMessage
        {
            Id = Guid.NewGuid(),
            Name = input.Name,
            Email = input.Email,
            Message = input.Message,
            Language = input.Language,
            Status = MessageStatus.New,
            CreatedAtUtc = now,
        };
        await store.AddContactMessageAsync(message, ct);
        logs.CreateLogger("Contact").LogInformation("Contact message {Id} stored", message.Id);

        return TypedResults.Json(new ContactReceipt("received", now, NotificationState.NoneSent), statusCode: StatusCodes.Status201Created);
    }

    /// <summary>A filled-in hidden field means an automated form filler. Nothing is stored.</summary>
    private static IResult Rejected() =>
        TypedResults.ValidationProblem(new Dictionary<string, string[]> { ["request"] = ["This request could not be accepted."] });
}
