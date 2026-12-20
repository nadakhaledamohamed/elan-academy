import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { notFound } from 'next/navigation';
import { hasLocale, NextIntlClientProvider } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { routing, dirOf } from '@/i18n/routing';
import { Providers } from '@/components/providers';
import { Header } from '@/components/layout/Header';
import { Footer } from '@/components/layout/Footer';
import { PublicOnly } from '@/components/layout/PublicOnly';
import { ChatWidget } from '@/components/chat/ChatWidget';
import { CartDrawer, PlanPicker } from '@/components/cart/Cart';
import '../globals.css';

type Params = Promise<{ locale: string }>;

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'meta' });
  return {
    metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000'),
    title: t('title'),
    description: t('description'),
    alternates: { languages: { en: '/en/', ar: '/ar/' } },
    openGraph: { title: t('title'), description: t('description'), type: 'website', locale: locale === 'ar' ? 'ar' : 'en' },
  };
}

export default async function LocaleLayout({ children, params }: { children: ReactNode; params: Params }) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  return (
    <html lang={locale} dir={dirOf(locale)} suppressHydrationWarning>
      <body>
        <NextIntlClientProvider>
          <Providers>
            <PublicOnly><Header /></PublicOnly>
            <main id="main">{children}</main>
            <PublicOnly>
              <Footer />
              <ChatWidget />
              <CartDrawer />
              <PlanPicker />
            </PublicOnly>
          </Providers>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
