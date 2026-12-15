using System.Globalization;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Options;
using PremiumAcademy.API.Domain;
using PremiumAcademy.API.Infrastructure;

namespace PremiumAcademy.API.Services;

/// <summary>PayPal did not do what was asked. Code is PayPal's own issue name when it gave one.</summary>
public sealed class PayPalException(string message, HttpStatusCode? status = null, string? code = null, string? debugId = null) : Exception(message)
{
    public HttpStatusCode? Status { get; } = status;
    public string? Code { get; } = code;
    public string? DebugId { get; } = debugId;
}

/// <summary>What PayPal reports about the money for one of its orders.</summary>
public sealed record PayPalPayment(string OrderStatus, string? CaptureId, string? CaptureStatus, string? Currency, string? Value, string? CustomId);

/// <summary>Keeps PayPal's access token between requests. The token is short-lived and never leaves the server.</summary>
public sealed class PayPalTokenCache
{
    public readonly SemaphoreSlim Gate = new(1, 1);
    public string? Token;
    public DateTimeOffset ExpiresAt;
    public string? ForClientId;
}

/// <summary>
/// The server's side of PayPal Checkout (Orders API v2). The browser never sees the secret and never
/// states an amount: an order is created here from the total stored in the database, and a payment
/// counts only after PayPal's own answer to the capture call has been checked.
/// </summary>
public sealed class PayPalClient(HttpClient http, IOptions<PayPalSettings> options, PayPalTokenCache cache, IHostEnvironment environment, TimeProvider clock)
{
    private readonly PayPalSettings _settings = options.Value;

    public bool IsConfigured => _settings.IsConfigured;
    public string? ClientId => IsConfigured ? _settings.ClientId!.Trim() : null;
    public string EnvironmentName => _settings.IsLive ? "live" : "sandbox";

    private string BaseUrl =>
        environment.IsDevelopment() && !string.IsNullOrWhiteSpace(_settings.ApiBaseUrl) ? _settings.ApiBaseUrl.TrimEnd('/')
        : _settings.IsLive ? "https://api-m.paypal.com"
        : "https://api-m.sandbox.paypal.com";

    public static string Money(decimal amount) => amount.ToString("0.00", CultureInfo.InvariantCulture);

    /// <summary>Creates a PayPal order for exactly the order's stored total and returns PayPal's id for it.</summary>
    public async Task<string> CreateOrderAsync(Order order, CancellationToken ct)
    {
        var body = new
        {
            intent = "CAPTURE",
            purchase_units = new[]
            {
                new
                {
                    reference_id = order.Reference,
                    custom_id = order.Reference,
                    description = "Taliah Academy lessons, one month",
                    amount = new
                    {
                        currency_code = "USD",
                        value = Money(order.TotalUsd),
                        breakdown = new { item_total = new { currency_code = "USD", value = Money(order.TotalUsd) } },
                    },
                    items = order.Items.Select(i => new
                    {
                        name = Truncate($"{i.Course?.NameEn ?? "Course"}: {i.Plan?.LessonsPerWeek} x {i.Plan?.DurationMinutes} min a week", 127),
                        quantity = "1",
                        category = "DIGITAL_GOODS",
                        unit_amount = new { currency_code = "USD", value = Money(i.PriceUsd) },
                    }).ToArray(),
                },
            },
            application_context = new { brand_name = "Taliah Academy", shipping_preference = "NO_SHIPPING", user_action = "PAY_NOW" },
        };

        using var response = await SendAsync(HttpMethod.Post, "/v2/checkout/orders", body, requestId: null, ct);
        using var json = await ReadAsync(response, ct);
        if (!response.IsSuccessStatusCode) throw Failure("PayPal did not create the order.", response, json);
        return json.RootElement.TryGetProperty("id", out var id) && id.GetString() is { Length: > 0 } value
            ? value
            : throw new PayPalException("PayPal's answer had no order id.", response.StatusCode);
    }

    /// <summary>Takes the money for an order the payer has approved. Safe to repeat: PayPal answers the same way again.</summary>
    public async Task<PayPalPayment> CaptureOrderAsync(string paypalOrderId, CancellationToken ct)
    {
        var path = $"/v2/checkout/orders/{Uri.EscapeDataString(paypalOrderId)}";
        using var response = await SendAsync(HttpMethod.Post, path + "/capture", new { }, requestId: "capture-" + paypalOrderId, ct);
        using var json = await ReadAsync(response, ct);
        if (response.IsSuccessStatusCode) return Read(json.RootElement);

        var failure = Failure("PayPal did not capture the payment.", response, json);
        if (failure.Code != "ORDER_ALREADY_CAPTURED") throw failure;

        // Captured by an earlier attempt whose answer was lost: ask PayPal what happened.
        using var lookup = await SendAsync(HttpMethod.Get, path, body: null, requestId: null, ct);
        using var found = await ReadAsync(lookup, ct);
        if (!lookup.IsSuccessStatusCode) throw Failure("PayPal did not return the order.", lookup, found);
        return Read(found.RootElement);
    }

    private static PayPalPayment Read(JsonElement order)
    {
        var status = order.TryGetProperty("status", out var s) ? s.GetString() ?? "" : "";
        if (order.TryGetProperty("purchase_units", out var units) && units.ValueKind == JsonValueKind.Array && units.GetArrayLength() > 0 &&
            units[0].TryGetProperty("payments", out var payments) &&
            payments.TryGetProperty("captures", out var captures) && captures.ValueKind == JsonValueKind.Array && captures.GetArrayLength() > 0)
        {
            var capture = captures[0];
            string? Text(JsonElement parent, string name) => parent.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;
            var amount = capture.TryGetProperty("amount", out var a) ? a : default;
            return new PayPalPayment(status, Text(capture, "id"), Text(capture, "status"),
                amount.ValueKind == JsonValueKind.Object ? Text(amount, "currency_code") : null,
                amount.ValueKind == JsonValueKind.Object ? Text(amount, "value") : null,
                Text(capture, "custom_id"));
        }
        return new PayPalPayment(status, null, null, null, null, null);
    }

    private async Task<HttpResponseMessage> SendAsync(HttpMethod method, string path, object? body, string? requestId, CancellationToken ct)
    {
        if (!IsConfigured) throw new PayPalException("PayPal is not configured.");
        var token = await TokenAsync(ct);
        using var request = new HttpRequestMessage(method, BaseUrl + path);
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        request.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("application/json"));
        if (requestId is not null) request.Headers.TryAddWithoutValidation("PayPal-Request-Id", requestId);
        if (body is not null)
        {
            request.Content = JsonContent.Create(body);
            await request.Content.LoadIntoBufferAsync(ct); // Sends a Content-Length, not a chunked body.
        }
        try { return await http.SendAsync(request, ct); }
        catch (HttpRequestException ex) { throw new PayPalException("PayPal could not be reached: " + ex.Message); }
        catch (TaskCanceledException) when (!ct.IsCancellationRequested) { throw new PayPalException("PayPal did not answer in time."); }
    }

    private async Task<string> TokenAsync(CancellationToken ct)
    {
        var clientId = _settings.ClientId!.Trim();
        await cache.Gate.WaitAsync(ct);
        try
        {
            var now = clock.GetUtcNow();
            if (cache.Token is not null && cache.ForClientId == clientId && cache.ExpiresAt > now.AddMinutes(1)) return cache.Token;

            using var request = new HttpRequestMessage(HttpMethod.Post, BaseUrl + "/v1/oauth2/token");
            request.Headers.Authorization = new AuthenticationHeaderValue("Basic",
                Convert.ToBase64String(Encoding.UTF8.GetBytes($"{clientId}:{_settings.ClientSecret!.Trim()}")));
            request.Content = new FormUrlEncodedContent(new Dictionary<string, string> { ["grant_type"] = "client_credentials" });

            HttpResponseMessage response;
            try { response = await http.SendAsync(request, ct); }
            catch (HttpRequestException ex) { throw new PayPalException("PayPal could not be reached: " + ex.Message); }
            catch (TaskCanceledException) when (!ct.IsCancellationRequested) { throw new PayPalException("PayPal did not answer in time."); }

            using (response)
            using (var json = await ReadAsync(response, ct))
            {
                if (!response.IsSuccessStatusCode) throw Failure("PayPal refused the credentials.", response, json);
                var token = json.RootElement.TryGetProperty("access_token", out var t) ? t.GetString() : null;
                if (string.IsNullOrEmpty(token)) throw new PayPalException("PayPal's answer had no access token.", response.StatusCode);
                var seconds = json.RootElement.TryGetProperty("expires_in", out var x) && x.TryGetInt32(out var n) ? n : 300;
                cache.Token = token;
                cache.ForClientId = clientId;
                cache.ExpiresAt = now.AddSeconds(seconds);
                return token;
            }
        }
        finally { cache.Gate.Release(); }
    }

    private static async Task<JsonDocument> ReadAsync(HttpResponseMessage response, CancellationToken ct)
    {
        var text = await response.Content.ReadAsStringAsync(ct);
        try { return JsonDocument.Parse(string.IsNullOrWhiteSpace(text) ? "{}" : text); }
        catch (JsonException) { return JsonDocument.Parse("{}"); }
    }

    private static PayPalException Failure(string message, HttpResponseMessage response, JsonDocument json)
    {
        var root = json.RootElement;
        string? code = null;
        if (root.ValueKind == JsonValueKind.Object)
        {
            if (root.TryGetProperty("details", out var details) && details.ValueKind == JsonValueKind.Array && details.GetArrayLength() > 0 &&
                details[0].TryGetProperty("issue", out var issue)) code = issue.GetString();
            code ??= root.TryGetProperty("name", out var name) ? name.GetString() : null;
            code ??= root.TryGetProperty("error", out var error) && error.ValueKind == JsonValueKind.String ? error.GetString() : null;
        }
        var debugId = root.ValueKind == JsonValueKind.Object && root.TryGetProperty("debug_id", out var d) ? d.GetString() : null;
        return new PayPalException(message, response.StatusCode, code, debugId);
    }

    private static string Truncate(string value, int max) => value.Length <= max ? value : value[..max];
}
