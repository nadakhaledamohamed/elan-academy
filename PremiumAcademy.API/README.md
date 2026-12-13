# PremiumAcademy.API

The server for Élan Academy: ASP.NET Core 10, Entity Framework Core and PostgreSQL.

It stores trial-lesson requests and contact messages, and holds the course and price catalogue. It does **not** take payments, send email or send WhatsApp messages yet; those are Stage 4. Every receipt it returns says so (`"notifications": { "email": "not_sent", "whatsapp": "not_sent" }`), and the website words its messages accordingly.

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
| `Admin__ApiKey` | Secret for the tutor-only endpoints, at least 32 characters | empty: those endpoints answer 503 |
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

Tutor only (send the header `X-Admin-Key: <your key>`):

| Method and path | What it does |
| --- | --- |
| `GET /api/admin/trial-bookings?status=&page=&pageSize=` | Lists requests, newest first. Status: `new`, `contacted`, `scheduled`, `completed`, `cancelled` |
| `PATCH /api/admin/trial-bookings/{reference}` | Sets `status` and/or `adminNote` |
| `GET /api/admin/contact-messages?status=&page=&pageSize=` | Lists messages. Status: `new`, `read`, `archived` |
| `PATCH /api/admin/contact-messages/{id}` | Sets `status` |
| `GET /api/admin/plans` | Lists all plans, including withdrawn ones |
| `PUT /api/admin/plans/{code}` | Sets `monthlyPriceUsd` and/or `isActive` for a plan such as `w2-m45` |

Examples (PowerShell):

```powershell
$key = @{ "X-Admin-Key" = "YOUR_KEY" }
Invoke-RestMethod http://localhost:5080/api/admin/trial-bookings -Headers $key | ConvertTo-Json -Depth 5
Invoke-RestMethod http://localhost:5080/api/admin/plans/w2-m45 -Method Put -Headers $key -ContentType "application/json" -Body '{"monthlyPriceUsd": 60}'
```

## Prices

The catalogue is written to an empty database from `Domain/CatalogDefaults.cs`. **Those figures are provisional**: they are the reference site's prices, used until the academy confirms its own. After the first start, change prices with `PUT /api/admin/plans/{code}`; editing the file has no effect on a database that already has plans. The website's displayed prices are in `PremiumAcademy.Web/src/content/site.ts` and must be changed to match.

A request from the browser can name a plan by its code only. The server looks the plan up itself and never reads a price from the request.

## Safeguards in place

- Every field is validated and length-limited on the server; request bodies over 64 KB are refused.
- Per-address rate limits on the forms and on the API as a whole; refused requests get `429` with `Retry-After`.
- A hidden form field catches automated form fillers; such requests are not stored.
- Browser calls are accepted only from the origins in `Cors:AllowedOrigins`.
- Tutor endpoints need the admin key, compared in constant time, and are never cached.
- Names, emails and phone numbers are not written to the logs.
- HTTPS redirection and HSTS outside Development. Responses carry `nosniff`, frame and content-security headers.

Not yet in place, planned with Stage 4: a CAPTCHA (Cloudflare Turnstile) on the forms, and email or WhatsApp notification to the tutor when a request arrives. Until then the tutor sees new requests only by calling the admin endpoints, which is why the website also offers "send on WhatsApp" after saving.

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
