using System.Text.RegularExpressions;
using PremiumAcademy.API.Contracts;
using PremiumAcademy.API.Domain;

namespace PremiumAcademy.API.Validation;

/// <summary>Collects field errors in the shape ASP.NET's validation problem response expects.</summary>
public sealed class Errors
{
    private readonly Dictionary<string, List<string>> _map = new(StringComparer.Ordinal);
    public bool Any => _map.Count > 0;
    public void Add(string field, string message)
    {
        if (!_map.TryGetValue(field, out var list)) _map[field] = list = [];
        list.Add(message);
    }
    public Dictionary<string, string[]> ToDictionary() => _map.ToDictionary(p => p.Key, p => p.Value.ToArray());
}

/// <summary>A booking request after checking: clean values, ready to store. Course and plan are still codes.</summary>
public sealed record BookingInput(
    string CourseSlug, string? PlanCode, string StudentName, AgeGroup AgeGroup, string? GuardianName,
    StudentLevel Level, string? Goal, int[] Days, PreferredTime Time, string TimeZone,
    string Email, string WhatsApp, string Language, string? Notes);

public sealed record ContactInput(string Name, string? Email, string Message, string Language);

public sealed record OrderInput(
    (string CourseSlug, string PlanCode)[] Items, string StudentName, AgeGroup AgeGroup, string? GuardianName,
    string Email, string WhatsApp, string TimeZone, string Language, string? Notes);

public static partial class Validators
{
    public const string UnsureCourse = "unsure";

    [GeneratedRegex(@"^[^\s@]+@[^\s@]+\.[^\s@]{2,}$", RegexOptions.CultureInvariant, matchTimeoutMilliseconds: 200)]
    private static partial Regex EmailPattern();

    [GeneratedRegex(@"^\+\d{8,15}$", RegexOptions.CultureInvariant, matchTimeoutMilliseconds: 200)]
    private static partial Regex PhonePattern();

    [GeneratedRegex(@"^[A-Za-z0-9_+\-/]{1,64}$", RegexOptions.CultureInvariant, matchTimeoutMilliseconds: 200)]
    private static partial Regex TimeZonePattern();

    [GeneratedRegex(@"^[a-z0-9-]{1,40}$", RegexOptions.CultureInvariant, matchTimeoutMilliseconds: 200)]
    private static partial Regex SlugPattern();

    [GeneratedRegex(@"^w[1-9]-m\d{2,3}$", RegexOptions.CultureInvariant, matchTimeoutMilliseconds: 200)]
    private static partial Regex PlanCodePattern();

    public static (BookingInput? Value, Errors Errors) Validate(TrialBookingRequest r)
    {
        var e = new Errors();

        var course = (r.Course ?? "").Trim().ToLowerInvariant();
        if (course.Length == 0) e.Add("course", "Choose a course, or \"unsure\".");
        else if (!SlugPattern().IsMatch(course)) e.Add("course", "Unknown course.");

        string? plan = string.IsNullOrWhiteSpace(r.Plan) ? null : r.Plan.Trim().ToLowerInvariant();
        if (plan is not null && !PlanCodePattern().IsMatch(plan)) e.Add("plan", "Unknown plan.");

        var student = Text(e, "studentName", r.StudentName, 80, required: true);
        var age = Choice<AgeGroup>(e, "ageGroup", r.AgeGroup, ("child", AgeGroup.Child), ("adult", AgeGroup.Adult));
        var guardian = Text(e, "guardianName", r.GuardianName, 80, required: age == AgeGroup.Child,
            requiredMessage: "A parent or guardian's name is required for a child.");
        if (age == AgeGroup.Adult) guardian = null;
        var level = Choice<StudentLevel>(e, "level", r.Level,
            ("beginner", StudentLevel.Beginner), ("some", StudentLevel.Some), ("confident", StudentLevel.Confident));
        var goal = Text(e, "goal", r.Goal, 500, required: false, multiline: true);

        var days = (r.Days ?? []).Distinct().Order().ToArray();
        if (days.Length == 0) e.Add("days", "Choose at least one day.");
        else if (days.Any(d => d is < 0 or > 6)) e.Add("days", "Days must be numbers from 0 (Sunday) to 6 (Saturday).");

        var time = Choice<PreferredTime>(e, "time", r.Time,
            ("morning", PreferredTime.Morning), ("afternoon", PreferredTime.Afternoon), ("evening", PreferredTime.Evening));

        var zone = (r.TimeZone ?? "").Trim();
        if (zone.Length == 0) e.Add("timeZone", "A time zone is required.");
        else if (!TimeZonePattern().IsMatch(zone)) e.Add("timeZone", "Use a time zone name such as Africa/Cairo.");

        var email = Email(e, "email", r.Email, required: true);
        var phone = Phone(e, "whatsapp", r.Whatsapp);
        var language = Language(r.Language);
        var notes = Text(e, "notes", r.Notes, 1000, required: false, multiline: true);

        if (e.Any) return (null, e);
        return (new BookingInput(course, plan, student!, age!.Value, guardian, level!.Value, goal, days, time!.Value, zone, email!, phone!, language, notes), e);
    }

    public static (ContactInput? Value, Errors Errors) Validate(ContactMessageRequest r)
    {
        var e = new Errors();
        var name = Text(e, "name", r.Name, 80, required: true);
        var email = Email(e, "email", r.Email, required: false);
        var message = Text(e, "message", r.Message, 2000, required: true, multiline: true);
        if (e.Any) return (null, e);
        return (new ContactInput(name!, email, message!, Language(r.Language)), e);
    }

    public const int MaxOrderItems = 5;

    public static (OrderInput? Value, Errors Errors) Validate(OrderRequest r)
    {
        var e = new Errors();

        var items = new List<(string, string)>();
        var requested = r.Items ?? [];
        if (requested.Length == 0) e.Add("items", "The cart is empty.");
        else if (requested.Length > MaxOrderItems) e.Add("items", $"An order can hold up to {MaxOrderItems} courses.");
        else
        {
            foreach (var item in requested)
            {
                var course = (item?.Course ?? "").Trim().ToLowerInvariant();
                var plan = (item?.Plan ?? "").Trim().ToLowerInvariant();
                if (!SlugPattern().IsMatch(course) || course == UnsureCourse) { e.Add("items", "Unknown course."); break; }
                if (!PlanCodePattern().IsMatch(plan)) { e.Add("items", "Unknown plan."); break; }
                if (items.Any(i => i.Item1 == course)) { e.Add("items", "Each course can be in the cart once."); break; }
                items.Add((course, plan));
            }
        }

        var student = Text(e, "studentName", r.StudentName, 80, required: true);
        var age = Choice<AgeGroup>(e, "ageGroup", r.AgeGroup, ("child", AgeGroup.Child), ("adult", AgeGroup.Adult));
        var guardian = Text(e, "guardianName", r.GuardianName, 80, required: age == AgeGroup.Child,
            requiredMessage: "A parent or guardian's name is required for a child.");
        if (age == AgeGroup.Adult) guardian = null;

        var zone = (r.TimeZone ?? "").Trim();
        if (zone.Length == 0) e.Add("timeZone", "A time zone is required.");
        else if (!TimeZonePattern().IsMatch(zone)) e.Add("timeZone", "Use a time zone name such as Africa/Cairo.");

        var email = Email(e, "email", r.Email, required: true);
        var phone = Phone(e, "whatsapp", r.Whatsapp);
        var notes = Text(e, "notes", r.Notes, 1000, required: false, multiline: true);

        if (e.Any) return (null, e);
        return (new OrderInput(items.ToArray(), student!, age!.Value, guardian, email!, phone!, zone, Language(r.Language), notes), e);
    }

    public static string Language(string? value) => string.Equals(value?.Trim(), "ar", StringComparison.OrdinalIgnoreCase) ? "ar" : "en";

    /// <summary>Trims, strips control characters (keeping line breaks where allowed) and enforces a length.</summary>
    private static string? Text(Errors e, string field, string? value, int max, bool required, bool multiline = false, string? requiredMessage = null)
    {
        var s = new string((value ?? "").Where(c => !char.IsControl(c) || (multiline && c is '\n' or '\r')).ToArray()).Trim();
        if (s.Length == 0)
        {
            if (required) e.Add(field, requiredMessage ?? "This field is required.");
            return null;
        }
        if (s.Length > max) { e.Add(field, $"Use {max} characters or fewer."); return null; }
        return s;
    }

    private static T? Choice<T>(Errors e, string field, string? value, params (string Key, T Value)[] options) where T : struct
    {
        var v = (value ?? "").Trim().ToLowerInvariant();
        foreach (var o in options) if (o.Key == v) return o.Value;
        e.Add(field, $"Choose one of: {string.Join(", ", options.Select(o => o.Key))}.");
        return null;
    }

    private static string? Email(Errors e, string field, string? value, bool required)
    {
        var s = (value ?? "").Trim();
        if (s.Length == 0)
        {
            if (required) e.Add(field, "An email address is required.");
            return null;
        }
        if (s.Length > 254 || !EmailPattern().IsMatch(s)) { e.Add(field, "Enter a valid email address."); return null; }
        return s;
    }

    /// <summary>Accepts +20 10 1234 5678 or +20-10-1234-5678 and stores +201012345678.</summary>
    private static string? Phone(Errors e, string field, string? value)
    {
        var s = new string((value ?? "").Where(c => c is not (' ' or '-' or '(' or ')')).ToArray());
        if (s.Length == 0) { e.Add(field, "A WhatsApp number is required."); return null; }
        if (!PhonePattern().IsMatch(s)) { e.Add(field, "Enter the number with its country code, for example +201012345678."); return null; }
        return s;
    }
}
