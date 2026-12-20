import { setRequestLocale } from 'next-intl/server';
import { AccountPage } from '@/components/admin/Account';

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  setRequestLocale((await params).locale);
  return <AccountPage />;
}
