using System.Data.Common;

namespace PremiumAcademy.API.Infrastructure;

/// <summary>
/// Database hosts such as Neon hand out an address like postgresql://user:password@host/db?sslmode=require,
/// which the .NET PostgreSQL driver does not read. This turns one into the "Host=...;Username=..." form.
/// Anything that is not such an address is returned unchanged.
/// </summary>
public static class PostgresUrl
{
    public static string ToConnectionString(string value)
    {
        value = value.Trim();
        if (!value.StartsWith("postgres://", StringComparison.OrdinalIgnoreCase) &&
            !value.StartsWith("postgresql://", StringComparison.OrdinalIgnoreCase))
            return value;

        if (!Uri.TryCreate(value, UriKind.Absolute, out var uri) || uri.Host.Length == 0)
            throw new FormatException("The database address is not a valid postgresql:// address.");

        var builder = new DbConnectionStringBuilder { ["Host"] = uri.Host };
        if (uri.Port > 0) builder["Port"] = uri.Port;

        var database = Uri.UnescapeDataString(uri.AbsolutePath.Trim('/'));
        if (database.Length > 0) builder["Database"] = database;

        var separator = uri.UserInfo.IndexOf(':');
        var user = separator < 0 ? uri.UserInfo : uri.UserInfo[..separator];
        if (user.Length > 0) builder["Username"] = Uri.UnescapeDataString(user);
        if (separator >= 0) builder["Password"] = Uri.UnescapeDataString(uri.UserInfo[(separator + 1)..]);

        foreach (var pair in uri.Query.TrimStart('?').Split('&', StringSplitOptions.RemoveEmptyEntries))
        {
            var parts = pair.Split('=', 2);
            if (parts.Length != 2 || !parts[0].Equals("sslmode", StringComparison.OrdinalIgnoreCase)) continue;
            var mode = Uri.UnescapeDataString(parts[1]).ToLowerInvariant() switch
            {
                "disable" => "Disable",
                "allow" => "Allow",
                "prefer" => "Prefer",
                "require" => "Require",
                "verify-ca" => "VerifyCA",
                "verify-full" => "VerifyFull",
                _ => null,
            };
            if (mode is not null) builder["SSL Mode"] = mode;
        }
        return builder.ConnectionString;
    }
}
