using System.Net;
using System.Net.Http.Json;
using System.Text.Json;

namespace PremiumAcademy.API.Tests;

public sealed class ApiTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private static object ValidBooking(string course = "hifz", string? plan = "w2-m45") => new
    {
        course,
        plan,
        studentName = "  Maryam  ",
        ageGroup = "child",
        guardianName = "Sara",
        level = "beginner",
        goal = "حفظ جزء عمّ",
        days = new[] { 4, 0, 0, 2 },
        time = "evening",
        timeZone = "Africa/Cairo",
        email = "sara@example.com",
        whatsapp = "+20 10 1234-5678",
        language = "ar",
        notes = "First line\nSecond line",
    };

    private static async Task<JsonElement> Json(HttpResponseMessage response) =>
        (await response.Content.ReadFromJsonAsync<JsonElement>());

    private static async Task<string[]> ErrorFields(HttpResponseMessage response) =>
        (await Json(response)).GetProperty("errors").EnumerateObject().Select(p => p.Name).Order(StringComparer.Ordinal).ToArray();

    [Fact]
    public async Task Health_endpoints_report_the_database()
    {
        var client = factory.CreateClient();
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/health")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/health/ready")).StatusCode);
    }

    [Fact]
    public async Task Catalog_lists_five_courses_and_fifteen_plans_in_usd()
    {
        var response = await factory.CreateClient().GetAsync("/api/catalog");
        response.EnsureSuccessStatusCode();
        var body = await Json(response);

        Assert.Equal("USD", body.GetProperty("currency").GetString());
        var courses = body.GetProperty("courses").EnumerateArray().Select(c => c.GetProperty("slug").GetString()).ToArray();
        Assert.Equal(new[] { "foundation", "tajweed", "hifz", "arabic", "islamic-studies" }, courses);
        Assert.Equal("حفظ القرآن", body.GetProperty("courses")[2].GetProperty("nameAr").GetString());
        Assert.Equal(15, body.GetProperty("plans").GetArrayLength());
        var w3m45 = body.GetProperty("plans").EnumerateArray().Single(p => p.GetProperty("code").GetString() == "w3-m45");
        Assert.Equal(76m, w3m45.GetProperty("monthlyPriceUsd").GetDecimal());
    }

    [Fact]
    public async Task A_valid_trial_request_is_stored_cleaned_and_never_reported_as_notified()
    {
        var response = await factory.CreateClient().PostAsJsonAsync("/api/trial-bookings", ValidBooking());
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var receipt = await Json(response);
        var reference = receipt.GetProperty("reference").GetString()!;

        Assert.Matches("^EL-[2-9A-Z]{8}$", reference);
        Assert.Equal("received", receipt.GetProperty("status").GetString());
        Assert.Equal("not_sent", receipt.GetProperty("notifications").GetProperty("email").GetString());
        Assert.Equal("not_sent", receipt.GetProperty("notifications").GetProperty("whatsapp").GetString());

        var list = await Json(await factory.AdminClient().GetAsync("/api/admin/trial-bookings?pageSize=100"));
        var stored = list.GetProperty("items").EnumerateArray().Single(b => b.GetProperty("reference").GetString() == reference);
        Assert.Equal("Maryam", stored.GetProperty("studentName").GetString());
        Assert.Equal("hifz", stored.GetProperty("course").GetString());
        Assert.Equal("w2-m45", stored.GetProperty("plan").GetString());
        Assert.Equal(51m, stored.GetProperty("planMonthlyPriceUsd").GetDecimal());
        Assert.Equal("+201012345678", stored.GetProperty("whatsapp").GetString());
        Assert.Equal(new[] { 0, 2, 4 }, stored.GetProperty("days").EnumerateArray().Select(d => d.GetInt32()).ToArray());
        Assert.Equal("حفظ جزء عمّ", stored.GetProperty("goal").GetString());
        Assert.Equal("First line\nSecond line", stored.GetProperty("notes").GetString());
        Assert.Equal("new", stored.GetProperty("status").GetString());
    }

    [Fact]
    public async Task An_undecided_adult_can_book_without_course_plan_or_guardian()
    {
        var response = await factory.CreateClient().PostAsJsonAsync("/api/trial-bookings", new
        {
            course = "unsure", studentName = "Omar", ageGroup = "adult", guardianName = "ignored", level = "some",
            days = new[] { 1 }, time = "morning", timeZone = "Europe/London", email = "omar@example.org", whatsapp = "+447700900123",
        });
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var reference = (await Json(response)).GetProperty("reference").GetString();

        var list = await Json(await factory.AdminClient().GetAsync("/api/admin/trial-bookings?pageSize=100"));
        var stored = list.GetProperty("items").EnumerateArray().Single(b => b.GetProperty("reference").GetString() == reference);
        Assert.Equal(JsonValueKind.Null, stored.GetProperty("course").ValueKind);
        Assert.Equal(JsonValueKind.Null, stored.GetProperty("plan").ValueKind);
        Assert.Equal(JsonValueKind.Null, stored.GetProperty("guardianName").ValueKind);
        Assert.Equal("en", stored.GetProperty("language").GetString());
    }

    [Fact]
    public async Task An_empty_trial_request_names_every_missing_field()
    {
        var response = await factory.CreateClient().PostAsJsonAsync("/api/trial-bookings", new { });
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal(new[] { "ageGroup", "course", "days", "email", "level", "studentName", "time", "timeZone", "whatsapp" }, await ErrorFields(response));
    }

    [Fact]
    public async Task A_child_needs_a_guardian_and_bad_values_are_rejected()
    {
        var response = await factory.CreateClient().PostAsJsonAsync("/api/trial-bookings", new
        {
            course = "hifz", studentName = "A", ageGroup = "child", level = "expert", days = new[] { 7 },
            time = "evening", timeZone = "<script>", email = "not-an-email", whatsapp = "0100",
        });
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal(new[] { "days", "email", "guardianName", "level", "timeZone", "whatsapp" }, await ErrorFields(response));
    }

    [Theory]
    [InlineData("calligraphy", "w2-m45", "course")]
    [InlineData("hifz", "w9-m45", "plan")]
    [InlineData("hifz", "free", "plan")]
    public async Task Unknown_courses_and_plans_are_rejected(string course, string plan, string field)
    {
        var response = await factory.CreateClient().PostAsJsonAsync("/api/trial-bookings", ValidBooking(course, plan));
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal(new[] { field }, await ErrorFields(response));
    }

    [Fact]
    public async Task A_filled_hidden_field_stores_nothing()
    {
        var admin = factory.AdminClient();
        var marker = "Bot" + Guid.NewGuid().ToString("N");
        var response = await factory.CreateClient().PostAsJsonAsync("/api/contact-messages",
            new { name = marker, message = "Buy now", website = "https://spam.example" });
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);

        var list = await Json(await admin.GetAsync("/api/admin/contact-messages?pageSize=100"));
        Assert.DoesNotContain(list.GetProperty("items").EnumerateArray(), m => m.GetProperty("name").GetString() == marker);
    }

    [Fact]
    public async Task Unreadable_json_is_a_bad_request_not_a_server_error()
    {
        var content = new StringContent("{\"course\":", System.Text.Encoding.UTF8, "application/json");
        var response = await factory.CreateClient().PostAsync("/api/trial-bookings", content);
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Contact_messages_are_validated_stored_and_can_be_marked_read()
    {
        var client = factory.CreateClient();
        var bad = await client.PostAsJsonAsync("/api/contact-messages", new { name = "", email = "x", message = "" });
        Assert.Equal(HttpStatusCode.BadRequest, bad.StatusCode);
        Assert.Equal(new[] { "email", "message", "name" }, await ErrorFields(bad));

        var name = "Lina " + Guid.NewGuid().ToString("N");
        var good = await client.PostAsJsonAsync("/api/contact-messages", new { name, email = "", message = "مرحبا\nHello", language = "ar" });
        Assert.Equal(HttpStatusCode.Created, good.StatusCode);
        Assert.Equal("not_sent", (await Json(good)).GetProperty("notifications").GetProperty("email").GetString());

        var admin = factory.AdminClient();
        var stored = (await Json(await admin.GetAsync("/api/admin/contact-messages?status=new&pageSize=100")))
            .GetProperty("items").EnumerateArray().Single(m => m.GetProperty("name").GetString() == name);
        Assert.Equal("مرحبا\nHello", stored.GetProperty("message").GetString());
        Assert.Equal(JsonValueKind.Null, stored.GetProperty("email").ValueKind);

        var id = stored.GetProperty("id").GetString();
        var patched = await admin.PatchAsJsonAsync($"/api/admin/contact-messages/{id}", new { status = "read" });
        Assert.Equal(HttpStatusCode.OK, patched.StatusCode);
        Assert.Equal("read", (await Json(patched)).GetProperty("status").GetString());
        Assert.Equal(HttpStatusCode.NotFound, (await admin.PatchAsJsonAsync($"/api/admin/contact-messages/{Guid.NewGuid()}", new { status = "read" })).StatusCode);
    }

    [Fact]
    public async Task Admin_endpoints_refuse_anyone_without_a_valid_admin_token()
    {
        _ = factory.AdminClient(); // the first account exists, so the setup key has nothing left to open
        var client = factory.CreateClient();
        var none = await client.GetAsync("/api/admin/trial-bookings");
        Assert.Equal(HttpStatusCode.Unauthorized, none.StatusCode);
        Assert.Equal("no-store", none.Headers.CacheControl?.ToString());

        client.DefaultRequestHeaders.Add("X-Admin-Key", ApiFactory.AdminKey);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/admin/trial-bookings")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.PutAsJsonAsync("/api/admin/plans/w1-m30", new { monthlyPriceUsd = 1 })).StatusCode);

        var forged = factory.Authorised("not-a-real-token");
        foreach (var path in new[] { "trial-bookings", "contact-messages", "orders", "plans", "users", "roles", "audit-logs", "me" })
            Assert.Equal(HttpStatusCode.Unauthorized, (await forged.GetAsync("/api/admin/" + path)).StatusCode);
    }

    [Fact]
    public async Task The_tutor_can_move_a_request_through_its_statuses()
    {
        var created = await factory.CreateClient().PostAsJsonAsync("/api/trial-bookings", ValidBooking("arabic", null));
        var reference = (await Json(created)).GetProperty("reference").GetString();
        var admin = factory.AdminClient();

        var patched = await admin.PatchAsJsonAsync($"/api/admin/trial-bookings/{reference}", new { status = "contacted", adminNote = "Called on Monday" });
        Assert.Equal(HttpStatusCode.OK, patched.StatusCode);
        var body = await Json(patched);
        Assert.Equal("contacted", body.GetProperty("status").GetString());
        Assert.Equal("Called on Monday", body.GetProperty("adminNote").GetString());
        Assert.Equal("arabic", body.GetProperty("course").GetString());

        var filtered = await Json(await admin.GetAsync("/api/admin/trial-bookings?status=contacted&pageSize=100"));
        Assert.Contains(filtered.GetProperty("items").EnumerateArray(), b => b.GetProperty("reference").GetString() == reference);

        Assert.Equal(HttpStatusCode.BadRequest, (await admin.PatchAsJsonAsync($"/api/admin/trial-bookings/{reference}", new { status = "2" })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await admin.PatchAsJsonAsync($"/api/admin/trial-bookings/{reference}", new { })).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await admin.PatchAsJsonAsync("/api/admin/trial-bookings/EL-NOSUCH22", new { status = "new" })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await admin.GetAsync("/api/admin/trial-bookings?status=zzz")).StatusCode);
    }

    [Fact]
    public async Task The_tutor_sets_prices_and_the_catalogue_follows()
    {
        var admin = factory.AdminClient();
        Assert.Equal(HttpStatusCode.BadRequest, (await admin.PutAsJsonAsync("/api/admin/plans/w5-m60", new { monthlyPriceUsd = -1 })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await admin.PutAsJsonAsync("/api/admin/plans/w5-m60", new { monthlyPriceUsd = 1.234 })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await admin.PutAsJsonAsync("/api/admin/plans/w5-m60", new { })).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await admin.PutAsJsonAsync("/api/admin/plans/w8-m60", new { monthlyPriceUsd = 10 })).StatusCode);

        var updated = await admin.PutAsJsonAsync("/api/admin/plans/w5-m60", new { monthlyPriceUsd = 199.99 });
        Assert.Equal(HttpStatusCode.OK, updated.StatusCode);

        var catalog = await Json(await factory.CreateClient().GetAsync("/api/catalog"));
        var plan = catalog.GetProperty("plans").EnumerateArray().Single(p => p.GetProperty("code").GetString() == "w5-m60");
        Assert.Equal(199.99m, plan.GetProperty("monthlyPriceUsd").GetDecimal());

        // A withdrawn plan leaves the public catalogue and can no longer be booked, but the tutor still sees it.
        await admin.PutAsJsonAsync("/api/admin/plans/w5-m30", new { isActive = false });
        catalog = await Json(await factory.CreateClient().GetAsync("/api/catalog"));
        Assert.DoesNotContain(catalog.GetProperty("plans").EnumerateArray(), p => p.GetProperty("code").GetString() == "w5-m30");
        Assert.Equal(HttpStatusCode.BadRequest, (await factory.CreateClient().PostAsJsonAsync("/api/trial-bookings", ValidBooking("hifz", "w5-m30"))).StatusCode);
        Assert.Equal(15, (await Json(await admin.GetAsync("/api/admin/plans"))).GetArrayLength());
    }

    [Fact]
    public async Task Only_the_website_origin_may_call_from_a_browser_and_security_headers_are_set()
    {
        var client = factory.CreateClient();

        var allowed = new HttpRequestMessage(HttpMethod.Get, "/api/catalog");
        allowed.Headers.Add("Origin", "https://site.example");
        var ok = await client.SendAsync(allowed);
        Assert.Equal("https://site.example", ok.Headers.GetValues("Access-Control-Allow-Origin").Single());
        Assert.Equal("nosniff", ok.Headers.GetValues("X-Content-Type-Options").Single());
        Assert.Equal("DENY", ok.Headers.GetValues("X-Frame-Options").Single());

        var other = new HttpRequestMessage(HttpMethod.Get, "/api/catalog");
        other.Headers.Add("Origin", "https://elsewhere.example");
        Assert.False((await client.SendAsync(other)).Headers.Contains("Access-Control-Allow-Origin"));
    }
}

public sealed class RateLimitTests(LimitedFormsFactory factory) : IClassFixture<LimitedFormsFactory>
{
    [Fact]
    public async Task Form_submissions_beyond_the_limit_are_refused_with_a_retry_time()
    {
        var client = factory.CreateClient();
        var message = new { name = "Lina", message = "Hello" };
        Assert.Equal(HttpStatusCode.Created, (await client.PostAsJsonAsync("/api/contact-messages", message)).StatusCode);
        Assert.Equal(HttpStatusCode.Created, (await client.PostAsJsonAsync("/api/contact-messages", message)).StatusCode);

        var third = await client.PostAsJsonAsync("/api/contact-messages", message);
        Assert.Equal(HttpStatusCode.TooManyRequests, third.StatusCode);
        Assert.True(third.Headers.Contains("Retry-After"));
        // Reading the catalogue is not a form submission and stays available.
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api/catalog")).StatusCode);
    }
}

public sealed class NoAdminKeyTests(NoAdminKeyFactory factory) : IClassFixture<NoAdminKeyFactory>
{
    [Fact]
    public async Task Without_a_configured_key_the_first_account_cannot_be_created_and_admin_data_stays_closed()
    {
        var client = factory.CreateClient();
        client.DefaultRequestHeaders.Add("X-Admin-Key", ApiFactory.AdminKey);
        var setup = await client.PostAsJsonAsync("/api/admin/auth/bootstrap", new { email = "a@taliah.test", name = "A", password = ApiFactory.Password });
        Assert.Equal(HttpStatusCode.ServiceUnavailable, setup.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/admin/trial-bookings")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/admin/plans")).StatusCode);
    }
}

public sealed class PostgresUrlTests
{
    [Fact]
    public void A_host_supplied_address_becomes_a_driver_connection_string()
    {
        var result = new Npgsql.NpgsqlConnectionStringBuilder(Infrastructure.PostgresUrl.ToConnectionString(
            "postgresql://elan_owner:p%40ss%3Bw%3Dord@ep-cool-name-123.eu-central-1.aws.neon.tech/elan%5Fdb?sslmode=require&channel_binding=require"));

        Assert.Equal("ep-cool-name-123.eu-central-1.aws.neon.tech", result.Host);
        Assert.Equal("elan_owner", result.Username);
        Assert.Equal("p@ss;w=ord", result.Password);
        Assert.Equal("elan_db", result.Database);
        Assert.Equal(Npgsql.SslMode.Require, result.SslMode);
        Assert.Equal(5432, result.Port);
    }

    [Fact]
    public void A_port_is_kept_and_an_ordinary_connection_string_is_left_alone()
    {
        Assert.Equal(6543, new Npgsql.NpgsqlConnectionStringBuilder(Infrastructure.PostgresUrl.ToConnectionString("postgres://u:p@db.example:6543/x")).Port);
        const string plain = "Host=localhost;Database=elan;Username=postgres;Password=secret";
        Assert.Equal(plain, Infrastructure.PostgresUrl.ToConnectionString(plain));
        Assert.Throws<FormatException>(() => Infrastructure.PostgresUrl.ToConnectionString("postgresql://"));
    }
}
