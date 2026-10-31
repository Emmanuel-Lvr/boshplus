import type { Metadata } from 'next';
import Link from 'next/link';

import { EmailForm } from '@/components/forms/EmailForm';
import { SiteFrame } from '@/components/layout/SiteFrame';
import { ToolHeader } from '@/components/tools/ToolHeader';
import { Card } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { StoreBadges } from '@/components/ui/StoreBadges';
import { appIsPublished } from '@/content';
import { currentLang, dict } from '@/lib/dict';
import { localize } from '@/lib/i18n';
import { alternatesFor } from '@/lib/seo';

export async function generateMetadata(): Promise<Metadata> {
  const { meta } = await dict();
  return { title: meta.download.title, description: meta.download.description, alternates: alternatesFor(await currentLang(), '/download') };
}

/** /download: the store buttons ("Coming soon" until the app is out), what you get, the waitlist, and things to try today. */
export default async function DownloadPage() {
  const { pages, images, lang } = await dict();
  const p = pages.download;
  return (
    <SiteFrame>
      <ToolHeader crumbs={[]} pill={p.pill} icon="download" tone="primary" title={p.title} intro={appIsPublished ? p.introLive : p.introSoon} art={images.mascot.phone}>
        <StoreBadges />
      </ToolHeader>

      <div data-reveal-group className="grid items-start gap-6 px-4 py-12 sm:px-14 lg:grid-cols-2">
        <Card tone="primary" edge className="flex flex-col gap-4 p-6 sm:p-8">
          <h2 className="text-2xl font-black text-ink">{p.whatTitle}</h2>
          <ul className="flex flex-col gap-3">
            {p.what.map((w) => (
              <li key={w} className="flex items-start gap-2.5 text-[16px] leading-6 font-semibold text-ink">
                <Icon name="check_circle" fill className="text-mint" />
                {w}
              </li>
            ))}
          </ul>
          <div className="flex flex-col gap-2.5 border-t-[1.5px] border-line pt-4">
            <span className="label text-ink-muted">{p.worksTitle}</span>
            <ul className="flex flex-wrap gap-2">
              {p.works.map((w) => (
                <li key={w.label} className="inline-flex items-center gap-1.5 rounded-full bg-tint px-3 py-1.5 text-sm font-extrabold text-ink">
                  <Icon name={w.icon} size={18} className="text-primary" />
                  {w.label}
                </li>
              ))}
            </ul>
          </div>
        </Card>

        <div className="flex flex-col gap-6">
          {!appIsPublished ? (
            <div className="on-dark flex flex-col gap-3 rounded-[28px] bg-hero p-6 text-white shadow-[0_6px_0_var(--bp-hero-edge)] sm:p-8">
              <h2 className="text-2xl font-black">{p.waitlistTitle}</h2>
              <p className="text-[15px] font-semibold text-[#D9DDFB]">{p.waitlistBody}</p>
              <EmailForm kind="waitlist" variant="onDark" />
            </div>
          ) : null}
          <Card className="flex flex-col gap-3 p-6">
            <h2 className="text-xl font-black text-ink">{p.tryTitle}</h2>
            <ul className="flex flex-col gap-2">
              {p.try.map((t) => (
                <li key={t.href}>
                  <Link href={localize(lang, t.href)} className="group flex min-h-12 items-center gap-3 rounded-2xl border-[1.5px] border-line px-4 text-[15px] font-extrabold text-ink no-underline transition-colors duration-200 hover:border-primary hover:bg-tint">
                    <Icon name={t.icon} size={22} className="text-primary" />
                    <span className="flex-1">{t.label}</span>
                    <Icon name="arrow_forward" size={20} className="text-primary transition-transform duration-200 group-hover:translate-x-1" />
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </SiteFrame>
  );
}
