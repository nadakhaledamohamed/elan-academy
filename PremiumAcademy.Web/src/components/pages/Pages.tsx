'use client';

import { useTranslations } from 'next-intl';
import { useReducedMotion } from 'framer-motion';
import { ArrowRight, Award, BookOpen, Route, ScrollText, Check, Clock, GraduationCap, Heart, Home, MessageCircle, ShieldCheck, Sparkles, Target, Users, CalendarClock, Eye } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { contact, courses, type CourseSlug, type Duration } from '@/content/site';
import { coursePhotos } from '@/assets/courses';
import { AddToCartButton, PlanLine } from '@/components/cart/Cart';
import { priceOf } from '@/lib/cart';
import { money } from '@/lib/money';
import { PageHero } from '@/components/page/PageHero';
import { Accordion } from '@/components/ui/Accordion';
import { Heading, Cta, Method, MidCta, Testimonials } from '@/components/home/Sections';
import { CourseCard } from '@/components/home/CourseCards';
import { Pricing } from '@/components/home/Pricing';
import { Rosette } from '@/components/geometry/Rosette';
import { Magnetic, Reveal, Stagger, StaggerItem, Tilt } from '@/components/motion';
import { Parallax, RevealText } from '@/components/scroll';

type TD = { t: string; d: string };
const Arrow = () => <ArrowRight size={18} aria-hidden="true" className="rtl:-scale-x-100" />;

/* ------------------------------ Courses ------------------------------ */
export function CoursesPage() {
  const t = useTranslations();
  const reduce = !!useReducedMotion();
  return (
    <>
      <PageHero eyebrow={t('coursesPage.eyebrow')} title={t('coursesPage.title')} lead={t('coursesPage.lead')} crumbs={[{ href: '/courses', label: t('nav.courses') }]}>
        <Magnetic><Link href="/book" className="btn btn-gold">{t('nav.bookTrial')}<Arrow /></Link></Magnetic>
        <Link href="/fees" className="btn btn-ghost">{t('nav.fees')}</Link>
      </PageHero>
      <section className="library section">
        <div className="container-page relative !max-w-[1320px]">
          <Stagger className="grid list-none gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5" gap={0.12}>
            {courses.map((c) => (
              <StaggerItem key={c.slug}>
                <ul className="h-full list-none">
                  <CourseCard className="h-full" slug={c.slug} name={t(`courses.items.${c.slug}.name`)} desc={t(`courses.items.${c.slug}.desc`)} cta={t('coursesPage.details')} reduce={reduce} />
                </ul>
              </StaggerItem>
            ))}
          </Stagger>
        </div>
      </section>
      <Method />
      <MidCta />
      <div className="h-16" />
      <Cta />
    </>
  );
}

const pathIcons = [Route, Award, ScrollText];

type CourseMore = {
  audiences: { label: string; title: string; items: TD[]; note: string; noteFoundation: string; noteTajweed: string };
  lesson: { label: string; title: string; lead: string; items: TD[] };
  journey: { label: string; title: string; items: TD[] };
  plans: { label: string; title: string; lead: string; items: Array<{ name: string; perWeek: number; duration: Duration; d: string }> };
  faq: { label: string; title: string; items: Array<{ q: string; a: string }> };
};

/** Extra sections a course can add below its summary: who it suits, how a lesson runs, the journey, suggested plans, questions. */
function CourseMoreSections({ slug, more }: { slug: CourseSlug; more: CourseMore }) {
  const t = useTranslations();
  return (
    <>
      <section className="section bg-bg2">
        <div className="container-page">
          <Heading label={more.audiences.label} title={more.audiences.title} center />
          <Stagger className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4" gap={0.1}>
            {more.audiences.items.map((a) => (
              <StaggerItem key={a.t}>
                <Tilt className="glass h-full rounded-3xl p-7" max={5}>
                  <h3 className="h-card">{a.t}</h3>
                  <p className="mt-2 leading-relaxed text-muted">{a.d}</p>
                </Tilt>
              </StaggerItem>
            ))}
          </Stagger>
          <Reveal className="mx-auto mt-8 max-w-3xl">
            <div className="hairline flex flex-col items-center gap-3 rounded-2xl border border-dashed px-6 py-5 text-center">
              <p className="leading-relaxed">{more.audiences.note}</p>
              <div className="flex flex-wrap justify-center gap-x-6 gap-y-2 text-[0.95rem] font-semibold text-gold">
                <Link href="/courses/foundation" className="inline-flex items-center gap-2 hover:underline">{more.audiences.noteFoundation}<Arrow /></Link>
                <Link href="/courses/tajweed" className="inline-flex items-center gap-2 hover:underline">{more.audiences.noteTajweed}<Arrow /></Link>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      <section className="section">
        <div className="container-page">
          <Heading label={more.lesson.label} title={more.lesson.title} lead={more.lesson.lead} center />
          <Stagger className="mt-12 grid gap-5 md:grid-cols-3" gap={0.12}>
            {more.lesson.items.map((a, i) => (
              <StaggerItem key={a.t}>
                <Tilt className="glass h-full rounded-3xl p-8" max={5}>
                  <span className="gold-text text-[2.6rem] font-extrabold leading-none tracking-[-0.04em]">{i + 1}</span>
                  <h3 className="h-card mt-4 !text-[1.3rem]">{a.t}</h3>
                  <p className="mt-2 leading-relaxed text-muted">{a.d}</p>
                </Tilt>
              </StaggerItem>
            ))}
          </Stagger>
        </div>
      </section>

      <section className="section !pt-0">
        <div className="container-page">
          <div className="on-emerald emerald-panel rounded-[32px] border border-white/10 p-8 md:p-12">
            <Heading label={more.journey.label} title={more.journey.title} />
            <Stagger className="mt-10 grid gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-4" gap={0.12}>
              {more.journey.items.map((a, i) => (
                <StaggerItem key={a.t}>
                  <div className="border-t border-gold/40 pt-5">
                    <span className="text-[0.8rem] font-bold tracking-[0.14em] text-gold">{String(i + 1).padStart(2, '0')}</span>
                    <h3 className="h-card mt-2 !text-[1.2rem]">{a.t}</h3>
                    <p className="mt-2 text-[0.96rem] leading-relaxed text-muted">{a.d}</p>
                  </div>
                </StaggerItem>
              ))}
            </Stagger>
          </div>
        </div>
      </section>

      <section className="section bg-bg2">
        <div className="container-page">
          <Heading label={more.plans.label} title={more.plans.title} lead={more.plans.lead} center />
          <Stagger className="mx-auto mt-12 grid max-w-5xl gap-5 md:grid-cols-3" gap={0.12}>
            {more.plans.items.map((p) => (
              <StaggerItem key={p.name}>
                <Tilt className="glass flex h-full flex-col rounded-3xl p-7" max={5}>
                  <span className="text-[0.9rem] font-semibold text-gold">{p.name}</span>
                  <span className="mt-3 text-[2.3rem] font-extrabold leading-none tracking-[-0.04em]" dir="ltr">{money(priceOf(p))}</span>
                  <span className="text-[0.85rem] text-muted">{t('feesx.perMonth')}</span>
                  <PlanLine item={p} className="hairline mt-5 border-t pt-4 text-[0.92rem] font-medium" />
                  <p className="mt-2 flex-1 text-[0.95rem] leading-relaxed text-muted">{p.d}</p>
                  <AddToCartButton preset={{ course: slug, perWeek: p.perWeek, duration: p.duration }} className="mt-5 !min-h-[44px] w-full !px-4 !text-[0.9rem]" />
                </Tilt>
              </StaggerItem>
            ))}
          </Stagger>
          <p className="mt-6 text-center text-[0.85rem] text-muted">{t('fees.draft')}</p>
        </div>
      </section>

      <section className="section">
        <div className="container-page max-w-3xl">
          <Heading label={more.faq.label} title={more.faq.title} center />
          <Reveal className="mt-10"><Accordion items={more.faq.items} defaultOpen={0} /></Reveal>
        </div>
      </section>
    </>
  );
}

export function CourseDetailPage({ slug }: { slug: CourseSlug }) {
  const t = useTranslations();
  const reduce = !!useReducedMotion();
  const name = t(`courses.items.${slug}.name`);
  const topics = t.raw(`coursesPage.detail.${slug}.topics`) as string[];
  const outcomes = t.raw(`outcomes.${slug}`) as string[];
  // Optional per course: a fuller description for this page, and a paragraph above the outcomes list.
  const lead = t.has(`courses.items.${slug}.long`) ? t(`courses.items.${slug}.long`) : t(`courses.items.${slug}.desc`);
  const outcomesIntro = t.has(`coursesPage.detail.${slug}.outcomesIntro`) ? t(`coursesPage.detail.${slug}.outcomesIntro`) : null;
  // Optional per course: a highlighted path (for example levels, certificates and the ijazah at the end).
  const path = t.has(`coursesPage.detail.${slug}.path.title`)
    ? { title: t(`coursesPage.detail.${slug}.path.title`), lead: t(`coursesPage.detail.${slug}.path.lead`), items: t.raw(`coursesPage.detail.${slug}.path.items`) as string[] }
    : null;
  const more = t.has(`coursesPage.detail.${slug}.more.faq.title`) ? (t.raw(`coursesPage.detail.${slug}.more`) as CourseMore) : null;
  const others = courses.filter((c) => c.slug !== slug);
  return (
    <>
      <PageHero eyebrow={`${t('courses.items.' + slug + '.level')} · ${t('courses.items.' + slug + '.audience')}`} title={name} lead={lead} crumbs={[{ href: '/courses', label: t('nav.courses') }, { href: `/courses/${slug}`, label: name }]}>
        <Magnetic><AddToCartButton preset={{ course: slug }} label={t('cart.enrol')} /></Magnetic>
        <Link href="/book" className="btn btn-ghost">{t('coursesPage.book')}<Arrow /></Link>
      </PageHero>

      <section className="section">
        <div className="container-page grid gap-10 lg:grid-cols-[0.85fr_1.15fr] lg:items-start">
          <Reveal className="lg:sticky lg:top-28">
            <div className="rounded-[30px] p-px" style={{ background: 'linear-gradient(135deg, var(--gold-hi), transparent 40%, transparent 60%, var(--gold-lo))' }}>
              <div className="overflow-hidden rounded-[29px] bg-bg">
                <Parallax distance={18}><img src={coursePhotos[slug].src} alt="" width={449} height={548} className="aspect-[449/548] w-full scale-110 object-cover" /></Parallax>
              </div>
            </div>
          </Reveal>
          <div className="flex flex-col gap-6">
            <Reveal>
              <div className="glass rounded-3xl p-7">
                <p className="eyebrow">{t('coursesPage.for')}</p>
                <p className="mt-3 text-[1.08rem] leading-relaxed">{t(`coursesPage.detail.${slug}.for`)}</p>
              </div>
            </Reveal>
            {path && (
              <Reveal>
                <div className="rounded-3xl p-px" style={{ background: 'linear-gradient(135deg, var(--gold-hi), var(--gold-lo))' }}>
                  <div className="rounded-[23px] bg-bg p-7">
                    <p className="eyebrow">{path.title}</p>
                    <p className="mt-3 text-[1.08rem] font-medium leading-relaxed">{path.lead}</p>
                    <Stagger className="mt-6 grid gap-3 sm:grid-cols-3" gap={0.1}>
                      {path.items.map((item, i) => {
                        const Icon = pathIcons[i % pathIcons.length];
                        return (
                          <StaggerItem key={item}>
                            <div className="glass flex h-full flex-col gap-3 rounded-2xl p-5">
                              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-gold/15 text-gold"><Icon size={21} aria-hidden="true" /></span>
                              <span className="text-[0.98rem] font-semibold leading-snug">{item}</span>
                            </div>
                          </StaggerItem>
                        );
                      })}
                    </Stagger>
                  </div>
                </div>
              </Reveal>
            )}
            <Reveal>
              <div className="glass rounded-3xl p-7">
                <p className="eyebrow">{t('coursesPage.topics')}</p>
                <Stagger className="mt-5 flex flex-col" gap={0.07}>
                  {topics.map((x, i) => (
                    <StaggerItem key={x}>
                      <div className="hairline flex items-baseline gap-4 border-t py-3.5">
                        <span className="w-7 text-[0.85rem] font-bold text-gold">{String(i + 1).padStart(2, '0')}</span>
                        <span className="text-[1rem]">{x}</span>
                      </div>
                    </StaggerItem>
                  ))}
                </Stagger>
              </div>
            </Reveal>
            <Reveal>
              <div className="on-emerald emerald-panel rounded-3xl border border-white/10 p-7">
                <p className="eyebrow">{t('coursesPage.outcomes')}</p>
                {outcomesIntro && <p className="mt-4 leading-[1.8] text-ink/85">{outcomesIntro}</p>}
                <ul className="mt-5 flex flex-col gap-3 text-[1rem]">
                  {outcomes.map((o) => (
                    <li key={o} className="check-li"><span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gold/20 text-gold"><Check size={14} aria-hidden="true" /></span>{o}</li>
                  ))}
                </ul>
              </div>
            </Reveal>
            <Reveal>
              <div className="glass flex items-start gap-4 rounded-3xl p-7">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-accent/15 text-accent"><Clock size={22} aria-hidden="true" /></span>
                <div>
                  <p className="h-card">{t('coursesPage.format')}</p>
                  <p className="mt-1 text-[0.96rem] leading-relaxed text-muted">{t('coursesPage.formatBody')}</p>
                  <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3">
                    <AddToCartButton preset={{ course: slug }} label={t('cart.enrol')} className="!min-h-[46px] !px-6" />
                    <Link href="/fees" className="inline-flex items-center gap-2 text-[0.95rem] font-semibold text-gold hover:underline">{t('nav.fees')}<Arrow /></Link>
                  </div>
                </div>
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      {more && <CourseMoreSections slug={slug} more={more} />}

      <MidCta />
      <section className="library section mt-16">
        <div className="container-page relative !max-w-[1320px]">
          <RevealText text={t('coursesPage.other')} className="serif text-[clamp(1.8rem,3vw,2.6rem)] text-[color:var(--lib-title)]" />
          <Stagger className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4" gap={0.1}>
            {others.map((c) => (
              <StaggerItem key={c.slug}>
                <ul className="h-full list-none">
                  <CourseCard className="h-full" slug={c.slug} name={t(`courses.items.${c.slug}.name`)} desc={t(`courses.items.${c.slug}.desc`)} cta={t('coursesPage.details')} reduce={reduce} />
                </ul>
              </StaggerItem>
            ))}
          </Stagger>
        </div>
      </section>
    </>
  );
}

/* ------------------------------ About ------------------------------ */
const pointIcons = [Users, Heart, CalendarClock, Home];
const valueIcons = [Target, Sparkles, ShieldCheck, Clock];

export function AboutPage() {
  const t = useTranslations();
  const points = t.raw('aboutPage.points') as TD[];
  const values = t.raw('aboutPage.values') as TD[];
  return (
    <>
      <PageHero eyebrow={t('aboutPage.eyebrow')} title={t('aboutPage.title')} lead={t('aboutPage.lead')} crumbs={[{ href: '/about', label: t('nav.about') }]}>
        <Magnetic><Link href="/book" className="btn btn-gold">{t('nav.bookTrial')}<Arrow /></Link></Magnetic>
        <Link href="/courses" className="btn btn-ghost">{t('nav.courses')}</Link>
      </PageHero>

      <section className="section">
        <div className="container-page grid gap-12 lg:grid-cols-2 lg:items-center">
          <div className="flex flex-col gap-5">
            <Heading label={t('aboutPage.whoLabel')} title={t('aboutPage.whoTitle')} />
            <Reveal><p className="lead">{t('aboutPage.who1')}</p></Reveal>
            <Reveal delay={0.1}><p className="lead">{t('aboutPage.who2')}</p></Reveal>
          </div>
          <Stagger className="grid grid-cols-2 gap-4">
            {points.map((p, i) => {
              const Icon = pointIcons[i];
              return (
                <StaggerItem key={p.t}>
                  <Tilt className="glass h-full rounded-3xl p-6" max={5}>
                    <span className="flex h-11 w-11 items-center justify-center rounded-2xl text-[#1b1403]" style={{ background: 'linear-gradient(135deg, var(--gold-hi), var(--gold-lo))' }}><Icon size={20} aria-hidden="true" /></span>
                    <h3 className="h-card mt-4">{p.t}</h3>
                    <p className="mt-1.5 text-[0.92rem] leading-relaxed text-muted">{p.d}</p>
                  </Tilt>
                </StaggerItem>
              );
            })}
          </Stagger>
        </div>
      </section>

      <section className="section bg-bg2">
        <div className="container-page">
          <Heading label={t('aboutPage.teachLabel')} title={t('aboutPage.teachTitle')} lead={t('aboutPage.teachLead')} center />
          <Stagger className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-5" gap={0.08}>
            {courses.map((c, i) => (
              <StaggerItem key={c.slug}>
                <Link href={`/courses/${c.slug}`} className="glass group flex h-full flex-col gap-3 rounded-3xl p-6 transition-transform duration-500 ease-elan hover:-translate-y-2">
                  <span className="text-[0.85rem] font-bold text-gold">{String(i + 1).padStart(2, '0')}</span>
                  <span className="h-card">{t(`courses.items.${c.slug}.name`)}</span>
                  <span className="text-[0.9rem] leading-relaxed text-muted">{t(`courses.items.${c.slug}.level`)}</span>
                  <span className="mt-auto flex items-center gap-2 pt-2 text-[0.9rem] font-semibold text-gold opacity-0 transition-opacity duration-300 group-hover:opacity-100 group-focus-visible:opacity-100">{t('coursesPage.details')}<Arrow /></span>
                </Link>
              </StaggerItem>
            ))}
          </Stagger>
        </div>
      </section>

      <Method />

      <section className="section !pt-0">
        <div className="container-page">
          <Heading label={t('aboutPage.purposeLabel')} title={t('aboutPage.valuesTitle')} center />
          <div className="mt-12 grid gap-5 lg:grid-cols-2">
            {([['visionT', 'vision', Eye], ['missionT', 'mission', BookOpen]] as const).map(([k, b, Icon]) => (
              <Reveal key={k}>
                <div className="on-emerald emerald-panel relative h-full overflow-hidden rounded-[30px] border border-white/10 p-8 md:p-10">
                  <Rosette id={`g-${k}`} fold={12} step={5} className="pointer-events-none absolute -end-16 -top-16 w-56 opacity-30" />
                  <span className="relative flex h-12 w-12 items-center justify-center rounded-2xl bg-gold/20 text-gold"><Icon size={22} aria-hidden="true" /></span>
                  <h3 className="relative mt-6 text-[1.5rem] font-bold tracking-[-0.02em]">{t(`aboutPage.${k}`)}</h3>
                  <p className="lead relative mt-3">{t(`aboutPage.${b}`)}</p>
                </div>
              </Reveal>
            ))}
          </div>
          <Stagger className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {values.map((v, i) => {
              const Icon = valueIcons[i];
              return (
                <StaggerItem key={v.t}>
                  <Tilt className="glass h-full rounded-3xl p-6" max={5}>
                    <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-accent/15 text-accent"><Icon size={20} aria-hidden="true" /></span>
                    <h3 className="h-card mt-4">{v.t}</h3>
                    <p className="mt-1.5 text-[0.92rem] leading-relaxed text-muted">{v.d}</p>
                  </Tilt>
                </StaggerItem>
              );
            })}
          </Stagger>
        </div>
      </section>
      <Testimonials />
      <div className="h-20" />
      <Cta />
    </>
  );
}

/* ------------------------------ Tutor ------------------------------ */
export function TutorPage() {
  const t = useTranslations();
  const creds = t.raw('team.creds') as string[];
  const approach = t.raw('tutorPage.approach') as TD[];
  return (
    <>
      <PageHero eyebrow={t('tutorPage.eyebrow')} title={t('team.title')} lead={t('tutorPage.lead')} crumbs={[{ href: '/tutor', label: t('nav.tutor') }]}>
        <Magnetic><Link href="/book" className="btn btn-gold">{t('tutorPage.book')}<Arrow /></Link></Magnetic>
      </PageHero>
      <section className="section">
        <div className="container-page grid gap-8 lg:grid-cols-[0.8fr_1.2fr]">
          <Reveal>
            <div className="on-emerald emerald-panel relative flex h-full flex-col items-center justify-center gap-6 overflow-hidden rounded-[32px] border border-white/10 p-10 text-center">
              <div className="relative h-56 w-56">
                <div className="glow absolute inset-4 rounded-full" style={{ background: 'radial-gradient(circle, rgb(200 162 84 / 0.4), transparent 70%)', filter: 'blur(24px)' }} aria-hidden="true" />
                <Rosette id="gold-tp" fold={12} step={5} className="relative h-full w-full" />
              </div>
              <div>
                <p className="text-[1.6rem] font-bold tracking-[-0.02em]">{t('team.title')}</p>
                <p className="mt-1 font-semibold text-accent">{t('trust.items.2')}</p>
              </div>
            </div>
          </Reveal>
          <div className="flex flex-col gap-6">
            <Reveal>
              <div className="glass rounded-3xl p-7">
                <p className="eyebrow">{t('tutorPage.aboutT')}</p>
                <p className="mt-3 text-[1.02rem] leading-[1.85] text-muted">{t('team.body')}</p>
              </div>
            </Reveal>
            <Reveal>
              <div className="glass rounded-3xl p-7">
                <p className="eyebrow"><GraduationCap size={14} aria-hidden="true" />{t('tutorPage.credsT')}</p>
                <Stagger className="mt-4 flex flex-col" gap={0.1}>
                  {creds.map((c) => (
                    <StaggerItem key={c}><div className="hairline flex items-center gap-3 border-t py-3.5"><span className="h-2 w-2 rotate-45 bg-gold" aria-hidden="true" />{c}</div></StaggerItem>
                  ))}
                </Stagger>
              </div>
            </Reveal>
            <Reveal>
              <div className="glass rounded-3xl p-7">
                <p className="eyebrow">{t('tutorPage.subjectsT')}</p>
                <div className="mt-4 flex flex-wrap gap-2.5">
                  {courses.map((c) => (
                    <Link key={c.slug} href={`/courses/${c.slug}`} className="chip">{t(`courses.items.${c.slug}.name`)}</Link>
                  ))}
                </div>
              </div>
            </Reveal>
          </div>
        </div>
      </section>
      <section className="section bg-bg2">
        <div className="container-page">
          <Heading label={t('tutorPage.eyebrow')} title={t('tutorPage.approachT')} center />
          <Stagger className="mt-12 grid gap-5 md:grid-cols-3" gap={0.14}>
            {approach.map((a, i) => (
              <StaggerItem key={a.t}>
                <Tilt className="glass h-full rounded-3xl p-8" max={5}>
                  <span className="gold-text text-[2.6rem] font-extrabold leading-none tracking-[-0.04em]">{i + 1}</span>
                  <h3 className="h-card mt-4 !text-[1.35rem]">{a.t}</h3>
                  <p className="mt-2 leading-relaxed text-muted">{a.d}</p>
                </Tilt>
              </StaggerItem>
            ))}
          </Stagger>
        </div>
      </section>
      <div className="h-20" />
      <Cta />
    </>
  );
}

/* ------------------------------ Fees ------------------------------ */
export function FeesPage() {
  const t = useTranslations();
  const includes = t.raw('feesPage.includes') as string[];
  return (
    <>
      <PageHero eyebrow={t('feesPage.eyebrow')} title={t('feesPage.title')} lead={t('feesPage.lead')} crumbs={[{ href: '/fees', label: t('nav.fees') }]} />
      <Pricing />
      <section className="section !pt-0">
        <div className="container-page">
          <Reveal>
            <div className="glass rounded-[30px] p-8 md:p-10">
              <p className="eyebrow">{t('feesPage.includesT')}</p>
              <Stagger className="mt-6 grid gap-4 sm:grid-cols-2" gap={0.08}>
                {includes.map((x) => (
                  <StaggerItem key={x}><div className="check-li text-[1rem]"><span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gold/15 text-gold"><Check size={14} aria-hidden="true" /></span>{x}</div></StaggerItem>
                ))}
              </Stagger>
            </div>
          </Reveal>
        </div>
      </section>
      <Cta />
    </>
  );
}

/* ------------------------------ FAQ ------------------------------ */
export function FaqPage() {
  const t = useTranslations();
  const groups = t.raw('faqPage.groups') as Array<{ t: string; items: Array<{ q: string; a: string }> }>;
  return (
    <>
      <PageHero eyebrow={t('faqPage.eyebrow')} title={t('faqPage.title')} lead={t('faqPage.lead')} crumbs={[{ href: '/faq', label: t('nav.faq') }]}>
        <a href={`https://wa.me/${contact.whatsapp}`} target="_blank" rel="noopener noreferrer" className="btn btn-gold"><MessageCircle size={18} aria-hidden="true" />{t('guide.whatsapp')}</a>
      </PageHero>
      <section className="section">
        <div className="container-page grid gap-10 lg:grid-cols-[260px_1fr]">
          <nav aria-label={t('faqPage.eyebrow')} className="hidden lg:block">
            <ul className="sticky top-28 flex flex-col gap-1">
              {groups.map((g, i) => (
                <li key={g.t}><a href={`#faq-${i}`} className="flex items-center gap-3 rounded-xl px-4 py-3 text-[0.96rem] font-medium text-muted transition-colors hover:bg-gold/10 hover:text-ink"><span className="text-[0.8rem] font-bold text-gold">{String(i + 1).padStart(2, '0')}</span>{g.t}</a></li>
              ))}
            </ul>
          </nav>
          <div className="flex flex-col gap-14">
            {groups.map((g, i) => (
              <div key={g.t} id={`faq-${i}`} className="scroll-mt-28">
                <Reveal><h2 className="h-section !text-[1.6rem]"><span className="gold-text me-3">{String(i + 1).padStart(2, '0')}</span>{g.t}</h2></Reveal>
                <Reveal className="mt-6" delay={0.1}><Accordion items={g.items} defaultOpen={i === 0 ? 0 : null} /></Reveal>
              </div>
            ))}
          </div>
        </div>
      </section>
      <Cta />
    </>
  );
}

/* ------------------------------ Legal ------------------------------ */
export function LegalPage({ kind }: { kind: 'privacy' | 'terms' }) {
  const t = useTranslations();
  const points = t.raw(`legal.${kind}Points`) as string[];
  return (
    <>
      <PageHero eyebrow={t('footer.legal')} title={t(`legal.${kind}T`)} crumbs={[{ href: `/${kind}`, label: t(`nav.${kind}`) }]} />
      <section className="section">
        <div className="container-page max-w-3xl">
          <Reveal>
            <div className="glass rounded-3xl border-dashed p-8">
              <p className="inline-block rounded-full border border-dashed border-gold/60 px-3 py-1 text-[0.72rem] font-semibold uppercase tracking-[0.12em] text-gold">{t('metrics.pending')}</p>
              <p className="lead mt-4">{t('legal.pending')}</p>
              <p className="eyebrow mt-8">{t('legal.points')}</p>
              <ul className="mt-4 flex flex-col gap-3">
                {points.map((x) => (<li key={x} className="check-li"><Check size={17} className="mt-1 shrink-0 text-accent" aria-hidden="true" />{x}</li>))}
              </ul>
            </div>
          </Reveal>
        </div>
      </section>
    </>
  );
}
