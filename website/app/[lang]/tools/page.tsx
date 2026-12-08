import type { Metadata } from 'next';
import Link from 'next/link';

import { SiteFrame } from '@/components/layout/SiteFrame';
import { AppCta } from '@/components/tools/AppCta';
import { ToolHeader } from '@/components/tools/ToolHeader';
import { Card } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { Img } from '@/components/ui/Img';
import { currentLang, dict } from '@/lib/dict';
import { fill, localize } from '@/lib/i18n';
import { alternatesFor } from '@/lib/seo';
import { readinessSubjects } from '@/lib/readiness';
import { formulaCount, unitCount, units } from '@/lib/tools';
import { FeatureIcon } from '@/components/ui/FeatureIcon';

export async function generateMetadata(): Promise<Metadata> {
  const { tools } = await dict();
  return { title: tools.meta.hub.title, description: tools.meta.hub.description, alternates: alternatesFor(await currentLang(), '/tools') };
}

/** /tools: the free study tools, one card each. */
export default async function ToolsPage() {
  const { tools, images, lang } = await dict();
  const art = { 'periodic-table': images.mascot.scientist, 'unit-converter': images.mascot.measure, formulas: images.mascot.formulas, readiness: images.mascot.readiness } as const;
  const counts = { units: unitCount(), categories: units(lang).length, formulas: formulaCount(), subjects: readinessSubjects(lang).length };
  return (
    <SiteFrame active="tools">
      <ToolHeader crumbs={[]} pill={tools.pill} icon="calculate" tone="teal" title={tools.headline} intro={tools.intro} />
      <section data-reveal-group className="grid gap-5 px-4 py-14 sm:px-14 md:grid-cols-2 xl:grid-cols-4">
        {tools.hub.map((t) => (
          <Card key={t.id} as="article" tone={t.tone} edge lift className="group relative flex flex-col gap-4 p-7">
            <div className="flex items-start justify-between gap-3">
              <FeatureIcon icon={t.icon} title={t.title} tone={t.tone} size={60} iconSize={30} />
              <Img
                src={art[t.id as keyof typeof art].src}
                width={art[t.id as keyof typeof art].width}
                height={art[t.id as keyof typeof art].height}
                alt=""
                sizes="128px"
                className="-mt-3 -mr-2 h-auto w-28 transition-transform duration-300 group-hover:-rotate-3 group-hover:scale-105 motion-reduce:transition-none"
              />
            </div>
            <h2 className="text-2xl leading-[30px] font-black text-ink">
              {/* The whole card is the link (the ::after covers it), with one clear name for screen readers. */}
              <Link href={localize(lang, `/tools/${t.id}`)} className="text-ink no-underline after:absolute after:inset-0 after:rounded-card">
                {t.title}
              </Link>
            </h2>
            <p className="text-[15px] leading-[22px] font-medium text-ink-muted">{fill(t.body, counts)}</p>
            <div className="mt-auto flex items-center justify-between pt-2">
              <span data-count-up className="label tone-ink tabular-nums">{fill(t.meta, counts)}</span>
              <span aria-hidden className="inline-flex items-center gap-1 text-sm font-extrabold text-primary">
                {tools.open}
                <Icon name="arrow_forward" size={18} className="transition-transform duration-200 group-hover:translate-x-1" />
              </span>
            </div>
          </Card>
        ))}
      </section>
      <AppCta />
    </SiteFrame>
  );
}
