using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using PremiumAcademy.API.Services;

namespace PremiumAcademy.API.Tests;

/// <summary>Stands in for PayPal: records what the API sends and answers as the test asks.</summary>
public sealed class FakePayPal : HttpMessageHandler
{
    public readonly List<(string Method, string Path, string? Authorization, string? RequestId, string Body)> Calls = [];
    public readonly Dictionary<string, JsonElement> Orders = [];
    /// <summary>ok, pending, mismatch, not_approved, already_captured, declined or down.</summary>
    public string CaptureMode = "ok";

    protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct)
    {
        var body = request.Content is null ? "" : await request.Content.ReadAsStringAsync(ct);
        var path = request.RequestUri!.AbsolutePath;
        lock (Calls) Calls.Add((request.Method.Method, path, request.Headers.Authorization?.ToString(),
            request.Headers.TryGetValues("PayPal-Request-Id", out var ids) ? ids.First() : null, body));

        if (path == "/v1/oauth2/token")
        {
            var expected = "Basic " + Convert.ToBase64String(Encoding.UTF8.GetBytes("test-client:test-secret"));
            return request.Headers.Authorization?.ToString() == expected && body == "grant_type=client_credentials"
                ? Json(HttpStatusCode.OK, """{"access_token":"TOKEN","expires_in":3600}""")
                : Json(HttpStatusCode.Unauthorized, """{"error":"invalid_client"}""");
        }
        if (request.Headers.Authorization?.ToString() != "Bearer TOKEN") return Json(HttpStatusCode.Unauthorized, """{"name":"AUTHENTICATION_FAILURE"}""");

        if (path == "/v2/checkout/orders" && request.Method == HttpMethod.Post)
        {
            string id;
            lock (Orders) { id = "PP" + (Orders.Count + 1); Orders[id] = JsonDocument.Parse(body).RootElement.Clone(); }
            return Json(HttpStatusCode.Created, JsonSerializer.Serialize(new { id, status = "CREATED" }));
        }

        var parts = path.Trim('/').Split('/');
        var orderId = parts.Length >= 4 ? parts[3] : "";
        if (!Orders.ContainsKey(orderId)) return Json(HttpStatusCode.NotFound, """{"name":"RESOURCE_NOT_FOUND","details":[{"issue":"INVALID_RESOURCE_ID"}]}""");

        if (request.Method == HttpMethod.Get) return Json(HttpStatusCode.OK, Captured(orderId, null, "COMPLETED"));
        return CaptureMode switch
        {
            "down" => throw new HttpRequestException("connection refused"),
            "not_approved" => Json(HttpStatusCode.UnprocessableEntity, """{"name":"UNPROCESSABLE_ENTITY","details":[{"issue":"ORDER_NOT_APPROVED"}],"debug_id":"abc"}"""),
            "declined" => Json(HttpStatusCode.UnprocessableEntity, """{"name":"UNPROCESSABLE_ENTITY","details":[{"issue":"INSTRUMENT_DECLINED"}]}"""),
            "already_captured" => Json(HttpStatusCode.UnprocessableEntity, """{"name":"UNPROCESSABLE_ENTITY","details":[{"issue":"ORDER_ALREADY_CAPTURED"}]}"""),
            "mismatch" => Json(HttpStatusCode.Created, Captured(orderId, "1.00", "COMPLETED")),
            "pending" => Json(HttpStatusCode.Created, Captured(orderId, null, "PENDING")),
            _ => Json(HttpStatusCode.Created, Captured(orderId, null, "COMPLETED")),
        };
    }

    private string Captured(string orderId, string? value, string status)
    {
        var unit = Orders[orderId].GetProperty("purchase_units")[0];
        value ??= unit.GetProperty("amount").GetProperty("value").GetString();
        var custom = unit.GetProperty("custom_id").GetString();
        return JsonSerializer.Serialize(new
        {
            id = orderId,
            status = "COMPLETED",
            purchase_units = new[]
            {
                new
                {
                    reference_id = custom,
                    payments = new { captures = new[] { new { id = "CAP-" + orderId, status, amount = new { currency_code = "USD", value }, custom_id = custom } } },
                },
            },
        });
    }

    private static HttpResponseMessage Json(HttpStatusCode status, string body) =>
        new(status) { Content = new StringContent(body, Encoding.UTF8, "application/json") };
}

public sealed class PayPalFactory : ApiFactory
{
    public readonly FakePayPal PayPal = new();

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        base.ConfigureWebHost(builder);
        builder.UseSetting("PayPal:ClientId", "test-client");
        builder.UseSetting("PayPal:ClientSecret", "test-secret");
        builder.ConfigureTestServices(services =>
            services.AddHttpClient<PayPalClient>().ConfigurePrimaryHttpMessageHandler(() => PayPal));
    }
}

public sealed class OrderTests(PayPalFactory factory) : IClassFixture<PayPalFactory>
{
    private static object Cart(params (string Course, string Plan)[] items) => new
    {
        items = items.Select(i => new { course = i.Course, plan = i.Plan, price = 0.01, priceUsd = 0.01 }).ToArray(),
        total = 0.01,
        totalUsd = 0.01,
        studentName = "Maryam",
        ageGroup = "child",
        guardianName = "Sara",
        email = "sara@example.com",
        whatsapp = "+20 10 1234 5678",
        timeZone = "Africa/Cairo",
        language = "ar",
    };

    private static async Task<JsonElement> Json(HttpResponseMessage response) => await response.Content.ReadFromJsonAsync<JsonElement>();

    private async Task<(string Reference, string Token, JsonElement Receipt)> PlaceOrder(params (string, string)[] items)
    {
        var response = await factory.CreateClient().PostAsJsonAsync("/api/orders", Cart(items));
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var receipt = await Json(response);
        return (receipt.GetProperty("reference").GetString()!, receipt.GetProperty("paymentToken").GetString()!, receipt);
    }

    private async Task<string> OpenPayPalOrder(string reference, string token)
    {
        var response = await factory.CreateClient().PostAsJsonAsync($"/api/orders/{reference}/paypal/create", new { token });
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return (await Json(response)).GetProperty("paypalOrderId").GetString()!;
    }

    private Task<HttpResponseMessage> Capture(string reference, string token, string paypalOrderId) =>
        factory.CreateClient().PostAsJsonAsync($"/api/orders/{reference}/paypal/capture", new { token, paypalOrderId });

    private async Task<JsonElement> StoredOrder(string reference) =>
        (await Json(await factory.AdminClient().GetAsync("/api/admin/orders?pageSize=100")))
            .GetProperty("items").EnumerateArray().Single(o => o.GetProperty("reference").GetString() == reference);

    [Fact]
    public async Task The_server_prices_the_order_and_ignores_any_price_the_browser_sends()
    {
        var (reference, token, receipt) = await PlaceOrder(("hifz", "w2-m45"), ("arabic", "w1-m30"));

        Assert.Matches("^ORD-[2-9A-Z]{8}$", reference);
        Assert.True(token.Length >= 40);
        Assert.Equal("pending_payment", receipt.GetProperty("status").GetString());
        Assert.Equal(68m, receipt.GetProperty("totalUsd").GetDecimal());
        Assert.Equal(new[] { 51m, 17m }, receipt.GetProperty("items").EnumerateArray().Select(i => i.GetProperty("priceUsd").GetDecimal()).ToArray());
        Assert.True(receipt.GetProperty("payment").GetProperty("paypal").GetProperty("enabled").GetBoolean());
        Assert.Equal("test-client", receipt.GetProperty("payment").GetProperty("paypal").GetProperty("clientId").GetString());
        Assert.DoesNotContain("test-secret", receipt.GetRawText());

        var stored = await StoredOrder(reference);
        Assert.Equal(68m, stored.GetProperty("totalUsd").GetDecimal());
        Assert.Equal("+201012345678", stored.GetProperty("whatsapp").GetString());
        Assert.Equal(JsonValueKind.Null, stored.GetProperty("paidAtUtc").ValueKind);
    }

    [Fact]
    public async Task Bad_carts_are_rejected()
    {
        var client = factory.CreateClient();
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync("/api/orders", Cart())).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync("/api/orders", Cart(("hifz", "w2-m45"), ("hifz", "w1-m30")))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync("/api/orders", Cart(("calligraphy", "w2-m45")))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync("/api/orders", Cart(("hifz", "w9-m45")))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync("/api/orders", Cart(("unsure", "w1-m30")))).StatusCode);
        var six = new[] { ("foundation", "w1-m30"), ("tajweed", "w1-m30"), ("hifz", "w1-m30"), ("arabic", "w1-m30"), ("islamic-studies", "w1-m30"), ("extra", "w1-m30") };
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync("/api/orders", Cart(six))).StatusCode);

        var noContact = await client.PostAsJsonAsync("/api/orders", new { items = new[] { new { course = "hifz", plan = "w1-m30" } }, studentName = "A", ageGroup = "child" });
        Assert.Equal(HttpStatusCode.BadRequest, noContact.StatusCode);
        var fields = (await Json(noContact)).GetProperty("errors").EnumerateObject().Select(p => p.Name).Order(StringComparer.Ordinal).ToArray();
        Assert.Equal(new[] { "email", "guardianName", "timeZone", "whatsapp" }, fields);
    }

    [Fact]
    public async Task A_completed_payment_marks_the_order_paid_once()
    {
        factory.PayPal.CaptureMode = "ok";
        var (reference, token, _) = await PlaceOrder(("tajweed", "w3-m60"));
        var paypalOrderId = await OpenPayPalOrder(reference, token);

        // PayPal was asked for exactly the stored total, never a browser figure.
        var sent = factory.PayPal.Orders[paypalOrderId].GetProperty("purchase_units")[0];
        Assert.Equal("102.00", sent.GetProperty("amount").GetProperty("value").GetString());
        Assert.Equal("USD", sent.GetProperty("amount").GetProperty("currency_code").GetString());
        Assert.Equal(reference, sent.GetProperty("custom_id").GetString());
        Assert.Equal("CAPTURE", factory.PayPal.Orders[paypalOrderId].GetProperty("intent").GetString());

        var first = await Capture(reference, token, paypalOrderId);
        Assert.Equal(HttpStatusCode.OK, first.StatusCode);
        var result = await Json(first);
        Assert.Equal("paid", result.GetProperty("status").GetString());
        Assert.Equal("not_sent", result.GetProperty("notifications").GetProperty("email").GetString());

        var captures = factory.PayPal.Calls.Count(c => c.Path == $"/v2/checkout/orders/{paypalOrderId}/capture");
        var again = await Capture(reference, token, paypalOrderId);
        Assert.Equal("paid", (await Json(again)).GetProperty("status").GetString());
        Assert.Equal(captures, factory.PayPal.Calls.Count(c => c.Path == $"/v2/checkout/orders/{paypalOrderId}/capture"));

        var stored = await StoredOrder(reference);
        Assert.Equal("paid", stored.GetProperty("status").GetString());
        Assert.Equal("CAP-" + paypalOrderId, stored.GetProperty("paypalCaptureId").GetString());
        Assert.NotEqual(JsonValueKind.Null, stored.GetProperty("paidAtUtc").ValueKind);

        var reopen = await factory.CreateClient().PostAsJsonAsync($"/api/orders/{reference}/paypal/create", new { token });
        Assert.Equal(HttpStatusCode.Conflict, reopen.StatusCode);
    }

    [Fact]
    public async Task Paying_needs_the_secret_issued_with_the_order()
    {
        var (reference, token, _) = await PlaceOrder(("arabic", "w1-m45"));
        var client = factory.CreateClient();
        Assert.Equal(HttpStatusCode.NotFound, (await client.PostAsJsonAsync($"/api/orders/{reference}/paypal/create", new { token = "wrong" })).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.PostAsJsonAsync($"/api/orders/{reference}/paypal/create", new { })).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.PostAsJsonAsync("/api/orders/ORD-NOSUCH22/paypal/create", new { token })).StatusCode);

        var paypalOrderId = await OpenPayPalOrder(reference, token);
        Assert.Equal(HttpStatusCode.NotFound, (await Capture(reference, "wrong", paypalOrderId)).StatusCode);
        Assert.Equal("pending_payment", (await StoredOrder(reference)).GetProperty("status").GetString());
    }

    [Fact]
    public async Task Another_orders_payment_cannot_pay_for_this_order()
    {
        factory.PayPal.CaptureMode = "ok";
        var cheap = await PlaceOrder(("foundation", "w1-m30"));
        var dear = await PlaceOrder(("foundation", "w5-m45"));
        var cheapPayPal = await OpenPayPalOrder(cheap.Reference, cheap.Token);
        await OpenPayPalOrder(dear.Reference, dear.Token);

        var response = await Capture(dear.Reference, dear.Token, cheapPayPal);
        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        Assert.Equal("pending_payment", (await StoredOrder(dear.Reference)).GetProperty("status").GetString());
    }

    [Theory]
    [InlineData("mismatch", HttpStatusCode.BadGateway)]
    [InlineData("not_approved", HttpStatusCode.Conflict)]
    [InlineData("declined", HttpStatusCode.PaymentRequired)]
    [InlineData("down", HttpStatusCode.BadGateway)]
    public async Task An_order_is_not_marked_paid_unless_paypal_confirms_the_right_amount(string mode, HttpStatusCode expected)
    {
        var (reference, token, _) = await PlaceOrder(("islamic-studies", "w2-m30"));
        var paypalOrderId = await OpenPayPalOrder(reference, token);

        factory.PayPal.CaptureMode = mode;
        var response = await Capture(reference, token, paypalOrderId);
        factory.PayPal.CaptureMode = "ok";

        Assert.Equal(expected, response.StatusCode);
        var stored = await StoredOrder(reference);
        Assert.Equal("pending_payment", stored.GetProperty("status").GetString());
        Assert.Equal(JsonValueKind.Null, stored.GetProperty("paypalCaptureId").ValueKind);
    }

    [Fact]
    public async Task A_payment_paypal_is_holding_is_recorded_as_under_review_not_paid()
    {
        var (reference, token, _) = await PlaceOrder(("hifz", "w1-m60"));
        var paypalOrderId = await OpenPayPalOrder(reference, token);
        factory.PayPal.CaptureMode = "pending";
        var response = await Capture(reference, token, paypalOrderId);
        factory.PayPal.CaptureMode = "ok";

        Assert.Equal("payment_review", (await Json(response)).GetProperty("status").GetString());
        var stored = await StoredOrder(reference);
        Assert.Equal("payment_review", stored.GetProperty("status").GetString());
        Assert.Equal(JsonValueKind.Null, stored.GetProperty("paidAtUtc").ValueKind);
        Assert.Contains((await Json(await factory.AdminClient().GetAsync("/api/admin/orders?status=payment_review&pageSize=100"))).GetProperty("items").EnumerateArray(),
            o => o.GetProperty("reference").GetString() == reference);
    }

    [Fact]
    public async Task A_capture_whose_answer_was_lost_is_recovered_by_asking_paypal()
    {
        var (reference, token, _) = await PlaceOrder(("arabic", "w4-m30"));
        var paypalOrderId = await OpenPayPalOrder(reference, token);
        factory.PayPal.CaptureMode = "already_captured";
        var response = await Capture(reference, token, paypalOrderId);
        factory.PayPal.CaptureMode = "ok";

        Assert.Equal("paid", (await Json(response)).GetProperty("status").GetString());
        Assert.Contains(factory.PayPal.Calls, c => c.Method == "GET" && c.Path == $"/v2/checkout/orders/{paypalOrderId}");
    }

    [Fact]
    public async Task The_price_at_order_time_is_what_is_charged_even_if_the_plan_changes_later()
    {
        var admin = factory.AdminClient();
        var (reference, token, _) = await PlaceOrder(("foundation", "w4-m60"));
        await admin.PutAsJsonAsync("/api/admin/plans/w4-m60", new { monthlyPriceUsd = 999 });
        try
        {
            var paypalOrderId = await OpenPayPalOrder(reference, token);
            Assert.Equal("136.00", factory.PayPal.Orders[paypalOrderId].GetProperty("purchase_units")[0].GetProperty("amount").GetProperty("value").GetString());
        }
        finally { await admin.PutAsJsonAsync("/api/admin/plans/w4-m60", new { monthlyPriceUsd = 136 }); }
    }

    [Fact]
    public async Task Orders_are_tutor_only_and_the_status_filter_is_checked()
    {
        Assert.Equal(HttpStatusCode.Unauthorized, (await factory.CreateClient().GetAsync("/api/admin/orders")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await factory.AdminClient().GetAsync("/api/admin/orders?status=zzz")).StatusCode);
    }
}

public sealed class PayPalNotConnectedTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    [Fact]
    public async Task Without_paypal_keys_an_order_is_saved_but_cannot_be_paid_online()
    {
        var client = factory.CreateClient();
        var config = await (await client.GetAsync("/api/payments/config")).Content.ReadFromJsonAsync<JsonElement>();
        Assert.False(config.GetProperty("paypal").GetProperty("enabled").GetBoolean());
        Assert.Equal(JsonValueKind.Null, config.GetProperty("paypal").GetProperty("clientId").ValueKind);

        var created = await client.PostAsJsonAsync("/api/orders", new
        {
            items = new[] { new { course = "hifz", plan = "w1-m30" } },
            studentName = "Omar", ageGroup = "adult", email = "omar@example.org", whatsapp = "+447700900123", timeZone = "Europe/London",
        });
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        var receipt = await created.Content.ReadFromJsonAsync<JsonElement>();
        Assert.False(receipt.GetProperty("payment").GetProperty("paypal").GetProperty("enabled").GetBoolean());

        var reference = receipt.GetProperty("reference").GetString();
        var token = receipt.GetProperty("paymentToken").GetString();
        Assert.Equal(HttpStatusCode.ServiceUnavailable, (await client.PostAsJsonAsync($"/api/orders/{reference}/paypal/create", new { token })).StatusCode);
        Assert.Equal(HttpStatusCode.ServiceUnavailable, (await client.PostAsJsonAsync($"/api/orders/{reference}/paypal/capture", new { token, paypalOrderId = "X" })).StatusCode);
    }
}
