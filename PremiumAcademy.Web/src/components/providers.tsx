'use client';

import { ThemeProvider } from 'next-themes';
import { MotionConfig } from 'framer-motion';
import type { ReactNode } from 'react';
import { ScrollProgress, SmoothScroll } from './scroll';
import { CartProvider } from '@/lib/cart';

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider attribute="data-theme" defaultTheme="dark" enableSystem={false} storageKey="elan-theme">
      <MotionConfig reducedMotion="never">
        <SmoothScroll>
          <ScrollProgress />
          <CartProvider>{children}</CartProvider>
        </SmoothScroll>
      </MotionConfig>
    </ThemeProvider>
  );
}
