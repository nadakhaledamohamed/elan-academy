# PremiumAcademy.Web — Taliah Academy frontend

Next.js (App Router, static export) · TypeScript · Tailwind CSS · Framer Motion · GSAP ScrollTrigger · Lenis · next-intl · next-themes.

## Run

```bash
npm install
npm run dev        # http://localhost:3000  (redirects to /en/ or /ar/)
npm run build      # writes the static site to ./out
npm run start      # serves ./out locally
```

Requires Node 20 or newer. TypeScript is pinned to 5.x because Next.js 15 does not load its config with TypeScript 7.

## Where things live

| Path | Purpose |
| --- | --- |
| `messages/en.json`, `messages/ar.json` | Every visible string, one file per language |
| `src/content/site.ts` | Contact details, courses, plans and prices as displayed. The API keeps the authoritative copy |
| `src/app/globals.css` | Design tokens for both themes, fonts, base type styles |
| `src/lib/geometry.ts` | Generates all rosette, star and scale artwork as SVG paths |
| `src/components/geometry` | `Rosette`, `Halo` and `CourseEmblem` (one cover artwork per course) |
| `src/components/scroll.tsx` | Lenis smooth scrolling, scroll progress bar, GSAP ScrollTrigger scrub and parallax, word-by-word text reveal |
| `src/components/motion.tsx` | Shared Framer Motion pieces: reveal, stagger, counter, tilt, magnetic |
| `src/components/chat/ChatWidget.tsx` | The Taliah Advisor: floating chat on every page, quick actions, course advisor, booking hand-off, saved history |
| `src/lib/advisor.ts` | The advisor's built-in engine: English and Arabic topic matching and the learning-path rule |
| `src/components/home` | Homepage sections; `CourseCards.tsx` is the parchment course section |
| `src/components/layout` | Header, full-screen menu, language and theme switches, footer |
| `src/i18n` | Locale routing, request config and locale-aware `Link` |

## Status

Built: design system, both themes, English and Arabic (RTL), and every public page:

| Route | Page |
| --- | --- |
| `/` | Home: hero, statistics, course carousel, guidance prompt, why Taliah, learning method, journey, tutor, plans, testimonials, FAQ, calls to action |
| `/courses`, `/courses/[slug]` | Course list and five course pages (who it is for, what is taught, outcomes, format) |
| `/about` | Who we are, what we teach, method, vision, mission and commitments |
| `/tutor` | The teaching team (individual tutor profiles not yet provided) |
| `/fees` | Plan builder and what every plan includes |
| `/faq` | Grouped questions with section navigation |
| `/book` | Five-step free-trial request |
| `/checkout` | Enrolment checkout: details, then payment |
| `/contact` | Direct contact and a message form |
| `/privacy`, `/terms` | Holding pages that list what the final text will cover |

## Brand

The logo files are in `src/assets/brand`, cut from the official Taliah Academy artwork with transparent backgrounds. Each comes in two colourings: `light` (the original forest green and gold, for ivory surfaces) and `dark` (ivory and gold, for deep-green surfaces). `src/components/layout/Logo.tsx` puts both in the page and CSS shows the right one for the theme and for always-dark panels such as the header and footer. Browser icons are `src/app/favicon.ico`, `icon.png` and `apple-icon.png`. The palette in `src/app/globals.css` is taken from the logo.

Left unchanged on purpose, because renaming them would break saved data or existing references: the browser storage keys (`elan-cart-v1`, `elan-theme`, …), the `ElanAcademy.sln` file name and the repository name.

## Cart and checkout

A visitor adds a course with a plan (lessons a week × lesson length) to the cart, from a course page, a course card or a plan card. The cart is kept in the visitor's browser. `/checkout` collects the student's details and then:

- with the API running and PayPal keys set on it, saves the order and shows PayPal's buttons. "Payment received" appears only after the server has confirmed it with PayPal;
- with the API running but no PayPal keys, saves the order and says online payment is not connected and nothing was charged;
- with no API address, or the server unreachable, writes the order into WhatsApp or email and says so.

Prices shown in the cart come from `src/content/site.ts`. The amount actually charged is the one the server returns from its own catalogue, so keep the two in step.

## Admin panel

`/en/admin` and `/ar/admin` are static pages like the rest of the site (`src/app/[locale]/admin`, `src/components/admin`, `src/lib/admin/client.ts`). They contain no data: after sign-in everything is fetched from the API with a bearer token, and the API alone decides what each account may see or do. Hiding a menu item is a convenience, not a protection.

- Tokens are kept in memory and `sessionStorage` (one tab, gone when it closes); never in `localStorage` or cookies. A failed refresh signs the admin out.
- The panel needs `NEXT_PUBLIC_API_URL`; without it the sign-in page says so.
- Its text lives in `src/components/admin/text.ts`, not in `messages/*.json`, so public pages do not carry it.
- The public header, footer, chat and cart are left out on admin routes (`PublicOnly`).
- `public/_headers` marks admin pages as not indexable and not frameable on Cloudflare Pages.

Built so far: sign-in and first-account setup, overview counts, trial requests, messages, orders (read), plans and prices, admin accounts, activity log, my account (password, two-step sign-in).

## Forms

With `NEXT_PUBLIC_API_URL` set (in `.env.local`), the booking and contact forms save to `PremiumAcademy.API` and show the visitor a reference. The wording says the request was received, not confirmed, and says no confirmation email is sent, because email is not connected yet. If the variable is empty, or the server cannot be reached, the forms write the request into WhatsApp or the visitor's email app instead and say so on screen.

## The advisor and AI

The advisor answers from the academy's published content and needs no server. To have open questions answered by an AI model, deploy `../chat-proxy` and set `NEXT_PUBLIC_CHAT_API_URL`; the provider key stays on that server. Without it, or if it is unreachable, the built-in answers are used.

## Placeholders to replace

- Statistics (students, countries, lessons, satisfaction): set the real values in `metrics` in `src/content/site.ts`. They show as "To be confirmed" while `null`.
- FAQ answers in square brackets (trial length, platform, rescheduling, refunds, materials).
- Privacy and Terms text.
- Course pictures in `src/assets/courses` are cropped from the owner's mock-up image at low resolution. Replace them with final, licensed images of the same proportions (about 900 × 1100 px).
- Testimonial cards are labelled empty slots until real feedback is supplied (`testimonials.*`).
- Individual tutor profiles. The site describes the teaching team from the owner's text (`team.*` in both message files) and names no one.
- Lesson platform and cancellation policy in the FAQ, shown in square brackets.
- Plan prices in `src/content/site.ts` are provisional and flagged on the page.
- Course descriptions, philosophy and method copy are drafts for approval.

## Deploying

`npm run build` produces plain files in `out/`. Upload that folder to any static host (Cloudflare Pages build command `npm run build`, output directory `out`). Set `NEXT_PUBLIC_SITE_URL` to the public address before building.
