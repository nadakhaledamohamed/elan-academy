'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useLocale } from 'next-intl';
import { AlertTriangle, CheckCircle2, Loader2, X } from 'lucide-react';
import { cn } from '@/lib/cn';
import type { Problem } from '@/lib/admin/client';
import { useAdminText } from './text';

export const BTN = 'inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl px-4 text-[0.9rem] font-semibold transition disabled:cursor-not-allowed disabled:opacity-50';
export const BTN_PRIMARY = cn(BTN, 'btn-gold relative overflow-hidden');
export const BTN_QUIET = cn(BTN, 'border border-line/30 bg-card/40 text-ink hover:border-gold/60');
export const BTN_DANGER = cn(BTN, 'border border-[#d9654f]/50 text-[#c2452d] hover:bg-[#d9654f]/10 [[data-theme=dark]_&]:text-[#ff9c85]');
export const INPUT = 'field !rounded-xl !py-2.5 !text-[0.95rem]';
export const CARD = 'glass rounded-2xl';

export function useFormat() {
  const locale = useLocale();
  const tag = locale === 'ar' ? 'ar-EG' : 'en-GB';
  return {
    locale,
    /** Shown in the admin's own time zone; the API keeps every time in UTC. */
    dateTime: (iso: string | null | undefined) => (iso ? new Intl.DateTimeFormat(tag, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso)) : '—'),
    date: (iso: string | null | undefined) => (iso ? new Intl.DateTimeFormat(tag, { dateStyle: 'medium' }).format(new Date(iso)) : '—'),
    money: (usd: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(usd),
  };
}

const TONES: Record<string, string> = {
  good: 'bg-accent/15 text-accent border-accent/30',
  warn: 'bg-gold/15 text-gold border-gold/40',
  bad: 'bg-[#d9654f]/12 text-[#c2452d] border-[#d9654f]/40 [[data-theme=dark]_&]:text-[#ff9c85]',
  idle: 'bg-ink/5 text-muted border-line/25',
  info: 'bg-ink/10 text-ink border-line/30',
};
export function Badge({ tone = 'info', children }: { tone?: keyof typeof TONES | string; children: ReactNode }) {
  return <span className={cn('inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[0.78rem] font-semibold', TONES[tone] ?? TONES.info)}>{children}</span>;
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 size={18} aria-hidden="true" className={cn('animate-spin', className)} />;
}

export function Notice({ tone, children }: { tone: 'error' | 'ok'; children: ReactNode }) {
  const Icon = tone === 'error' ? AlertTriangle : CheckCircle2;
  return (
    <p role={tone === 'error' ? 'alert' : 'status'} className={cn('flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-[0.9rem] font-medium', tone === 'error' ? TONES.bad : TONES.good)}>
      <Icon size={17} aria-hidden="true" className="mt-0.5 shrink-0" />
      <span>{children}</span>
    </p>
  );
}

export function PageHead({ title, lead, action }: { title: string; lead?: string; action?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="font-display text-[1.6rem] font-bold leading-tight sm:text-[1.9rem]">{title}</h1>
        {lead && <p className="mt-1.5 max-w-2xl text-[0.95rem] text-muted">{lead}</p>}
      </div>
      {action}
    </div>
  );
}

export function Field({ label, hint, errors, children }: { label: string; hint?: string; errors?: string[]; children: (props: { id: string; 'aria-invalid'?: boolean; 'aria-describedby'?: string }) => ReactNode }) {
  const id = useId();
  const bad = !!errors?.length;
  return (
    <div>
      <label htmlFor={id} className="field-label !mb-1.5">{label}</label>
      {children({ id, 'aria-invalid': bad || undefined, 'aria-describedby': bad ? `${id}-e` : hint ? `${id}-h` : undefined })}
      {hint && !bad && <p id={`${id}-h`} className="mt-1.5 text-[0.82rem] text-muted">{hint}</p>}
      {bad && <p id={`${id}-e`} className="field-error !mt-1.5">{errors!.join(' ')}</p>}
    </div>
  );
}

/** The API's own words for what was wrong, falling back to a general line. */
export function useProblemText() {
  const t = useAdminText();
  return (status: number, problem: Problem) => {
    if (status === 0 || status >= 500) return t.common.errorServer;
    if (status === 429) return t.common.rate;
    if (status === 403) return t.common.forbidden;
    if (status === 401) return t.common.sessionEnded;
    if (problem.errors) return '';
    return problem.title || t.common.failed;
  };
}

export function Modal({ title, onClose, children, footer, wide, side }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean; side?: boolean }) {
  const t = useAdminText();
  const [ready, setReady] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    setReady(true);
    const before = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close.current();
      if (e.key !== 'Tab' || !panel.current) return;
      const items = panel.current.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled])');
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey);
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.documentElement.style.overflow = '';
      before?.focus?.();
    };
  }, []);
  useEffect(() => {
    if (ready) panel.current?.focus();
  }, [ready]);

  if (!ready) return null;
  return createPortal(
    <div className={cn('fixed inset-0 z-[90] flex', side ? 'justify-end' : 'items-end justify-center p-0 sm:items-center sm:p-6')}>
      <button type="button" aria-label={t.common.close} tabIndex={-1} onClick={onClose} className="absolute inset-0 cursor-default bg-black/55 backdrop-blur-[2px]" />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={cn(
          'sheet relative flex max-h-[100dvh] w-full flex-col outline-none',
          side ? 'h-[100dvh] max-w-[560px] sm:rounded-s-3xl' : cn('rounded-t-3xl sm:max-h-[90dvh] sm:rounded-3xl', wide ? 'sm:max-w-[720px]' : 'sm:max-w-[480px]'),
        )}
      >
        <div className="flex items-center justify-between gap-4 border-b border-line/20 px-5 py-4 sm:px-6">
          <h2 id={titleId} className="font-display text-[1.15rem] font-bold">{title}</h2>
          <button type="button" onClick={onClose} aria-label={t.common.close} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full hover:bg-ink/10">
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <div data-lenis-prevent className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2.5 border-t border-line/20 px-5 py-4 sm:px-6">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

export function Confirm({ title, body, confirmLabel, danger, busy, error, onConfirm, onCancel, children }: {
  title: string; body?: string; confirmLabel?: string; danger?: boolean; busy?: boolean; error?: string; onConfirm: () => void; onCancel: () => void; children?: ReactNode;
}) {
  const t = useAdminText();
  return (
    <Modal
      title={title}
      onClose={onCancel}
      footer={
        <>
          <button type="button" className={BTN_QUIET} onClick={onCancel} disabled={busy}>{t.common.cancel}</button>
          <button type="button" className={danger ? BTN_DANGER : BTN_PRIMARY} onClick={onConfirm} disabled={busy}>
            {busy && <Spinner />}
            {confirmLabel ?? t.common.confirm}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        {body && <p className="text-[0.95rem] text-muted">{body}</p>}
        {children}
        {error && <Notice tone="error">{error}</Notice>}
      </div>
    </Modal>
  );
}

export function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(0,9.5rem)_minmax(0,1fr)] gap-3 border-b border-line/15 py-2.5 text-[0.93rem] last:border-0">
      <dt className="text-muted">{label}</dt>
      <dd className="min-w-0 break-words font-medium">{children}</dd>
    </div>
  );
}
