import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { SiteFrame } from '@/components/layout/SiteFrame';
import { CtaBanner } from '@/components/sections/CtaBanner';
import { ToolHeader } from '@/components/tools/ToolHeader';
import { Card } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { currentLang, dict } from '@/lib/dict';
import { examData, examSlugs } from '@/lib/exams';
import { fill, localize } from '@/lib/i18n';
import { alternatesFor } from '@/lib/seo';
import { FeatureIcon } from '@/components/ui/FeatureIcon';

type Params = { params: Promise<{ level: string }> };

export function generateStaticParams() {
  return examSlugs().map((level) => ({ level }));
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { level } = await params;
  const { pages } = await dict();
  const words = pages.exams.levels[level];
  if (!words) return {};
  return { title: words.metaTitle, description: words.metaDescription, alternates: alternatesFor(await currentLang(), `/exams/${level}`) };
}

/** Each exam's own Ollie (the shared exam picture for any exam added later). */
const EXAM_ART: Record<string, 'olevel' | 'alevel' | 'hnd' | 'bts' | undefined> = { 'o-level': 'olevel', 'a-level': 'alevel', hnd: 'hnd', bts: 'bts' };

const chip = 'inline-flex items-center rounded-full bg-tint px-3 py-1.5 text-[13px] font-bold text-ink';

/**
 * /exams/o-level, /a-level, /hnd and /bts: what BoshPlus really has for one exam. The numbers and names come from the app
 * (generated/exams.json); anything the app does not have for that exam is listed as "not yet", never hidden.
 */
export default async function ExamPage({ params }: Params) {
  const { level } = await params;
  const { pages, images, lang } = await dict();
  const w = pages.exams;
  const words = w.levels[level];
  const data = examData(level, lang);
  if (!words || !data) notFound();
  const gce = data.courses.length > 0;
  const others = examSlugs().filter((s) => s !== level);

  return (
    <SiteFrame>
      <ToolHeader crumbs={[]} pill={words.pill} icon="school" tone="primary" title={words.title} intro={words.intro} art={EXAM_ART[level] ? images.mascot[EXAM_ART[level]] : images.mascot.exam} artOnPhones={false} />

      <section aria-labelledby="choose" className="flex flex-col gap-5 px-4 py-12 sm:px-14">
        {data.programmes > 0 ? (
          <>
            <h2 id="choose" className="text-[26px] leading-8 font-black text-ink">
              {w.programmesTitle}
            </h2>
            <p className="max-w-[40em] text-[16px] leading-6 font-semibold text-ink-muted">{fill(w.programmesBody, { n: data.programmes, m: data.fields.length })}</p>
            {words.programmesNote ? <p className="text-sm font-bold text-ink-muted">{words.programmesNote}</p> : null}
            <h3 className="text-lg font-extrabold text-ink">{w.fieldsTitle}</h3>
            <ul className="flex flex-wrap gap-2">
              {data.fields.map((f) => (
                <li key={f} className={chip}>
                  {f}
                </li>
              ))}
            </ul>
          </>
        ) : (
          <>
            <h2 id="choose" className="text-[26px] leading-8 font-black text-ink">
              {w.chooseTitle}
            </h2>
            <p className="max-w-[40em] text-[16px] leading-6 font-semibold text-ink-muted">{fill(w.chooseBody, { n: data.subjects.length })}</p>
            <ul className="flex flex-wrap gap-2">
              {data.subjects.map((s) => (
                <li key={s} className={chip}>
                  {s}
                </li>
              ))}
            </ul>
          </>
        )}
        {gce ? (
          <div className="mt-4 flex flex-col gap-3">
            <h3 className="text-lg font-extrabold text-ink">{w.lessonsTitle}</h3>
            <p className="max-w-[40em] text-[15px] leading-[22px] font-semibold text-ink-muted">{w.lessonsBody}</p>
            <ul className="flex flex-wrap gap-2">
              {data.courses.map((c) => (
                <li key={c.subject} className={chip}>
                  <Icon name="check_circle" size={18} className="mr-1.5 text-mint-ink" />
                  {c.subject} · {fill(w.lessonsUnit, { n: c.lessons })}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>

      <section aria-labelledby="gets" className="flex flex-col gap-5 border-y-[1.5px] border-line bg-surface px-4 py-12 sm:px-14">
        <h2 id="gets" className="text-[26px] leading-8 font-black text-ink">
          {w.getsTitle}
        </h2>
        <ul data-reveal-group className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {words.gets.map((g) => (
            <li key={g.title}>
              <Card tone={g.tone} tinted className="flex h-full flex-col gap-2.5 p-5">
                <FeatureIcon icon={g.icon} title={g.title} tone={g.tone} size={44} iconSize={22} />
                <h3 className="text-lg leading-6 font-extrabold text-ink">{g.title}</h3>
                <p className="text-[15px] leading-[22px] font-medium text-ink-muted">{g.body}</p>
              </Card>
            </li>
          ))}
        </ul>
        {words.try ? (
          <Link href={localize(lang, words.try.href)} className="inline-flex items-center gap-1.5 self-start text-[15px] font-extrabold text-primary no-underline hover:underline">
            {words.try.label}
            <Icon name="arrow_outward" size={18} />
          </Link>
        ) : null}
      </section>

      <section aria-labelledby="missing" className="flex flex-col gap-4 px-4 py-12 sm:px-14">
        <div className="flex flex-wrap items-center gap-3">
          <h2 id="missing" className="text-[24px] leading-8 font-black text-ink">
            {w.missingTitle}
          </h2>
          <span className="label rounded-full border-[1.5px] border-dashed border-xp-edge bg-[color-mix(in_srgb,var(--bp-xp)_20%,var(--bp-card))] px-3 py-1.5 text-ink">{w.missingLabel}</span>
        </div>
        <ul data-reveal-group className="flex flex-col gap-3">
          {words.missing.map((m) => (
            <li key={m} className="flex items-start gap-2.5 text-[16px] leading-6 font-semibold text-ink">
              <Icon name="schedule" className="text-xp-ink" />
              {fill(m, { n: Math.max(0, data.subjects.length - data.courses.length) })}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="others" className="flex flex-col gap-4 border-t-[1.5px] border-line bg-surface px-4 py-10 sm:px-14">
        <h2 id="others" className="text-xl font-black text-ink">
          {w.otherTitle}
        </h2>
        <ul className="flex flex-wrap gap-2">
          {others.map((s) => (
            <li key={s}>
              <Link href={localize(lang, `/exams/${s}`)} className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-line bg-card px-4 py-2 text-[15px] font-extrabold text-ink no-underline hover:border-primary">
                {w.levels[s].name}
                <Icon name="chevron_right" size={18} className="text-ink-muted" />
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <CtaBanner />
    </SiteFrame>
  );
}
