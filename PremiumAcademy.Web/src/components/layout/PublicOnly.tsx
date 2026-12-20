'use client';

import type { ReactNode } from 'react';
import { usePathname } from 'next/navigation';

/** The public header, footer, chat and cart are left out of the admin panel, which has its own frame. */
export function PublicOnly({ children }: { children: ReactNode }) {
  const path = usePathname() ?? '';
  return /^\/(en|ar)\/admin(\/|$)/.test(path) ? null : <>{children}</>;
}
