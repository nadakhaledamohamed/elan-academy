'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Check, CircleCheck, LoaderCircle, Mail, MessageCircle, Pencil, Send, ShieldCheck, TriangleAlert } from 'lucide-react';
import { contact, courses, type CourseSlug } from '@/content/site';
import { PageHero } from '@/components/page/PageHero';
import { ease } from '@/components/motion';
import { cn } from '@/lib/cn';
import { apiEnabled, postJson, type ApiFailure, type BookingReceipt, type ContactReceipt } from '@/lib/api';

type Form = {
  course: CourseSlug | 'unsure' | '';
  studentName: string;
  age: 'child' | 'adult';
  guardian: string;
  level: 'beginner' | 'some' | 'confident';
  goal: string;
  days: number[];
  time: 'morning' | 'afternoon' | 'evening';
  zone: string;
  email: string;
  whatsapp: string;
  lang: 'en' | 'ar';
  notes: string;
};
type Errors = Partial<Record<keyof Form, string>>;

const emailOk = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());
const phoneOk = (v: string) => /^\+\d[\d\s-]{6,18}$/.test(v.trim());

/** Hidden from people and filled in only by automated form fillers; the API drops any request that carries it. */
function Trap({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute h-0 w-0 overflow-hidden opacity-0">
      <label>
        Website
        <input type="text" name="website" tabIndex={-1} autoComplete="off" value={value} onChange={(e) => onChange(e.target.value)} />
      </label>
    </div>
  );
}

/**
 * Free-trial booking. With an API address configured the request is saved on the server and the
 * visitor is shown its reference; the wording says "received", never "confirmed", and never that
 * an email was sent. Without one (or if saving fails) the last step writes the request into
 * WhatsApp or the visitor's email app instead, and says so.
 */
export function BookingPage() {
  const t = useTranslations();
  const b = useTranslations('book');
  const locale = useLocale() as 'en' | 'ar';
  const steps = b.raw('steps') as string[];
  const dayNames = b.raw('dayNames') as string[];
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState(1);
  const [errors, setErrors] = useState<Errors>({});
  const [opened, setOpened] = useState(false);
  const [plan, setPlan] = useState('');
  const [planCode, setPlanCode] = useState('');
  const [trap, setTrap] = useState('');
  const [sending, setSending] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const [failed, setFailed] = useState<ApiFailure | null>(null);
  const [zones, setZones] = useState<string[]>([]);
  const [f, setF] = useState<Form>({ course: '', studentName: '', age: 'child', guardian: '', level: 'beginner', goal: '', days: [], time: 'evening', zone: '', email: '', whatsapp: '', lang: locale, notes: '' });
  const card = useRef<HTMLDivElement>(null);
  // The receipt replaces a long review list, so bring its top (and the reference) back into view.
  useEffect(() => {
    if (saved) card.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, [saved]);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => {
    setF((p) => ({ ...p, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };

  useEffect(() => {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    setF((p) => ({ ...p, zone }));
    const all = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.('timeZone') ?? [];
    setZones(all.includes(zone) ? all : [zone, ...all]);
    // Details gathered by the advisor arrive as ?name=&email=&goal=&course= and prefill the form.
    const q = new URLSearchParams(window.location.search);
    const course = q.get('course');
    setF((p) => ({
      ...p,
      studentName: q.get('name')?.slice(0, 80) ?? p.studentName,
      email: q.get('email')?.slice(0, 120) ?? p.email,
      goal: q.get('goal')?.slice(0, 300) ?? p.goal,
      course: courses.some((c) => c.slug === course) ? (course as CourseSlug) : p.course,
    }));
    // A plan chosen on the fees table arrives as ?plan=w2-m45 (2 lessons a week, 45 minutes).
    const m = /^w([1-5])-m(30|45|60)$/.exec(new URLSearchParams(window.location.search).get('plan') ?? '');
    if (m) setPlanCode(m[0]);
    if (m) setPlan(`${t('fees.perWeek', { count: Number(m[1]) })} · ${t('fees.minutes', { count: Number(m[2]) })}`);
  }, []);

  const validate = (s: number): Errors => {
    const e: Errors = {};
    if (s === 0 && !f.course) e.course = b('err.course');
    if (s === 1) {
      if (!f.studentName.trim()) e.studentName = b('err.required');
      if (f.age === 'child' && !f.guardian.trim()) e.guardian = b('err.required');
    }
    if (s === 2) {
      if (!f.days.length) e.days = b('err.days');
      if (!f.zone.trim()) e.zone = b('err.required');
    }
    if (s === 3) {
      if (!emailOk(f.email)) e.email = b('err.email');
      if (!phoneOk(f.whatsapp)) e.whatsapp = b('err.phone');
    }
    return e;
  };
  const go = (to: number) => {
    if (to > step) {
      const e = validate(step);
      setErrors(e);
      if (Object.keys(e).length) return;
    }
    setDir(to > step ? 1 : -1);
    setStep(to);
    setOpened(false);
    setFailed(null);
  };

  const submit = async () => {
    if (sending) return;
    setSending(true);
    setFailed(null);
    const res = await postJson<BookingReceipt>('/api/trial-bookings', {
      course: f.course,
      plan: planCode || null,
      studentName: f.studentName,
      ageGroup: f.age,
      guardianName: f.age === 'child' ? f.guardian : null,
      level: f.level,
      goal: f.goal,
      days: f.days,
      time: f.time,
      timeZone: f.zone,
      email: f.email,
      whatsapp: f.whatsapp,
      language: f.lang,
      notes: f.notes,
      website: trap,
    });
    setSending(false);
    if (res.ok) setSaved(res.data.reference);
    else setFailed(res.reason);
  };

  const courseName = f.course === 'unsure' ? b('unsure') : f.course ? t(`courses.items.${f.course}.name`) : '';
  const rows = useMemo(
    () =>
      [
        ['course', courseName, 0],
        ['plan', plan, 0],
        ['student', f.studentName, 1],
        ['age', b(f.age), 1],
        ['guardian', f.age === 'child' ? f.guardian : '', 1],
        ['level', b(`levels.${f.level}`), 1],
        ['goal', f.goal, 1],
        ['days', f.days.map((d) => dayNames[d]).join(locale === 'ar' ? '، ' : ', '), 2],
        ['time', b(`times.${f.time}`), 2],
        ['zone', f.zone, 2],
        ['email', f.email, 3],
        ['whatsapp', f.whatsapp, 3],
        ['lang', f.lang === 'ar' ? 'العربية' : 'English', 3],
        ['notes', f.notes, 3],
      ].filter((r) => String(r[1]).trim()) as Array<[string, string, number]>,
    [f, plan, courseName, b, dayNames, locale],
  );
  const message = `${b('msgTitle')}\n\n` + (saved ? `${b('refLabel')}: ${saved}\n` : '') + rows.map(([k, v]) => `${b(`labels.${k}`)}: ${v}`).join('\n');
  const wa = `https://wa.me/${contact.whatsapp}?text=${encodeURIComponent(message)}`;
  const mail = `mailto:${contact.email}?subject=${encodeURIComponent(b('msgTitle'))}&body=${encodeURIComponent(message)}`;

  const Err = ({ k }: { k: keyof Form }) => (errors[k] ? <p className="field-error" role="alert" id={`err-${k}`}>{errors[k]}</p> : null);
  const aria = (k: keyof Form) => ({ 'aria-invalid': !!errors[k], 'aria-describedby': errors[k] ? `err-${k}` : undefined });

  return (
    <>
      <PageHero eyebrow={b('eyebrow')} title={b('title')} lead={b('lead')} crumbs={[{ href: '/book', label: t('nav.book') }]} />
      <section className="section !pt-12">
        <div className="container-page max-w-3xl">
          {/* Progress */}
          <ol className="mb-8 flex items-center gap-2" aria-label={b('stepOf', { n: step + 1, total: steps.length })}>
            {steps.map((s, i) => (
              <li key={s} className="flex flex-1 flex-col gap-2">
                <button type="button" onClick={() => i < step && !saved && go(i)} disabled={i >= step || !!saved} aria-current={i === step ? 'step' : undefined} className="group flex flex-col gap-2 text-start disabled:cursor-default">
                  <span className="relative h-1.5 w-full overflow-hidden rounded-full bg-gold/15">
                    <motion.span className="absolute inset-0 origin-left rounded-full rtl:origin-right" style={{ background: 'linear-gradient(90deg, var(--gold-lo), var(--gold-hi))' }} initial={false} animate={{ scaleX: i <= step ? 1 : 0 }} transition={{ duration: 0.6, ease }} />
                  </span>
                  <span className={cn('hidden items-center gap-1.5 text-[0.8rem] font-semibold sm:flex', i === step ? 'text-ink' : 'text-muted')}>
                    {i < step ? <Check size={13} className="text-accent" aria-hidden="true" /> : <span className="text-gold">{i + 1}</span>}
                    {s}
                  </span>
                </button>
              </li>
            ))}
          </ol>

          <div ref={card} className="glass scroll-mt-28 overflow-hidden rounded-[30px] p-6 md:p-10">
            <AnimatePresence mode="wait" custom={dir} initial={false}>
              <motion.div key={step} custom={dir} initial={{ opacity: 0, x: dir * (locale === 'ar' ? -40 : 40) }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: dir * (locale === 'ar' ? 40 : -40) }} transition={{ duration: 0.45, ease }}>
                <p className="text-[0.8rem] font-semibold uppercase tracking-[0.14em] text-gold">{b('stepOf', { n: step + 1, total: steps.length })}</p>

                {step === 0 && (
                  <fieldset>
                    <legend className="h-section mt-2 !text-[1.7rem]">{b('courseQ')}</legend>
                    <div className="mt-6 grid gap-3 sm:grid-cols-2">
                      {[...courses.map((c) => c.slug), 'unsure' as const].map((slug) => {
                        const on = f.course === slug;
                        return (
                          <label key={slug} className={cn('relative flex cursor-pointer items-start gap-3 rounded-2xl border p-4 transition-all duration-300 hover:-translate-y-0.5', on ? 'border-gold bg-gold/10' : 'hairline')}>
                            <input type="radio" name="course" value={slug} checked={on} onChange={() => set('course', slug)} className="sr-only" />
                            <span className={cn('mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border', on ? 'border-gold bg-gold text-[#1b1403]' : 'border-muted/50')}>{on && <Check size={12} aria-hidden="true" />}</span>
                            <span>
                              <span className="block font-semibold">{slug === 'unsure' ? b('unsure') : t(`courses.items.${slug}.name`)}</span>
                              <span className="mt-0.5 block text-[0.85rem] text-muted">{slug === 'unsure' ? b('unsureD') : t(`courses.items.${slug}.level`)}</span>
                            </span>
                          </label>
                        );
                      })}
                    </div>
                    <Err k="course" />
                  </fieldset>
                )}

                {step === 1 && (
                  <div>
                    <h2 className="h-section mt-2 !text-[1.7rem]">{b('studentQ')}</h2>
                    <div className="mt-6 flex flex-col gap-5">
                      <div>
                        <label className="field-label" htmlFor="studentName">{b('studentName')}</label>
                        <input id="studentName" className="field" autoComplete="name" value={f.studentName} onChange={(e) => set('studentName', e.target.value)} {...aria('studentName')} />
                        <Err k="studentName" />
                      </div>
                      <fieldset>
                        <legend className="field-label">{b('age')}</legend>
                        <div className="flex flex-wrap gap-2.5">
                          {(['child', 'adult'] as const).map((a) => (
                            <label key={a} className="chip" data-on={f.age === a}><input type="radio" name="age" className="sr-only" checked={f.age === a} onChange={() => set('age', a)} />{b(a)}</label>
                          ))}
                        </div>
                      </fieldset>
                      <AnimatePresence initial={false}>
                        {f.age === 'child' && (
                          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.4, ease }} className="overflow-hidden">
                            <label className="field-label" htmlFor="guardian">{b('guardian')}</label>
                            <input id="guardian" className="field" value={f.guardian} onChange={(e) => set('guardian', e.target.value)} {...aria('guardian')} />
                            <Err k="guardian" />
                          </motion.div>
                        )}
                      </AnimatePresence>
                      <fieldset>
                        <legend className="field-label">{b('level')}</legend>
                        <div className="flex flex-wrap gap-2.5">
                          {(['beginner', 'some', 'confident'] as const).map((l) => (
                            <label key={l} className="chip" data-on={f.level === l}><input type="radio" name="level" className="sr-only" checked={f.level === l} onChange={() => set('level', l)} />{b(`levels.${l}`)}</label>
                          ))}
                        </div>
                      </fieldset>
                      <div>
                        <label className="field-label" htmlFor="goal">{b('goal')}</label>
                        <textarea id="goal" rows={3} className="field resize-none" value={f.goal} onChange={(e) => set('goal', e.target.value)} />
                      </div>
                    </div>
                  </div>
                )}

                {step === 2 && (
                  <div>
                    <h2 className="h-section mt-2 !text-[1.7rem]">{b('scheduleQ')}</h2>
                    <div className="mt-6 flex flex-col gap-6">
                      <fieldset>
                        <legend className="field-label">{b('days')}</legend>
                        <div className="flex flex-wrap gap-2.5">
                          {dayNames.map((d, i) => {
                            const on = f.days.includes(i);
                            return (
                              <label key={d} className="chip !px-4" data-on={on}>
                                <input type="checkbox" className="sr-only" checked={on} onChange={() => set('days', on ? f.days.filter((x) => x !== i) : [...f.days, i].sort())} />
                                {d}
                              </label>
                            );
                          })}
                        </div>
                        <Err k="days" />
                      </fieldset>
                      <fieldset>
                        <legend className="field-label">{b('time')}</legend>
                        <div className="flex flex-wrap gap-2.5">
                          {(['morning', 'afternoon', 'evening'] as const).map((x) => (
                            <label key={x} className="chip" data-on={f.time === x}><input type="radio" name="time" className="sr-only" checked={f.time === x} onChange={() => set('time', x)} />{b(`times.${x}`)}</label>
                          ))}
                        </div>
                      </fieldset>
                      <div>
                        <label className="field-label" htmlFor="zone">{b('zone')}</label>
                        {zones.length > 1 ? (
                          <select id="zone" className="field" dir="ltr" value={f.zone} onChange={(e) => set('zone', e.target.value)}>
                            {zones.map((z) => (<option key={z} value={z}>{z.replace(/_/g, ' ')}</option>))}
                          </select>
                        ) : (
                          <input id="zone" className="field" dir="ltr" value={f.zone} onChange={(e) => set('zone', e.target.value)} {...aria('zone')} />
                        )}
                        <p className="mt-2 text-[0.85rem] text-muted">{b('zoneHint')}</p>
                        <Err k="zone" />
                      </div>
                    </div>
                  </div>
                )}

                {step === 3 && (
                  <div>
                    <h2 className="h-section mt-2 !text-[1.7rem]">{b('contactQ')}</h2>
                    <div className="mt-6 flex flex-col gap-5">
                      <div>
                        <label className="field-label" htmlFor="email">{b('email')}</label>
                        <input id="email" type="email" inputMode="email" autoComplete="email" dir="ltr" className="field" value={f.email} onChange={(e) => set('email', e.target.value)} {...aria('email')} />
                        <Err k="email" />
                      </div>
                      <div>
                        <label className="field-label" htmlFor="whatsapp">{b('whatsapp')}</label>
                        <input id="whatsapp" type="tel" inputMode="tel" autoComplete="tel" dir="ltr" placeholder="+20 10 1234 5678" className="field" value={f.whatsapp} onChange={(e) => set('whatsapp', e.target.value)} {...aria('whatsapp')} />
                        <Err k="whatsapp" />
                      </div>
                      <fieldset>
                        <legend className="field-label">{b('lang')}</legend>
                        <div className="flex flex-wrap gap-2.5">
                          {(['en', 'ar'] as const).map((l) => (
                            <label key={l} className="chip" data-on={f.lang === l}><input type="radio" name="lang" className="sr-only" checked={f.lang === l} onChange={() => set('lang', l)} />{l === 'ar' ? 'العربية' : 'English'}</label>
                          ))}
                        </div>
                      </fieldset>
                      <div>
                        <label className="field-label" htmlFor="notes">{b('notes')}</label>
                        <textarea id="notes" rows={3} className="field resize-none" value={f.notes} onChange={(e) => set('notes', e.target.value)} />
                      </div>
                    </div>
                  </div>
                )}

                {step === 4 && saved && (
                  <div role="status">
                    <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-accent/20 text-accent"><CircleCheck size={28} aria-hidden="true" /></span>
                    <h2 className="h-section mt-5 !text-[1.7rem]">{b('savedT')}</h2>
                    <p className="mt-4 text-[0.88rem] font-semibold uppercase tracking-[0.14em] text-gold">{b('refLabel')}</p>
                    <p className="mt-1 text-[1.6rem] font-bold tracking-[0.06em] rtl:text-right" dir="ltr">{saved}</p>
                    <p className="mt-5 leading-relaxed">{b('savedBody')}</p>
                    <p className="mt-3 text-[0.95rem] leading-relaxed text-muted">{b('savedNote')}</p>
                    <div className="mt-7 flex flex-wrap gap-3">
                      <a href={wa} target="_blank" rel="noopener noreferrer" className="btn btn-ghost"><MessageCircle size={18} aria-hidden="true" />{b('alsoWhatsapp')}</a>
                    </div>
                  </div>
                )}

                {step === 4 && !saved && (
                  <div>
                    <h2 className="h-section mt-2 !text-[1.7rem]">{b('reviewQ')}</h2>
                    <p className="mt-2 text-muted">{apiEnabled ? b('reviewLeadApi') : b('reviewLead')}</p>
                    <dl className="mt-6">
                      {rows.map(([k, v, s]) => (
                        <div key={k} className="hairline flex items-baseline justify-between gap-4 border-t py-3">
                          <dt className="w-32 shrink-0 text-[0.88rem] text-muted">{b(`labels.${k}`)}</dt>
                          <dd className="flex-1 break-words font-medium" dir={k === 'email' || k === 'whatsapp' || k === 'zone' ? 'ltr' : undefined}>{v}</dd>
                          <dd><button type="button" onClick={() => go(s)} disabled={sending} aria-label={`${b('edit')}: ${b(`labels.${k}`)}`} className="flex h-9 w-9 items-center justify-center rounded-full text-gold hover:bg-gold/10"><Pencil size={15} aria-hidden="true" /></button></dd>
                        </div>
                      ))}
                    </dl>
                    <Trap value={trap} onChange={setTrap} />
                    {apiEnabled && !failed && (
                      <div className="mt-8">
                        <button type="button" onClick={submit} disabled={sending} aria-busy={sending} className="btn btn-gold disabled:opacity-70">
                          {sending ? <LoaderCircle size={18} aria-hidden="true" className="animate-spin" /> : <Send size={18} aria-hidden="true" className="rtl:-scale-x-100" />}
                          {sending ? b('sending') : b('send')}
                        </button>
                        {sending && <p role="status" className="mt-3 text-[0.9rem] text-muted">{b('sendingHint')}</p>}
                      </div>
                    )}
                    {failed && (
                      <div role="alert" className="mt-8 flex items-start gap-3 rounded-2xl border border-gold/40 bg-gold/10 p-4 text-[0.95rem] leading-relaxed">
                        <TriangleAlert size={19} className="mt-0.5 shrink-0 text-gold" aria-hidden="true" />
                        <div>
                          <p className="font-semibold">{b('failT')}</p>
                          <p className="mt-1">{b(failed === 'rate' ? 'failRate' : failed === 'validation' ? 'failValidation' : 'failBody')}</p>
                          {failed !== 'validation' && <button type="button" onClick={submit} className="mt-2 font-semibold text-gold underline underline-offset-4">{b('retry')}</button>}
                        </div>
                      </div>
                    )}
                    {(!apiEnabled || failed) && (
                      <div className="mt-6 flex flex-wrap gap-3">
                        <a href={wa} target="_blank" rel="noopener noreferrer" onClick={() => setOpened(true)} className="btn btn-gold"><MessageCircle size={18} aria-hidden="true" />{b('sendWhatsapp')}</a>
                        <a href={mail} onClick={() => setOpened(true)} className="btn btn-ghost"><Mail size={18} aria-hidden="true" />{b('sendEmail')}</a>
                      </div>
                    )}
                    <AnimatePresence>
                      {opened && (
                        <motion.p role="status" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-6 rounded-2xl border border-accent/40 bg-accent/10 p-4 text-[0.95rem] leading-relaxed">
                          {b('opened')}
                        </motion.p>
                      )}
                    </AnimatePresence>
                  </div>
                )}
              </motion.div>
            </AnimatePresence>

            <div className="mt-10 flex items-center justify-between gap-4">
              {step > 0 && !saved ? <button type="button" onClick={() => go(step - 1)} disabled={sending} className="btn btn-ghost">{b('back')}</button> : <span />}
              {step < 4 && (
                <button type="button" onClick={() => go(step + 1)} className="btn btn-gold">{b('next')}<ArrowRight size={18} aria-hidden="true" className="rtl:-scale-x-100" /></button>
              )}
            </div>
          </div>
          <p className="mt-6 flex items-start gap-2.5 text-[0.9rem] text-muted"><ShieldCheck size={17} className="mt-0.5 shrink-0 text-accent" aria-hidden="true" />{b('privacy')}</p>
        </div>
      </section>
    </>
  );
}

/* ------------------------------ Contact ------------------------------ */
export function ContactPage() {
  const t = useTranslations();
  const c = useTranslations('contactPage');
  const b = useTranslations('book');
  const [v, setV] = useState({ name: '', email: '', message: '' });
  const [err, setErr] = useState<{ name?: string; message?: string; email?: string }>({});
  const [opened, setOpened] = useState(false);
  const [trap, setTrap] = useState('');
  const [sending, setSending] = useState(false);
  const [saved, setSaved] = useState(false);
  const [failed, setFailed] = useState<ApiFailure | null>(null);
  const locale = useLocale();
  const text = `${v.name}${v.email ? ` (${v.email})` : ''}\n\n${v.message}`;
  const wa = `https://wa.me/${contact.whatsapp}?text=${encodeURIComponent(text)}`;
  const mail = `mailto:${contact.email}?subject=${encodeURIComponent('Taliah Academy')}&body=${encodeURIComponent(text)}`;
  const check = () => {
    const x: typeof err = {};
    if (!v.name.trim()) x.name = b('err.required');
    if (!v.message.trim()) x.message = b('err.required');
    if (v.email && !emailOk(v.email)) x.email = b('err.email');
    setErr(x);
    return Object.keys(x).length === 0;
  };
  const guard = (e: React.MouseEvent) => {
    if (!check()) e.preventDefault();
    else setOpened(true);
  };
  const submit = async () => {
    if (sending || !check()) return;
    setSending(true);
    setFailed(null);
    const res = await postJson<ContactReceipt>('/api/contact-messages', { name: v.name, email: v.email, message: v.message, language: locale, website: trap });
    setSending(false);
    if (res.ok) setSaved(true);
    else setFailed(res.reason);
  };
  return (
    <>
      <PageHero eyebrow={c('eyebrow')} title={c('title')} lead={c('lead')} crumbs={[{ href: '/contact', label: t('nav.contact') }]} />
      <section className="section !pt-12">
        <div className="container-page grid gap-8 lg:grid-cols-[0.85fr_1.15fr]">
          <motion.div initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.8, ease }} className="on-emerald emerald-panel flex flex-col gap-4 rounded-[30px] border border-white/10 p-8">
            <p className="eyebrow">{c('directT')}</p>
            <a href={`https://wa.me/${contact.whatsapp}`} target="_blank" rel="noopener noreferrer" className="glass group flex items-center gap-4 rounded-2xl p-5 transition-transform duration-500 ease-elan hover:-translate-y-1">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl text-[#1b1403]" style={{ background: 'linear-gradient(135deg, var(--gold-hi), var(--gold-lo))' }}><MessageCircle size={22} aria-hidden="true" /></span>
              <span><span className="block text-[0.85rem] text-muted">WhatsApp</span><span className="block font-semibold" dir="ltr">{contact.phoneDisplay}</span></span>
            </a>
            <a href={`mailto:${contact.email}`} className="glass group flex items-center gap-4 rounded-2xl p-5 transition-transform duration-500 ease-elan hover:-translate-y-1">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent/20 text-accent"><Mail size={22} aria-hidden="true" /></span>
              <span className="min-w-0"><span className="block text-[0.85rem] text-muted">Email</span><span className="block break-all font-semibold" dir="ltr">{contact.email}</span></span>
            </a>
            <p className="mt-2 text-[0.9rem] text-muted">{c('reply')}</p>
            <p className="text-[0.9rem] text-muted">{c('social')}</p>
          </motion.div>

          <motion.div initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.8, delay: 0.12, ease }} className="glass rounded-[30px] p-6 md:p-10">
            <h2 className="h-section !text-[1.7rem]">{c('formT')}</h2>
            <div className="mt-6 flex flex-col gap-5">
              <div>
                <label className="field-label" htmlFor="c-name">{c('name')}</label>
                <input id="c-name" className="field" autoComplete="name" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} aria-invalid={!!err.name} />
                {err.name && <p className="field-error" role="alert">{err.name}</p>}
              </div>
              <div>
                <label className="field-label" htmlFor="c-email">{c('email')}</label>
                <input id="c-email" type="email" dir="ltr" autoComplete="email" className="field" value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} aria-invalid={!!err.email} />
                {err.email && <p className="field-error" role="alert">{err.email}</p>}
              </div>
              <div>
                <label className="field-label" htmlFor="c-message">{c('message')}</label>
                <textarea id="c-message" rows={5} className="field resize-none" value={v.message} onChange={(e) => setV({ ...v, message: e.target.value })} aria-invalid={!!err.message} />
                {err.message && <p className="field-error" role="alert">{err.message}</p>}
              </div>
              <Trap value={trap} onChange={setTrap} />
              {saved ? (
                <p role="status" className="flex items-start gap-3 rounded-2xl border border-accent/40 bg-accent/10 p-4 text-[0.95rem] leading-relaxed">
                  <CircleCheck size={19} className="mt-0.5 shrink-0 text-accent" aria-hidden="true" />
                  {c('saved')}
                </p>
              ) : (
                <>
                  {apiEnabled && !failed && (
                    <div>
                      <button type="button" onClick={submit} disabled={sending} aria-busy={sending} className="btn btn-gold disabled:opacity-70">
                        {sending ? <LoaderCircle size={18} aria-hidden="true" className="animate-spin" /> : <Send size={18} aria-hidden="true" className="rtl:-scale-x-100" />}
                        {sending ? b('sending') : c('send')}
                      </button>
                    </div>
                  )}
                  {failed && (
                    <p role="alert" className="flex items-start gap-3 rounded-2xl border border-gold/40 bg-gold/10 p-4 text-[0.95rem] leading-relaxed">
                      <TriangleAlert size={19} className="mt-0.5 shrink-0 text-gold" aria-hidden="true" />
                      {c(failed === 'rate' ? 'failRate' : 'fail')}
                    </p>
                  )}
                  {(!apiEnabled || failed) && (
                    <div className="flex flex-wrap gap-3">
                      <a href={wa} target="_blank" rel="noopener noreferrer" onClick={guard} className="btn btn-gold"><MessageCircle size={18} aria-hidden="true" />{c('viaWhatsapp')}</a>
                      <a href={mail} onClick={guard} className="btn btn-ghost"><Mail size={18} aria-hidden="true" />{c('viaEmail')}</a>
                    </div>
                  )}
                  <p className="text-[0.88rem] leading-relaxed text-muted" role={opened ? 'status' : undefined}>{apiEnabled && !failed ? c('noteApi') : c('note')}</p>
                </>
              )}
            </div>
          </motion.div>
        </div>
      </section>
    </>
  );
}
