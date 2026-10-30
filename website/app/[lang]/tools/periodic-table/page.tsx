import type { Metadata } from 'next';

import { SiteFrame } from '@/components/layout/SiteFrame';
import { AppCta } from '@/components/tools/AppCta';
import { PeriodicTable } from '@/components/tools/PeriodicTable';
import { ToolHeader } from '@/components/tools/ToolHeader';
import { currentLang, dict } from '@/lib/dict';
import { HTML_LANG, localize } from '@/lib/i18n';
import { alternatesFor } from '@/lib/seo';
import { elements } from '@/lib/tools';

export async function generateMetadata(): Promise<Metadata> {
  const { tools } = await dict();
  return { title: tools.meta.table.title, description: tools.meta.table.description, alternates: alternatesFor(await currentLang(), '/tools/periodic-table') };
}

export default async function PeriodicTablePage() {
  const { tools, images, lang } = await dict();
  return (
    <SiteFrame active="tools">
      <ToolHeader
        crumbs={[{ label: tools.crumbs.tools, href: localize(lang, '/tools') }]}
        pill={tools.pill}
        icon="science"
        tone="mint"
        title={tools.table.title}
        intro={tools.table.intro}
        art={images.mascot.scientist}
      />
      <section className="px-4 py-10 sm:px-14">
        <PeriodicTable
          list={elements(lang)}
          locale={HTML_LANG[lang]}
          hrefFor={(slug) => localize(lang, `/tools/periodic-table/${slug}`)}
          legend={{ all: tools.table.all, title: tools.table.families, labels: tools.categories, scrollHint: tools.table.scrollHint }}
        />
      </section>
      <AppCta />
    </SiteFrame>
  );
}
