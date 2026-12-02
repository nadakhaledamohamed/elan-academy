namespace PremiumAcademy.API.Domain;

/// <summary>
/// The catalogue written to an empty database on first start.
/// PRICES ARE PROVISIONAL: they are the reference site's figures, used at the owner's request
/// until she confirms her own. Change them afterwards with PUT /api/admin/plans/{code}; this
/// file is only read when the Plans table is empty.
/// </summary>
public static class CatalogDefaults
{
    public static IReadOnlyList<Course> Courses() =>
    [
        new() { Slug = "foundation", NameEn = "Foundation", NameAr = "التأسيس", SortOrder = 1 },
        new() { Slug = "tajweed", NameEn = "Quran Recitation and Tajweed", NameAr = "التلاوة والتجويد", SortOrder = 2 },
        new() { Slug = "hifz", NameEn = "Quran Memorisation", NameAr = "حفظ القرآن", SortOrder = 3 },
        new() { Slug = "arabic", NameEn = "Arabic Language", NameAr = "اللغة العربية", SortOrder = 4 },
        new() { Slug = "islamic-studies", NameEn = "Islamic Studies", NameAr = "الدراسات الإسلامية", SortOrder = 5 },
    ];

    private static readonly (int PerWeek, decimal M30, decimal M45, decimal M60)[] Prices =
    [
        (1, 17m, 25.5m, 34m),
        (2, 34m, 51m, 68m),
        (3, 51m, 76m, 102m),
        (4, 68m, 102m, 136m),
        (5, 85m, 127m, 170m),
    ];

    public static IReadOnlyList<Plan> Plans()
    {
        var list = new List<Plan>();
        foreach (var p in Prices)
        {
            list.Add(Make(p.PerWeek, 30, p.M30));
            list.Add(Make(p.PerWeek, 45, p.M45));
            list.Add(Make(p.PerWeek, 60, p.M60));
        }
        return list;

        static Plan Make(int perWeek, int minutes, decimal price) => new()
        {
            Code = $"w{perWeek}-m{minutes}",
            LessonsPerWeek = perWeek,
            DurationMinutes = minutes,
            MonthlyPriceUsd = price,
        };
    }
}
