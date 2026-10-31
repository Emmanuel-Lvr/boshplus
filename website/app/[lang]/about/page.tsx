import type { Metadata } from 'next';

import { SiteFrame } from '@/components/layout/SiteFrame';
import { ToolHeader } from '@/components/tools/ToolHeader';
import { Button } from '@/components/ui/Button';
import { Card, IconCircle } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { Img } from '@/components/ui/Img';
import { currentLang, dict } from '@/lib/dict';
import { localize } from '@/lib/i18n';
import { alternatesFor } from '@/lib/seo';

export async function generateMetadata(): Promise<Metadata> {
  const { meta } = await dict();
  return { title: meta.about.title, description: meta.about.description, alternates: alternatesFor(await currentLang(), '/about') };
}

/** /about: the mission, what BoshPlus cares about, the story and the team (the last two are the owner's drafts). */
export default async function AboutPage() {
  const { pages, images, lang, nav } = await dict();
  const p = pages.about;
  return (
    <SiteFrame>
      <ToolHeader crumbs={[]} pill={p.pill} icon="favorite" tone="rose" title={p.title} intro={p.intro} art={images.mascot.wave} />

      <section aria-labelledby="mission" className="grid items-start gap-8 px-4 py-14 sm:px-14 lg:grid-cols-[1fr_1.4fr]">
        <div className="flex flex-col gap-3">
          <h2 id="mission" className="text-[28px] leading-9 font-black text-ink">
            {p.missionTitle}
          </h2>
          <p className="text-[18px] leading-[28px] font-semibold text-ink">{p.mission}</p>
        </div>
        <div className="flex flex-col gap-4">
          <h2 className="text-[22px] leading-7 font-black text-ink">{p.valuesTitle}</h2>
          <ul data-reveal-group className="grid gap-4 sm:grid-cols-2">
            {p.values.map((v) => (
              <li key={v.title}>
                <Card tone={v.tone} tinted className="flex h-full flex-col gap-2.5 p-5">
                  <IconCircle tone={v.tone} size={44}>
                    <Icon name={v.icon} fill size={22} />
                  </IconCircle>
                  <h3 className="text-lg leading-6 font-extrabold text-ink">{v.title}</h3>
                  <p className="text-[15px] leading-[22px] font-medium text-ink-muted">{v.body}</p>
                </Card>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section aria-labelledby="story" className="grid gap-8 border-y-[1.5px] border-line bg-surface px-4 py-14 sm:px-14 lg:grid-cols-[1.4fr_1fr]">
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <h2 id="story" className="text-[28px] leading-9 font-black text-ink">
              {p.storyTitle}
            </h2>
            <span className="label rounded-full border-[1.5px] border-dashed border-line px-3 py-1.5 text-ink-muted">{p.draftLabel}</span>
          </div>
          {p.story.map((para) => (
            <p key={para} className="max-w-[40em] text-[17px] leading-[27px] font-medium text-ink">
              {para}
            </p>
          ))}
        </div>
        <div className="flex flex-col gap-4">
          <h2 className="text-[22px] leading-7 font-black text-ink">{p.teamTitle}</h2>
          <Img src={images.mascot.team.src} width={images.mascot.team.width} height={images.mascot.team.height} alt="" sizes="(max-width: 1024px) 90vw, 420px" className="h-auto w-full max-w-[420px]" />
          <ul data-reveal-group className="flex flex-col gap-3">
            {p.team.map((m) => (
              <li key={m.name} className="flex items-center gap-3.5 rounded-card border-[1.5px] border-line bg-card p-4">
                <Img src={images.mascot.avatar.src} width={56} height={56} alt="" className="h-14 w-14 rounded-full bg-tint object-cover" />
                <span className="flex flex-col">
                  <span className="text-[17px] font-extrabold text-ink">{m.name}</span>
                  <span className="text-sm font-semibold text-ink-muted">{m.role}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="px-3 py-10 sm:px-8">
        <div className="on-dark flex flex-wrap items-center gap-6 rounded-[28px] bg-hero p-6 text-white shadow-[0_6px_0_var(--bp-hero-edge)] sm:p-10">
          <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-2">
            <h2 className="text-2xl font-black">{p.joinTitle}</h2>
            <p className="max-w-[34em] text-[15px] leading-[22px] font-semibold text-[#D9DDFB]">{p.joinBody}</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button href={localize(lang, '/contact')} variant="premium" icon="mail">
              {p.joinCta}
            </Button>
            <Button href={localize(lang, '/support')} variant="secondary" icon="favorite">
              {nav.support.label}
            </Button>
          </div>
        </div>
      </section>
    </SiteFrame>
  );
}
