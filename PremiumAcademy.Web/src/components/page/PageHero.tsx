'use client';

import type { ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { motion } from 'framer-motion';
import { ChevronRight } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { Halo } from '@/components/geometry/Rosette';
import { ease } from '@/components/motion';
import { RevealText, useScrub } from '@/components/scroll';

/** Shared header for inner pages: breadcrumb, eyebrow, word-by-word title, lead and optional actions. */
export function PageHero({ eyebrow, title, lead, crumbs = [], children }: { eyebrow: string; title: string; lead?: string; crumbs?: Array<{ href: string; label: string }>; children?: ReactNode }) {
  const t = useTranslations('nav');
  const halo = useScrub<HTMLDivElement>({ rotate: 0, y: 0 }, { rotate: 40, y: 80 }, { start: 'top top', end: 'bottom top' });
  return (
    <section className="hero-panel relative overflow-hidden">
      <div className="grid-lines pointer-events-none absolute inset-0" aria-hidden="true" />
      <div ref={halo} className="pointer-events-none absolute -end-44 -top-24 w-[640px]">
        <Halo className="w-full text-gold opacity-25" />
      </div>
      <div className="container-page relative flex flex-col items-start gap-5 pb-16 pt-36 md:pb-20 md:pt-44">
        <motion.nav aria-label={t('breadcrumb')} className="flex flex-wrap items-center gap-1.5 text-[0.85rem] text-muted" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease }}>
          <Link href="/" className="hover:text-ink">{t('home')}</Link>
          {crumbs.map((c) => (
            <span key={c.href} className="flex items-center gap-1.5">
              <ChevronRight size={14} aria-hidden="true" className="rtl:-scale-x-100" />
              <Link href={c.href} className="hover:text-ink">{c.label}</Link>
            </span>
          ))}
        </motion.nav>
        <motion.p className="eyebrow" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.1, ease }}>{eyebrow}</motion.p>
        <RevealText as="h1" text={title} className="h-hero max-w-[18ch] !text-[clamp(2.2rem,4.6vw,3.8rem)]" />
        {lead && (
          <motion.p className="lead max-w-2xl !text-[1.1rem]" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, delay: 0.45, ease }}>{lead}</motion.p>
        )}
        {children && (
          <motion.div className="mt-2 flex flex-wrap gap-3" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, delay: 0.6, ease }}>{children}</motion.div>
        )}
      </div>
    </section>
  );
}
