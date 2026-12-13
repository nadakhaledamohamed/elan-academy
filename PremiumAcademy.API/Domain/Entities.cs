namespace PremiumAcademy.API.Domain;

public enum AgeGroup { Child, Adult }
public enum StudentLevel { Beginner, Some, Confident }
public enum PreferredTime { Morning, Afternoon, Evening }
public enum BookingStatus { New, Contacted, Scheduled, Completed, Cancelled }
public enum MessageStatus { New, Read, Archived }
/// <summary>PendingPayment: created, nothing paid. PaymentReview: PayPal accepted the payment but is holding it. Paid: PayPal confirmed the money.</summary>
public enum OrderStatus { PendingPayment, PaymentReview, Paid, Cancelled }

public sealed class Course
{
    public int Id { get; set; }
    public string Slug { get; set; } = "";
    public string NameEn { get; set; } = "";
    public string NameAr { get; set; } = "";
    public int SortOrder { get; set; }
    public bool IsActive { get; set; } = true;
}

/// <summary>A monthly plan: lessons per week × lesson length. The price here is the only price the server trusts.</summary>
public sealed class Plan
{
    public int Id { get; set; }
    /// <summary>Stable code shared with the website, e.g. "w2-m45".</summary>
    public string Code { get; set; } = "";
    public int LessonsPerWeek { get; set; }
    public int DurationMinutes { get; set; }
    public decimal MonthlyPriceUsd { get; set; }
    public bool IsActive { get; set; } = true;
}

/// <summary>A request for the free trial lesson. It is a request, not a confirmed appointment.</summary>
public sealed class TrialBooking
{
    public Guid Id { get; set; }
    public string Reference { get; set; } = "";
    /// <summary>Null when the visitor chose "not sure yet".</summary>
    public int? CourseId { get; set; }
    public Course? Course { get; set; }
    public int? PlanId { get; set; }
    public Plan? Plan { get; set; }
    public string StudentName { get; set; } = "";
    public AgeGroup AgeGroup { get; set; }
    public string? GuardianName { get; set; }
    public StudentLevel Level { get; set; }
    public string? Goal { get; set; }
    /// <summary>Comma-separated day numbers, 0 = Sunday … 6 = Saturday.</summary>
    public string PreferredDays { get; set; } = "";
    public PreferredTime PreferredTime { get; set; }
    public string TimeZone { get; set; } = "";
    public string Email { get; set; } = "";
    public string WhatsApp { get; set; } = "";
    public string Language { get; set; } = "en";
    public string? Notes { get; set; }
    public BookingStatus Status { get; set; } = BookingStatus.New;
    public string? AdminNote { get; set; }
    public DateTimeOffset CreatedAtUtc { get; set; }
    public DateTimeOffset UpdatedAtUtc { get; set; }
}

public sealed class ContactMessage
{
    public Guid Id { get; set; }
    public string Name { get; set; } = "";
    public string? Email { get; set; }
    public string Message { get; set; } = "";
    public string Language { get; set; } = "en";
    public MessageStatus Status { get; set; } = MessageStatus.New;
    public DateTimeOffset CreatedAtUtc { get; set; }
}

/// <summary>An enrolment order: one or more courses, each with a monthly plan, paid once for one month.</summary>
public sealed class Order
{
    public Guid Id { get; set; }
    public string Reference { get; set; } = "";
    public OrderStatus Status { get; set; } = OrderStatus.PendingPayment;
    public string StudentName { get; set; } = "";
    public AgeGroup AgeGroup { get; set; }
    public string? GuardianName { get; set; }
    public string Email { get; set; } = "";
    public string WhatsApp { get; set; } = "";
    public string TimeZone { get; set; } = "";
    public string Language { get; set; } = "en";
    public string? Notes { get; set; }
    /// <summary>Sum of the items' prices as they were in the database when the order was placed.</summary>
    public decimal TotalUsd { get; set; }
    /// <summary>SHA-256 of the secret handed to the browser that placed the order; needed to pay for it.</summary>
    public string PaymentTokenHash { get; set; } = "";
    public string? PayPalOrderId { get; set; }
    public string? PayPalCaptureId { get; set; }
    public DateTimeOffset? PaidAtUtc { get; set; }
    public DateTimeOffset CreatedAtUtc { get; set; }
    public DateTimeOffset UpdatedAtUtc { get; set; }
    public List<OrderItem> Items { get; set; } = [];
}

public sealed class OrderItem
{
    public int Id { get; set; }
    public Guid OrderId { get; set; }
    public int CourseId { get; set; }
    public Course? Course { get; set; }
    public int PlanId { get; set; }
    public Plan? Plan { get; set; }
    /// <summary>The plan's monthly price when the order was placed; later price changes do not alter it.</summary>
    public decimal PriceUsd { get; set; }
}
