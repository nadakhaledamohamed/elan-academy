'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { courseSlugs, durations, planId, plans, type CourseSlug, type Duration } from '@/content/site';

/** One enrolment: a course with a monthly plan (lessons a week × lesson length). */
export type CartItem = { course: CourseSlug; perWeek: number; duration: Duration };
export type PickerPreset = Partial<CartItem>;

export const MAX_CART_ITEMS = 5;
const STORAGE_KEY = 'elan-cart-v1';

/** Displayed price. The server prices the order again from its own catalogue at checkout. */
export const priceOf = (item: Pick<CartItem, 'perWeek' | 'duration'>) => plans.find((p) => p.perWeek === item.perWeek)?.price[item.duration] ?? 0;
export const planCodeOf = (item: Pick<CartItem, 'perWeek' | 'duration'>) => planId(item.perWeek, item.duration);

const valid = (x: unknown): x is CartItem => {
  const i = x as CartItem;
  return !!i && courseSlugs.includes(i.course) && plans.some((p) => p.perWeek === i.perWeek) && durations.includes(i.duration);
};

type Cart = {
  items: CartItem[];
  /** False until the saved cart has been read, so pages do not flash "empty" first. */
  ready: boolean;
  count: number;
  total: number;
  /** Adds the course, or changes its plan if it is already in the cart. */
  add: (item: CartItem) => void;
  remove: (course: CourseSlug) => void;
  clear: () => void;
  drawerOpen: boolean;
  openDrawer: () => void;
  closeDrawer: () => void;
  picker: PickerPreset | null;
  openPicker: (preset?: PickerPreset) => void;
  closePicker: () => void;
};

const CartContext = createContext<Cart | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [ready, setReady] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [picker, setPicker] = useState<PickerPreset | null>(null);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
      if (Array.isArray(saved)) setItems(saved.filter(valid).slice(0, MAX_CART_ITEMS));
    } catch {}
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {}
  }, [items, ready]);

  const add = useCallback((item: CartItem) => {
    setItems((prev) => {
      if (prev.some((p) => p.course === item.course)) return prev.map((p) => (p.course === item.course ? item : p));
      return prev.length >= MAX_CART_ITEMS ? prev : [...prev, item];
    });
  }, []);
  const remove = useCallback((course: CourseSlug) => setItems((prev) => prev.filter((p) => p.course !== course)), []);
  const clear = useCallback(() => setItems([]), []);

  const value = useMemo<Cart>(
    () => ({
      items,
      ready,
      count: items.length,
      total: items.reduce((sum, i) => sum + priceOf(i), 0),
      add,
      remove,
      clear,
      drawerOpen,
      openDrawer: () => setDrawerOpen(true),
      closeDrawer: () => setDrawerOpen(false),
      picker,
      openPicker: (preset = {}) => {
        setDrawerOpen(false);
        setPicker(preset);
      },
      closePicker: () => setPicker(null),
    }),
    [items, ready, add, remove, clear, drawerOpen, picker],
  );
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const cart = useContext(CartContext);
  if (!cart) throw new Error('useCart must be used inside CartProvider');
  return cart;
}
