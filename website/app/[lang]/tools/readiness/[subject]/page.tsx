import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { SiteFrame } from '@/components/layout/SiteFrame';
import { ReadinessCheck } from '@/components/tools/ReadinessCheck';
import { ToolHeader } from '@/components/tools/ToolHeader';
import { currentLang, dict } from '@/lib/dict';
import { fill, localize } from '@/lib/i18n';
import { readinessSlugs, readinessSubject } from '@/lib/readiness';
import { alternatesFor } from '@/lib/seo';

type Params = { params: Promise<{ subject: string }> };

export function generateStaticParams() {
  return readinessSlugs().map((subject) => ({ subject }));
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { subject: slug } = await params;
  const lang = await currentLang();
  const { tools } = await dict();
  const s = readinessSubject(slug, lang);
  if (!s) return {};
  const names = { level: s.level, subject: s.name };
  return {
    title: fill(tools.meta.readinessSubject.title, names),
    description: fill(tools.meta.readinessSubject.description, names),
    alternates: alternatesFor(lang, `/tools/readiness/${slug}`),
  };
}

/** The readiness check for one subject (the check itself runs in the browser: ReadinessCheck). */
export default async function ReadinessSubjectPage({ params }: Params) {
  const { subject: slug } = await params;
  const { tools, images, lang, site } = await dict();
  const w = tools.readiness;
  const s = readinessSubject(slug, lang);
  if (!s) notFound();
  const here = localize(lang, `/tools/readiness/${slug}`);
  return (
    <SiteFrame active="tools">
      <ToolHeader
        crumbs={[
          { label: tools.crumbs.tools, href: localize(lang, '/tools') },
          { label: w.crumb, href: localize(lang, '/tools/readiness') },
        ]}
        pill={w.title}
        icon="fact_check"
        tone="xp"
        title={`${s.level} ${s.name}`}
        intro={w.intro}
        art={images.mascot.readiness}
        artOnPhones={false}
      >
        {w.englishOnly ? <p className="self-start rounded-full bg-[color-mix(in_srgb,var(--bp-xp)_24%,var(--bp-card))] px-3 py-1.5 text-sm font-bold text-ink">{w.englishOnly}</p> : null}
      </ToolHeader>
      <section className="mx-auto w-full max-w-[880px] px-4 py-10 sm:px-8">
        <ReadinessCheck
          art={{ ready: images.mascot.resultReady, onway: images.mascot.resultOnway, build: images.mascot.resultBuild }}
          slug={slug}
          subject={s.name} level={s.level} units={s.units} words={w} shareUrl={new URL(here, site.url).href} cardUrl={`${here}/card`} otherHref={localize(lang, '/tools/readiness')} />
      </section>
    </SiteFrame>
  );
}
