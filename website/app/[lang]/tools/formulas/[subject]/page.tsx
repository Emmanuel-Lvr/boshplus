import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { SiteFrame } from '@/components/layout/SiteFrame';
import { AppCta } from '@/components/tools/AppCta';
import { FormulaCard } from '@/components/tools/FormulaCard';
import { FormulaSearch } from '@/components/tools/FormulaSearch';
import { ToolHeader } from '@/components/tools/ToolHeader';
import { currentLang, dict } from '@/lib/dict';
import { fill, localize } from '@/lib/i18n';
import { alternatesFor } from '@/lib/seo';
import { formulaSubjects, formulasOf, topicsOf } from '@/lib/tools';

type Params = { params: Promise<{ subject: string }> };

export function generateStaticParams() {
  return formulaSubjects().map((subject) => ({ subject }));
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { subject } = await params;
  const { tools } = await dict();
  const name = tools.formulas.subjects[subject];
  if (!name) return {};
  return {
    title: `${name} · ${tools.meta.formulas.title}`,
    description: `${fill(tools.formulas.count, { n: formulasOf(subject).length })}: ${topicsOf(subject).join(', ')}.`,
    alternates: alternatesFor(await currentLang(), `/tools/formulas/${subject}`),
  };
}

/** Every formula of one subject, grouped by topic, with a search box that filters them on the page. */
export default async function FormulaSubjectPage({ params }: Params) {
  const { subject } = await params;
  const { tools, images, lang } = await dict();
  const w = tools.formulas;
  const name = w.subjects[subject];
  if (!name || !formulaSubjects().includes(subject)) notFound();
  const list = formulasOf(subject);

  return (
    <SiteFrame active="tools">
      <ToolHeader
        crumbs={[
          { label: tools.crumbs.tools, href: localize(lang, '/tools') },
          { label: w.title, href: localize(lang, '/tools/formulas') },
        ]}
        pill={fill(w.count, { n: list.length })}
        icon="functions"
        tone="ai"
        title={name}
        intro={w.intro}
        art={images.mascot.formulas}
      >
        {w.englishOnly ? <p className="self-start rounded-full bg-[color-mix(in_srgb,var(--bp-xp)_24%,var(--bp-card))] px-3 py-1.5 text-sm font-bold text-ink">{w.englishOnly}</p> : null}
      </ToolHeader>
      <div className="flex flex-col gap-8 px-4 py-10 sm:px-14" lang="en">
        <div lang={lang}>
          <FormulaSearch label={w.search} placeholder={w.searchPlaceholder} empty={w.noResults} />
        </div>
        {topicsOf(subject).map((topic) => (
          <section key={topic} data-topic aria-label={topic} className="flex flex-col gap-4">
            <h2 className="text-2xl font-black text-ink">{topic}</h2>
            <div className="grid items-start gap-4 lg:grid-cols-2">
              {list
                .filter((f) => f.topic === topic)
                .map((f) => (
                  <FormulaCard key={f.id} f={f} words={w} />
                ))}
            </div>
          </section>
        ))}
      </div>
      <AppCta />
    </SiteFrame>
  );
}
