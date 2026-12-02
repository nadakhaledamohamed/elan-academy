namespace PremiumAcademy.API.Domain;

public enum AgeGroup { Child, Adult }
public enum StudentLevel { Beginner, Some, Confident }
public enum PreferredTime { Morning, Afternoon, Evening }
public enum BookingStatus { New, Contacted, Scheduled, Completed, Cancelled }
public enum MessageStatus { New, Read, Archived }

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
