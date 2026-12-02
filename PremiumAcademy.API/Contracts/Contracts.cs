namespace PremiumAcademy.API.Contracts;

// ---- Public: catalogue ----
public sealed record CourseDto(string Slug, string NameEn, string NameAr);
public sealed record PlanDto(string Code, int LessonsPerWeek, int DurationMinutes, decimal MonthlyPriceUsd);
public sealed record CatalogResponse(string Currency, IReadOnlyList<CourseDto> Courses, IReadOnlyList<PlanDto> Plans);

// ---- Public: trial booking ----
/// <summary>Everything is nullable so a missing field produces a clear validation message, not a parse failure.</summary>
public sealed record TrialBookingRequest(
    string? Course,
    string? Plan,
    string? StudentName,
    string? AgeGroup,
    string? GuardianName,
    string? Level,
    string? Goal,
    int[]? Days,
    string? Time,
    string? TimeZone,
    string? Email,
    string? Whatsapp,
    string? Language,
    string? Notes,
    string? Website); // Hidden field real visitors never fill in.

/// <summary>
/// What the academy has actually done with a request. Until email and WhatsApp are connected
/// (Stage 4) both are "not_sent", so the website never tells a visitor a message went out.
/// </summary>
public sealed record NotificationState(string Email, string Whatsapp)
{
    public static readonly NotificationState NoneSent = new("not_sent", "not_sent");
}

public sealed record BookingReceipt(string Reference, string Status, DateTimeOffset ReceivedAtUtc, NotificationState Notifications);

// ---- Public: contact ----
public sealed record ContactMessageRequest(string? Name, string? Email, string? Message, string? Language, string? Website);
public sealed record ContactReceipt(string Status, DateTimeOffset ReceivedAtUtc, NotificationState Notifications);

// ---- Admin ----
public sealed record Page<T>(IReadOnlyList<T> Items, int PageNumber, int PageSize, int Total);

public sealed record BookingAdminView(
    string Reference, string Status, DateTimeOffset CreatedAtUtc, DateTimeOffset UpdatedAtUtc,
    string? Course, string? Plan, decimal? PlanMonthlyPriceUsd,
    string StudentName, string AgeGroup, string? GuardianName, string Level, string? Goal,
    int[] Days, string Time, string TimeZone,
    string Email, string Whatsapp, string Language, string? Notes, string? AdminNote);

public sealed record UpdateBookingRequest(string? Status, string? AdminNote);

public sealed record ContactAdminView(Guid Id, string Status, DateTimeOffset CreatedAtUtc, string Name, string? Email, string Message, string Language);
public sealed record UpdateContactRequest(string? Status);

public sealed record PlanAdminView(string Code, int LessonsPerWeek, int DurationMinutes, decimal MonthlyPriceUsd, bool IsActive);
public sealed record UpdatePlanRequest(decimal? MonthlyPriceUsd, bool? IsActive);
