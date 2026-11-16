import type { Metadata } from 'next';

import { SiteFrame } from '@/components/layout/SiteFrame';
import { AiTutor } from '@/components/sections/AiTutor';
import { CtaBanner } from '@/components/sections/CtaBanner';
import { ToolHeader } from '@/components/tools/ToolHeader';
import { Card } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { currentLang, dict } from '@/lib/dict';
import { alternatesFor } from '@/lib/seo';
import { FeatureIcon } from '@/components/ui/FeatureIcon';

export async function generateMetadata(): Promise<Metadata> {
  const { meta } = await dict();
  return { title: meta.tutor.title, description: meta.tutor.description, alternates: alternatesFor(await currentLang(), '/ai-study-tutor') };
}

/** /ai-study-tutor: what Ollie does and does not do, built from the same facts as the home page's tutor section. */
export default async function AiStudyTutorPage() {
  const { pages, images } = await dict();
  const p = pages.tutorPage;
  return (
    <SiteFrame>
      <ToolHeader crumbs={[]} pill={p.pill} icon="auto_awesome" tone="ai" title={p.title} intro={p.intro} art={images.mascot.tutor} artOnPhones={false} />

      <section aria-labelledby="does" className="flex flex-col gap-5 px-4 py-12 sm:px-14">
        <h2 id="does" className="text-[26px] leading-8 font-black text-ink">
          {p.doTitle}
        </h2>
        <ul data-reveal-group className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {p.does.map((t) => (
            <li key={t.title}>
              <Card tone={t.tone} tinted className="flex h-full flex-col gap-2.5 p-5">
                <FeatureIcon icon={t.icon} title={t.title} tone={t.tone} size={44} iconSize={22} />
                <h3 className="text-lg leading-6 font-extrabold text-ink">{t.title}</h3>
                <p className="text-[15px] leading-[22px] font-medium text-ink-muted">{t.body}</p>
              </Card>
            </li>
          ))}
        </ul>
      </section>

      <AiTutor />

      <section aria-labelledby="honest" className="flex flex-col gap-4 px-4 py-12 sm:px-14">
        <h2 id="honest" className="text-[24px] leading-8 font-black text-ink">
          {p.honestTitle}
        </h2>
        <ul className="flex flex-col gap-3">
          {p.honest.map((h) => (
            <li key={h} className="flex items-start gap-2.5 text-[16px] leading-6 font-semibold text-ink">
              <Icon name="info" className="text-primary" />
              {h}
            </li>
          ))}
        </ul>
      </section>

      <CtaBanner />
    </SiteFrame>
  );
}
