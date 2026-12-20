namespace PremiumAcademy.API.Infrastructure;

public sealed class AdminSettings
{
    /// <summary>
    /// Secret for the X-Admin-Key header. Its only use is creating the first Owner account; once any
    /// admin account exists it does nothing and can be removed from the environment.
    /// </summary>
    public string? ApiKey { get; set; }
    public const int MinimumKeyLength = 32;
    public bool IsConfigured => !string.IsNullOrWhiteSpace(ApiKey) && ApiKey.Length >= MinimumKeyLength;
    /// <summary>How long an access token works before the panel must refresh it.</summary>
    public int AccessTokenMinutes { get; set; } = 15;
    /// <summary>How long a session can stay unused before signing in again is required.</summary>
    public int RefreshTokenDays { get; set; } = 14;
}

public sealed class RateLimitSettings
{
    /// <summary>Form submissions allowed per visitor address in each window.</summary>
    public int FormsPerWindow { get; set; } = 10;
    public int WindowSeconds { get; set; } = 600;
    /// <summary>All requests allowed per visitor address per minute.</summary>
    public int RequestsPerMinute { get; set; } = 240;
    /// <summary>Sign-in attempts allowed per visitor address in each five minutes.</summary>
    public int LoginsPerWindow { get; set; } = 10;
    /// <summary>Requests one address may make to the admin API each minute.</summary>
    public int AdminRequestsPerMinute { get; set; } = 300;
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
