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

public sealed class PayPalSettings
{
    public string? ClientId { get; set; }
    /// <summary>Set it in the environment or with user-secrets. It never leaves the server.</summary>
    public string? ClientSecret { get; set; }
    /// <summary>"sandbox" (test money) or "live".</summary>
    public string Environment { get; set; } = "sandbox";
    /// <summary>Replaces PayPal's address in tests. Ignored outside the Development environment.</summary>
    public string? ApiBaseUrl { get; set; }

    public bool IsLive => string.Equals(Environment?.Trim(), "live", StringComparison.OrdinalIgnoreCase);
    public bool IsConfigured => !string.IsNullOrWhiteSpace(ClientId) && !string.IsNullOrWhiteSpace(ClientSecret);
}
