import type { Metadata } from 'next';

import { SiteFrame } from '@/components/layout/SiteFrame';
import { AppCta } from '@/components/tools/AppCta';
import { ToolHeader } from '@/components/tools/ToolHeader';
import { UnitConverter } from '@/components/tools/UnitConverter';
import { currentLang, dict } from '@/lib/dict';
import { HTML_LANG, localize } from '@/lib/i18n';
import { alternatesFor } from '@/lib/seo';
import { units } from '@/lib/tools';

export async function generateMetadata(): Promise<Metadata> {
  const { tools } = await dict();
  return { title: tools.meta.units.title, description: tools.meta.units.description, alternates: alternatesFor(await currentLang(), '/tools/unit-converter') };
}

export default async function UnitConverterPage() {
  const { tools, images, lang } = await dict();
  return (
    <SiteFrame active="tools">
      <ToolHeader
        crumbs={[{ label: tools.crumbs.tools, href: localize(lang, '/tools') }]}
        pill={tools.pill}
        icon="straighten"
        tone="primary"
        title={tools.units.title}
        intro={tools.units.intro}
        art={images.mascot.measure}
      />
      <section className="px-4 py-10 sm:px-14">
        <UnitConverter categories={units(lang)} words={tools.units} locale={HTML_LANG[lang]} />
      </section>
      <AppCta />
    </SiteFrame>
  );
}
