/**
 * Calls to PremiumAcademy.API. The address comes from NEXT_PUBLIC_API_URL; when it is empty the
 * site has no server and the forms fall back to opening WhatsApp or the visitor's email app.
 * Nothing secret belongs here: this code runs in the visitor's browser.
 */
export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? '').trim().replace(/\/+$/, '');
export const apiEnabled = API_URL.length > 0;

export type ApiFailure = 'validation' | 'rate' | 'unreachable' | 'server';
export type ApiResult<T> = { ok: true; data: T } | { ok: false; reason: ApiFailure };

export type BookingReceipt = { reference: string; status: string; notifications: { email: string; whatsapp: string } };
export type ContactReceipt = { status: string; notifications: { email: string; whatsapp: string } };

/** A free host may need most of a minute to wake up, so the wait is long and the button says "sending". */
const TIMEOUT_MS = 70_000;

export async function postJson<T>(path: string, body: unknown): Promise<ApiResult<T>> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${API_URL}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: ctl.signal,
    });
    if (res.status === 201) return { ok: true, data: (await res.json()) as T };
    if (res.status === 400) return { ok: false, reason: 'validation' };
    if (res.status === 429) return { ok: false, reason: 'rate' };
    return { ok: false, reason: 'server' };
  } catch {
    return { ok: false, reason: 'unreachable' };
  } finally {
    clearTimeout(timer);
  }
}

export type OrderLine = { course: string; plan: string; lessonsPerWeek: number; durationMinutes: number; priceUsd: number };
export type OrderReceipt = {
  reference: string;
  status: string;
  currency: string;
  totalUsd: number;
  items: OrderLine[];
  /** Needed to pay for this order. Kept in memory only, never stored. */
  paymentToken: string;
  payment: { paypal: { enabled: boolean; clientId: string | null; environment: string } };
};
export type OrderPaymentResult = { reference: string; status: 'paid' | 'payment_review' | string };

/** Like postJson, but hands back the HTTP status so the caller can tell a refusal from an outage. */
export async function postApi<T>(path: string, body: unknown): Promise<{ status: number; data: T | null }> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${API_URL}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: ctl.signal,
    });
    let data: T | null = null;
    try {
      data = (await res.json()) as T;
    } catch {}
    return { status: res.status, data: res.ok ? data : null };
  } catch {
    return { status: 0, data: null };
  } finally {
    clearTimeout(timer);
  }
}
