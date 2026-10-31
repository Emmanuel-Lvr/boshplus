import type { Metadata } from 'next';
import Link from 'next/link';

import { SiteFrame } from '@/components/layout/SiteFrame';
import { AppCta } from '@/components/tools/AppCta';
import { ToolHeader } from '@/components/tools/ToolHeader';
import { Card, IconCircle } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import type { Tone } from '@/content';
import { currentLang, dict } from '@/lib/dict';
import { fill, localize } from '@/lib/i18n';
import { alternatesFor } from '@/lib/seo';
import { formulaSubjects, formulasOf, topicsOf } from '@/lib/tools';

const LOOK: Record<string, { icon: string; tone: Tone }> = {
  mathematics: { icon: 'functions', tone: 'primary' },
  physics: { icon: 'bolt', tone: 'ai' },
  chemistry: { icon: 'science', tone: 'mint' },
  electrical: { icon: 'electric_bolt', tone: 'xp' },
  engineering: { icon: 'engineering', tone: 'teal' },
};

export async function generateMetadata(): Promise<Metadata> {
  const { tools } = await dict();
  return { title: tools.meta.formulas.title, description: tools.meta.formulas.description, alternates: alternatesFor(await currentLang(), '/tools/formulas') };
}

/** /tools/formulas: one card per subject, with its topics. */
export default async function FormulasPage() {
  const { tools, images, lang } = await dict();
  const w = tools.formulas;
  return (
    <SiteFrame active="tools">
      <ToolHeader crumbs={[{ label: tools.crumbs.tools, href: localize(lang, '/tools') }]} pill={tools.pill} icon="functions" tone="ai" title={w.title} intro={w.intro} art={images.mascot.formulas}>
        {w.englishOnly ? <p className="self-start rounded-full bg-[color-mix(in_srgb,var(--bp-xp)_24%,var(--bp-card))] px-3 py-1.5 text-sm font-bold text-ink">{w.englishOnly}</p> : null}
      </ToolHeader>
      <section data-reveal-group className="grid gap-5 px-4 py-12 sm:grid-cols-2 sm:px-14 lg:grid-cols-3">
        {formulaSubjects().map((s) => {
          const look = LOOK[s] ?? { icon: 'functions', tone: 'primary' as Tone };
          return (
            <Card key={s} as="article" tone={look.tone} edge lift className="group relative flex flex-col gap-3 p-6">
              <IconCircle tone={look.tone} size={52}>
                <Icon name={look.icon} fill size={26} />
              </IconCircle>
              <h2 className="text-xl font-black text-ink">
                <Link href={localize(lang, `/tools/formulas/${s}`)} className="text-ink no-underline after:absolute after:inset-0 after:rounded-card">
                  {w.subjects[s]}
                </Link>
              </h2>
              <span data-count-up className="label tone-ink self-start tabular-nums">{fill(w.count, { n: formulasOf(s).length })}</span>
              <p className="text-sm leading-5 font-semibold text-ink-muted" lang="en">
                {topicsOf(s).join(' · ')}
              </p>
            </Card>
          );
        })}
      </section>
      <AppCta />
    </SiteFrame>
  );
}
