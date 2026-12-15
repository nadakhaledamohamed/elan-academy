import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { routing } from '@/i18n/routing';
import { courseSlugs, type CourseSlug } from '@/content/site';
import { CourseDetailPage } from '@/components/pages/Pages';

type Props = { params: Promise<{ locale: string; slug: string }> };

export function generateStaticParams() {
  return routing.locales.flatMap((locale) => courseSlugs.map((slug) => ({ locale, slug })));
}
export const dynamicParams = false;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!courseSlugs.includes(slug as CourseSlug)) return {};
  const t = await getTranslations({ locale, namespace: 'courses' });
  return { title: `${t(`items.${slug}.name`)} · Taliah Academy`, description: t(`items.${slug}.desc`) };
}

export default async function Page({ params }: Props) {
  const { locale, slug } = await params;
  if (!courseSlugs.includes(slug as CourseSlug)) notFound();
  setRequestLocale(locale);
  return <CourseDetailPage slug={slug as CourseSlug} />;
}
