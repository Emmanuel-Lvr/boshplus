import type { Metadata } from 'next';

import { SiteFrame } from '@/components/layout/SiteFrame';
import { ToolHeader } from '@/components/tools/ToolHeader';
import { Button } from '@/components/ui/Button';
import { IconCircle } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { currentLang, dict } from '@/lib/dict';
import { localize } from '@/lib/i18n';
import { alternatesFor } from '@/lib/seo';

export async function generateMetadata(): Promise<Metadata> {
  const { meta } = await dict();
  return { title: meta.help.title, description: meta.help.description, alternates: alternatesFor(await currentLang(), '/help') };
}

/** /help: questions and answers by topic (native <details>, so it works without JavaScript), then a way to write to us. */
export default async function HelpPage() {
  const { pages, images, lang } = await dict();
  const p = pages.help;
  return (
    <SiteFrame>
      <ToolHeader crumbs={[]} pill={p.pill} icon="help" tone="ai" title={p.title} intro={p.intro} art={images.mascot.help} artOnPhones={false}>
        <nav aria-label={p.jump} className="flex flex-wrap gap-2">
          {p.topics.map((t) => (
            <a key={t.id} href={`#${t.id}`} className="inline-flex min-h-10 items-center gap-1.5 rounded-full border-[1.5px] border-line bg-card px-3.5 text-sm font-extrabold text-ink no-underline hover:border-primary">
              <Icon name={t.icon} size={18} className="text-primary" />
              {t.title}
            </a>
          ))}
        </nav>
      </ToolHeader>

      <div data-reveal-group className="mx-auto flex w-full max-w-[880px] flex-col gap-12 px-4 py-12 sm:px-8">
        {p.topics.map((t) => (
          <section key={t.id} id={t.id} aria-labelledby={`${t.id}-title`} className="flex scroll-mt-28 flex-col gap-4">
            <h2 id={`${t.id}-title`} className="flex items-center gap-3 text-[24px] leading-8 font-black text-ink">
              <IconCircle tone="ai" size={44}>
                <Icon name={t.icon} fill size={22} />
              </IconCircle>
              {t.title}
            </h2>
            <div className="flex flex-col gap-2.5">
              {t.items.map((item) => (
                <details key={item.q} className="group rounded-2xl border-[1.5px] border-line bg-card open:border-primary">
                  <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-5 py-3.5 text-[16px] leading-6 font-extrabold text-ink [&::-webkit-details-marker]:hidden">
                    {item.q}
                    <Icon name="add" size={22} className="shrink-0 text-primary transition-transform duration-200 group-open:rotate-45" />
                  </summary>
                  <p className="px-5 pb-4 text-[15px] leading-[23px] font-medium text-ink-muted">{item.a}</p>
                </details>
              ))}
            </div>
          </section>
        ))}

        <div className="flex flex-wrap items-center gap-5 rounded-card border-[1.5px] border-line bg-tint p-6">
          <div className="flex min-w-0 flex-[1_1_260px] flex-col gap-1">
            <h2 className="text-xl font-black text-ink">{p.stillTitle}</h2>
            <p className="text-[15px] font-semibold text-ink-muted">{p.stillBody}</p>
          </div>
          <Button href={localize(lang, '/contact')} icon="mail">
            {p.stillCta}
          </Button>
        </div>
      </div>
    </SiteFrame>
  );
}
