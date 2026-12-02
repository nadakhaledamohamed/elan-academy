namespace PremiumAcademy.API.Infrastructure;

public sealed class AdminSettings
{
    /// <summary>Secret for the X-Admin-Key header. Set it in the environment, never in a committed file.</summary>
    public string? ApiKey { get; set; }
    public const int MinimumKeyLength = 32;
    public bool IsConfigured => !string.IsNullOrWhiteSpace(ApiKey) && ApiKey.Length >= MinimumKeyLength;
}

public sealed class RateLimitSettings
{
    /// <summary>Form submissions allowed per visitor address in each window.</summary>
    public int FormsPerWindow { get; set; } = 10;
    public int WindowSeconds { get; set; } = 600;
    /// <summary>All requests allowed per visitor address per minute.</summary>
    public int RequestsPerMinute { get; set; } = 240;
}
