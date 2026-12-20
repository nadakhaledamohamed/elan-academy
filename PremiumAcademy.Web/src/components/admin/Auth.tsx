'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, KeyRound, ShieldCheck } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { apiEnabled } from '@/lib/api';
import { createFirstOwner, setupStatus, signIn } from '@/lib/admin/client';
import { BrandImage } from '@/components/layout/Logo';
import { LocaleSwitch, ThemeToggle } from '@/components/layout/Controls';
import { BTN_PRIMARY, CARD, Field, INPUT, Notice, Spinner } from './ui';
import { useAdminText } from './text';

type Mode = 'checking' | 'login' | 'setup';

export function LoginPage() {
  const t = useAdminText();
  const [mode, setMode] = useState<Mode>(apiEnabled ? 'checking' : 'login');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!apiEnabled) return;
    let live = true;
    setupStatus().then((res) => {
      if (live) setMode(res.ok && res.data.setupRequired ? 'setup' : 'login');
    });
    return () => { live = false; };
  }, []);

  return (
    <div className="flex min-h-[100dvh] flex-col">
      <div className="flex items-center justify-between px-4 py-3 sm:px-6">
        <Link href="/" className="inline-flex min-h-[44px] items-center gap-2 rounded-full px-3 text-[0.9rem] font-medium text-muted hover:text-ink">
          <ArrowLeft size={16} aria-hidden="true" className="rtl:rotate-180" />
          {t.login.back}
        </Link>
        <div className="flex items-center gap-1">
          <LocaleSwitch />
          <ThemeToggle />
        </div>
      </div>
      <div className="flex flex-1 items-center justify-center px-4 pb-16 pt-4">
        <div className={`${CARD} w-full max-w-[440px] p-6 sm:p-8`}>
          <div className="mb-6 flex flex-col items-center text-center">
            <BrandImage part="mark" className="h-16" />
            <p className="mt-3 text-[0.8rem] font-semibold uppercase tracking-[0.18em] text-gold">{t.brand} · {t.panel}</p>
          </div>
          {!apiEnabled ? (
            <Notice tone="error">{t.login.noApi}</Notice>
          ) : mode === 'checking' ? (
            <p role="status" className="flex items-center justify-center gap-3 py-8 text-muted"><Spinner />{t.login.waking}</p>
          ) : mode === 'setup' ? (
            <SetupForm onDone={(message) => { setNotice(message); setMode('login'); }} />
          ) : (
            <LoginForm notice={notice} />
          )}
        </div>
      </div>
    </div>
  );
}

function LoginForm({ notice }: { notice: string }) {
  const t = useAdminText();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [step, setStep] = useState<'password' | 'code' | 'recovery'>('password');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    const res = await signIn(email.trim(), password, step === 'code' ? code : undefined, step === 'recovery' ? code : undefined);
    setBusy(false);
    if (res.ok) return; // the layout notices the new session and opens the panel
    if (res.status === 401 && res.problem.code === 'two_factor_required') { setStep('code'); setCode(''); return; }
    if (res.status === 401 && res.problem.code === 'two_factor_invalid') { setError(t.login.wrongCode); return; }
    if (res.status === 401 || res.status === 400) { setError(t.login.wrong); setStep('password'); setCode(''); return; }
    setError(res.status === 429 ? t.login.rate : t.login.unreachable);
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div>
        <h1 className="font-display text-[1.45rem] font-bold">{t.login.title}</h1>
        <p className="mt-1 text-[0.92rem] text-muted">{step === 'password' ? t.login.lead : t.login.codeLead}</p>
      </div>
      {notice && <Notice tone="ok">{notice}</Notice>}
      {step === 'password' ? (
        <>
          <Field label={t.login.email}>{(p) => <input {...p} type="email" autoComplete="username" required dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} className={INPUT} />}</Field>
          <Field label={t.login.password}>{(p) => <input {...p} type="password" autoComplete="current-password" required dir="ltr" value={password} onChange={(e) => setPassword(e.target.value)} className={INPUT} />}</Field>
        </>
      ) : (
        <>
          <Field label={step === 'code' ? t.login.code : t.login.recovery}>
            {(p) => <input {...p} autoFocus dir="ltr" inputMode={step === 'code' ? 'numeric' : 'text'} autoComplete="one-time-code" maxLength={step === 'code' ? 7 : 40} value={code} onChange={(e) => setCode(e.target.value)} className={`${INPUT} tracking-[0.3em]`} />}
          </Field>
          <button type="button" className="text-[0.88rem] font-semibold text-gold underline-offset-4 hover:underline" onClick={() => { setStep(step === 'code' ? 'recovery' : 'code'); setCode(''); setError(''); }}>
            {step === 'code' ? t.login.useRecovery : t.login.useCode}
          </button>
        </>
      )}
      {error && <Notice tone="error">{error}</Notice>}
      <button type="submit" disabled={busy || !email || !password || (step !== 'password' && !code)} className={`${BTN_PRIMARY} w-full`}>
        {busy ? <Spinner /> : step === 'password' ? <KeyRound size={17} aria-hidden="true" /> : <ShieldCheck size={17} aria-hidden="true" />}
        {busy ? t.login.working : t.login.submit}
      </button>
    </form>
  );
}

function SetupForm({ onDone }: { onDone: (message: string) => void }) {
  const t = useAdminText();
  const [key, setKey] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fields, setFields] = useState<Record<string, string[]>>({});

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    setFields({});
    const res = await createFirstOwner(key, email.trim(), name.trim(), password);
    setBusy(false);
    if (res.ok) return onDone(t.setup.done);
    if (res.status === 409) return onDone(t.setup.exists);
    if (res.status === 400 && res.problem.errors) return setFields(res.problem.errors);
    setError(res.status === 401 ? t.setup.badKey : res.status === 503 ? t.setup.off : res.status === 429 ? t.login.rate : t.login.unreachable);
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div>
        <h1 className="font-display text-[1.45rem] font-bold">{t.setup.title}</h1>
        <p className="mt-1 text-[0.92rem] text-muted">{t.setup.lead}</p>
      </div>
      <Field label={t.setup.key}>{(p) => <input {...p} type="password" autoComplete="off" required dir="ltr" value={key} onChange={(e) => setKey(e.target.value)} className={INPUT} />}</Field>
      <Field label={t.setup.name} errors={fields.name}>{(p) => <input {...p} autoComplete="name" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} className={INPUT} />}</Field>
      <Field label={t.login.email} errors={fields.email}>{(p) => <input {...p} type="email" autoComplete="username" required dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} className={INPUT} />}</Field>
      <Field label={t.login.password} hint={t.setup.passwordHint} errors={fields.password}>{(p) => <input {...p} type="password" autoComplete="new-password" required dir="ltr" value={password} onChange={(e) => setPassword(e.target.value)} className={INPUT} />}</Field>
      {error && <Notice tone="error">{error}</Notice>}
      <button type="submit" disabled={busy || !key || !name || !email || !password} className={`${BTN_PRIMARY} w-full`}>
        {busy && <Spinner />}
        {busy ? t.setup.working : t.setup.submit}
      </button>
    </form>
  );
}
