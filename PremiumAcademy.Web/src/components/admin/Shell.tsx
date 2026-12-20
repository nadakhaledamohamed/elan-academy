'use client';

import { createContext, useContext, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Activity, CalendarCheck, ChevronDown, CreditCard, ExternalLink, LayoutDashboard, LogOut, Mail, Menu, Tags, UserCog, Users, X } from 'lucide-react';
import { Link, usePathname, useRouter } from '@/i18n/navigation';
import { cn } from '@/lib/cn';
import { can, currentUser, reloadUser, signOut, subscribe, type AdminUser } from '@/lib/admin/client';
import { BrandImage } from '@/components/layout/Logo';
import { LocaleSwitch, ThemeToggle } from '@/components/layout/Controls';
import { Spinner } from './ui';
import { useAdminText } from './text';
import { ChangePasswordCard } from './Account';

const UserContext = createContext<AdminUser | null>(null);
/** The signed-in admin. Only for choosing what to show: the API decides what is allowed. */
export function useAdmin(): AdminUser {
  const user = useContext(UserContext);
  if (!user) throw new Error('useAdmin needs a signed-in admin');
  return user;
}

const clean = (path: string) => (path.length > 1 ? path.replace(/\/+$/, '') : path);

export function AdminRoot({ children }: { children: ReactNode }) {
  const t = useAdminText();
  const router = useRouter();
  const path = clean(usePathname());
  const user = useSyncExternalStore(subscribe, currentUser, () => null);
  const [mounted, setMounted] = useState(false);
  const checked = useRef(false);
  const onLogin = path === '/admin/login';

  useEffect(() => setMounted(true), []);
  // Ask the server who this is once per visit: a stale or revoked session ends here.
  useEffect(() => {
    if (!mounted || checked.current || !user) return;
    checked.current = true;
    void reloadUser();
  }, [mounted, user]);
  useEffect(() => {
    if (!mounted) return;
    if (!user && !onLogin) router.replace('/admin/login');
    if (user && onLogin) router.replace('/admin');
  }, [mounted, user, onLogin, router]);

  if (onLogin) return <div className="admin-area">{!mounted || user ? <Waiting label={t.common.unsaved} /> : children}</div>;
  if (!mounted || !user) return <Waiting label={t.common.unsaved} />;
  return (
    <UserContext.Provider value={user}>
      <Frame user={user}>{user.mustChangePassword ? <ChangePasswordCard forced /> : children}</Frame>
    </UserContext.Provider>
  );
}

function Waiting({ label }: { label: string }) {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center gap-3 text-muted" role="status">
      <Spinner />
      <span>{label}</span>
    </div>
  );
}

function Frame({ user, children }: { user: AdminUser; children: ReactNode }) {
  const t = useAdminText();
  const path = clean(usePathname());
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);

  const items = [
    { href: '/admin', label: t.nav.overview, icon: LayoutDashboard, show: true },
    { href: '/admin/bookings', label: t.nav.bookings, icon: CalendarCheck, show: can(user, 'bookings.read') },
    { href: '/admin/messages', label: t.nav.messages, icon: Mail, show: can(user, 'messages.read') },
    { href: '/admin/orders', label: t.nav.orders, icon: CreditCard, show: can(user, 'orders.read') },
    { href: '/admin/plans', label: t.nav.plans, icon: Tags, show: can(user, 'catalog.read') },
    { href: '/admin/users', label: t.nav.users, icon: Users, show: can(user, 'users.manage') },
    { href: '/admin/activity', label: t.nav.activity, icon: Activity, show: can(user, 'audit.read') },
    { href: '/admin/account', label: t.nav.account, icon: UserCog, show: true },
  ].filter((i) => i.show && !user.mustChangePassword);

  const nav = (
    <nav aria-label={t.panel} className="flex flex-1 flex-col gap-1 overflow-y-auto p-3" data-lenis-prevent>
      {items.map(({ href, label, icon: Icon }) => {
        const active = href === '/admin' ? path === '/admin' : path.startsWith(href);
        return (
          <Link key={href} href={href} aria-current={active ? 'page' : undefined} className={cn('flex min-h-[44px] items-center gap-3 rounded-xl px-3.5 text-[0.93rem] font-medium transition', active ? 'bg-gold/15 font-semibold text-ink ring-1 ring-gold/35' : 'text-muted hover:bg-ink/5 hover:text-ink')}>
            <Icon size={18} aria-hidden="true" className={active ? 'text-gold' : ''} />
            {label}
          </Link>
        );
      })}
      <Link href="/" className="mt-auto flex min-h-[44px] items-center gap-3 rounded-xl px-3.5 text-[0.9rem] font-medium text-muted hover:bg-ink/5 hover:text-ink">
        <ExternalLink size={17} aria-hidden="true" className="rtl:-scale-x-100" />
        {t.nav.site}
      </Link>
    </nav>
  );
  const brand = (
    <Link href="/admin" className="flex items-center gap-3 px-5 py-4">
      <BrandImage part="mark" className="h-9 w-auto" />
      <span className="leading-tight">
        <span className="block font-display text-[1rem] font-bold">{t.brand}</span>
        <span className="block text-[0.76rem] font-medium text-muted">{t.panel}</span>
      </span>
    </Link>
  );

  return (
    <div className="admin-area min-h-[100dvh] lg:ps-[264px]">
      <a href="#admin-main" className="sr-only focus:not-sr-only focus:fixed focus:start-3 focus:top-3 focus:z-[95] focus:rounded-lg focus:bg-card focus:px-4 focus:py-2">{t.skip}</a>
      <aside className="glass fixed inset-y-0 start-0 z-40 hidden w-[264px] flex-col border-y-0 border-s-0 lg:flex">
        {brand}
        {nav}
      </aside>

      {open && (
        <div className="fixed inset-0 z-[80] lg:hidden">
          <button type="button" aria-label={t.nav.close} className="absolute inset-0 bg-black/55" onClick={() => setOpen(false)} />
          <aside className="sheet absolute inset-y-0 start-0 flex w-[280px] max-w-[86vw] flex-col">
            <div className="flex items-center justify-between pe-3">
              {brand}
              <button type="button" aria-label={t.nav.close} onClick={() => setOpen(false)} className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-ink/10"><X size={18} aria-hidden="true" /></button>
            </div>
            {nav}
          </aside>
        </div>
      )}

      <header className="glass sticky top-0 z-30 flex h-[60px] items-center gap-2 border-x-0 border-t-0 px-3 sm:px-5">
        <button type="button" aria-label={t.nav.menu} aria-expanded={open} onClick={() => setOpen(true)} className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-ink/10 lg:hidden">
          <Menu size={20} aria-hidden="true" />
        </button>
        <span className="font-display text-[0.98rem] font-bold lg:hidden">{t.panel}</span>
        <div className="ms-auto flex items-center gap-1">
          <LocaleSwitch />
          <ThemeToggle />
          <ProfileMenu user={user} />
        </div>
      </header>

      <div id="admin-main" className="mx-auto w-full max-w-[1180px] px-4 py-7 sm:px-6 lg:px-8">{children}</div>
    </div>
  );
}

function ProfileMenu({ user }: { user: AdminUser }) {
  const t = useAdminText();
  const [open, setOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc); };
  }, [open]);
  const initials = user.name.trim().split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase() || '?';
  return (
    <div ref={box} className="relative">
      <button type="button" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="flex h-11 items-center gap-2 rounded-full ps-1.5 pe-2.5 hover:bg-ink/10">
        <span aria-hidden="true" className="flex h-8 w-8 items-center justify-center rounded-full bg-gold/20 text-[0.8rem] font-bold text-gold ring-1 ring-gold/40">{initials}</span>
        <span className="hidden max-w-[140px] truncate text-[0.9rem] font-semibold sm:block">{user.name}</span>
        <ChevronDown size={15} aria-hidden="true" />
      </button>
      {open && (
        <div role="menu" className="sheet absolute end-0 top-[calc(100%+8px)] z-50 w-[250px] rounded-2xl p-2 !shadow-2xl">
          <div className="border-b border-line/20 px-3 pb-3 pt-2">
            <p className="truncate font-semibold">{user.name}</p>
            <p className="truncate text-[0.84rem] text-muted" dir="ltr">{user.email}</p>
            <p className="mt-1 text-[0.8rem] font-semibold text-gold">{t.role[user.role] ?? user.role}</p>
          </div>
          {!user.mustChangePassword && (
            <Link role="menuitem" href="/admin/account" onClick={() => setOpen(false)} className="mt-1 flex min-h-[42px] items-center gap-2.5 rounded-xl px-3 text-[0.92rem] font-medium hover:bg-ink/10">
              <UserCog size={17} aria-hidden="true" />
              {t.nav.account}
            </Link>
          )}
          <button role="menuitem" type="button" disabled={leaving} onClick={async () => { setLeaving(true); await signOut(); }} className="flex min-h-[42px] w-full items-center gap-2.5 rounded-xl px-3 text-start text-[0.92rem] font-medium hover:bg-ink/10">
            {leaving ? <Spinner /> : <LogOut size={17} aria-hidden="true" className="rtl:-scale-x-100" />}
            {t.common.signOut}
          </button>
        </div>
      )}
    </div>
  );
}
