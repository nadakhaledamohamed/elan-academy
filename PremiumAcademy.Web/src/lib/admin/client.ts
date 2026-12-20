/**
 * The admin panel's connection to PremiumAcademy.API.
 *
 * Signing in gives a short-lived access token and a refresh token. Both live in memory and in
 * sessionStorage only (one browser tab, gone when it closes), never in localStorage or cookies.
 * When the access token runs out the refresh token is swapped for a new pair; if that fails the
 * admin is signed out. Nothing here is security: the API checks every request by itself.
 */
import { API_URL } from '@/lib/api';

export type AdminUser = {
  id: string;
  email: string;
  name: string;
  role: string;
  permissions: string[];
  twoFactorEnabled: boolean;
  mustChangePassword: boolean;
};
type Session = { accessToken: string; refreshToken: string; user: AdminUser };
type SessionResponse = Session & { expiresInSeconds: number };

export type Problem = { title?: string; detail?: string; code?: string; errors?: Record<string, string[]> };
export type AdminResult<T> =
  | { ok: true; status: number; data: T }
  | { ok: false; status: number; problem: Problem };
export type Paged<T> = { items: T[]; pageNumber: number; pageSize: number; total: number };

const KEY = 'taliah-admin-session';
const TIMEOUT_MS = 70_000; // a sleeping free host can take most of a minute to answer

let session: Session | null = null;
let loaded = false;
const listeners = new Set<() => void>();

function load() {
  if (loaded || typeof window === 'undefined') return;
  loaded = true;
  try {
    const raw = sessionStorage.getItem(KEY);
    if (raw) session = JSON.parse(raw) as Session;
  } catch {}
}
function store(next: Session | null) {
  session = next;
  try {
    if (next) sessionStorage.setItem(KEY, JSON.stringify(next));
    else sessionStorage.removeItem(KEY);
  } catch {}
  listeners.forEach((l) => l());
}

export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
export function currentUser(): AdminUser | null {
  load();
  return session?.user ?? null;
}
export function setUser(user: AdminUser) {
  if (session) store({ ...session, user });
}
export const can = (user: AdminUser | null, permission: string) => !!user && user.permissions.includes(permission);

async function raw<T>(method: string, path: string, body?: unknown, headers?: Record<string, string>): Promise<AdminResult<T>> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${API_URL}${path}`, {
      method,
      headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: ctl.signal,
      cache: 'no-store',
      credentials: 'omit',
    });
    let data: unknown = null;
    try {
      data = res.status === 204 ? null : await res.json();
    } catch {}
    if (res.ok) return { ok: true, status: res.status, data: data as T };
    return { ok: false, status: res.status, problem: (data as Problem) ?? {} };
  } catch {
    return { ok: false, status: 0, problem: {} };
  } finally {
    clearTimeout(timer);
  }
}

let refreshing: Promise<boolean> | null = null;
/** One refresh at a time, however many requests notice the expired token together. */
function refresh(): Promise<boolean> {
  refreshing ??= (async () => {
    const token = session?.refreshToken;
    if (!token) return false;
    const res = await raw<SessionResponse>('POST', '/api/admin/auth/refresh', { refreshToken: token });
    if (res.ok) {
      store({ accessToken: res.data.accessToken, refreshToken: res.data.refreshToken, user: res.data.user });
      return true;
    }
    // The server refused the token: the session is over. An outage (status 0, 5xx, 429) is not a refusal.
    if (res.status === 401 || res.status === 400) store(null);
    return false;
  })().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

/** A signed-in call to the admin API. */
export async function admin<T>(method: 'GET' | 'POST' | 'PUT' | 'PATCH', path: string, body?: unknown): Promise<AdminResult<T>> {
  load();
  if (!session) return { ok: false, status: 401, problem: {} };
  const call = () => raw<T>(method, `/api/admin${path}`, body, { Authorization: `Bearer ${session!.accessToken}` });
  let res = await call();
  if (!res.ok && res.status === 401 && (await refresh()) && session) res = await call();
  return res;
}

export const setupStatus = () => raw<{ setupRequired: boolean }>('GET', '/api/admin/auth/status');

export async function signIn(email: string, password: string, code?: string, recoveryCode?: string) {
  const res = await raw<SessionResponse>('POST', '/api/admin/auth/login', { email, password, code, recoveryCode });
  if (res.ok) store({ accessToken: res.data.accessToken, refreshToken: res.data.refreshToken, user: res.data.user });
  return res;
}

/** Creates the first Owner. The setup key is sent once and is never kept in the browser. */
export const createFirstOwner = (setupKey: string, email: string, name: string, password: string) =>
  raw<unknown>('POST', '/api/admin/auth/bootstrap', { email, name, password }, { 'X-Admin-Key': setupKey });

export async function signOut() {
  if (session) await raw('POST', '/api/admin/auth/logout', undefined, { Authorization: `Bearer ${session.accessToken}` });
  store(null);
}

export async function reloadUser() {
  const res = await admin<AdminUser>('GET', '/me');
  if (res.ok) setUser(res.data);
  return res;
}
