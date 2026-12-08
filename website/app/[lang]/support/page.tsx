import type { Metadata } from 'next';
import { Suspense } from 'react';

import { ContactForm } from '@/components/forms/ContactForm';
import { SiteFrame } from '@/components/layout/SiteFrame';
import { CancelledNotice } from '@/components/support/CancelledNotice';
import { DonationCard } from '@/components/support/DonationCard';
import { OtherWays, SupportArt, SupportersWall, SupportIntro, unfilled, WhereMoneyGoes } from '@/components/support/SupportBlocks';
import { Card } from '@/components/ui/Card';
import { artFor } from '@/components/ui/FeatureIcon';
import { Icon } from '@/components/ui/Icon';
import { Img } from '@/components/ui/Img';
import { currentLang, dict } from '@/lib/dict';
import { alternatesFor } from '@/lib/seo';

export async function generateMetadata(): Promise<Metadata> {
  const { meta } = await dict();
  return { title: meta.support.title, description: meta.support.description, alternates: alternatesFor(await currentLang(), '/support') };
}

export default async function SupportPage() {
  const { forms, site, support } = await dict();
  return (
    <SiteFrame active="support">
      <section aria-labelledby="support-title" className="relative px-4 pt-12 pb-16 sm:px-14 sm:pt-16">
        <div aria-hidden className="pointer-events-none absolute top-10 right-[10%] h-[460px] w-[460px] rounded-full bg-[radial-gradient(circle,rgba(255,201,60,0.35),rgba(255,77,109,0.12)_45%,transparent_70%)]" />
        <div className="relative grid items-start gap-12 lg:grid-cols-2">
          <div className="flex flex-col gap-5">
            <Suspense fallback={null}>
              <CancelledNotice />
            </Suspense>
            <SupportIntro as="h1" titleId="support-title" />
            <SupportArt />
          </div>
          <DonationCard headingLevel="h2" />
        </div>
      </section>

      {support.otherWays.some((w) => !unfilled(w)) ? (
        <section aria-label={support.otherWaysTitle} className="px-4 pb-16 sm:px-14">
          <OtherWays headingLevel="h2" />
        </section>
      ) : null}

      <section aria-label={support.whereTitle} className="border-y-[1.5px] border-line bg-surface px-4 py-16 sm:px-14">
        <WhereMoneyGoes big />
      </section>

      <div className="flex flex-col gap-12 px-4 py-16 sm:px-14">
        <SupportersWall />
        <div className="grid gap-6 lg:grid-cols-2">
          <Card data-reveal className="flex flex-col gap-4 bg-tint! p-7">
            <h2 className="text-[22px] leading-7 font-extrabold text-ink">{support.freeHelpTitle}</h2>
            <ul className="flex flex-col gap-3">
              {support.freeHelp.map((h) => (
                <li key={h.label} className="flex items-start gap-2.5 text-[15px] leading-[22px] font-semibold text-ink">
                  {artFor(h.icon) ? <Img src={artFor(h.icon)!} width={28} height={28} alt="" className="h-7 w-7 shrink-0 object-contain" /> : <Icon name={h.icon} fill className="text-primary" />}
                  {h.label}
                </li>
              ))}
            </ul>
          </Card>
          <Card data-reveal className="flex flex-col gap-3.5 p-7">
            <h2 className="text-[22px] leading-7 font-extrabold text-ink">{support.goodToKnowTitle}</h2>
            {support.goodToKnow.map((g) => (
              <p key={g.strong} className="flex items-start gap-2.5 text-[15px] leading-[22px] font-semibold text-ink">
                <Icon name={g.icon} className="text-primary" />
                <span>
                  <b>{g.strong}</b> {g.text}
                  {g.icon === 'undo' ? (
                    <>
                      {' '}
                      <a href={`mailto:${site.contact.support}`} className="font-extrabold text-primary">
                        {site.contact.support}
                      </a>
                    </>
                  ) : null}
                </span>
              </p>
            ))}
          </Card>
        </div>

        <section aria-labelledby="contact-title" data-reveal className="flex flex-col gap-5 rounded-[28px] border-[1.5px] border-line bg-card p-6 sm:p-9">
          <div className="flex flex-col gap-1.5">
            <h2 id="contact-title" className="text-[26px] leading-8 font-black text-ink">
              {forms.contact.title}
            </h2>
            <p className="text-[15px] font-semibold text-ink-muted">{forms.contact.body}</p>
          </div>
          <ContactForm />
        </section>
      </div>
    </SiteFrame>
  );
}
