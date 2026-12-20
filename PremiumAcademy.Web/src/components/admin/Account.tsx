'use client';

import { useState, type FormEvent } from 'react';
import { Check, Copy, ShieldCheck, ShieldOff, Smartphone } from 'lucide-react';
import { admin, currentUser, reloadUser } from '@/lib/admin/client';
import { Badge, BTN_DANGER, BTN_PRIMARY, BTN_QUIET, CARD, Confirm, Field, INPUT, Modal, Notice, PageHead, Row, Spinner, useProblemText } from './ui';
import { useAdminText } from './text';

/** Also shown alone, before anything else, when an Owner set this admin's password. */
export function ChangePasswordCard({ forced }: { forced?: boolean }) {
  const t = useAdminText();
  const problemText = useProblemText();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fields, setFields] = useState<Record<string, string[]>>({});
  const [done, setDone] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    setFields({});
    setDone(false);
    const res = await admin('POST', '/me/password', { currentPassword: current, newPassword: next });
    setBusy(false);
    if (!res.ok) {
      setFields(res.problem.errors ?? {});
      setError(problemText(res.status, res.problem));
      return;
    }
    setCurrent('');
    setNext('');
    setDone(true);
    await reloadUser();
  }

  return (
    <form onSubmit={submit} noValidate className={`${CARD} ${forced ? 'mx-auto mt-6 max-w-[480px]' : ''} space-y-4 p-5 sm:p-6`}>
      <div>
        <h2 className="font-display text-[1.15rem] font-bold">{forced ? t.account.must : t.account.password}</h2>
        {forced && <p className="mt-1 text-[0.92rem] text-muted">{t.account.mustLead}</p>}
      </div>
      <Field label={t.account.current} errors={fields.currentPassword}>{(p) => <input {...p} type="password" autoComplete="current-password" dir="ltr" value={current} onChange={(e) => setCurrent(e.target.value)} className={INPUT} />}</Field>
      <Field label={t.account.next} hint={t.account.nextHint} errors={fields.newPassword}>{(p) => <input {...p} type="password" autoComplete="new-password" dir="ltr" value={next} onChange={(e) => setNext(e.target.value)} className={INPUT} />}</Field>
      {error && <Notice tone="error">{error}</Notice>}
      {done && <Notice tone="ok">{t.account.changed}</Notice>}
      <button type="submit" disabled={busy || !current || !next} className={BTN_PRIMARY}>
        {busy && <Spinner />}
        {busy ? t.common.saving : t.account.change}
      </button>
    </form>
  );
}

function CopyButton({ text }: { text: string }) {
  const t = useAdminText();
  const [copied, setCopied] = useState(false);
  return (
    <button type="button" className={BTN_QUIET} onClick={async () => { try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch {} }}>
      {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
      {copied ? t.common.copied : t.common.copy}
    </button>
  );
}

function TwoFactorCard() {
  const t = useAdminText();
  const problemText = useProblemText();
  const user = currentUser()!;
  const [setup, setSetup] = useState<{ sharedKey: string; otpauthUri: string } | null>(null);
  const [code, setCode] = useState('');
  const [codes, setCodes] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [disabling, setDisabling] = useState(false);
  const [password, setPassword] = useState('');

  async function start() {
    setBusy(true);
    setError('');
    const res = await admin<{ sharedKey: string; otpauthUri: string }>('POST', '/me/2fa/setup');
    setBusy(false);
    if (res.ok) setSetup(res.data);
    else setError(problemText(res.status, res.problem));
  }
  async function enable(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const res = await admin<{ recoveryCodes: string[] }>('POST', '/me/2fa/enable', { code });
    setBusy(false);
    if (!res.ok) return setError(res.status === 400 ? t.account.badCode : problemText(res.status, res.problem));
    setSetup(null);
    setCode('');
    setCodes(res.data.recoveryCodes);
  }
  async function disable() {
    setBusy(true);
    setError('');
    const res = await admin('POST', '/me/2fa/disable', { password });
    setBusy(false);
    if (!res.ok) return setError(res.status === 400 ? t.login.wrong : problemText(res.status, res.problem));
    setDisabling(false);
    setPassword('');
    await reloadUser();
  }

  const grouped = setup?.sharedKey.replace(/(.{4})/g, '$1 ').trim().toUpperCase();
  return (
    <section className={`${CARD} space-y-4 p-5 sm:p-6`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-[1.15rem] font-bold">{t.account.twoFactor}</h2>
        <Badge tone={user.twoFactorEnabled ? 'good' : 'idle'}>{user.twoFactorEnabled ? t.account.on : t.account.off}</Badge>
      </div>
      <p className="text-[0.92rem] text-muted">{t.account.twoLead}</p>
      {error && !disabling && <Notice tone="error">{error}</Notice>}

      {user.twoFactorEnabled ? (
        <button type="button" className={BTN_DANGER} onClick={() => { setError(''); setDisabling(true); }}>
          <ShieldOff size={16} aria-hidden="true" />
          {t.account.disable}
        </button>
      ) : !setup ? (
        <button type="button" className={BTN_PRIMARY} onClick={start} disabled={busy}>
          {busy ? <Spinner /> : <ShieldCheck size={16} aria-hidden="true" />}
          {t.account.start}
        </button>
      ) : (
        <form onSubmit={enable} className="space-y-4 rounded-xl border border-line/25 p-4">
          <p className="text-[0.9rem] text-muted">{t.account.keyLead}</p>
          <div>
            <p className="field-label !mb-1.5">{t.account.key}</p>
            <div className="flex flex-wrap items-center gap-2.5">
              <code dir="ltr" className="select-all rounded-lg bg-ink/10 px-3 py-2 text-[0.95rem] font-semibold tracking-wider">{grouped}</code>
              <CopyButton text={setup.sharedKey} />
              <a href={setup.otpauthUri} className={BTN_QUIET}><Smartphone size={16} aria-hidden="true" />{t.account.openApp}</a>
            </div>
          </div>
          <Field label={t.account.enterCode}>{(p) => <input {...p} dir="ltr" inputMode="numeric" autoComplete="one-time-code" maxLength={7} value={code} onChange={(e) => setCode(e.target.value)} className={`${INPUT} max-w-[200px] tracking-[0.3em]`} />}</Field>
          <div className="flex gap-2.5">
            <button type="submit" className={BTN_PRIMARY} disabled={busy || code.trim().length < 6}>{busy && <Spinner />}{t.account.turnOn}</button>
            <button type="button" className={BTN_QUIET} onClick={() => { setSetup(null); setCode(''); setError(''); }}>{t.common.cancel}</button>
          </div>
        </form>
      )}

      {codes && (
        <Modal title={t.account.codesTitle} onClose={() => {}} footer={<button type="button" className={BTN_PRIMARY} onClick={async () => { setCodes(null); await reloadUser(); }}>{t.account.codesDone}</button>}>
          <p className="mb-4 text-[0.93rem] text-muted">{t.account.codesLead}</p>
          <ul dir="ltr" className="mb-4 grid grid-cols-2 gap-2 font-mono text-[0.95rem] font-semibold">
            {codes.map((c) => <li key={c} className="select-all rounded-lg bg-ink/10 px-3 py-2 text-center">{c}</li>)}
          </ul>
          <CopyButton text={codes.join('\n')} />
        </Modal>
      )}
      {disabling && (
        <Confirm title={t.account.disable} body={t.account.disableLead} danger busy={busy} error={error} confirmLabel={t.account.disable} onCancel={() => { setDisabling(false); setPassword(''); setError(''); }} onConfirm={disable}>
          <Field label={t.login.password}>{(p) => <input {...p} type="password" autoComplete="current-password" dir="ltr" value={password} onChange={(e) => setPassword(e.target.value)} className={INPUT} />}</Field>
        </Confirm>
      )}
    </section>
  );
}

export function AccountPage() {
  const t = useAdminText();
  const user = currentUser()!;
  return (
    <>
      <PageHead title={t.account.title} lead={t.account.lead} />
      <div className="grid gap-5 lg:grid-cols-2">
        <section className={`${CARD} p-5 sm:p-6`}>
          <h2 className="mb-2 font-display text-[1.15rem] font-bold">{t.account.profile}</h2>
          <dl>
            <Row label={t.users.name}>{user.name}</Row>
            <Row label={t.users.email}><bdi dir="ltr">{user.email}</bdi></Row>
            <Row label={t.users.role}>{t.role[user.role] ?? user.role}</Row>
          </dl>
        </section>
        <ChangePasswordCard />
        <TwoFactorCard />
      </div>
    </>
  );
}
