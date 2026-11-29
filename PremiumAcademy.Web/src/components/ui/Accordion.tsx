'use client';

import { useId, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Plus } from 'lucide-react';
import { ease } from '@/components/motion';
import { cn } from '@/lib/cn';

/** Accessible accordion: one panel open at a time, animated height, rotating plus. */
export function Accordion({ items, defaultOpen = null }: { items: Array<{ q: string; a: string }>; defaultOpen?: number | null }) {
  const [open, setOpen] = useState<number | null>(defaultOpen);
  const id = useId();
  return (
    <div className="flex flex-col gap-3">
      {items.map((it, i) => {
        const on = open === i;
        return (
          <div key={it.q} className={cn('glass rounded-2xl transition-colors duration-300', on && '!border-gold/50')}>
            <button type="button" aria-expanded={on} aria-controls={`${id}-${i}`} onClick={() => setOpen(on ? null : i)} className="flex min-h-[64px] w-full items-center justify-between gap-5 px-6 py-4 text-start text-[1.02rem] font-semibold">
              {it.q}
              <motion.span animate={{ rotate: on ? 45 : 0 }} transition={{ duration: 0.35, ease }} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gold/15 text-gold">
                <Plus size={17} aria-hidden="true" />
              </motion.span>
            </button>
            <AnimatePresence initial={false}>
              {on && (
                <motion.div id={`${id}-${i}`} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.45, ease }} className="overflow-hidden">
                  <p className="px-6 pb-6 text-[0.98rem] leading-relaxed text-muted">{it.a}</p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        );
      })}
    </div>
  );
}
