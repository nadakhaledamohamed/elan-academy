# PremiumAcademy.API

The server for Taliah Academy: ASP.NET Core 10, Entity Framework Core and PostgreSQL.

It stores trial-lesson requests, contact messages and enrolment orders, holds the course and price catalogue, and takes payment for orders through PayPal once PayPal keys are set. It does **not** send email or WhatsApp messages yet. Every receipt it returns says so (`"notifications": { "email": "not_sent", "whatsapp": "not_sent" }`), and the website words its messages accordingly.

## Run it

You need the [.NET 10 SDK](https://dotnet.microsoft.com/download) and a PostgreSQL database. The simplest database is a free one at [neon.com](https://neon.com): create a project, then copy its connection string (it starts with `postgresql://`). PostgreSQL installed on your own computer works too.

Give the API the database address once, on your own machine (PowerShell, from the repository folder):

```powershell
dotnet user-secrets set "ConnectionStrings:Default" "postgresql://USER:PASSWORD@HOST/DATABASE?sslmode=require" --project PremiumAcademy.API
```

This is stored outside the repository, so the password is never committed. Then:

**Visual Studio:** open `ElanAcademy.sln`, set `PremiumAcademy.API` as the startup project, press F5.

**Command line:**

```powershell
dotnet run --project PremiumAcademy.API
```

It listens on `http://localhost:5080`. On first start it creates the tables and fills the catalogue. Open `http://localhost:5080/api/catalog` to check.

To have the website use it, create `PremiumAcademy.Web/.env.local` containing `NEXT_PUBLIC_API_URL=http://localhost:5080` and restart `npm.cmd run dev`.

## Settings

Set these as environment variables on the host (a double underscore separates the parts), or with `dotnet user-secrets` on your own machine. Do not put secrets in `appsettings.json`.

| Setting | Purpose | Default |
| --- | --- | --- |
| `ConnectionStrings__Default` | PostgreSQL connection string, either `Host=...;Username=...` or a `postgresql://` address | none; **required** |
| `Cors__AllowedOrigins__0`, `__1`, … | Website addresses allowed to call the API from a browser | `http://localhost:3000` in Development; none elsewhere |
| `Admin__ApiKey` | One-time setup secret, at least 32 characters. Its only use is creating the first Owner account; it opens nothing else and can be removed afterwards | empty: first-account setup answers 503 |
| `Admin__AccessTokenMinutes` | Life of an admin access token | `15` |
| `Admin__RefreshTokenDays` | How long an admin stays signed in without signing in again | `14` |
| `RateLimit__LoginsPerWindow` | Sign-in attempts allowed per address in five minutes | `10` |
| `RateLimit__AdminRequestsPerMinute` | Admin API requests allowed per address each minute | `300` |
| `Proxy__TrustForwardedHeaders` | `true` on hosts that sit in front of the API (Render), so the visitor's address is read from the forwarded header | `false` |
| `PayPal__ClientId` | PayPal app Client ID. Public: it is handed to the browser to load PayPal's buttons | empty: online payment is off |
| `PayPal__ClientSecret` | PayPal app Secret. **Never** commit it or put it in the website | empty |
| `PayPal__Environment` | `sandbox` (test money) or `live` | `sandbox` |
| `RateLimit__FormsPerWindow` / `RateLimit__WindowSeconds` | Form submissions allowed per visitor address | 10 per 600 seconds |
| `RateLimit__RequestsPerMinute` | All requests per visitor address | 240 |
| `Database__MigrateOnStartup` | Update the database and fill an empty catalogue at start | `true` |
| `Proxy__TrustForwardedHeaders` | Read the visitor's address from the host's proxy headers. Turn on **only** behind a host that sets them (Render, Azure) | `false` |

Set the admin key on your own machine:

```powershell
dotnet user-secrets set "Admin:ApiKey" "paste-a-long-random-string-here" --project PremiumAcademy.API
```

## Endpoints

Public:

| Method and path | What it does |
| --- | --- |
| `GET /health` | The API is running |
| `GET /health/ready` | The database is reachable |
| `GET /api/catalog` | Courses and active monthly plans, prices in USD |
| `POST /api/trial-bookings` | Stores a trial-lesson request and returns its reference |
| `POST /api/contact-messages` | Stores a contact message |
| `GET /api/payments/config` | Whether PayPal is connected, and its public Client ID |
| `POST /api/orders` | Turns a cart into an order. The server prices it; returns a reference and a one-time payment token |
| `POST /api/orders/{reference}/paypal/create` | Opens a PayPal order for the stored total |
| `POST /api/orders/{reference}/paypal/capture` | Takes the payment after the payer approves, and marks the order paid if PayPal's answer matches |

### Admin accounts

Staff sign in with their own account. Students and tutors never sign in: they are records the staff manage.

1. Set `Admin__ApiKey` on the server and open `/en/admin/login` on the website. With no account yet, it asks for the setup key and creates the **Owner**.
2. From then on the key is useless (`409`), and may be removed from the server settings.
3. The Owner adds other staff under **Admin accounts**, each with a temporary password they must replace at first sign-in.

Signing in returns an access token (15 minutes) and a refresh token (14 days). Each refresh replaces both; an old refresh token turning up again ends the session. Only hashes of the tokens are stored. Five wrong passwords lock an account for 15 minutes. Two-step sign-in with an authenticator app is optional per account.

| Role | May |
| --- | --- |
| `owner` | Everything, including admin accounts |
| `admin` | Trial requests, messages, orders (read), plans and prices, activity log |
| `finance` | Orders and plans, read only |
| `content_editor` | Nothing yet; its sections come with content management |

Every route below needs `Authorization: Bearer <access token>` and the permission shown; without them the answer is `401` or `403`. Lists accept `search`, `sort`, `dir` (`asc`/`desc`), `page`, `pageSize` (up to 100).

| Method and path | Permission | What it does |
| --- | --- | --- |
| `GET /api/admin/auth/status` | none | Says whether the first account still has to be created |
| `POST /api/admin/auth/bootstrap` | header `X-Admin-Key` | Creates the first Owner, once |
| `POST /api/admin/auth/login` | none | Email, password and, if enabled, `code` or `recoveryCode` |
| `POST /api/admin/auth/refresh` | none | Swaps a refresh token for a new pair |
| `POST /api/admin/auth/logout` | signed in | Ends the session |
| `GET /api/admin/me` | signed in | The signed-in admin, role and permissions |
| `POST /api/admin/me/password` | signed in | Changes the password and ends other sessions |
| `POST /api/admin/me/2fa/setup`, `/enable`, `/disable` | signed in | Two-step sign-in |
| `GET /api/admin/trial-bookings?status=` | `bookings.read` | Lists requests. Status: `new`, `contacted`, `scheduled`, `completed`, `cancelled`. Sort: `created`, `student`, `status` |
| `PATCH /api/admin/trial-bookings/{reference}` | `bookings.write` | Sets `status` and/or `adminNote` |
| `GET /api/admin/contact-messages?status=` | `messages.read` | Lists messages. Status: `new`, `read`, `archived`. Sort: `created`, `name` |
| `PATCH /api/admin/contact-messages/{id}` | `messages.write` | Sets `status` |
| `GET /api/admin/orders?status=` | `orders.read` | Lists orders. Status: `pending_payment`, `payment_review`, `paid`, `cancelled`. Sort: `created`, `total`, `student`, `status` |
| `GET /api/admin/plans` | `catalog.read` | Lists all plans, including withdrawn ones |
| `PUT /api/admin/plans/{code}` | `catalog.write` | Sets `monthlyPriceUsd` and/or `isActive` |
| `GET, POST /api/admin/users`, `PATCH /api/admin/users/{id}` | `users.manage` | Lists, creates and changes admin accounts. An Owner cannot demote or deactivate themselves, and the last active Owner cannot be removed |
| `POST /api/admin/users/{id}/reset-password`, `/unlock` | `users.manage` | Sets a temporary password; clears a lockout |
| `GET /api/admin/roles` | `users.manage` | Roles and their permissions |
| `GET /api/admin/audit-logs?action=&entityType=&from=&to=` | `audit.read` | The activity log |

### Activity log

Every admin change, every sign-in and every payment result is written to `AuditLogs` in the same database save as the change itself: who, when (UTC), action, record, the fields that changed with their values before and after, and the IP address. Passwords, tokens and codes are never written. There is no route that edits or deletes entries, and a database trigger refuses `UPDATE`, `DELETE` and `TRUNCATE` on the table.

## Prices

The catalogue is written to an empty database from `Domain/CatalogDefaults.cs`. **Those figures are provisional**: they are the reference site's prices, used until the academy confirms its own. After the first start, change prices with `PUT /api/admin/plans/{code}`; editing the file has no effect on a database that already has plans. The website's displayed prices are in `PremiumAcademy.Web/src/content/site.ts` and must be changed to match.

A request from the browser can name a plan by its code only. The server looks the plan up itself and never reads a price from the request.

## Payments (PayPal)

**Status: written and tested against a stand-in for PayPal, not yet against PayPal itself.** Run one sandbox payment end to end before going live.

How a payment works:

1. The website sends the cart (course and plan codes only) to `POST /api/orders`. The server looks up each plan's price, stores the order and its total, and returns a reference and a payment token.
2. When the visitor presses PayPal's button, the website calls `.../paypal/create`. The server asks PayPal to open an order for the stored total and returns PayPal's order id.
3. After the visitor approves in PayPal, the website calls `.../paypal/capture`. The server tells PayPal to take the money, then checks the answer: the capture must be for this order, in USD, for exactly the stored total. Only then is the order `paid`.

What follows from that:

- No price, total or "paid" flag from the browser is ever used.
- An order can be paid only by a caller holding its payment token, and only by the PayPal order this server opened for it.
- If PayPal reports the capture as pending (held for review), the order becomes `payment_review`, not `paid`.
- If PayPal's answer does not match the order, nothing is marked paid and the mismatch is logged for a person to check.
- A price change after an order is placed does not change what that order is charged.
- Card numbers never reach this server; they are typed into PayPal's own form.

Set the keys on your own machine (get them from developer.paypal.com, Apps & Credentials, Sandbox):

```powershell
dotnet user-secrets set "PayPal:ClientId" "YOUR_SANDBOX_CLIENT_ID" --project PremiumAcademy.API
dotnet user-secrets set "PayPal:ClientSecret" "YOUR_SANDBOX_SECRET" --project PremiumAcademy.API
```

To go live later, use the Live app's keys and set `PayPal__Environment` to `live` on the host.

Not built: PayPal webhooks. An order in `payment_review` is not updated automatically when PayPal later releases the money; check it in PayPal and follow up by hand. Refunds are made in PayPal, not here.

## Safeguards in place

- Every field is validated and length-limited on the server; request bodies over 64 KB are refused.
- Per-address rate limits on the forms and on the API as a whole; refused requests get `429` with `Retry-After`.
- A hidden form field catches automated form fillers; such requests are not stored.
- Browser calls are accepted only from the origins in `Cors:AllowedOrigins`.
- Admin endpoints need a signed-in admin with the right permission, checked on the server for every request, and are never cached.
- Admin sign-in is rate-limited per address and locks an account after five wrong passwords.
- Names, emails and phone numbers are not written to the logs.
- HTTPS redirection and HSTS outside Development. Responses carry `nosniff`, frame and content-security headers.

Not yet in place, planned with Stage 4: a CAPTCHA (Cloudflare Turnstile) on the forms, and email or WhatsApp notification to the tutor when a request arrives. Until then staff see new requests in the admin panel, which is why the website also offers "send on WhatsApp" after saving.

## Tests

`PremiumAcademy.API.Tests` starts the real API against a real PostgreSQL server, in a database created for the run and dropped afterwards.

```powershell
dotnet test
```

Set the `ELAN_TEST_DB` environment variable to a server where the tests may create and drop databases. Without it they look for PostgreSQL on this machine with user and password `postgres`. A free hosted database usually does not allow creating databases, so on a machine without PostgreSQL rely on the GitHub run. GitHub runs the same tests on every push (`.github/workflows/api.yml`).

## Changing the database

After changing an entity in `Domain/` or the mapping in `Data/AcademyDbContext.cs`:

```powershell
dotnet tool install --global dotnet-ef
dotnet ef migrations add DescribeTheChange --project PremiumAcademy.API --output-dir Data/Migrations
```

The new migration is applied at the next start.

## Hosting on Render

`Dockerfile` (this folder) builds the API into a container, and `render.yaml` (repository root) describes the service. In Render choose **New > Blueprint**, pick the repository, and type in the values it asks for: `ConnectionStrings__Default` (from Neon), `Admin__ApiKey`, `PayPal__ClientId`, `PayPal__ClientSecret`. These are secrets: they are entered in Render only and never committed. Health check: `/health`; `/health/ready` also checks the database. Migrations run at start-up.

Then set `NEXT_PUBLIC_API_URL` to the Render address in the Cloudflare Pages project and redeploy the website.
