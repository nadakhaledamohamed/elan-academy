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

// ---- Public: orders and payment ----
public sealed record OrderItemRequest(string? Course, string? Plan);

/// <summary>There is deliberately no price or total here: the server works both out from its own catalogue.</summary>
public sealed record OrderRequest(
    OrderItemRequest[]? Items, string? StudentName, string? AgeGroup, string? GuardianName,
    string? Email, string? Whatsapp, string? TimeZone, string? Language, string? Notes, string? Website);

public sealed record OrderLine(string Course, string Plan, int LessonsPerWeek, int DurationMinutes, decimal PriceUsd);
public sealed record PayPalInfo(bool Enabled, string? ClientId, string Environment);
public sealed record PaymentInfo(PayPalInfo Paypal);

/// <summary>PaymentToken is shown once, to the browser that placed the order, and is required to pay for it.</summary>
public sealed record OrderReceipt(
    string Reference, string Status, string Currency, decimal TotalUsd, IReadOnlyList<OrderLine> Items,
    string PaymentToken, PaymentInfo Payment, NotificationState Notifications);

public sealed record PayPalCreateRequest(string? Token);
public sealed record PayPalCreateResponse(string PaypalOrderId);
public sealed record PayPalCaptureRequest(string? Token, string? PaypalOrderId);
public sealed record OrderPaymentResult(string Reference, string Status, NotificationState Notifications);

public sealed record OrderAdminView(
    string Reference, string Status, DateTimeOffset CreatedAtUtc, DateTimeOffset? PaidAtUtc, decimal TotalUsd,
    IReadOnlyList<OrderLine> Items, string StudentName, string AgeGroup, string? GuardianName,
    string Email, string Whatsapp, string TimeZone, string Language, string? Notes,
    string? PaypalOrderId, string? PaypalCaptureId);

// ---- Admin accounts, sessions and the activity log ----
public sealed record BootstrapRequest(string? Email, string? Name, string? Password);
public sealed record LoginRequest(string? Email, string? Password, string? Code, string? RecoveryCode);
public sealed record RefreshRequest(string? RefreshToken);
public sealed record AdminMe(Guid Id, string Email, string Name, string Role, IReadOnlyList<string> Permissions, bool TwoFactorEnabled, bool MustChangePassword);
/// <summary>The two tokens are shown once. The panel keeps them for the browser tab only and never in long-term storage.</summary>
public sealed record SessionResponse(string AccessToken, string RefreshToken, int ExpiresInSeconds, AdminMe User);
public sealed record ChangePasswordRequest(string? CurrentPassword, string? NewPassword);
public sealed record TwoFactorSetup(string SharedKey, string OtpauthUri);
public sealed record TwoFactorCodeRequest(string? Code);
public sealed record TwoFactorEnabled(IReadOnlyList<string> RecoveryCodes);
public sealed record PasswordConfirmRequest(string? Password);

public sealed record AdminUserView(Guid Id, string Email, string Name, string Role, bool IsActive, bool TwoFactorEnabled, bool LockedOut, DateTimeOffset CreatedAtUtc, DateTimeOffset? LastLoginAtUtc);
public sealed record CreateAdminUserRequest(string? Email, string? Name, string? Role, string? Password);
public sealed record UpdateAdminUserRequest(string? Name, string? Role, bool? IsActive);
public sealed record ResetAdminPasswordRequest(string? NewPassword);
public sealed record RoleInfo(string Role, IReadOnlyList<string> Permissions);

public sealed record AuditView(long Id, DateTimeOffset AtUtc, string ActorEmail, string Action, string EntityType, string EntityId, System.Text.Json.JsonElement Changes, string? Ip);
