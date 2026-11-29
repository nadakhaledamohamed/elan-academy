import { setRequestLocale } from 'next-intl/server';
import { Hero } from '@/components/home/Hero';
import { Marquee, Stats, Why, Method, MidCta, Guide, Journey, Tutor, Testimonials, Faq, Cta } from '@/components/home/Sections';
import { Pricing } from '@/components/home/Pricing';
import { CourseCards } from '@/components/home/CourseCards';

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <>
      <Hero />
      <Marquee />
      <Stats />
      <CourseCards />
      <Guide />
      <Why />
      <Method />
      <MidCta />
      <Journey />
      <Tutor />
      <Pricing />
      <Testimonials />
      <Faq />
      <Cta />
    </>
  );
}
