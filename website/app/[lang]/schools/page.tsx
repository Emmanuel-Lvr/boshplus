import type { Metadata } from 'next';

import { ContactForm } from '@/components/forms/ContactForm';
import { SiteFrame } from '@/components/layout/SiteFrame';
import { ToolHeader } from '@/components/tools/ToolHeader';
import { Card, IconCircle } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { Img } from '@/components/ui/Img';
import { currentLang, dict } from '@/lib/dict';
import { alternatesFor } from '@/lib/seo';

export async function generateMetadata(): Promise<Metadata> {
  const { meta } = await dict();
  return { title: meta.schools.title, description: meta.schools.description, alternates: alternatesFor(await currentLang(), '/schools') };
}

/**
 * /schools: what every student already gets for free, what is planned for teachers (labelled as planned: none of it
 * exists yet), and a form whose messages arrive marked as a school enquiry.
 */
export default async function SchoolsPage() {
  const { pages, images } = await dict();
  const p = pages.schools;
  return (
    <SiteFrame>
      <ToolHeader crumbs={[]} pill={p.pill} icon="school" tone="teal" title={p.title} intro={p.intro} art={images.mascot.teacher} artOnPhones={false} />

      <section aria-labelledby="today" className="flex flex-col gap-5 px-4 py-12 sm:px-14">
        <h2 id="today" className="text-[26px] leading-8 font-black text-ink">
          {p.todayTitle}
        </h2>
        <ul data-reveal-group className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {p.today.map((t) => (
            <li key={t.title}>
              <Card tone={t.tone} tinted className="flex h-full flex-col gap-2.5 p-5">
                {/* The app's own illustrated icon for the feature; the plain icon only if one is missing. */}
                {'art' in t && t.art ? (
                  <Img src={t.art} width={56} height={56} alt="" className="h-14 w-14 object-contain" />
                ) : (
                  <IconCircle tone={t.tone} size={44}>
                    <Icon name={t.icon} fill size={22} />
                  </IconCircle>
                )}
                <h3 className="text-lg leading-6 font-extrabold text-ink">{t.title}</h3>
                <p className="text-[15px] leading-[22px] font-medium text-ink-muted">{t.body}</p>
              </Card>
            </li>
          ))}
        </ul>
      </section>

      <div className="grid items-start gap-8 border-t-[1.5px] border-line bg-surface px-4 py-12 sm:px-14 lg:grid-cols-[1fr_1.3fr]">
        <section aria-labelledby="planned" className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <h2 id="planned" className="text-[24px] leading-8 font-black text-ink">
              {p.plannedTitle}
            </h2>
            <span className="label rounded-full border-[1.5px] border-dashed border-xp-edge bg-[color-mix(in_srgb,var(--bp-xp)_20%,var(--bp-card))] px-3 py-1.5 text-ink">{p.plannedLabel}</span>
          </div>
          <ul data-reveal-group className="flex flex-col gap-3">
            {p.planned.map((item) => (
              <li key={item} className="flex items-start gap-2.5 text-[16px] leading-6 font-semibold text-ink">
                <Icon name="schedule" className="text-xp-ink" />
                {item}
              </li>
            ))}
          </ul>
        </section>
        <section aria-labelledby="school-form" className="flex flex-col gap-5 rounded-[28px] border-[1.5px] border-line bg-card p-6 sm:p-9">
          <div className="flex flex-col gap-1.5">
            <h2 id="school-form" className="text-[26px] leading-8 font-black text-ink">
              {p.formTitle}
            </h2>
            <p className="text-[15px] font-semibold text-ink-muted">{p.formBody}</p>
          </div>
          <ContactForm topic={p.topic} />
        </section>
      </div>
    </SiteFrame>
  );
}
