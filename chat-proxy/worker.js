/**
 * Taliah Advisor — AI reply endpoint (optional).
 *
 * The website's advisor works without this. Deploy it only if you want free-text questions
 * answered by an AI model. It keeps the provider key on the server, which a static website cannot do.
 *
 * Runs on Cloudflare Workers. Settings (wrangler secrets / variables):
 *   AI_API_KEY      secret   your provider key
 *   AI_API_URL      variable chat-completions endpoint, e.g. https://api.openai.com/v1/chat/completions
 *   AI_MODEL        variable model name from your provider's current list
 *   ALLOWED_ORIGIN  variable your site's address, e.g. https://elan-academy.pages.dev
 *
 * Request:  POST { locale: "en" | "ar", messages: [{ role: "user" | "assistant", content: string }] }
 * Response: { reply: string }
 *
 * NOTE: written against the widely used "chat completions" request shape and not yet run against
 * a live key. Test it with your provider before pointing the website at it.
 */

// Keep this in step with the website's content (messages/*.json and src/content/site.ts).
const FACTS = `
Taliah Academy is a private online academy. Lessons are live and one-to-one, for children and adults, taught by a team of qualified tutors with expertise in Quranic studies, Arabic and Tajweed. The team includes Al-Azhar graduates and Ijazah holders. The academy assigns a tutor to each student.
Courses: Foundation (for beginners learning to read the Quran from scratch: the Arabic alphabet, correct pronunciation, Harakaat, joining letters, essential reading skills); Quran Recitation & Tajweed (all levels, for those who can read Arabic: Makharij Al-Huruf, Sifat Al-Huruf, the essential rules of Tajweed and their practical application, working towards beautifying recitation in accordance with the Sunnah of Prophet Muhammad ﷺ); Quran Memorisation (a personalized memorization plan with structured revision and regular practice; a clear 30-level plan, a certificate after every juz', and an ijazah with a connected sanad at the end); Arabic Language (reading, writing, listening, speaking); Islamic Studies (belief, worship, seerah, hadith, tafsir, manners).
Learning path: reading comes before recitation, and recitation before memorisation.
Plans: monthly, 1 to 5 lessons a week, lessons of 30, 45 or 60 minutes. Provisional prices run from $17 to $170 a month; exact prices are on the Plans & Fees page.
Free trial: the first lesson is free, before any payment. The student's tutor assesses their level in it.
Booking: five steps on the Book page — course, student, schedule, contact, review.
Payment: PayPal, in US dollars.
Scheduling: fixed weekly times chosen from the assigned tutor's availability, shown in the visitor's time zone.
NOT YET PUBLISHED (say so, and suggest asking on WhatsApp): individual tutors' names and profiles (do not say how many tutors there are, or whether they are men or women), the lesson platform, trial length, rescheduling, cancellation and refund terms, materials.
Contact: WhatsApp +20 10 9298 9541, email Enaselsayedmokhtar@gmail.com.
`;

const system = (locale) => `You are the Taliah Academy advisor: a knowledgeable, warm and concise guide for an online Islamic academy.
Reply in ${locale === 'ar' ? 'Arabic' : 'English'}, in at most four short sentences.
Use ONLY the academy facts below. If something is not covered, say it has not been published yet and suggest WhatsApp. Never invent prices, policies, credentials, statistics or testimonials.
Do not give religious rulings; for such questions, say a tutor can discuss them in lessons.
When it helps, recommend one course and suggest booking the free trial.
ACADEMY FACTS:
${FACTS}`;

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') ?? '';
    const allowed = origin === env.ALLOWED_ORIGIN;
    const cors = { 'Access-Control-Allow-Origin': allowed ? origin : env.ALLOWED_ORIGIN, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', Vary: 'Origin' };
    const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...cors } });

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
    if (!allowed) return json({ error: 'forbidden' }, 403);

    let body;
    try {
      body = await request.json();
    } catch {
      return json({ error: 'bad_request' }, 400);
    }
    const locale = body?.locale === 'ar' ? 'ar' : 'en';
    // Accept only short, well-formed turns; nothing the visitor sends can replace the system instructions.
    const messages = (Array.isArray(body?.messages) ? body.messages : [])
      .filter((m) => (m?.role === 'user' || m?.role === 'assistant') && typeof m.content === 'string')
      .slice(-12)
      .map((m) => ({ role: m.role, content: m.content.slice(0, 600) }));
    if (!messages.length || messages[messages.length - 1].role !== 'user') return json({ error: 'bad_request' }, 400);

    const upstream = await fetch(env.AI_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.AI_API_KEY}` },
      body: JSON.stringify({ model: env.AI_MODEL, max_tokens: 300, temperature: 0.3, messages: [{ role: 'system', content: system(locale) }, ...messages] }),
    });
    if (!upstream.ok) return json({ error: 'upstream_error' }, 502);
    const data = await upstream.json();
    const reply = data?.choices?.[0]?.message?.content;
    return typeof reply === 'string' && reply.trim() ? json({ reply: reply.trim() }) : json({ error: 'empty_reply' }, 502);
  },
};
