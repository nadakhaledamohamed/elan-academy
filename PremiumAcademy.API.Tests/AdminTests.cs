using System.Net;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using PremiumAcademy.API.Data;

namespace PremiumAcademy.API.Tests;

public sealed class AdminTests(PayPalFactory factory) : IClassFixture<PayPalFactory>
{
    private const string Password = ApiFactory.Password;

    private static async Task<JsonElement> Json(HttpResponseMessage response) => await response.Content.ReadFromJsonAsync<JsonElement>();

    private static async Task<JsonElement[]> Audit(HttpClient admin, string query) =>
        [.. (await Json(await admin.GetAsync("/api/admin/audit-logs?pageSize=100&" + query))).GetProperty("items").EnumerateArray()];

    /// <summary>The six-digit code an authenticator app would show for this key (RFC 6238).</summary>
    private static string Totp(string base32Key)
    {
        const string alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
        var bits = string.Concat(base32Key.ToUpperInvariant().Select(c => Convert.ToString(alphabet.IndexOf(c), 2).PadLeft(5, '0')));
        var key = Enumerable.Range(0, bits.Length / 8).Select(i => Convert.ToByte(bits.Substring(i * 8, 8), 2)).ToArray();
        var counter = BitConverter.GetBytes(DateTimeOffset.UtcNow.ToUnixTimeSeconds() / 30);
        if (BitConverter.IsLittleEndian) Array.Reverse(counter);
        var hash = HMACSHA1.HashData(key, counter);
        var offset = hash[^1] & 0x0F;
        var number = ((hash[offset] & 0x7F) << 24) | (hash[offset + 1] << 16) | (hash[offset + 2] << 8) | hash[offset + 3];
        return (number % 1_000_000).ToString("D6");
    }

    [Fact]
    public async Task The_setup_key_creates_only_the_first_account()
    {
        _ = factory.AdminClient();
        var client = factory.CreateClient();
        Assert.False((await Json(await client.GetAsync("/api/admin/auth/status"))).GetProperty("setupRequired").GetBoolean());

        var again = new HttpRequestMessage(HttpMethod.Post, "/api/admin/auth/bootstrap")
        {
            Content = JsonContent.Create(new { email = "second@taliah.test", name = "Second", password = Password }),
        };
        again.Headers.Add("X-Admin-Key", ApiFactory.AdminKey);
        Assert.Equal(HttpStatusCode.Conflict, (await client.SendAsync(again)).StatusCode);

        var noKey = await client.PostAsJsonAsync("/api/admin/auth/bootstrap", new { email = "third@taliah.test", name = "Third", password = Password });
        Assert.Equal(HttpStatusCode.Unauthorized, noKey.StatusCode);
    }

    public static TheoryData<string, string, string[]> ReadRules => new()
    {
        { "GET", "/api/admin/trial-bookings", ["owner", "admin"] },
        { "GET", "/api/admin/contact-messages", ["owner", "admin"] },
        { "GET", "/api/admin/orders", ["owner", "admin", "finance"] },
        { "GET", "/api/admin/plans", ["owner", "admin", "finance"] },
        { "GET", "/api/admin/audit-logs", ["owner", "admin"] },
        { "GET", "/api/admin/users", ["owner"] },
        { "GET", "/api/admin/roles", ["owner"] },
        { "PUT", "/api/admin/plans/w1-m30", ["owner", "admin"] },
        { "PATCH", "/api/admin/trial-bookings/EL-NOSUCH22", ["owner", "admin"] },
        { "PATCH", "/api/admin/contact-messages/00000000-0000-0000-0000-000000000001", ["owner", "admin"] },
        { "POST", "/api/admin/users", ["owner"] },
        { "POST", "/api/admin/users/00000000-0000-0000-0000-000000000001/reset-password", ["owner"] },
        { "POST", "/api/admin/users/00000000-0000-0000-0000-000000000001/unlock", ["owner"] },
        { "PATCH", "/api/admin/users/00000000-0000-0000-0000-000000000001", ["owner"] },
    };

    [Theory]
    [MemberData(nameof(ReadRules))]
    public async Task Each_role_reaches_only_what_it_is_allowed_to(string method, string path, string[] allowed)
    {
        foreach (var role in new[] { "owner", "admin", "finance", "content_editor" })
        {
            var client = role == "owner" ? factory.AdminClient() : await factory.ClientForAsync(role);
            // An empty body: an allowed caller gets past the permission check and is then told the request is incomplete or the record is missing.
            var request = new HttpRequestMessage(new HttpMethod(method), path);
            if (method != "GET") request.Content = JsonContent.Create(new { });
            var status = (await client.SendAsync(request)).StatusCode;
            if (allowed.Contains(role)) Assert.True(status is not HttpStatusCode.Forbidden and not HttpStatusCode.Unauthorized, $"{role} {method} {path} gave {(int)status}");
            else Assert.True(status == HttpStatusCode.Forbidden, $"{role} {method} {path} gave {(int)status}, expected 403");
        }
    }

    [Fact]
    public async Task Signing_in_gives_the_role_and_its_permissions_and_wrong_details_are_refused_alike()
    {
        var (_, email) = await factory.CreateUserAsync("finance");
        var client = factory.CreateClient();

        var wrong = await client.PostAsJsonAsync("/api/admin/auth/login", new { email, password = "wrong wrong 11" });
        var unknown = await client.PostAsJsonAsync("/api/admin/auth/login", new { email = "nobody@taliah.test", password = Password });
        Assert.Equal(HttpStatusCode.Unauthorized, wrong.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, unknown.StatusCode);
        Assert.Equal((await Json(wrong)).GetProperty("title").GetString(), (await Json(unknown)).GetProperty("title").GetString());

        var session = await factory.SignInAsync(email.ToUpperInvariant());
        Assert.Equal("finance", session.User.GetProperty("role").GetString());
        Assert.True(session.User.GetProperty("mustChangePassword").GetBoolean());
        var permissions = session.User.GetProperty("permissions").EnumerateArray().Select(p => p.GetString()).ToArray();
        Assert.Contains("orders.read", permissions);
        Assert.DoesNotContain("users.manage", permissions);

        var me = await factory.Authorised(session.AccessToken).GetAsync("/api/admin/me");
        Assert.Equal("no-store", me.Headers.CacheControl?.ToString());
        Assert.Equal(email, (await Json(me)).GetProperty("email").GetString());
    }

    [Fact]
    public async Task Tokens_are_stored_only_as_hashes()
    {
        var (_, email) = await factory.CreateUserAsync("admin");
        var session = await factory.SignInAsync(email);
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AcademyDbContext>();
        Assert.False(await db.AdminSessions.AnyAsync(s => s.AccessTokenHash == session.AccessToken || s.RefreshTokenHash == session.RefreshToken));
        Assert.False(await db.Users.AnyAsync(u => u.PasswordHash == Password));
    }

    [Fact]
    public async Task Refreshing_rotates_both_tokens_and_reusing_an_old_one_ends_the_session()
    {
        var (_, email) = await factory.CreateUserAsync("admin");
        var first = await factory.SignInAsync(email);
        var client = factory.CreateClient();

        var refreshed = await client.PostAsJsonAsync("/api/admin/auth/refresh", new { refreshToken = first.RefreshToken });
        Assert.Equal(HttpStatusCode.OK, refreshed.StatusCode);
        var second = await Json(refreshed);
        var access = second.GetProperty("accessToken").GetString()!;
        var refresh = second.GetProperty("refreshToken").GetString()!;
        Assert.NotEqual(first.AccessToken, access);
        Assert.NotEqual(first.RefreshToken, refresh);
        Assert.Equal(HttpStatusCode.Unauthorized, (await factory.Authorised(first.AccessToken).GetAsync("/api/admin/me")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await factory.Authorised(access).GetAsync("/api/admin/me")).StatusCode);

        // The old refresh token turning up again means it was copied: the whole session is ended.
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsJsonAsync("/api/admin/auth/refresh", new { refreshToken = first.RefreshToken })).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await factory.Authorised(access).GetAsync("/api/admin/me")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsJsonAsync("/api/admin/auth/refresh", new { refreshToken = refresh })).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsJsonAsync("/api/admin/auth/refresh", new { refreshToken = "made-up" })).StatusCode);
        Assert.Contains(await Audit(factory.AdminClient(), "action=session.reuse_detected"), e => e.GetProperty("actorEmail").GetString() == email);
    }

    [Fact]
    public async Task Signing_out_ends_the_session()
    {
        var (_, email) = await factory.CreateUserAsync("admin");
        var session = await factory.SignInAsync(email);
        var client = factory.Authorised(session.AccessToken);
        Assert.Equal(HttpStatusCode.NoContent, (await client.PostAsync("/api/admin/auth/logout", null)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/admin/me")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await factory.CreateClient().PostAsJsonAsync("/api/admin/auth/refresh", new { refreshToken = session.RefreshToken })).StatusCode);
    }

    [Fact]
    public async Task Five_wrong_passwords_lock_the_account_until_an_owner_unlocks_it()
    {
        var (id, email) = await factory.CreateUserAsync("admin");
        var client = factory.CreateClient();
        for (var i = 0; i < 5; i++)
            Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsJsonAsync("/api/admin/auth/login", new { email, password = "wrong wrong 11" })).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsJsonAsync("/api/admin/auth/login", new { email, password = Password })).StatusCode);

        var owner = factory.AdminClient();
        var listed = (await Json(await owner.GetAsync("/api/admin/users?search=" + Uri.EscapeDataString(email)))).GetProperty("items").EnumerateArray().Single();
        Assert.True(listed.GetProperty("lockedOut").GetBoolean());
        Assert.Equal(HttpStatusCode.NoContent, (await owner.PostAsync($"/api/admin/users/{id}/unlock", null)).StatusCode);
        await factory.SignInAsync(email);
        Assert.Contains(await Audit(owner, "action=login.failed"), e => e.GetProperty("actorEmail").GetString() == email);
    }

    [Fact]
    public async Task Changing_a_password_ends_other_sessions_and_the_old_password_stops_working()
    {
        var (_, email) = await factory.CreateUserAsync("content_editor");
        var here = await factory.SignInAsync(email);
        var elsewhere = await factory.SignInAsync(email);
        var client = factory.Authorised(here.AccessToken);
        const string next = "a much better pass 77";

        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync("/api/admin/me/password", new { currentPassword = "wrong", newPassword = next })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync("/api/admin/me/password", new { currentPassword = Password, newPassword = "short" })).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await client.PostAsJsonAsync("/api/admin/me/password", new { currentPassword = Password, newPassword = next })).StatusCode);

        Assert.False((await Json(await client.GetAsync("/api/admin/me"))).GetProperty("mustChangePassword").GetBoolean());
        Assert.Equal(HttpStatusCode.Unauthorized, (await factory.Authorised(elsewhere.AccessToken).GetAsync("/api/admin/me")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await factory.CreateClient().PostAsJsonAsync("/api/admin/auth/login", new { email, password = Password })).StatusCode);
        await factory.SignInAsync(email, next);
    }

    [Fact]
    public async Task Two_factor_sign_in_needs_the_app_code_or_a_single_use_recovery_code()
    {
        var (_, email) = await factory.CreateUserAsync("finance");
        var client = factory.Authorised((await factory.SignInAsync(email)).AccessToken);

        var setup = await Json(await client.PostAsync("/api/admin/me/2fa/setup", null));
        var key = setup.GetProperty("sharedKey").GetString()!;
        Assert.StartsWith("otpauth://totp/", setup.GetProperty("otpauthUri").GetString());
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync("/api/admin/me/2fa/enable", new { code = "000000" })).StatusCode);
        var enabled = await client.PostAsJsonAsync("/api/admin/me/2fa/enable", new { code = Totp(key) });
        Assert.Equal(HttpStatusCode.OK, enabled.StatusCode);
        var recovery = (await Json(enabled)).GetProperty("recoveryCodes").EnumerateArray().Select(c => c.GetString()!).ToArray();
        Assert.Equal(8, recovery.Length);

        var anon = factory.CreateClient();
        var passwordOnly = await anon.PostAsJsonAsync("/api/admin/auth/login", new { email, password = Password });
        Assert.Equal(HttpStatusCode.Unauthorized, passwordOnly.StatusCode);
        Assert.Equal("two_factor_required", (await Json(passwordOnly)).GetProperty("code").GetString());
        var badCode = await anon.PostAsJsonAsync("/api/admin/auth/login", new { email, password = Password, code = "123456" });
        Assert.Equal("two_factor_invalid", (await Json(badCode)).GetProperty("code").GetString());
        // A wrong password never reveals that the account has two-factor turned on.
        var wrongPassword = await Json(await anon.PostAsJsonAsync("/api/admin/auth/login", new { email, password = "wrong wrong 11" }));
        Assert.False(wrongPassword.TryGetProperty("code", out _));

        await factory.SignInAsync(email, Password, Totp(key));
        Assert.Equal(HttpStatusCode.OK, (await anon.PostAsJsonAsync("/api/admin/auth/login", new { email, password = Password, recoveryCode = recovery[0] })).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await anon.PostAsJsonAsync("/api/admin/auth/login", new { email, password = Password, recoveryCode = recovery[0] })).StatusCode);

        var signedIn = factory.Authorised((await factory.SignInAsync(email, Password, Totp(key))).AccessToken);
        Assert.Equal(HttpStatusCode.BadRequest, (await signedIn.PostAsJsonAsync("/api/admin/me/2fa/disable", new { password = "wrong" })).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await signedIn.PostAsJsonAsync("/api/admin/me/2fa/disable", new { password = Password })).StatusCode);
        await factory.SignInAsync(email);
    }

    [Fact]
    public async Task An_owner_manages_accounts_but_cannot_lock_themselves_out()
    {
        var owner = factory.AdminClient();
        var me = (await Json(await owner.GetAsync("/api/admin/me"))).GetProperty("id").GetString();
        Assert.Equal(HttpStatusCode.Conflict, (await owner.PatchAsJsonAsync($"/api/admin/users/{me}", new { role = "admin" })).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await owner.PatchAsJsonAsync($"/api/admin/users/{me}", new { isActive = false })).StatusCode);

        var (id, email) = await factory.CreateUserAsync("finance");
        Assert.Equal(HttpStatusCode.BadRequest, (await owner.PostAsJsonAsync("/api/admin/users", new { email, name = "Twice", role = "admin", password = Password })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await owner.PostAsJsonAsync("/api/admin/users", new { email = "x@taliah.test", name = "X", role = "superuser", password = Password })).StatusCode);
        // Tutors and students are records, never accounts: there is no such role to give.
        Assert.Equal(HttpStatusCode.BadRequest, (await owner.PostAsJsonAsync("/api/admin/users", new { email = "t@taliah.test", name = "T", role = "tutor", password = Password })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await owner.PostAsJsonAsync("/api/admin/users", new { email = "s@taliah.test", name = "S", role = "student", password = Password })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await owner.PostAsJsonAsync("/api/admin/users", new { email = "y@taliah.test", name = "Y", role = "admin", password = "weak" })).StatusCode);

        // A change of role takes effect at once: the old session, with the old permissions, is ended.
        var before = await factory.SignInAsync(email);
        var changed = await owner.PatchAsJsonAsync($"/api/admin/users/{id}", new { role = "admin" });
        Assert.Equal("admin", (await Json(changed)).GetProperty("role").GetString());
        Assert.Equal(HttpStatusCode.Unauthorized, (await factory.Authorised(before.AccessToken).GetAsync("/api/admin/orders")).StatusCode);
        var after = factory.Authorised((await factory.SignInAsync(email)).AccessToken);
        Assert.Equal(HttpStatusCode.OK, (await after.GetAsync("/api/admin/trial-bookings")).StatusCode);

        Assert.Equal(HttpStatusCode.NoContent, (await owner.PostAsJsonAsync($"/api/admin/users/{id}/reset-password", new { newPassword = "temporary pass 123" })).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await after.GetAsync("/api/admin/me")).StatusCode);
        Assert.True((await factory.SignInAsync(email, "temporary pass 123")).User.GetProperty("mustChangePassword").GetBoolean());

        var live = await factory.SignInAsync(email, "temporary pass 123");
        Assert.Equal(HttpStatusCode.OK, (await owner.PatchAsJsonAsync($"/api/admin/users/{id}", new { isActive = false })).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await factory.Authorised(live.AccessToken).GetAsync("/api/admin/me")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await factory.CreateClient().PostAsJsonAsync("/api/admin/auth/login", new { email, password = "temporary pass 123" })).StatusCode);

        var actions = (await Audit(owner, "entityType=admin_user&search=" + id)).Select(e => e.GetProperty("action").GetString()).ToArray();
        Assert.Contains("user.created", actions);
        Assert.Contains("user.updated", actions);
        Assert.Contains("user.password_reset", actions);
    }

    [Fact]
    public async Task Admin_changes_are_logged_with_who_what_and_before_and_after()
    {
        var (_, email) = await factory.CreateUserAsync("admin");
        var admin = factory.Authorised((await factory.SignInAsync(email)).AccessToken);

        var created = await factory.CreateClient().PostAsJsonAsync("/api/trial-bookings", new
        {
            course = "arabic", studentName = "Yusuf", ageGroup = "adult", level = "beginner", days = new[] { 1 }, time = "evening",
            timeZone = "Africa/Cairo", email = "yusuf@example.com", whatsapp = "+201012345678",
        });
        var reference = (await Json(created)).GetProperty("reference").GetString()!;
        await admin.PatchAsJsonAsync($"/api/admin/trial-bookings/{reference}", new { status = "contacted", adminNote = "Called" });

        var entry = (await Audit(admin, "search=" + reference)).Single();
        Assert.Equal("booking.updated", entry.GetProperty("action").GetString());
        Assert.Equal("trial_booking", entry.GetProperty("entityType").GetString());
        Assert.Equal(reference, entry.GetProperty("entityId").GetString());
        Assert.Equal(email, entry.GetProperty("actorEmail").GetString());
        var status = entry.GetProperty("changes").GetProperty("status");
        Assert.Equal("new", status[0].GetString());
        Assert.Equal("contacted", status[1].GetString());
        Assert.True(DateTimeOffset.UtcNow - entry.GetProperty("atUtc").GetDateTimeOffset() < TimeSpan.FromMinutes(5));

        // Saving the same values again changes nothing, so nothing is logged.
        await admin.PatchAsJsonAsync($"/api/admin/trial-bookings/{reference}", new { status = "contacted", adminNote = "Called" });
        Assert.Single(await Audit(admin, "search=" + reference));

        var owner = factory.AdminClient();
        var before = (await Json(await owner.GetAsync("/api/admin/plans"))).EnumerateArray().Single(p => p.GetProperty("code").GetString() == "w3-m30").GetProperty("monthlyPriceUsd").GetDecimal();
        await owner.PutAsJsonAsync("/api/admin/plans/w3-m30", new { monthlyPriceUsd = before + 1 });
        var price = (await Audit(owner, "action=plan.updated&search=w3-m30")).First().GetProperty("changes").GetProperty("monthlyPriceUsd");
        Assert.Equal(before, price[0].GetDecimal());
        Assert.Equal(before + 1, price[1].GetDecimal());

        // Passwords, tokens and codes never appear in the log.
        var everything = await (await owner.GetAsync("/api/admin/audit-logs?pageSize=100")).Content.ReadAsStringAsync();
        Assert.DoesNotContain(Password, everything);
    }

    [Fact]
    public async Task A_completed_payment_is_logged()
    {
        var client = factory.CreateClient();
        var order = await Json(await client.PostAsJsonAsync("/api/orders", new
        {
            items = new[] { new { course = "hifz", plan = "w2-m30" } }, studentName = "Maryam", ageGroup = "adult",
            email = "maryam@example.com", whatsapp = "+20 10 1234 5678", timeZone = "Africa/Cairo", language = "en",
        }));
        var reference = order.GetProperty("reference").GetString()!;
        var token = order.GetProperty("paymentToken").GetString();
        var opened = await Json(await client.PostAsJsonAsync($"/api/orders/{reference}/paypal/create", new { token }));
        var captured = await client.PostAsJsonAsync($"/api/orders/{reference}/paypal/capture", new { token, paypalOrderId = opened.GetProperty("paypalOrderId").GetString() });
        Assert.Equal(HttpStatusCode.OK, captured.StatusCode);

        var entry = (await Audit(factory.AdminClient(), "entityType=order&search=" + reference)).Single();
        Assert.Equal("order.payment_completed", entry.GetProperty("action").GetString());
        Assert.Equal("system", entry.GetProperty("actorEmail").GetString());
    }

    [Fact]
    public async Task The_activity_log_cannot_be_edited_or_deleted_by_anyone()
    {
        var owner = factory.AdminClient();
        var first = (await Audit(owner, "")).Last().GetProperty("id").GetInt64();
        foreach (var method in new[] { HttpMethod.Post, HttpMethod.Put, HttpMethod.Patch, HttpMethod.Delete })
        foreach (var path in new[] { "/api/admin/audit-logs", $"/api/admin/audit-logs/{first}" })
        {
            var status = (await owner.SendAsync(new HttpRequestMessage(method, path) { Content = JsonContent.Create(new { action = "x" }) })).StatusCode;
            Assert.True(status is HttpStatusCode.NotFound or HttpStatusCode.MethodNotAllowed, $"{method} {path} gave {(int)status}");
        }

        // Even code with direct database access is stopped: the database itself refuses changes to these rows.
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AcademyDbContext>();
        await Assert.ThrowsAnyAsync<Exception>(() => db.Database.ExecuteSqlRawAsync("UPDATE \"AuditLogs\" SET \"Action\" = 'tampered'"));
        await Assert.ThrowsAnyAsync<Exception>(() => db.Database.ExecuteSqlRawAsync("DELETE FROM \"AuditLogs\""));
        await Assert.ThrowsAnyAsync<Exception>(() => db.Database.ExecuteSqlRawAsync("TRUNCATE \"AuditLogs\""));
        Assert.False(await db.AuditLogs.AnyAsync(a => a.Action == "tampered"));
        Assert.True(await db.AuditLogs.AnyAsync(a => a.Id == first));
    }

    [Fact]
    public async Task Lists_search_sort_and_page_on_the_server()
    {
        var owner = factory.AdminClient();
        var tag = "Zed" + Guid.NewGuid().ToString("N")[..8];
        foreach (var name in new[] { "B", "A", "C" })
            await factory.CreateClient().PostAsJsonAsync("/api/contact-messages", new { name = $"{tag} {name}", message = "50%_off? no" });

        var sorted = await Json(await owner.GetAsync($"/api/admin/contact-messages?search={tag}&sort=name&dir=asc&pageSize=2"));
        Assert.Equal(3, sorted.GetProperty("total").GetInt32());
        Assert.Equal(new[] { $"{tag} A", $"{tag} B" }, sorted.GetProperty("items").EnumerateArray().Select(m => m.GetProperty("name").GetString()).ToArray());
        var second = await Json(await owner.GetAsync($"/api/admin/contact-messages?search={tag}&sort=name&dir=asc&pageSize=2&page=2"));
        Assert.Equal($"{tag} C", second.GetProperty("items").EnumerateArray().Single().GetProperty("name").GetString());

        // "%" and "_" are searched for as typed, not as wildcards.
        Assert.Equal(0, (await Json(await owner.GetAsync($"/api/admin/contact-messages?search={tag}%25C"))).GetProperty("total").GetInt32());
        Assert.Equal(0, (await Json(await owner.GetAsync($"/api/admin/contact-messages?search={tag}_A"))).GetProperty("total").GetInt32());
    }
}

public sealed class LimitedLoginsTests(LimitedLoginsFactory factory) : IClassFixture<LimitedLoginsFactory>
{
    [Fact]
    public async Task Sign_in_attempts_from_one_address_are_rate_limited()
    {
        var client = factory.CreateClient();
        for (var i = 0; i < 3; i++)
            Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsJsonAsync("/api/admin/auth/login", new { email = "nobody@taliah.test", password = "wrong wrong 11" })).StatusCode);
        Assert.Equal(HttpStatusCode.TooManyRequests, (await client.PostAsJsonAsync("/api/admin/auth/login", new { email = "nobody@taliah.test", password = "wrong wrong 11" })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api/catalog")).StatusCode);
    }
}
