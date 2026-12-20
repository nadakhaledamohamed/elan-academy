import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { AdminRoot } from '@/components/admin/Shell';

// The admin panel is plain static pages like the rest of the site. They hold no data: everything
// is fetched from the API after sign-in, and the API alone decides what each admin may see or do.
export const metadata: Metadata = { title: 'Admin · Taliah Academy', robots: { index: false, follow: false } };

export default function AdminLayout({ children }: { children: ReactNode }) {
  return <AdminRoot>{children}</AdminRoot>;
}
