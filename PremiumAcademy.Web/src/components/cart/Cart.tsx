'use client';

import { useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Check, Pencil, ShoppingBag, Trash2, X } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { courses, durations, plans, type CourseSlug, type Duration } from '@/content/site';
import { coursePhotos } from '@/assets/courses';
import { MAX_CART_ITEMS, priceOf, useCart, type CartItem, type PickerPreset } from '@/lib/cart';
import { money } from '@/lib/money';
import { SpringNumber } from '@/components/motion';
import { cn } from '@/lib/cn';

const spring = { type: 'spring', stiffness: 320, damping: 34 } as const;

/** Escape closes; the page behind does not scroll; focus moves in and comes back out. */
function useOverlay(open: boolean, onClose: () => void) {
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const before = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const timer = setTimeout(() => panel.current?.focus(), 30);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key !== 'Tab' || !panel.current) return;
      const nodes = panel.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled])');
      if (!nodes.length) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === panel.current)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(timer);
      document.body.style.overflow = overflow;
      window.removeEventListener('keydown', onKey);
      before?.focus?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  return panel;
}

/** "2 lessons a week · 45 min" */
export function PlanLine({ item, className }: { item: Pick<CartItem, 'perWeek' | 'duration'>; className?: string }) {
  const t = useTranslations('fees');
  return <span className={className}>{t('perWeek', { count: item.perWeek })} · {t('minutes', { count: item.duration })}</span>;
}

/** Bag icon with the number of courses in the cart. Lives in the header. */
export function CartButton() {
  const t = useTranslations('cart');
  const { count, openDrawer, ready } = useCart();
  return (
    <button type="button" onClick={openDrawer} aria-label={t('open', { count })} className="relative flex h-11 w-11 items-center justify-center rounded-full hover:bg-white/10">
      <ShoppingBag size={19} aria-hidden="true" />
      <AnimatePresence>
        {ready && count > 0 && (
          <motion.span key={count} initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 20 }}
            className="absolute end-0.5 top-0.5 flex h-[19px] min-w-[19px] items-center justify-center rounded-full px-1 text-[0.7rem] font-bold text-[#1b1403]"
            style={{ background: 'linear-gradient(135deg, var(--gold-hi), var(--gold-lo))' }} aria-hidden="true">
            {count}
          </motion.span>
        )}
      </AnimatePresence>
    </button>
  );
}

/** Opens the plan chooser for a course (or with no course chosen yet). */
export function AddToCartButton({ preset, className, label, compact }: { preset?: PickerPreset; className?: string; label?: string; compact?: boolean }) {
  const t = useTranslations('cart');
  const { items, openPicker } = useCart();
  const inCart = !!preset?.course && items.some((i) => i.course === preset.course);
  const current = items.find((i) => i.course === preset?.course);
  return (
    <button type="button" onClick={() => openPicker(current ?? preset)} className={cn(compact ? '' : 'btn btn-gold', className)} aria-label={compact ? (label ?? t('add')) : undefined}>
      {inCart ? <Check size={compact ? 17 : 18} aria-hidden="true" /> : <ShoppingBag size={compact ? 17 : 18} aria-hidden="true" />}
      {!compact && (inCart ? t('inCart') : (label ?? t('add')))}
    </button>
  );
}

/** Course, lesson length and lessons a week, with the monthly price updating as you choose. */
export function PlanPicker() {
  const t = useTranslations();
  const { picker, closePicker, add, items, openDrawer } = useCart();
  const open = picker !== null;
  const [course, setCourse] = useState<CourseSlug | null>(null);
  const [duration, setDuration] = useState<Duration>(30);
  const [perWeek, setPerWeek] = useState(2);
  const panel = useOverlay(open, closePicker);

  useEffect(() => {
    if (!picker) return;
    setCourse(picker.course ?? null);
    setDuration(picker.duration ?? 30);
    setPerWeek(picker.perWeek ?? 2);
  }, [picker]);

  const editing = !!course && items.some((i) => i.course === course);
  const full = !editing && items.length >= MAX_CART_ITEMS;
  const price = priceOf({ perWeek, duration });
  const confirm = () => {
    if (!course || full) return;
    add({ course, perWeek, duration });
    closePicker();
    openDrawer();
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center sm:p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
          <button type="button" tabIndex={-1} aria-hidden="true" onClick={closePicker} className="absolute inset-0 cursor-default bg-black/60 backdrop-blur-sm" />
          <motion.div
            ref={panel}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby="picker-title"
            data-lenis-prevent
            className="sheet relative max-h-[92dvh] w-full overflow-y-auto rounded-t-[28px] p-6 outline-none sm:max-w-[520px] sm:rounded-[28px] sm:p-8"
            initial={{ y: 60, opacity: 0, scale: 0.98 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={spring}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="eyebrow">{t('cart.pickerEyebrow')}</p>
                <h2 id="picker-title" className="h-card mt-2 !text-[1.45rem]">{course ? t(`courses.items.${course}.name`) : t('cart.pickerTitle')}</h2>
              </div>
              <button type="button" onClick={closePicker} aria-label={t('nav.close')} className="-me-2 -mt-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-ink/10"><X size={20} aria-hidden="true" /></button>
            </div>

            {!picker?.course && (
              <fieldset className="mt-6">
                <legend className="field-label">{t('cart.course')}</legend>
                <div className="mt-2 flex flex-wrap gap-2">
                  {courses.map((c) => (
                    <label key={c.slug} className="chip cursor-pointer" data-on={course === c.slug}>
                      <input type="radio" name="pick-course" className="sr-only" checked={course === c.slug} onChange={() => setCourse(c.slug)} />
                      {t(`courses.items.${c.slug}.name`)}
                    </label>
                  ))}
                </div>
              </fieldset>
            )}

            <fieldset className="mt-6">
              <legend className="field-label">{t('fees.length')}</legend>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {durations.map((d) => (
                  <label key={d} className="chip cursor-pointer justify-center" data-on={duration === d}>
                    <input type="radio" name="pick-duration" className="sr-only" checked={duration === d} onChange={() => setDuration(d)} />
                    {t('fees.minutes', { count: d })}
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset className="mt-6">
              <legend className="field-label">{t('fees.cols')}</legend>
              <div className="mt-2 grid grid-cols-5 gap-2">
                {plans.map((p) => (
                  <label key={p.perWeek} className="chip cursor-pointer justify-center !px-0" data-on={perWeek === p.perWeek}>
                    <input type="radio" name="pick-week" className="sr-only" checked={perWeek === p.perWeek} onChange={() => setPerWeek(p.perWeek)} aria-label={t('fees.perWeek', { count: p.perWeek })} />
                    {p.perWeek}
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="hairline mt-7 flex items-end justify-between gap-4 border-t pt-6">
              <div>
                <p className="text-[2.3rem] font-extrabold leading-none tracking-[-0.04em]"><SpringNumber value={price} format={money} /></p>
                <p className="mt-1.5 text-[0.88rem] text-muted">{t('feesx.perMonth')} · {t('fees.perMonth', { count: perWeek * 4 })}</p>
              </div>
              <button type="button" onClick={confirm} disabled={!course || full} className="btn btn-gold disabled:cursor-not-allowed disabled:opacity-50">
                <ShoppingBag size={18} aria-hidden="true" />
                {editing ? t('cart.update') : t('cart.add')}
              </button>
            </div>
            {!course && <p className="mt-3 text-[0.88rem] text-muted">{t('cart.chooseCourse')}</p>}
            {full && <p role="alert" className="mt-3 text-[0.88rem] text-gold">{t('cart.full', { max: MAX_CART_ITEMS })}</p>}
            <p className="mt-4 text-[0.82rem] leading-relaxed text-muted">{t('fees.draft')}</p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** One line of the cart: picture, course, plan, price, change and remove. */
export function CartLine({ item, editable = true }: { item: CartItem; editable?: boolean }) {
  const t = useTranslations();
  const { remove, openPicker } = useCart();
  const name = t(`courses.items.${item.course}.name`);
  return (
    <motion.li layout initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 40, transition: { duration: 0.25 } }} transition={spring} className="hairline flex gap-4 border-b py-4 last:border-b-0">
      <img src={coursePhotos[item.course].src} alt="" width={64} height={78} className="h-[78px] w-16 shrink-0 rounded-xl object-cover" />
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-start justify-between gap-3">
          <p className="font-semibold leading-snug">{name}</p>
          <p className="shrink-0 font-bold">{money(priceOf(item))}</p>
        </div>
        <PlanLine item={item} className="mt-0.5 text-[0.88rem] text-muted" />
        {editable && (
          <div className="mt-auto flex items-center gap-1 pt-2">
            <button type="button" onClick={() => openPicker(item)} className="-ms-2 flex min-h-[36px] items-center gap-1.5 rounded-full px-2 text-[0.85rem] font-semibold text-gold hover:bg-gold/10"><Pencil size={13} aria-hidden="true" />{t('cart.change')}</button>
            <button type="button" onClick={() => remove(item.course)} aria-label={t('cart.removeItem', { name })} className="flex min-h-[36px] items-center gap-1.5 rounded-full px-2 text-[0.85rem] font-medium text-muted hover:bg-ink/10 hover:text-ink"><Trash2 size={14} aria-hidden="true" />{t('cart.remove')}</button>
          </div>
        )}
      </div>
    </motion.li>
  );
}

/** The cart, sliding in from the reading-direction end of the screen. */
export function CartDrawer() {
  const t = useTranslations('cart');
  const rtl = useLocale() === 'ar';
  const { items, total, drawerOpen, closeDrawer } = useCart();
  const panel = useOverlay(drawerOpen, closeDrawer);
  const off = rtl ? '-100%' : '100%';
  return (
    <AnimatePresence>
      {drawerOpen && (
        <motion.div className="fixed inset-0 z-[75]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
          <button type="button" tabIndex={-1} aria-hidden="true" onClick={closeDrawer} className="absolute inset-0 cursor-default bg-black/60 backdrop-blur-sm" />
          <motion.div
            ref={panel}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby="cart-title"
            className="sheet absolute inset-y-0 end-0 flex w-full max-w-[440px] flex-col outline-none sm:rounded-s-[28px]"
            initial={{ x: off }}
            animate={{ x: 0 }}
            exit={{ x: off }}
            transition={spring}
          >
            <div className="hairline flex items-center justify-between border-b px-6 py-5">
              <h2 id="cart-title" className="h-card flex items-center gap-2.5 !text-[1.25rem]"><ShoppingBag size={20} className="text-gold" aria-hidden="true" />{t('title')}</h2>
              <button type="button" onClick={closeDrawer} aria-label={t('close')} className="-me-2 flex h-11 w-11 items-center justify-center rounded-full hover:bg-ink/10"><X size={20} aria-hidden="true" /></button>
            </div>

            {items.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-4 px-8 text-center">
                <span className="flex h-16 w-16 items-center justify-center rounded-3xl bg-gold/15 text-gold"><ShoppingBag size={28} aria-hidden="true" /></span>
                <p className="h-card">{t('empty')}</p>
                <p className="text-[0.95rem] leading-relaxed text-muted">{t('emptyBody')}</p>
                <Link href="/courses" onClick={closeDrawer} className="btn btn-gold mt-2">{t('explore')}<ArrowRight size={18} aria-hidden="true" className="rtl:-scale-x-100" /></Link>
              </div>
            ) : (
              <>
                <ul data-lenis-prevent className="flex-1 overflow-y-auto px-6">
                  <AnimatePresence initial={false}>
                    {items.map((item) => <CartLine key={item.course} item={item} />)}
                  </AnimatePresence>
                </ul>
                <div className="hairline border-t px-6 pb-6 pt-5">
                  <div className="flex items-baseline justify-between">
                    <span className="text-muted">{t('total')}</span>
                    <span className="text-[1.7rem] font-extrabold tracking-[-0.03em]"><SpringNumber value={total} format={money} /></span>
                  </div>
                  <p className="mt-1 text-[0.85rem] leading-relaxed text-muted">{t('totalNote')}</p>
                  <Link href="/checkout" onClick={closeDrawer} className="btn btn-gold mt-5 w-full">{t('checkout')}<ArrowRight size={18} aria-hidden="true" className="rtl:-scale-x-100" /></Link>
                  <button type="button" onClick={closeDrawer} className="mt-3 w-full py-2 text-[0.9rem] font-semibold text-muted hover:text-ink">{t('keepBrowsing')}</button>
                </div>
              </>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
