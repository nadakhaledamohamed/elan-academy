import { setRequestLocale } from 'next-intl/server';
import { BookingsPage } from '@/components/admin/Sections';

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  setRequestLocale((await params).locale);
  return <BookingsPage />;
}
