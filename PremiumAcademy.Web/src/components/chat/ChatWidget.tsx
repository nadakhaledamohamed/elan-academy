'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, ArrowUp, BookOpen, CalendarCheck, Compass, MessageCircle, Tag, Trash2, X, Headphones } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { contact, plans, type CourseSlug } from '@/content/site';
import { detect, recommend, type Goal, type Intent, type Level, type Who } from '@/lib/advisor';
import { ease } from '@/components/motion';
import { cn } from '@/lib/cn';

type Action = { label: string; href?: string; ext?: string; run?: 'advisor' | 'lead' | 'courses' };
type Msg = { id: string; from: 'bot' | 'user'; text: string; courses?: CourseSlug[]; actions?: Action[]; options?: Array<{ label: string; value: string }> };
type Flow = null | { kind: 'advisor'; step: 1 | 2 | 3; who?: Who; level?: Level } | { kind: 'lead'; step: 1 | 2 | 3; name?: string; email?: string };

const STORE = 'elan-advisor-v1';
const API = process.env.NEXT_PUBLIC_CHAT_API_URL;
const uid = () => Math.random().toString(36).slice(2, 10);
const emailOk = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());
const money = (n: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(n);

/** The mark on the launcher: an eight-point star, like the site's other geometry. */
function Star({ className }: { className?: string }) {
  return (
    <svg viewBox="-12 -12 24 24" fill="none" aria-hidden="true" className={className}>
      <path d="M0-10 2.9-2.9 10 0 2.9 2.9 0 10-2.9 2.9-10 0-2.9-2.9z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
      <circle r="2" fill="currentColor" />
    </svg>
  );
}

/**
 * The academy advisor. Present on every page as a floating button.
 * - Answers from the academy's own published content (built-in engine, no server needed).
 * - If NEXT_PUBLIC_CHAT_API_URL is set, free-text questions go to that endpoint for an AI reply,
 *   and the built-in engine is the fallback. The API key lives on that server, never in this code.
 * - Course advisor (three questions → a learning path) and a short lead-in that prepares the booking form.
 * - The conversation is saved in this browser only, for returning visitors.
 */
export function ChatWidget() {
  const t = useTranslations();
  const c = useTranslations('chat');
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [flow, setFlow] = useState<Flow>(null);
  const [typing, setTyping] = useState(false);
  const [text, setText] = useState('');
  const [nudge, setNudge] = useState(false);
  const [lead, setLead] = useState<{ name?: string; email?: string; goal?: string; course?: CourseSlug }>({});
  const loaded = useRef(false);
  const list = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  const quick: Array<{ key: 'courses' | 'trial' | 'pricing' | 'contact' | 'path'; icon: typeof BookOpen }> = [
    { key: 'courses', icon: BookOpen },
    { key: 'trial', icon: CalendarCheck },
    { key: 'pricing', icon: Tag },
    { key: 'contact', icon: Headphones },
    { key: 'path', icon: Compass },
  ];

  /* ---------- persistence: this browser only ---------- */
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE) ?? 'null') as { msgs: Msg[]; lead: typeof lead; locale: string } | null;
      if (saved?.msgs?.length && saved.locale === locale) {
        setMsgs([...saved.msgs.map((m) => ({ ...m, options: undefined })), { id: uid(), from: 'bot', text: c('welcomeBack') }]);
        setLead(saved.lead ?? {});
      } else {
        setMsgs([{ id: uid(), from: 'bot', text: c('welcome') }]);
      }
    } catch {
      setMsgs([{ id: uid(), from: 'bot', text: c('welcome') }]);
    }
    loaded.current = true;
    const timer = setTimeout(() => setNudge(true), 6000);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locale]);
  useEffect(() => {
    if (!loaded.current) return;
    try {
      localStorage.setItem(STORE, JSON.stringify({ msgs: msgs.slice(-40), lead, locale }));
    } catch {}
  }, [msgs, lead, locale]);

  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight, behavior: 'smooth' });
  }, [msgs, typing, open]);
  useEffect(() => {
    if (!open) return;
    setNudge(false);
    const id = setTimeout(() => input.current?.focus(), 350);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(id);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  /* ---------- building replies ---------- */
  const say = useCallback((m: Omit<Msg, 'id' | 'from'>, delay = 520) => {
    setTyping(true);
    setTimeout(() => {
      setTyping(false);
      setMsgs((p) => [...p, { id: uid(), from: 'bot', ...m }]);
    }, delay);
  }, []);
  const bookHref = (extra: typeof lead = lead) => {
    const q = new URLSearchParams();
    if (extra.name) q.set('name', extra.name);
    if (extra.email) q.set('email', extra.email);
    if (extra.goal) q.set('goal', extra.goal);
    if (extra.course) q.set('course', extra.course);
    const s = q.toString();
    return s ? `/book?${s}` : '/book';
  };
  const wa = `https://wa.me/${contact.whatsapp}`;
  const prices = plans.flatMap((p) => Object.values(p.price));

  const answer = (intent: Intent, found: CourseSlug[]): Omit<Msg, 'id' | 'from'> => {
    const A = (k: string, v?: Record<string, string>) => c(`a.${k}`, v);
    const course = found[0];
    switch (intent) {
      case 'courses':
        return course
          ? { text: found.map((s) => A('courseIntro', { name: t(`courses.items.${s}.name`), desc: `${t(`courses.items.${s}.desc`)} ${t(`coursesPage.detail.${s}.for`)}` })).join('\n\n'), courses: found, actions: [{ label: c('act.advisor'), run: 'advisor' }, { label: c('quick.trial'), run: 'lead' }] }
          : { text: A('courses'), courses: ['foundation', 'tajweed', 'hifz', 'arabic', 'islamic-studies'], actions: [{ label: c('act.advisor'), run: 'advisor' }] };
      case 'pricing':
        return { text: A('pricing', { min: money(Math.min(...prices)), max: money(Math.max(...prices)) }), actions: [{ label: c('act.fees'), href: '/fees' }, { label: c('quick.trial'), run: 'lead' }] };
      case 'schedule':
        return { text: A('schedule'), actions: [{ label: c('act.fees'), href: '/fees' }, { label: c('quick.trial'), run: 'lead' }] };
      case 'enroll':
        return { text: A('enroll'), actions: [{ label: c('act.prefill'), run: 'lead' }, { label: c('act.book'), href: bookHref() }] };
      case 'trial':
        return { text: A('trial'), actions: [{ label: c('act.prefill'), run: 'lead' }, { label: c('act.book'), href: bookHref() }] };
      case 'method':
        return { text: A('method'), actions: [{ label: c('act.about'), href: '/about' }] };
      case 'tutor':
        return { text: A('tutor'), actions: [{ label: c('act.tutor'), href: '/tutor' }] };
      case 'contact':
        return { text: A('contact'), actions: [{ label: c('act.whatsapp'), ext: wa }, { label: c('act.email'), ext: `mailto:${contact.email}` }] };
      case 'payment':
        return { text: A('payment'), actions: [{ label: c('act.fees'), href: '/fees' }] };
      case 'policy':
        return { text: A('policy'), actions: [{ label: c('act.whatsapp'), ext: wa }, { label: c('act.faq'), href: '/faq' }] };
      case 'device':
        return { text: A('device'), actions: [{ label: c('act.faq'), href: '/faq' }] };
      case 'age':
        return { text: A('age'), courses: found.length ? found : undefined, actions: [{ label: c('act.advisor'), run: 'advisor' }] };
      case 'greeting':
        return { text: A('greeting') };
      case 'thanks':
        return { text: A('thanks') };
      default:
        return { text: A('fallback'), actions: [{ label: c('act.advisor'), run: 'advisor' }, { label: c('act.whatsapp'), ext: wa }, { label: c('act.faq'), href: '/faq' }] };
    }
  };

  /* ---------- guided flows ---------- */
  const startAdvisor = () => {
    setFlow({ kind: 'advisor', step: 1 });
    say({ text: `${c('advisor.start')}\n\n${c('advisor.q1')}`, options: (['child', 'adult'] as const).map((v) => ({ value: v, label: c(`advisor.${v}`) })) });
  };
  const startLead = () => {
    setFlow({ kind: 'lead', step: 1 });
    say({ text: c('lead.askName'), actions: [{ label: c('lead.skip'), href: bookHref() }] });
  };
  const run = (a: NonNullable<Action['run']>) => (a === 'advisor' ? startAdvisor() : a === 'lead' ? startLead() : say(answer('courses', [])));

  const advance = (value: string, label: string) => {
    setMsgs((p) => [...p.map((m) => ({ ...m, options: undefined })), { id: uid(), from: 'user', text: label }]);
    if (flow?.kind !== 'advisor') return;
    if (flow.step === 1) {
      setFlow({ ...flow, step: 2, who: value as Who });
      say({ text: c('advisor.q2'), options: (['beginner', 'some', 'confident'] as const).map((v) => ({ value: v, label: c(`advisor.${v}`) })) });
    } else if (flow.step === 2) {
      setFlow({ ...flow, step: 3, level: value as Level });
      say({ text: c('advisor.q3'), options: (['read', 'recite', 'memorise', 'arabic', 'understand'] as const).map((v) => ({ value: v, label: c(`advisor.${v}`) })) });
    } else {
      const path = recommend(flow.level ?? 'beginner', value as Goal);
      const names = path.map((s) => t(`courses.items.${s}.name`));
      const line = path.length > 1 ? c('advisor.two', { first: names[0], second: names[1] }) : c('advisor.one', { first: names[0] });
      setLead((l) => ({ ...l, course: path[0], goal: l.goal ?? label }));
      setFlow(null);
      say({ text: [line, flow.who === 'child' ? c('advisor.childNote') : '', c('advisor.confirm')].filter(Boolean).join('\n\n'), courses: path, actions: [{ label: c('act.prefill'), run: 'lead' }, { label: c('act.fees'), href: '/fees' }] }, 800);
    }
  };

  /* ---------- sending ---------- */
  const askApi = async (history: Msg[]): Promise<string | null> => {
    if (!API) return null;
    try {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 15000);
      const res = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: ctl.signal, body: JSON.stringify({ locale, messages: history.slice(-12).map((m) => ({ role: m.from === 'bot' ? 'assistant' : 'user', content: m.text })) }) });
      clearTimeout(timer);
      if (!res.ok) return null;
      const data = (await res.json()) as { reply?: unknown };
      return typeof data.reply === 'string' && data.reply.trim() ? data.reply.trim() : null;
    } catch {
      return null;
    }
  };

  const send = async (raw: string) => {
    const value = raw.trim();
    if (!value || typing) return;
    setText('');
    const mine: Msg = { id: uid(), from: 'user', text: value };
    const history = [...msgs.map((m) => ({ ...m, options: undefined })), mine];
    setMsgs(history);

    if (flow?.kind === 'lead') {
      if (flow.step === 1) {
        setFlow({ ...flow, step: 2, name: value });
        setLead((l) => ({ ...l, name: value }));
        return say({ text: c('lead.askEmail', { name: value }) });
      }
      if (flow.step === 2) {
        if (!emailOk(value)) return say({ text: c('lead.badEmail') });
        setFlow({ ...flow, step: 3, email: value });
        setLead((l) => ({ ...l, email: value }));
        return say({ text: c('lead.askGoal') });
      }
      const next = { ...lead, goal: value, course: lead.course ?? detect(value).courses[0] };
      setLead(next);
      setFlow(null);
      return say({ text: c('lead.done'), actions: [{ label: c('act.book'), href: bookHref(next) }] });
    }

    const { intent, courses } = detect(value);
    if (intent === 'advisor') return startAdvisor();
    if (courses[0]) setLead((l) => ({ ...l, course: l.course ?? courses[0] }));
    const local = answer(intent, courses);

    // Guided topics are always answered from the academy's own text; open questions may go to the AI service.
    if (API && (intent === 'fallback' || intent === 'courses')) {
      setTyping(true);
      const reply = await askApi(history);
      setTyping(false);
      if (reply) return setMsgs((p) => [...p, { id: uid(), from: 'bot', text: reply, courses: courses.length ? courses : undefined, actions: local.actions }]);
      return setMsgs((p) => [...p, { id: uid(), from: 'bot', ...local, text: `${c('a.error')}\n\n${local.text}` }]);
    }
    say(local);
  };

  const onQuick = (key: (typeof quick)[number]['key']) => {
    setMsgs((p) => [...p.map((m) => ({ ...m, options: undefined })), { id: uid(), from: 'user', text: c(`quick.${key}`) }]);
    setFlow(null);
    if (key === 'path') return startAdvisor();
    if (key === 'trial') return say({ ...answer('trial', []), text: `${c('a.trial')}\n\n${c('a.enroll')}` });
    say(answer(key === 'courses' ? 'courses' : key === 'pricing' ? 'pricing' : 'contact', []));
  };
  const clear = () => {
    setFlow(null);
    setLead({});
    setMsgs([{ id: uid(), from: 'bot', text: c('welcome') }]);
  };

  const rtl = locale === 'ar';
  return (
    <>
      {/* Launcher */}
      <div className="fixed bottom-5 end-5 z-[55] flex items-end gap-3">
        <AnimatePresence>
          {nudge && !open && (
            <motion.button type="button" onClick={() => setOpen(true)} initial={{ opacity: 0, x: rtl ? -16 : 16, scale: 0.9 }} animate={{ opacity: 1, x: 0, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} transition={{ duration: 0.5, ease }} className="on-emerald hidden max-w-[230px] rounded-2xl rounded-ee-sm border border-white/10 px-4 py-3 text-start text-[0.86rem] leading-snug shadow-[0_18px_40px_-18px_rgba(0,0,0,0.7)] sm:block" style={{ background: 'rgb(10 32 21 / 0.94)' }}>
              {c('quick.path')}?
            </motion.button>
          )}
        </AnimatePresence>
        <motion.button
          type="button"
          aria-label={open ? c('close') : c('open')}
          aria-expanded={open}
          aria-controls="advisor-panel"
          onClick={() => setOpen((v) => !v)}
          className="relative flex h-[60px] w-[60px] shrink-0 items-center justify-center rounded-full text-[#1b1403]"
          style={{ background: 'linear-gradient(135deg, var(--gold-hi), var(--gold-mid) 55%, var(--gold-lo))', boxShadow: '0 16px 36px -12px rgb(200 162 84 / 0.75), inset 0 1px 0 rgb(255 255 255 / 0.55)' }}
          initial={{ scale: 0, rotate: -90 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ type: 'spring', stiffness: 260, damping: 18, delay: 1.2 }}
          whileHover={{ scale: 1.08 }}
          whileTap={{ scale: 0.94 }}
        >
          {!open && <span className="pulse-ring pointer-events-none absolute inset-0 rounded-full border-2 border-gold/60" aria-hidden="true" />}
          <AnimatePresence mode="wait" initial={false}>
            <motion.span key={open ? 'x' : 'star'} initial={{ rotate: -90, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} exit={{ rotate: 90, opacity: 0 }} transition={{ duration: 0.25 }}>
              {open ? <X size={24} aria-hidden="true" /> : <Star className="h-7 w-7" />}
            </motion.span>
          </AnimatePresence>
        </motion.button>
      </div>

      {/* Panel */}
      <AnimatePresence>
        {open && (
          <motion.div
            id="advisor-panel"
            role="dialog"
            aria-label={c('title')}
            data-lenis-prevent
            className="on-emerald fixed inset-x-3 bottom-[92px] z-[55] flex max-h-[min(640px,calc(100svh-120px))] flex-col overflow-hidden rounded-[26px] border border-white/10 shadow-[0_40px_90px_-30px_rgba(0,0,0,0.85)] sm:inset-x-auto sm:end-5 sm:w-[400px]"
            style={{ background: 'linear-gradient(180deg, rgb(13 44 29 / 0.97), rgb(6 18 12 / 0.98))', WebkitBackdropFilter: 'blur(20px)', backdropFilter: 'blur(20px)', transformOrigin: rtl ? 'bottom left' : 'bottom right' }}
            initial={{ opacity: 0, y: 28, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.94 }}
            transition={{ duration: 0.4, ease }}
          >
            <header className="relative flex items-center gap-3 border-b border-white/10 px-5 py-4">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl text-[#1b1403]" style={{ background: 'linear-gradient(135deg, var(--gold-hi), var(--gold-lo))' }}><Star className="spin-slow h-6 w-6" /></span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold leading-tight">{c('title')}</p>
                <p className="flex items-center gap-1.5 text-[0.78rem] text-muted"><span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden="true" />{c('subtitle')}</p>
              </div>
              <button type="button" onClick={clear} aria-label={c('clear')} title={c('clear')} className="flex h-10 w-10 items-center justify-center rounded-full text-muted hover:bg-white/10 hover:text-ink"><Trash2 size={17} aria-hidden="true" /></button>
              <button type="button" onClick={() => setOpen(false)} aria-label={c('close')} className="flex h-10 w-10 items-center justify-center rounded-full text-muted hover:bg-white/10 hover:text-ink"><X size={19} aria-hidden="true" /></button>
            </header>

            <div ref={list} className="no-scrollbar flex-1 space-y-3 overflow-y-auto px-4 py-4" aria-live="polite">
              {msgs.map((m) => (
                <motion.div key={m.id} initial={{ opacity: 0, y: 12, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.35, ease }} className={cn('flex flex-col gap-2', m.from === 'user' ? 'items-end' : 'items-start')}>
                  <p className={cn('max-w-[86%] whitespace-pre-line rounded-2xl px-4 py-3 text-[0.93rem] leading-relaxed', m.from === 'user' ? 'rounded-ee-md text-[#1b1403]' : 'rounded-es-md border border-white/10 bg-white/[0.06]')} style={m.from === 'user' ? { background: 'linear-gradient(135deg, var(--gold-hi), var(--gold-mid))' } : undefined}>
                    {m.text}
                  </p>
                  {m.courses && (
                    <div className="flex w-full flex-col gap-2">
                      {m.courses.map((s, i) => (
                        <motion.div key={s} initial={{ opacity: 0, x: rtl ? 16 : -16 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.08 * i, duration: 0.35, ease }}>
                          <Link href={`/courses/${s}`} onClick={() => setOpen(false)} className="group flex items-center gap-3 rounded-2xl border border-gold/25 bg-gold/[0.07] px-4 py-3 transition-colors hover:border-gold/70">
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gold/20 text-gold"><BookOpen size={17} aria-hidden="true" /></span>
                            <span className="min-w-0 flex-1"><span className="block truncate text-[0.92rem] font-semibold">{t(`courses.items.${s}.name`)}</span><span className="block text-[0.76rem] text-muted">{t(`courses.items.${s}.level`)}</span></span>
                            <ArrowRight size={16} aria-hidden="true" className="text-gold transition-transform group-hover:translate-x-1 rtl:-scale-x-100 rtl:group-hover:-translate-x-1" />
                          </Link>
                        </motion.div>
                      ))}
                    </div>
                  )}
                  {m.options && (
                    <div className="flex flex-wrap gap-2">
                      {m.options.map((o) => (
                        <button key={o.value} type="button" onClick={() => advance(o.value, o.label)} className="min-h-[42px] rounded-full border border-gold/50 px-4 text-[0.88rem] font-semibold text-gold transition-colors hover:bg-gold hover:text-[#1b1403]">{o.label}</button>
                      ))}
                    </div>
                  )}
                  {m.actions && (
                    <div className="flex flex-wrap gap-2">
                      {m.actions.map((a) =>
                        a.href ? (
                          <Link key={a.label} href={a.href} onClick={() => setOpen(false)} className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-white/10 px-4 text-[0.85rem] font-semibold hover:bg-white/20">{a.label}<ArrowRight size={14} aria-hidden="true" className="rtl:-scale-x-100" /></Link>
                        ) : a.ext ? (
                          <a key={a.label} href={a.ext} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-white/10 px-4 text-[0.85rem] font-semibold hover:bg-white/20"><MessageCircle size={14} aria-hidden="true" />{a.label}</a>
                        ) : (
                          <button key={a.label} type="button" onClick={() => a.run && run(a.run)} className="inline-flex min-h-[40px] items-center rounded-full border border-white/20 px-4 text-[0.85rem] font-semibold hover:border-gold hover:text-gold">{a.label}</button>
                        ),
                      )}
                    </div>
                  )}
                </motion.div>
              ))}
              {typing && (
                <div className="flex items-center gap-1.5 rounded-2xl rounded-es-md border border-white/10 bg-white/[0.06] px-4 py-3.5" style={{ width: 'fit-content' }} role="status" aria-label={c('typing')}>
                  {[0, 1, 2].map((i) => (
                    <motion.span key={i} className="h-2 w-2 rounded-full bg-gold" animate={{ y: [0, -5, 0], opacity: [0.4, 1, 0.4] }} transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.15 }} />
                  ))}
                </div>
              )}
            </div>

            {/* Quick actions */}
            <div className="no-scrollbar flex gap-2 overflow-x-auto border-t border-white/10 px-4 py-3">
              {quick.map(({ key, icon: Icon }) => (
                <button key={key} type="button" onClick={() => onQuick(key)} disabled={typing} className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-full border border-white/15 px-3.5 text-[0.8rem] font-medium transition-colors hover:border-gold hover:text-gold disabled:opacity-50">
                  <Icon size={14} aria-hidden="true" />
                  {c(`quick.${key}`)}
                </button>
              ))}
            </div>

            <form onSubmit={(e) => { e.preventDefault(); void send(text); }} className="flex items-center gap-2 border-t border-white/10 px-4 py-3">
              <label htmlFor="advisor-input" className="sr-only">{c('placeholder')}</label>
              <input id="advisor-input" ref={input} value={text} onChange={(e) => setText(e.target.value)} placeholder={c('placeholder')} autoComplete="off" maxLength={500} className="h-12 min-w-0 flex-1 rounded-full border border-white/15 bg-white/[0.06] px-5 text-[0.95rem] outline-none placeholder:text-muted focus:border-gold" />
              <button type="submit" disabled={!text.trim() || typing} aria-label={c('send')} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-[#1b1403] transition-transform hover:scale-105 disabled:opacity-40" style={{ background: 'linear-gradient(135deg, var(--gold-hi), var(--gold-lo))' }}>
                <ArrowUp size={20} aria-hidden="true" />
              </button>
            </form>
            <p className="px-5 pb-3 text-[0.7rem] leading-snug text-muted">{c('note')}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
