'use client';

import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { ArrowRight, Lock, Mail, MessageCircle, Pencil, Plus } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { admin, can, type Paged } from '@/lib/admin/client';
import { DataTable, type Column } from './DataTable';
import { Badge, BTN_DANGER, BTN_PRIMARY, BTN_QUIET, CARD, Confirm, Field, INPUT, Modal, Notice, PageHead, Row, Spinner, useFormat, useProblemText } from './ui';
import { COURSE_NAMES, useAdminText } from './text';
import { useAdmin } from './Shell';

const LTR = ({ children }: { children: ReactNode }) => <bdi dir="ltr">{children}</bdi>;
const STATUS_TONE: Record<string, string> = {
  new: 'warn', contacted: 'info', scheduled: 'info', completed: 'good', cancelled: 'idle', read: 'idle', archived: 'idle',
  pending_payment: 'idle', payment_review: 'warn', paid: 'good',
};
const options = (map: Record<string, string>) => Object.entries(map).map(([value, label]) => ({ value, label }));

function useCourseName() {
  const { locale } = useFormat();
  return (slug: string | null | undefined) => (slug ? COURSE_NAMES[slug]?.[locale === 'ar' ? 'ar' : 'en'] ?? slug : '—');
}

/** Saves one change and reports the API's answer. */
function useSave() {
  const problemText = useProblemText();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fields, setFields] = useState<Record<string, string[]>>({});
  async function save<T>(method: 'POST' | 'PUT' | 'PATCH', path: string, body: unknown, done: (data: T) => void) {
    setBusy(true);
    setError('');
    setFields({});
    const res = await admin<T>(method, path, body);
    setBusy(false);
    if (res.ok) return done(res.data);
    setFields(res.problem.errors ?? {});
    setError(problemText(res.status, res.problem) || Object.values(res.problem.errors ?? {}).flat().join(' '));
  }
  return { busy, error, fields, save, reset: () => { setError(''); setFields({}); } };
}

// ---------------------------------------------------------------- Overview
export function OverviewPage() {
  const t = useAdminText();
  const user = useAdmin();
  const cards = [
    { label: t.overview.newBookings, path: '/trial-bookings?status=new&pageSize=1', href: '/admin/bookings', show: can(user, 'bookings.read') },
    { label: t.overview.newMessages, path: '/contact-messages?status=new&pageSize=1', href: '/admin/messages', show: can(user, 'messages.read') },
    { label: t.overview.reviewOrders, path: '/orders?status=payment_review&pageSize=1', href: '/admin/orders', show: can(user, 'orders.read') },
    { label: t.overview.paidOrders, path: '/orders?status=paid&pageSize=1', href: '/admin/orders', show: can(user, 'orders.read') },
  ].filter((c) => c.show);
  return (
    <>
      <PageHead title={`${t.overview.title} · ${user.name}`} lead={t.overview.lead} />
      {cards.length === 0 ? (
        <p className={`${CARD} p-6 text-muted`}>{t.overview.nothing}</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {cards.map((c) => <CountCard key={c.path} {...c} />)}
        </div>
      )}
    </>
  );
}

function CountCard({ label, path, href }: { label: string; path: string; href: string }) {
  const t = useAdminText();
  const [state, setState] = useState<number | 'loading' | 'error'>('loading');
  useEffect(() => {
    let live = true;
    admin<Paged<unknown>>('GET', path).then((res) => { if (live) setState(res.ok ? res.data.total : 'error'); });
    return () => { live = false; };
  }, [path]);
  return (
    <Link href={href} className={`${CARD} group block p-5 transition hover:-translate-y-0.5 hover:border-gold/50`}>
      <p className="text-[0.88rem] font-medium text-muted">{label}</p>
      <p className="mt-2 flex min-h-[44px] items-center font-display text-[2.1rem] font-bold leading-none">
        {state === 'loading' ? <Spinner className="text-muted" /> : state === 'error' ? <span className="text-[0.95rem] font-medium text-muted">{t.common.error}</span> : <bdi>{state}</bdi>}
      </p>
      <p className="mt-3 inline-flex items-center gap-1.5 text-[0.86rem] font-semibold text-gold">{t.overview.open}<ArrowRight size={14} aria-hidden="true" className="transition group-hover:translate-x-0.5 rtl:rotate-180" /></p>
    </Link>
  );
}

// ---------------------------------------------------------------- Trial requests
type Booking = {
  reference: string; status: string; createdAtUtc: string; updatedAtUtc: string; course: string | null; plan: string | null; planMonthlyPriceUsd: number | null;
  studentName: string; ageGroup: string; guardianName: string | null; level: string; goal: string | null; days: number[]; time: string; timeZone: string;
  email: string; whatsapp: string; language: string; notes: string | null; adminNote: string | null;
};

export function BookingsPage() {
  const t = useAdminText();
  const f = useFormat();
  const course = useCourseName();
  const [open, setOpen] = useState<Booking | null>(null);
  const [reload, setReload] = useState(0);
  const columns: Column<Booking>[] = [
    { key: 'student', header: t.bookings.student, sort: 'student', cell: (b) => (<><span className="block font-semibold">{b.studentName}</span><span className="block text-[0.82rem] text-muted"><LTR>{b.reference}</LTR></span></>) },
    { key: 'course', header: t.bookings.course, wide: true, cell: (b) => course(b.course) },
    { key: 'status', header: t.common.status, sort: 'status', cell: (b) => <Badge tone={STATUS_TONE[b.status]}>{t.bookings.st[b.status] ?? b.status}</Badge> },
    { key: 'created', header: t.common.received, sort: 'created', wide: true, cell: (b) => f.dateTime(b.createdAtUtc) },
  ];
  return (
    <>
      <PageHead title={t.bookings.title} lead={t.bookings.lead} />
      <DataTable<Booking> path="/trial-bookings" columns={columns} rowKey={(b) => b.reference} rowLabel={(b) => b.studentName} defaultSort={{ key: 'created', desc: true }}
        filters={[{ key: 'status', label: t.common.status, options: options(t.bookings.st) }]} onRow={setOpen} reload={reload} />
      {open && <BookingPanel booking={open} onClose={() => setOpen(null)} onSaved={(b) => { setOpen(b); setReload((n) => n + 1); }} />}
    </>
  );
}

function BookingPanel({ booking, onClose, onSaved }: { booking: Booking; onClose: () => void; onSaved: (b: Booking) => void }) {
  const t = useAdminText();
  const f = useFormat();
  const course = useCourseName();
  const user = useAdmin();
  const editable = can(user, 'bookings.write');
  const [status, setStatus] = useState(booking.status);
  const [note, setNote] = useState(booking.adminNote ?? '');
  const [confirming, setConfirming] = useState(false);
  const [saved, setSaved] = useState(false);
  const s = useSave();
  const dirty = status !== booking.status || note !== (booking.adminNote ?? '');
  const send = () => s.save<Booking>('PATCH', `/trial-bookings/${encodeURIComponent(booking.reference)}`, { status, adminNote: note }, (b) => { setConfirming(false); setSaved(true); onSaved(b); });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setSaved(false);
    if (status === 'cancelled' && booking.status !== 'cancelled') setConfirming(true);
    else void send();
  };
  const digits = booking.whatsapp.replace(/\D/g, '');
  return (
    <Modal side title={`${booking.studentName} · ${booking.reference}`} onClose={onClose}>
      <div className="mb-4 flex flex-wrap gap-2.5">
        <a className={BTN_QUIET} href={`https://wa.me/${digits}`} target="_blank" rel="noopener noreferrer"><MessageCircle size={16} aria-hidden="true" />{t.bookings.openWhatsapp}</a>
        <a className={BTN_QUIET} href={`mailto:${booking.email}`}><Mail size={16} aria-hidden="true" />{t.bookings.sendEmail}</a>
      </div>
      <dl>
        <Row label={t.common.status}><Badge tone={STATUS_TONE[booking.status]}>{t.bookings.st[booking.status] ?? booking.status}</Badge></Row>
        <Row label={t.bookings.course}>{course(booking.course)}</Row>
        {booking.plan && <Row label={t.bookings.plan}><LTR>{booking.plan}</LTR>{booking.planMonthlyPriceUsd != null && <> · <LTR>{f.money(booking.planMonthlyPriceUsd)}</LTR> {t.common.perMonth}</>}</Row>}
        <Row label={t.bookings.age}>{t.bookings.ageV[booking.ageGroup] ?? booking.ageGroup}</Row>
        {booking.guardianName && <Row label={t.bookings.guardian}>{booking.guardianName}</Row>}
        <Row label={t.bookings.level}>{t.bookings.levelV[booking.level] ?? booking.level}</Row>
        {booking.goal && <Row label={t.bookings.goal}>{booking.goal}</Row>}
        <Row label={t.bookings.days}>{booking.days.map((d) => t.bookings.dayV[d] ?? d).join(', ') || '—'}</Row>
        <Row label={t.bookings.time}>{t.bookings.timeV[booking.time] ?? booking.time}</Row>
        <Row label={t.bookings.zone}><LTR>{booking.timeZone}</LTR></Row>
        <Row label={t.bookings.email}><LTR>{booking.email}</LTR></Row>
        <Row label={t.bookings.whatsapp}><LTR>{booking.whatsapp}</LTR></Row>
        <Row label={t.bookings.language}>{booking.language === 'ar' ? 'العربية' : 'English'}</Row>
        {booking.notes && <Row label={t.bookings.notes}><span className="whitespace-pre-wrap">{booking.notes}</span></Row>}
        <Row label={t.common.received}>{f.dateTime(booking.createdAtUtc)}</Row>
        <Row label={t.common.updated}>{f.dateTime(booking.updatedAtUtc)}</Row>
        {!editable && booking.adminNote && <Row label={t.bookings.adminNote}><span className="whitespace-pre-wrap">{booking.adminNote}</span></Row>}
      </dl>
      {editable && (
        <form onSubmit={submit} className="mt-5 space-y-4 rounded-xl border border-line/25 p-4">
          <Field label={t.common.status} errors={s.fields.status}>{(p) => (
            <select {...p} value={status} onChange={(e) => setStatus(e.target.value)} className={INPUT}>{options(t.bookings.st).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
          )}</Field>
          <Field label={t.bookings.adminNote} hint={t.bookings.adminNoteHint} errors={s.fields.adminNote}>{(p) => <textarea {...p} rows={3} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} className={INPUT} />}</Field>
          {s.error && !confirming && <Notice tone="error">{s.error}</Notice>}
          {saved && !dirty && <Notice tone="ok">{t.common.saved}</Notice>}
          <button type="submit" className={BTN_PRIMARY} disabled={s.busy || !dirty}>{s.busy && <Spinner />}{s.busy ? t.common.saving : t.common.save}</button>
        </form>
      )}
      {confirming && <Confirm danger title={t.bookings.cancelTitle} body={t.bookings.cancelBody} busy={s.busy} error={s.error} onCancel={() => { setConfirming(false); s.reset(); }} onConfirm={send} />}
    </Modal>
  );
}

// ---------------------------------------------------------------- Messages
type Message = { id: string; status: string; createdAtUtc: string; name: string; email: string | null; message: string; language: string };

export function MessagesPage() {
  const t = useAdminText();
  const f = useFormat();
  const user = useAdmin();
  const [open, setOpen] = useState<Message | null>(null);
  const [reload, setReload] = useState(0);
  const s = useSave();
  const columns: Column<Message>[] = [
    { key: 'name', header: t.messages.name, sort: 'name', cell: (m) => (<><span className={`block ${m.status === 'new' ? 'font-bold' : 'font-medium'}`}>{m.name}</span><span className="line-clamp-1 block max-w-[46ch] text-[0.84rem] text-muted">{m.message}</span></>) },
    { key: 'status', header: t.common.status, cell: (m) => <Badge tone={STATUS_TONE[m.status]}>{t.messages.st[m.status] ?? m.status}</Badge> },
    { key: 'created', header: t.common.received, sort: 'created', wide: true, cell: (m) => f.dateTime(m.createdAtUtc) },
  ];
  const mark = (status: string) => open && s.save<Message>('PATCH', `/contact-messages/${open.id}`, { status }, (m) => { setOpen(m); setReload((n) => n + 1); });
  return (
    <>
      <PageHead title={t.messages.title} lead={t.messages.lead} />
      <DataTable<Message> path="/contact-messages" columns={columns} rowKey={(m) => m.id} rowLabel={(m) => m.name} defaultSort={{ key: 'created', desc: true }}
        filters={[{ key: 'status', label: t.common.status, options: options(t.messages.st) }]} onRow={(m) => { s.reset(); setOpen(m); }} reload={reload} />
      {open && (
        <Modal side title={open.name} onClose={() => setOpen(null)}>
          <dl>
            <Row label={t.common.status}><Badge tone={STATUS_TONE[open.status]}>{t.messages.st[open.status] ?? open.status}</Badge></Row>
            <Row label={t.messages.email}>{open.email ? <LTR>{open.email}</LTR> : <span className="font-normal text-muted">{t.messages.noEmail}</span>}</Row>
            <Row label={t.common.received}>{f.dateTime(open.createdAtUtc)}</Row>
          </dl>
          <p className="mt-4 whitespace-pre-wrap rounded-xl border border-line/25 p-4 text-[0.97rem] leading-relaxed" dir="auto">{open.message}</p>
          {s.error && <div className="mt-4"><Notice tone="error">{s.error}</Notice></div>}
          <div className="mt-5 flex flex-wrap gap-2.5">
            {open.email && <a className={BTN_PRIMARY} href={`mailto:${open.email}`}><Mail size={16} aria-hidden="true" />{t.messages.reply}</a>}
            {can(user, 'messages.write') && options(t.messages.st).filter((o) => o.value !== open.status).map((o) => (
              <button key={o.value} type="button" className={BTN_QUIET} disabled={s.busy} onClick={() => mark(o.value)}>{o.label}</button>
            ))}
          </div>
        </Modal>
      )}
    </>
  );
}

// ---------------------------------------------------------------- Orders
type Order = {
  reference: string; status: string; createdAtUtc: string; paidAtUtc: string | null; totalUsd: number;
  items: { course: string; plan: string; lessonsPerWeek: number; durationMinutes: number; priceUsd: number }[];
  studentName: string; ageGroup: string; guardianName: string | null; email: string; whatsapp: string; timeZone: string; language: string; notes: string | null;
  paypalOrderId: string | null; paypalCaptureId: string | null;
};

export function OrdersPage() {
  const t = useAdminText();
  const f = useFormat();
  const course = useCourseName();
  const [open, setOpen] = useState<Order | null>(null);
  const columns: Column<Order>[] = [
    { key: 'student', header: t.orders.student, sort: 'student', cell: (o) => (<><span className="block font-semibold">{o.studentName}</span><span className="block text-[0.82rem] text-muted"><LTR>{o.reference}</LTR></span></>) },
    { key: 'total', header: t.orders.total, sort: 'total', cell: (o) => <LTR>{f.money(o.totalUsd)}</LTR> },
    { key: 'status', header: t.common.status, sort: 'status', cell: (o) => <Badge tone={STATUS_TONE[o.status]}>{t.orders.st[o.status] ?? o.status}</Badge> },
    { key: 'created', header: t.common.received, sort: 'created', wide: true, cell: (o) => f.dateTime(o.createdAtUtc) },
  ];
  return (
    <>
      <PageHead title={t.orders.title} lead={t.orders.lead} />
      <DataTable<Order> path="/orders" columns={columns} rowKey={(o) => o.reference} rowLabel={(o) => o.reference} defaultSort={{ key: 'created', desc: true }}
        filters={[{ key: 'status', label: t.common.status, options: options(t.orders.st) }]} onRow={setOpen} />
      {open && (
        <Modal side title={`${open.studentName} · ${open.reference}`} onClose={() => setOpen(null)}>
          <dl>
            <Row label={t.common.status}><Badge tone={STATUS_TONE[open.status]}>{t.orders.st[open.status] ?? open.status}</Badge></Row>
            <Row label={t.orders.total}><LTR>{f.money(open.totalUsd)}</LTR> {t.common.perMonth}</Row>
            <Row label={t.common.received}>{f.dateTime(open.createdAtUtc)}</Row>
            <Row label={t.orders.paid}>{f.dateTime(open.paidAtUtc)}</Row>
            <Row label={t.orders.paypalOrder}>{open.paypalOrderId ? <LTR>{open.paypalOrderId}</LTR> : '—'}</Row>
            <Row label={t.orders.paypalCapture}>{open.paypalCaptureId ? <LTR>{open.paypalCaptureId}</LTR> : '—'}</Row>
            <Row label={t.bookings.age}>{t.bookings.ageV[open.ageGroup] ?? open.ageGroup}</Row>
            {open.guardianName && <Row label={t.bookings.guardian}>{open.guardianName}</Row>}
            <Row label={t.bookings.email}><LTR>{open.email}</LTR></Row>
            <Row label={t.bookings.whatsapp}><LTR>{open.whatsapp}</LTR></Row>
            <Row label={t.bookings.zone}><LTR>{open.timeZone}</LTR></Row>
            {open.notes && <Row label={t.bookings.notes}><span className="whitespace-pre-wrap">{open.notes}</span></Row>}
          </dl>
          <h3 className="mb-2 mt-5 font-display text-[1rem] font-bold">{t.orders.items}</h3>
          <ul className="space-y-2">
            {open.items.map((i, n) => (
              <li key={n} className="flex items-center justify-between gap-3 rounded-xl border border-line/25 px-4 py-3 text-[0.93rem]">
                <span><span className="block font-semibold">{course(i.course)}</span><span className="block text-[0.84rem] text-muted"><bdi>{i.lessonsPerWeek}</bdi> {t.orders.lessons} · <bdi>{i.durationMinutes}</bdi> {t.orders.minutes}</span></span>
                <LTR>{f.money(i.priceUsd)}</LTR>
              </li>
            ))}
          </ul>
        </Modal>
      )}
    </>
  );
}

// ---------------------------------------------------------------- Plans and prices
type Plan = { code: string; lessonsPerWeek: number; durationMinutes: number; monthlyPriceUsd: number; isActive: boolean };

export function PlansPage() {
  const t = useAdminText();
  const f = useFormat();
  const user = useAdmin();
  const problemText = useProblemText();
  const editable = can(user, 'catalog.write');
  const [plans, setPlans] = useState<Plan[] | null>(null);
  const [error, setError] = useState('');
  const [again, setAgain] = useState(0);
  const [editing, setEditing] = useState<Plan | null>(null);
  useEffect(() => {
    let live = true;
    setError('');
    admin<Plan[]>('GET', '/plans').then((res) => {
      if (!live) return;
      if (res.ok) setPlans(res.data);
      else setError(problemText(res.status, res.problem) || t.common.error);
    });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [again]);
  return (
    <>
      <PageHead title={t.plans.title} lead={t.plans.lead} />
      {!editable && <div className="mb-4"><Notice tone="ok">{t.plans.readOnly}</Notice></div>}
      {error && <div className="mb-4 flex flex-wrap items-center gap-3"><Notice tone="error">{error}</Notice><button type="button" className={BTN_QUIET} onClick={() => setAgain((n) => n + 1)}>{t.common.retry}</button></div>}
      <div className={`${CARD} overflow-x-auto`}>
        <table className="w-full text-[0.93rem]">
          <thead><tr className="border-b border-line/20 text-[0.78rem] uppercase tracking-wide text-muted">
            {[t.plans.code, t.plans.perWeek, t.plans.minutes, t.plans.price, t.common.status, ''].map((h, i) => <th key={i} scope="col" className="whitespace-nowrap px-4 py-3 text-start font-semibold">{h}</th>)}
          </tr></thead>
          <tbody>
            {!plans && !error && <tr><td colSpan={6} className="px-4 py-10 text-center text-muted"><span role="status" className="inline-flex items-center gap-2"><Spinner />{t.common.loading}</span></td></tr>}
            {plans?.map((p) => (
              <tr key={p.code} className="border-b border-line/10 last:border-0">
                <td className="px-4 py-3 font-semibold"><LTR>{p.code}</LTR></td>
                <td className="px-4 py-3"><bdi>{p.lessonsPerWeek}</bdi></td>
                <td className="px-4 py-3"><bdi>{p.durationMinutes}</bdi></td>
                <td className="px-4 py-3 font-semibold"><LTR>{f.money(p.monthlyPriceUsd)}</LTR></td>
                <td className="px-4 py-3"><Badge tone={p.isActive ? 'good' : 'idle'}>{p.isActive ? t.plans.active : t.plans.withdrawn}</Badge></td>
                <td className="px-4 py-2 text-end">{editable && <button type="button" className={`${BTN_QUIET} !min-h-[36px] !px-3`} onClick={() => setEditing(p)}><Pencil size={14} aria-hidden="true" />{t.common.edit}</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {editing && <PlanEditor plan={editing} onClose={() => setEditing(null)} onSaved={(p) => { setPlans((list) => list?.map((x) => (x.code === p.code ? p : x)) ?? null); setEditing(null); }} />}
    </>
  );
}

function PlanEditor({ plan, onClose, onSaved }: { plan: Plan; onClose: () => void; onSaved: (p: Plan) => void }) {
  const t = useAdminText();
  const f = useFormat();
  const [price, setPrice] = useState(String(plan.monthlyPriceUsd));
  const [active, setActive] = useState(plan.isActive);
  const [confirming, setConfirming] = useState(false);
  const [bad, setBad] = useState(false);
  const s = useSave();
  const value = Number(price);
  const valid = /^\d{1,5}(\.\d{1,2})?$/.test(price.trim()) && value <= 10000;
  const dirty = value !== plan.monthlyPriceUsd || active !== plan.isActive;
  if (confirming) {
    return (
      <Confirm title={t.plans.confirmTitle} body={t.plans.confirmBody} busy={s.busy} error={s.error} onCancel={() => { setConfirming(false); s.reset(); }}
        onConfirm={() => s.save<Plan>('PUT', `/plans/${encodeURIComponent(plan.code)}`, { monthlyPriceUsd: value, isActive: active }, onSaved)}>
        <dl>
          {value !== plan.monthlyPriceUsd && <Row label={t.plans.price}><LTR>{f.money(plan.monthlyPriceUsd)}</LTR> → <LTR>{f.money(value)}</LTR></Row>}
          {active !== plan.isActive && <Row label={t.common.status}>{plan.isActive ? t.plans.active : t.plans.withdrawn} → {active ? t.plans.active : t.plans.withdrawn}</Row>}
        </dl>
      </Confirm>
    );
  }
  return (
    <Modal title={`${t.plans.editTitle} · ${plan.code}`} onClose={onClose}
      footer={<><button type="button" className={BTN_QUIET} onClick={onClose}>{t.common.cancel}</button><button type="submit" form="plan-form" className={BTN_PRIMARY} disabled={!dirty}>{t.common.save}</button></>}>
      <form id="plan-form" className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (!valid) return setBad(true); setBad(false); setConfirming(true); }}>
        <Field label={t.plans.price} errors={bad ? [t.plans.badPrice] : undefined}>{(p) => <input {...p} dir="ltr" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} className={INPUT} />}</Field>
        <label className="flex min-h-[44px] cursor-pointer items-center gap-3 text-[0.95rem] font-medium">
          <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="h-5 w-5 accent-[rgb(var(--gold))]" />
          {t.plans.active}
        </label>
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------- Admin accounts
type Account = { id: string; email: string; name: string; role: string; isActive: boolean; twoFactorEnabled: boolean; lockedOut: boolean; createdAtUtc: string; lastLoginAtUtc: string | null };
type RoleInfo = { role: string; permissions: string[] };

export function UsersPage() {
  const t = useAdminText();
  const f = useFormat();
  const me = useAdmin();
  const [roles, setRoles] = useState<RoleInfo[]>([]);
  const [reload, setReload] = useState(0);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Account | null>(null);
  useEffect(() => {
    admin<RoleInfo[]>('GET', '/roles').then((res) => { if (res.ok) setRoles(res.data); });
  }, []);
  const columns: Column<Account>[] = [
    { key: 'name', header: t.users.name, cell: (u) => (<><span className="block font-semibold">{u.name}{u.id === me.id && <span className="ms-2 text-[0.8rem] font-medium text-gold">({t.users.you})</span>}</span><span className="block text-[0.84rem] text-muted"><LTR>{u.email}</LTR></span></>) },
    { key: 'role', header: t.users.role, cell: (u) => t.role[u.role] ?? u.role },
    { key: 'state', header: t.common.status, cell: (u) => (
      <span className="flex flex-wrap gap-1.5">
        <Badge tone={u.isActive ? 'good' : 'idle'}>{u.isActive ? t.users.active : t.users.inactive}</Badge>
        {u.lockedOut && <Badge tone="bad"><Lock size={12} aria-hidden="true" className="me-1" />{t.users.locked}</Badge>}
      </span>
    ) },
    { key: '2fa', header: t.users.twoFactor, wide: true, cell: (u) => (u.twoFactorEnabled ? t.account.on : t.account.off) },
    { key: 'last', header: t.users.lastLogin, wide: true, cell: (u) => (u.lastLoginAtUtc ? f.dateTime(u.lastLoginAtUtc) : t.users.never) },
  ];
  const done = () => { setCreating(false); setEditing(null); setReload((n) => n + 1); };
  return (
    <>
      <PageHead title={t.users.title} lead={t.users.lead} action={<button type="button" className={BTN_PRIMARY} onClick={() => setCreating(true)}><Plus size={17} aria-hidden="true" />{t.users.add}</button>} />
      <DataTable<Account> path="/users" columns={columns} rowKey={(u) => u.id} rowLabel={(u) => u.name} onRow={setEditing} reload={reload} />
      {roles.length > 0 && (
        <section className={`${CARD} mt-6 p-5 sm:p-6`}>
          <h2 className="mb-3 font-display text-[1.1rem] font-bold">{t.users.rolesTitle}</h2>
          <dl className="grid gap-4 md:grid-cols-2">
            {roles.map((r) => (
              <div key={r.role} className="rounded-xl border border-line/25 p-4">
                <dt className="font-semibold text-gold">{t.role[r.role] ?? r.role}</dt>
                <dd className="mt-1.5 text-[0.9rem] text-muted">{r.permissions.length ? r.permissions.map((p) => t.users.perm[p] ?? p).join(' · ') : t.users.noPerms}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      {creating && <AccountCreator roles={roles} onClose={() => setCreating(false)} onDone={done} />}
      {editing && <AccountEditor account={editing} self={editing.id === me.id} roles={roles} onClose={() => setEditing(null)} onDone={done} />}
    </>
  );
}

function RoleSelect({ roles, value, onChange, disabled, ...p }: { roles: RoleInfo[]; value: string; onChange: (v: string) => void; disabled?: boolean; id?: string }) {
  const t = useAdminText();
  return <select {...p} disabled={disabled} value={value} onChange={(e) => onChange(e.target.value)} className={INPUT}>{roles.map((r) => <option key={r.role} value={r.role}>{t.role[r.role] ?? r.role}</option>)}</select>;
}

function AccountCreator({ roles, onClose, onDone }: { roles: RoleInfo[]; onClose: () => void; onDone: () => void }) {
  const t = useAdminText();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('admin');
  const [password, setPassword] = useState('');
  const s = useSave();
  return (
    <Modal title={t.users.add} onClose={onClose}
      footer={<><button type="button" className={BTN_QUIET} onClick={onClose}>{t.common.cancel}</button><button type="submit" form="account-new" className={BTN_PRIMARY} disabled={s.busy || !name || !email || !password}>{s.busy && <Spinner />}{t.users.create}</button></>}>
      <form id="account-new" className="space-y-4" onSubmit={(e) => { e.preventDefault(); void s.save('POST', '/users', { name: name.trim(), email: email.trim(), role, password }, onDone); }}>
        <Field label={t.users.name} errors={s.fields.name}>{(p) => <input {...p} maxLength={80} value={name} onChange={(e) => setName(e.target.value)} className={INPUT} />}</Field>
        <Field label={t.users.email} errors={s.fields.email}>{(p) => <input {...p} type="email" dir="ltr" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} className={INPUT} />}</Field>
        <Field label={t.users.role} errors={s.fields.role}>{(p) => <RoleSelect {...p} roles={roles} value={role} onChange={setRole} />}</Field>
        <Field label={t.users.tempPassword} hint={t.users.tempHint} errors={s.fields.password}>{(p) => <input {...p} dir="ltr" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className={INPUT} />}</Field>
        {s.error && !Object.keys(s.fields).length && <Notice tone="error">{s.error}</Notice>}
      </form>
    </Modal>
  );
}

function AccountEditor({ account, self, roles, onClose, onDone }: { account: Account; self: boolean; roles: RoleInfo[]; onClose: () => void; onDone: () => void }) {
  const t = useAdminText();
  const [name, setName] = useState(account.name);
  const [role, setRole] = useState(account.role);
  const [active, setActive] = useState(account.isActive);
  const [ask, setAsk] = useState<null | 'save' | 'reset'>(null);
  const [temp, setTemp] = useState('');
  const s = useSave();
  const roleChanged = role !== account.role;
  const deactivating = account.isActive && !active;
  const dirty = name.trim() !== account.name || roleChanged || active !== account.isActive;
  const send = () => s.save('PATCH', `/users/${account.id}`, { name: name.trim(), role: roleChanged ? role : undefined, isActive: active !== account.isActive ? active : undefined }, onDone);

  if (ask === 'save') {
    return <Confirm danger={deactivating} title={deactivating ? t.users.deactivateTitle : t.users.roleTitle} body={deactivating ? t.users.deactivateBody : t.users.roleBody} busy={s.busy} error={s.error} onCancel={() => { setAsk(null); s.reset(); }} onConfirm={send} />;
  }
  if (ask === 'reset') {
    return (
      <Confirm danger title={t.users.resetTitle} body={t.users.resetBody} confirmLabel={t.users.reset} busy={s.busy} error={s.error} onCancel={() => { setAsk(null); setTemp(''); s.reset(); }}
        onConfirm={() => s.save('POST', `/users/${account.id}/reset-password`, { newPassword: temp }, onDone)}>
        <Field label={t.users.newTemp} hint={t.users.tempHint} errors={s.fields.newPassword}>{(p) => <input {...p} dir="ltr" autoComplete="new-password" value={temp} onChange={(e) => setTemp(e.target.value)} className={INPUT} />}</Field>
      </Confirm>
    );
  }
  return (
    <Modal title={`${t.users.editTitle} · ${account.email}`} onClose={onClose}
      footer={<><button type="button" className={BTN_QUIET} onClick={onClose}>{t.common.cancel}</button><button type="submit" form="account-edit" className={BTN_PRIMARY} disabled={s.busy || !dirty || !name.trim()}>{s.busy && <Spinner />}{t.common.save}</button></>}>
      <form id="account-edit" className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (roleChanged || deactivating) setAsk('save'); else void send(); }}>
        <Field label={t.users.name} errors={s.fields.name}>{(p) => <input {...p} maxLength={80} value={name} onChange={(e) => setName(e.target.value)} className={INPUT} />}</Field>
        <Field label={t.users.role} errors={s.fields.role}>{(p) => <RoleSelect {...p} roles={roles} value={role} onChange={setRole} disabled={self} />}</Field>
        <label className="flex min-h-[44px] cursor-pointer items-center gap-3 text-[0.95rem] font-medium">
          <input type="checkbox" checked={active} disabled={self} onChange={(e) => setActive(e.target.checked)} className="h-5 w-5 accent-[rgb(var(--gold))]" />
          {t.users.active}
        </label>
        {s.error && <Notice tone="error">{s.error}</Notice>}
        {!self && (
          <div className="flex flex-wrap gap-2.5 border-t border-line/20 pt-4">
            <button type="button" className={BTN_DANGER} onClick={() => { s.reset(); setAsk('reset'); }}>{t.users.reset}</button>
            {account.lockedOut && <button type="button" className={BTN_QUIET} disabled={s.busy} onClick={() => s.save('POST', `/users/${account.id}/unlock`, undefined, onDone)}>{t.users.unlock}</button>}
          </div>
        )}
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------- Activity log
type Entry = { id: number; atUtc: string; actorEmail: string; action: string; entityType: string; entityId: string; changes: Record<string, [unknown, unknown]>; ip: string | null };
const show = (v: unknown) => (v === null || v === undefined || v === '' ? '—' : typeof v === 'object' ? JSON.stringify(v) : String(v));

export function ActivityPage() {
  const t = useAdminText();
  const f = useFormat();
  const [open, setOpen] = useState<Entry | null>(null);
  const columns: Column<Entry>[] = [
    { key: 'when', header: t.activity.when, cell: (e) => <span className="whitespace-nowrap">{f.dateTime(e.atUtc)}</span> },
    { key: 'action', header: t.activity.action, cell: (e) => <span className="font-semibold">{t.activity.actions[e.action] ?? e.action}</span> },
    { key: 'who', header: t.activity.who, wide: true, cell: (e) => <LTR>{e.actorEmail || '—'}</LTR> },
    { key: 'target', header: t.activity.target, wide: true, cell: (e) => (<><span className="block">{t.activity.types[e.entityType] ?? e.entityType}</span><span className="block max-w-[22ch] truncate text-[0.82rem] text-muted"><LTR>{e.entityId}</LTR></span></>) },
  ];
  return (
    <>
      <PageHead title={t.activity.title} lead={t.activity.lead} />
      <DataTable<Entry> path="/audit-logs" columns={columns} rowKey={(e) => String(e.id)} rowLabel={(e) => t.activity.actions[e.action] ?? e.action} onRow={setOpen}
        filters={[{ key: 'entityType', label: t.activity.type, options: options(t.activity.types) }, { kind: 'date', key: 'from', label: t.activity.from }, { kind: 'date', key: 'to', label: t.activity.to }]} />
      {open && (
        <Modal wide title={t.activity.actions[open.action] ?? open.action} onClose={() => setOpen(null)}>
          <dl>
            <Row label={t.activity.when}>{f.dateTime(open.atUtc)} <span className="font-normal text-muted">(<LTR>{open.atUtc.replace('T', ' ').slice(0, 19)} UTC</LTR>)</span></Row>
            <Row label={t.activity.who}><LTR>{open.actorEmail || '—'}</LTR></Row>
            <Row label={t.activity.action}><LTR>{open.action}</LTR></Row>
            <Row label={t.activity.target}>{t.activity.types[open.entityType] ?? open.entityType} · <LTR>{open.entityId || '—'}</LTR></Row>
            <Row label={t.activity.ip}><LTR>{open.ip ?? '—'}</LTR></Row>
          </dl>
          <h3 className="mb-2 mt-5 font-display text-[1rem] font-bold">{t.activity.changes}</h3>
          {Object.keys(open.changes ?? {}).length === 0 ? <p className="text-[0.92rem] text-muted">{t.activity.noChanges}</p> : (
            <div className="overflow-x-auto rounded-xl border border-line/25">
              <table className="w-full text-[0.9rem]">
                <thead><tr className="border-b border-line/20 text-[0.76rem] uppercase tracking-wide text-muted"><th className="px-3 py-2 text-start"></th><th className="px-3 py-2 text-start font-semibold">{t.activity.before}</th><th className="px-3 py-2 text-start font-semibold">{t.activity.after}</th></tr></thead>
                <tbody>{Object.entries(open.changes).map(([field, [before, after]]) => (
                  <tr key={field} className="border-b border-line/10 last:border-0"><th scope="row" className="px-3 py-2 text-start font-semibold"><LTR>{field}</LTR></th><td className="break-words px-3 py-2 text-muted" dir="auto">{show(before)}</td><td className="break-words px-3 py-2" dir="auto">{show(after)}</td></tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </Modal>
      )}
    </>
  );
}
