import { setRequestLocale } from 'next-intl/server';
import { OverviewPage } from '@/components/admin/Sections';

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  setRequestLocale((await params).locale);
  return <OverviewPage />;
}
