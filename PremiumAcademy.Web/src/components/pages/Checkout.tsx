'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, CircleCheck, Clock, LoaderCircle, Lock, Mail, MessageCircle, ShieldCheck, ShoppingBag, TriangleAlert } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { contact } from '@/content/site';
import { apiEnabled, postApi, type OrderPaymentResult, type OrderReceipt } from '@/lib/api';
import { loadPayPal } from '@/lib/paypal';
import { planCodeOf, priceOf, useCart, type CartItem } from '@/lib/cart';
import { money } from '@/lib/money';
import { CartLine, PlanLine } from '@/components/cart/Cart';
import { PageHero } from '@/components/page/PageHero';
import { Reveal } from '@/components/motion';
import { cn } from '@/lib/cn';

type Details = { studentName: string; age: 'child' | 'adult'; guardian: string; email: string; whatsapp: string; notes: string };
type Errors = Partial<Record<keyof Details, string>>;
/**
 * details  the form
 * handoff  no server: the order is written into WhatsApp or email
 * pay      order saved, PayPal buttons shown
 * saved    order saved, online payment not connected
 * paid / review   PayPal's answer, as confirmed by the server
 */
type Stage = 'details' | 'handoff' | 'pay' | 'saved' | 'paid' | 'review';
type Notice = { tone: 'warn' | 'info'; text: string } | null;

const emailOk = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());
const phoneOk = (v: string) => /^\+\d[\d\s-]{6,18}$/.test(v.trim());

/**
 * Checkout. The page never decides that money was received: it shows "paid" only when the
 * server says so, and the server says so only after checking PayPal's own answer. The total
 * shown before the order is placed is an estimate from the site's price list; the figure
 * charged is the one the server returns.
 */
export function CheckoutPage() {
  const t = useTranslations();
  const c = useTranslations('checkout');
  const b = useTranslations('book');
  const locale = useLocale();
  const cart = useCart();
  const [stage, setStage] = useState<Stage>('details');
  const [d, setD] = useState<Details>({ studentName: '', age: 'child', guardian: '', email: '', whatsapp: '', notes: '' });
  const [errors, setErrors] = useState<Errors>({});
  const [trap, setTrap] = useState('');
  const [zone, setZone] = useState('UTC');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [order, setOrder] = useState<OrderReceipt | null>(null);
  // What was ordered, kept after the cart is emptied so the receipt can still list it.
  const [bought, setBought] = useState<CartItem[]>([]);
  const [opened, setOpened] = useState(false);
  const card = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      setZone(Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC');
    } catch {}
  }, []);
  useEffect(() => {
    if (stage !== 'details') card.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, [stage]);

  const set = <K extends keyof Details>(k: K, v: Details[K]) => {
    setD((p) => ({ ...p, [k]: v }));
    if (errors[k]) setErrors((e) => ({ ...e, [k]: undefined }));
  };

  const lines = stage === 'details' ? cart.items : bought;
  const total = order ? order.totalUsd : lines.reduce((sum, i) => sum + priceOf(i), 0);
  const priceFor = (item: CartItem) => order?.items.find((l) => l.course === item.course)?.priceUsd ?? priceOf(item);

  const message = useMemo(() => {
    const rows = lines.map((i) => `- ${t(`courses.items.${i.course}.name`)}: ${t('fees.perWeek', { count: i.perWeek })}, ${t('fees.minutes', { count: i.duration })} (${money(priceFor(i))})`);
    const parts: Array<string | null> = [
      c('msgTitle'),
      order ? `${b('refLabel')}: ${order.reference}` : null,
      '',
      ...rows,
      `${c('total')}: ${money(total)}`,
      '',
      `${b('labels.student')}: ${d.studentName}`,
      d.age === 'child' ? `${b('labels.guardian')}: ${d.guardian}` : null,
      `${b('labels.email')}: ${d.email}`,
      `${b('labels.whatsapp')}: ${d.whatsapp}`,
      `${b('labels.zone')}: ${zone}`,
      d.notes ? `${b('labels.notes')}: ${d.notes}` : null,
    ];
    return parts.filter((x) => x !== null).join('\n');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lines, order, d, zone, total]);
  const wa = `https://wa.me/${contact.whatsapp}?text=${encodeURIComponent(message)}`;
  const mail = `mailto:${contact.email}?subject=${encodeURIComponent(c('msgTitle'))}&body=${encodeURIComponent(message)}`;

  const validate = () => {
    const e: Errors = {};
    if (!d.studentName.trim()) e.studentName = b('err.required');
    if (d.age === 'child' && !d.guardian.trim()) e.guardian = b('err.required');
    if (!emailOk(d.email)) e.email = b('err.email');
    if (!phoneOk(d.whatsapp)) e.whatsapp = b('err.phone');
    setErrors(e);
    const first = Object.keys(e)[0];
    if (first) document.getElementById(`co-${first}`)?.focus();
    return !first;
  };

  const placeOrder = async () => {
    if (busy || !validate()) return;
    setNotice(null);
    setBought(cart.items);
    if (!apiEnabled) {
      setStage('handoff');
      return;
    }
    setBusy(true);
    const res = await postApi<OrderReceipt>('/api/orders', {
      items: cart.items.map((i) => ({ course: i.course, plan: planCodeOf(i) })),
      studentName: d.studentName,
      ageGroup: d.age,
      guardianName: d.age === 'child' ? d.guardian : null,
      email: d.email,
      whatsapp: d.whatsapp,
      timeZone: zone,
      language: locale,
      notes: d.notes,
      website: trap,
    });
    setBusy(false);
    if (res.status === 201 && res.data) {
      setOrder(res.data);
      setStage(res.data.payment.paypal.enabled && res.data.payment.paypal.clientId ? 'pay' : 'saved');
      return;
    }
    setNotice({ tone: 'warn', text: c(res.status === 400 ? 'errValidation' : res.status === 429 ? 'errRate' : 'errServer') });
  };

  const finish = (result: OrderPaymentResult) => {
    cart.clear();
    setNotice(null);
    setStage(result.status === 'paid' ? 'paid' : 'review');
  };

  const stepIndex = stage === 'details' ? 0 : stage === 'pay' || stage === 'handoff' ? 1 : 2;
  const steps = c.raw('steps') as string[];
  const aria = (k: keyof Details) => ({ id: `co-${k}`, 'aria-invalid': !!errors[k] || undefined, 'aria-describedby': errors[k] ? `co-err-${k}` : undefined });
  const Err = ({ k }: { k: keyof Details }) => (errors[k] ? <p className="field-error" role="alert" id={`co-err-${k}`}>{errors[k]}</p> : null);
  const DirectButtons = () => (
    <div className="mt-5 flex flex-wrap gap-3">
      <a href={wa} target="_blank" rel="noopener noreferrer" onClick={() => setOpened(true)} className="btn btn-gold"><MessageCircle size={18} aria-hidden="true" />{b('sendWhatsapp')}</a>
      <a href={mail} onClick={() => setOpened(true)} className="btn btn-ghost"><Mail size={18} aria-hidden="true" />{b('sendEmail')}</a>
    </div>
  );

  const empty = cart.ready && cart.items.length === 0 && stage === 'details';

  return (
    <>
      <PageHero eyebrow={c('eyebrow')} title={c('title')} lead={c('lead')} crumbs={[{ href: '/checkout', label: c('eyebrow') }]} />
      <section className="section !pb-36 !pt-12">
        <div className="container-page">
          {empty ? (
            <Reveal>
              <div className="glass mx-auto flex max-w-xl flex-col items-center gap-4 rounded-[30px] p-10 text-center">
                <span className="flex h-16 w-16 items-center justify-center rounded-3xl bg-gold/15 text-gold"><ShoppingBag size={28} aria-hidden="true" /></span>
                <h2 className="h-section !text-[1.6rem]">{t('cart.empty')}</h2>
                <p className="text-muted">{t('cart.emptyBody')}</p>
                <Link href="/courses" className="btn btn-gold mt-2">{t('cart.explore')}<ArrowRight size={18} aria-hidden="true" className="rtl:-scale-x-100" /></Link>
              </div>
            </Reveal>
          ) : (
            <div className="grid gap-8 lg:grid-cols-[1.15fr_0.85fr] lg:items-start">
              <div>
                <ol className="mb-6 flex items-center gap-2 text-[0.85rem] font-semibold" aria-label={c('progress')}>
                  {steps.map((s, i) => (
                    <li key={s} className="flex items-center gap-2" aria-current={i === stepIndex ? 'step' : undefined}>
                      <span className={cn('flex h-7 w-7 items-center justify-center rounded-full text-[0.78rem]', i <= stepIndex ? 'text-[#1b1403]' : 'glass text-muted')} style={i <= stepIndex ? { background: 'linear-gradient(135deg, var(--gold-hi), var(--gold-lo))' } : undefined}>{i + 1}</span>
                      <span className={i === stepIndex ? '' : 'text-muted'}>{s}</span>
                      {i < steps.length - 1 && <span className="hairline mx-1 hidden h-px w-8 border-t sm:block" aria-hidden="true" />}
                    </li>
                  ))}
                </ol>

                <div ref={card} className="glass scroll-mt-28 rounded-[30px] p-6 md:p-9">
                  <AnimatePresence mode="wait">
                    <motion.div key={stage} initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }} transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}>
                      {stage === 'details' && (
                        <form noValidate onSubmit={(e) => { e.preventDefault(); placeOrder(); }}>
                          <h2 className="h-section !text-[1.6rem]">{c('detailsQ')}</h2>
                          <p className="mt-2 text-muted">{c('detailsLead')}</p>
                          <div className="mt-7 grid gap-5">
                            <div>
                              <label className="field-label" htmlFor="co-studentName">{b('studentName')}</label>
                              <input className="field" autoComplete="name" value={d.studentName} onChange={(e) => set('studentName', e.target.value)} {...aria('studentName')} />
                              <Err k="studentName" />
                            </div>
                            <fieldset>
                              <legend className="field-label">{b('age')}</legend>
                              <div className="flex flex-wrap gap-2">
                                {(['child', 'adult'] as const).map((a) => (
                                  <label key={a} className="chip" data-on={d.age === a}><input type="radio" name="co-age" className="sr-only" checked={d.age === a} onChange={() => set('age', a)} />{b(a)}</label>
                                ))}
                              </div>
                            </fieldset>
                            {d.age === 'child' && (
                              <div>
                                <label className="field-label" htmlFor="co-guardian">{b('guardian')}</label>
                                <input className="field" value={d.guardian} onChange={(e) => set('guardian', e.target.value)} {...aria('guardian')} />
                                <Err k="guardian" />
                              </div>
                            )}
                            <div className="grid gap-5 sm:grid-cols-2">
                              <div>
                                <label className="field-label" htmlFor="co-email">{b('email')}</label>
                                <input className="field" type="email" inputMode="email" autoComplete="email" dir="ltr" value={d.email} onChange={(e) => set('email', e.target.value)} {...aria('email')} />
                                <Err k="email" />
                              </div>
                              <div>
                                <label className="field-label" htmlFor="co-whatsapp">{b('whatsapp')}</label>
                                <input className="field" type="tel" inputMode="tel" autoComplete="tel" dir="ltr" placeholder="+20 10 1234 5678" value={d.whatsapp} onChange={(e) => set('whatsapp', e.target.value)} {...aria('whatsapp')} />
                                <Err k="whatsapp" />
                              </div>
                            </div>
                            <div>
                              <label className="field-label" htmlFor="co-notes">{b('notes')}</label>
                              <textarea className="field min-h-[96px]" maxLength={1000} value={d.notes} onChange={(e) => set('notes', e.target.value)} {...aria('notes')} />
                            </div>
                            <p className="flex items-center gap-2 text-[0.88rem] text-muted"><Clock size={15} aria-hidden="true" />{c('zone')} <span dir="ltr" className="font-medium text-ink">{zone}</span></p>
                          </div>
                          <div aria-hidden="true" className="pointer-events-none absolute h-0 w-0 overflow-hidden opacity-0">
                            <label>Website<input type="text" name="website" tabIndex={-1} autoComplete="off" value={trap} onChange={(e) => setTrap(e.target.value)} /></label>
                          </div>
                          {notice && <Alert notice={notice} />}
                          {notice && stage === 'details' && <DirectButtons />}
                          <button type="submit" disabled={busy || !cart.ready} aria-busy={busy} className="btn btn-gold mt-8 w-full disabled:opacity-70 sm:w-auto">
                            {busy ? <LoaderCircle size={18} aria-hidden="true" className="animate-spin" /> : <Lock size={17} aria-hidden="true" />}
                            {busy ? b('sending') : c('continue')}
                          </button>
                          {busy && <p role="status" className="mt-3 text-[0.9rem] text-muted">{b('sendingHint')}</p>}
                        </form>
                      )}

                      {stage === 'handoff' && (
                        <div>
                          <h2 className="h-section !text-[1.6rem]">{c('handoffT')}</h2>
                          <p className="mt-3 leading-relaxed">{c('handoffBody')}</p>
                          <DirectButtons />
                          {opened && <p role="status" className="mt-6 rounded-2xl border border-accent/40 bg-accent/10 p-4 text-[0.95rem] leading-relaxed">{b('opened')}</p>}
                          <button type="button" onClick={() => setStage('details')} className="mt-6 text-[0.92rem] font-semibold text-gold underline underline-offset-4">{c('editDetails')}</button>
                        </div>
                      )}

                      {stage === 'saved' && order && (
                        <div role="status">
                          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gold/20 text-gold"><Clock size={26} aria-hidden="true" /></span>
                          <h2 className="h-section mt-5 !text-[1.6rem]">{c('savedT')}</h2>
                          <Reference value={order.reference} label={b('refLabel')} />
                          <p className="mt-5 leading-relaxed">{c('savedBody')}</p>
                          <p className="mt-3 text-[0.95rem] leading-relaxed text-muted">{c('savedNote')}</p>
                          <div className="mt-6"><a href={wa} target="_blank" rel="noopener noreferrer" className="btn btn-gold"><MessageCircle size={18} aria-hidden="true" />{b('sendWhatsapp')}</a></div>
                        </div>
                      )}

                      {stage === 'pay' && order && (
                        <div>
                          <h2 className="h-section !text-[1.6rem]">{c('payQ')}</h2>
                          <p className="mt-2 text-muted">{c('payLead')}</p>
                          <div className="hairline mt-6 flex items-end justify-between gap-4 rounded-2xl border p-5">
                            <div>
                              <p className="text-[0.82rem] font-semibold uppercase tracking-[0.14em] text-gold">{b('refLabel')}</p>
                              <p className="mt-1 font-bold tracking-[0.04em]" dir="ltr">{order.reference}</p>
                            </div>
                            <div className="text-end">
                              <p className="text-[0.85rem] text-muted">{c('amountDue')}</p>
                              <p className="text-[1.9rem] font-extrabold leading-none tracking-[-0.03em]" dir="ltr">{money(order.totalUsd)}</p>
                            </div>
                          </div>
                          {notice && <Alert notice={notice} />}
                          <PayPalPanel order={order} onDone={finish} onNotice={setNotice} />
                          <p className="mt-5 flex items-start gap-2.5 text-[0.88rem] leading-relaxed text-muted"><ShieldCheck size={17} className="mt-0.5 shrink-0 text-accent" aria-hidden="true" />{c('payNote')}</p>
                          <p className="mt-4 text-[0.9rem] text-muted">{c('payTrouble')} <a href={wa} target="_blank" rel="noopener noreferrer" className="font-semibold text-gold underline underline-offset-4">{c('payTroubleLink')}</a></p>
                        </div>
                      )}

                      {(stage === 'paid' || stage === 'review') && order && (
                        <div role="status">
                          <span className={cn('flex h-14 w-14 items-center justify-center rounded-2xl', stage === 'paid' ? 'bg-accent/20 text-accent' : 'bg-gold/20 text-gold')}>
                            {stage === 'paid' ? <CircleCheck size={28} aria-hidden="true" /> : <Clock size={26} aria-hidden="true" />}
                          </span>
                          <h2 className="h-section mt-5 !text-[1.6rem]">{c(stage === 'paid' ? 'paidT' : 'reviewT')}</h2>
                          <Reference value={order.reference} label={b('refLabel')} />
                          <p className="mt-5 leading-relaxed">{c(stage === 'paid' ? 'paidBody' : 'reviewBody', { amount: money(order.totalUsd) })}</p>
                          <p className="mt-3 text-[0.95rem] leading-relaxed text-muted">{c('paidNote')}</p>
                          <div className="mt-6 flex flex-wrap gap-3">
                            <a href={wa} target="_blank" rel="noopener noreferrer" className="btn btn-ghost"><MessageCircle size={18} aria-hidden="true" />{c('tellWhatsapp')}</a>
                            <Link href="/" className="btn btn-ghost">{t('nav.home')}</Link>
                          </div>
                        </div>
                      )}
                    </motion.div>
                  </AnimatePresence>
                </div>
              </div>

              <aside className="lg:sticky lg:top-28 lg:mt-[52px]" aria-label={c('summary')}>
                <div className="glass rounded-[30px] p-6 md:p-7">
                  <h2 className="h-card">{c('summary')}</h2>
                  {stage === 'details' ? (
                    <ul className="mt-2"><AnimatePresence initial={false}>{cart.items.map((i) => <CartLine key={i.course} item={i} />)}</AnimatePresence></ul>
                  ) : (
                    <ul className="mt-2">
                      {lines.map((i) => (
                        <li key={i.course} className="hairline flex items-start justify-between gap-4 border-b py-3.5 last:border-b-0">
                          <span>
                            <span className="block font-semibold leading-snug">{t(`courses.items.${i.course}.name`)}</span>
                            <PlanLine item={i} className="text-[0.88rem] text-muted" />
                          </span>
                          <span className="shrink-0 font-bold" dir="ltr">{money(priceFor(i))}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="hairline mt-2 flex items-baseline justify-between border-t pt-4">
                    <span className="text-muted">{c('total')}</span>
                    <span className="text-[1.7rem] font-extrabold tracking-[-0.03em]" dir="ltr">{money(total)}</span>
                  </div>
                  <p className="mt-2 text-[0.85rem] leading-relaxed text-muted">{t('cart.totalNote')}</p>
                  {stage === 'details' && <p className="mt-2 text-[0.82rem] leading-relaxed text-muted">{t('fees.draft')}</p>}
                </div>
                <p className="mt-4 flex items-start gap-2.5 px-2 text-[0.86rem] leading-relaxed text-muted"><Lock size={15} className="mt-0.5 shrink-0 text-accent" aria-hidden="true" />{c('secure')}</p>
              </aside>
            </div>
          )}
        </div>
      </section>
    </>
  );
}

function Reference({ value, label }: { value: string; label: string }) {
  return (
    <>
      <p className="mt-4 text-[0.82rem] font-semibold uppercase tracking-[0.14em] text-gold">{label}</p>
      <p className="mt-1 text-[1.5rem] font-bold tracking-[0.06em] rtl:text-right" dir="ltr">{value}</p>
    </>
  );
}

function Alert({ notice }: { notice: NonNullable<Notice> }) {
  return (
    <p role="alert" className={cn('mt-6 flex items-start gap-3 rounded-2xl border p-4 text-[0.95rem] leading-relaxed', notice.tone === 'warn' ? 'border-gold/40 bg-gold/10' : 'border-accent/40 bg-accent/10')}>
      <TriangleAlert size={19} className={cn('mt-0.5 shrink-0', notice.tone === 'warn' ? 'text-gold' : 'text-accent')} aria-hidden="true" />
      {notice.text}
    </p>
  );
}

/** PayPal's buttons. Each step that matters (opening the order, taking the money) is a call to our server. */
function PayPalPanel({ order, onDone, onNotice }: { order: OrderReceipt; onDone: (r: OrderPaymentResult) => void; onNotice: (n: Notice) => void }) {
  const c = useTranslations('checkout');
  const target = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'failed' | 'capturing'>('loading');
  const [attempt, setAttempt] = useState(0);
  // The buttons are created once; these keep their callbacks pointed at the current handlers.
  const done = useRef(onDone);
  const note = useRef(onNotice);
  done.current = onDone;
  note.current = onNotice;

  useEffect(() => {
    let cancelled = false;
    const clientId = order.payment.paypal.clientId;
    if (!clientId) return;
    setState('loading');
    loadPayPal(clientId)
      .then(async (paypal) => {
        if (cancelled || !target.current) return;
        target.current.innerHTML = '';
        await paypal
          .Buttons({
            style: { layout: 'vertical', shape: 'pill', color: 'gold', label: 'pay', height: 48 },
            createOrder: async () => {
              note.current(null);
              const res = await postApi<{ paypalOrderId: string }>(`/api/orders/${order.reference}/paypal/create`, { token: order.paymentToken });
              if (res.status === 200 && res.data?.paypalOrderId) return res.data.paypalOrderId;
              note.current({ tone: 'warn', text: c(res.status === 429 ? 'errRate' : 'errStart') });
              throw new Error('create failed');
            },
            onApprove: async (data) => {
              setState('capturing');
              const res = await postApi<OrderPaymentResult>(`/api/orders/${order.reference}/paypal/capture`, { token: order.paymentToken, paypalOrderId: data.orderID });
              if (res.status === 200 && res.data) {
                done.current(res.data);
                return;
              }
              setState('ready');
              note.current({ tone: 'warn', text: c(res.status === 402 ? 'errDeclined' : res.status === 409 ? 'errNotApproved' : 'errUnconfirmed', { ref: order.reference }) });
            },
            onCancel: () => note.current({ tone: 'info', text: c('cancelled') }),
            onError: () => undefined, // createOrder and onApprove already explained what happened.
          })
          .render(target.current);
        if (!cancelled) setState('ready');
      })
      .catch(() => !cancelled && setState('failed'));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order.reference, attempt]);

  return (
    <div className="mt-6">
      {state === 'loading' && <p role="status" className="flex items-center gap-2.5 text-muted"><LoaderCircle size={18} className="animate-spin" aria-hidden="true" />{c('loadingPaypal')}</p>}
      {state === 'capturing' && <p role="status" className="flex items-center gap-2.5 font-medium"><LoaderCircle size={18} className="animate-spin text-gold" aria-hidden="true" />{c('confirming')}</p>}
      {state === 'failed' && (
        <div role="alert" className="rounded-2xl border border-gold/40 bg-gold/10 p-4 text-[0.95rem] leading-relaxed">
          <p>{c('errPaypalLoad')}</p>
          <button type="button" onClick={() => setAttempt((n) => n + 1)} className="mt-2 font-semibold text-gold underline underline-offset-4">{c('retry')}</button>
        </div>
      )}
      {/* PayPal draws on a white card so its own buttons stay legible in the night theme. */}
      <div ref={target} data-paypal-buttons className={cn('rounded-2xl bg-white p-4', (state === 'loading' || state === 'failed') && 'hidden', state === 'capturing' && 'pointer-events-none opacity-40')} />
    </div>
  );
}
