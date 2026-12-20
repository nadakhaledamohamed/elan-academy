import { setRequestLocale } from 'next-intl/server';
import { LoginPage } from '@/components/admin/Auth';

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  setRequestLocale((await params).locale);
  return <LoginPage />;
}
