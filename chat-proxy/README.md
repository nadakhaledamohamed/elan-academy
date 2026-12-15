# chat-proxy — optional AI replies for the Taliah Advisor

The advisor on the website works on its own, answering from the academy's published content.
This small server is only needed if you want open questions answered by an AI model.

Why a server: an AI provider key must never be placed in website code, where any visitor could copy it.

## Deploy (Cloudflare Workers, free plan)

```bash
npm install -g wrangler
wrangler login
wrangler deploy worker.js --name elan-advisor --compatibility-date 2026-01-01
wrangler secret put AI_API_KEY --name elan-advisor
```

Then, in the Worker's settings, add the variables `AI_API_URL`, `AI_MODEL` and `ALLOWED_ORIGIN`
(see the comment at the top of `worker.js`).

## Connect the website

Set `NEXT_PUBLIC_CHAT_API_URL` to the Worker's address and rebuild the site.
If the endpoint is unreachable, the advisor falls back to its built-in answers.

## Before going live

- This endpoint has not been run against a live key yet. Test it first.
- Add rate limiting in Cloudflare (Security → WAF → Rate limiting) so the key cannot be run up by abuse.
- Keep the `FACTS` block in `worker.js` in step with the website when prices or policies change.
- AI usage is billed by your provider; set a spending limit there.
