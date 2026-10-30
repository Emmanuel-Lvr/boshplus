import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';

import { SiteFrame } from '@/components/layout/SiteFrame';
import { ThanksFx } from '@/components/support/ThanksFx';
import { Button } from '@/components/ui/Button';
import { Pill } from '@/components/ui/Pill';
import { dict } from '@/lib/dict';
import { localize } from '@/lib/i18n';

export async function generateMetadata(): Promise<Metadata> {
  const { meta } = await dict();
  return { title: meta.thanks.title, robots: { index: false } };
}

/**
 * Where the hosted checkout sends people back to. It never claims the payment succeeded (the webhook is the
 * only source of truth for that); it thanks them and points to the receipt the payment provider emails.
 */
export default async function ThanksPage() {
  const { images, site, support, lang } = await dict();
  const t = support.thanks;
  return (
    <SiteFrame active="support">
      <section className="relative flex min-h-[70vh] items-center justify-center px-4 py-16">
        <div data-thanks-card className="relative flex w-full max-w-[640px] flex-col items-center gap-4.5 rounded-[32px] border-[1.5px] border-t-[6px] border-line border-t-xp bg-card p-8 text-center shadow-[0_30px_70px_rgba(47,58,133,0.14)] sm:p-11">
          <Image src={images.mascot.celebrate.src} width={images.mascot.celebrate.width} height={images.mascot.celebrate.height} alt={images.mascot.celebrate.alt} priority sizes="200px" className="pop-in -mt-2 h-auto w-[180px] sm:w-[200px]" />
          <Pill tone="rose" icon="favorite">
            {t.pill}
          </Pill>
          <h1 className="intro-text text-[clamp(2.2rem,1.6rem+2.4vw,3.5rem)] leading-[1.06] font-black tracking-[-0.03em] text-ink">{t.headline}</h1>
          <p className="intro-text max-w-[30em] text-[17px] leading-[26px] font-semibold text-ink-muted" style={{ ['--d' as string]: '0.1s' }}>
            {t.body}
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-1.5">
            <Button href={localize(lang, '/')} size="lg" icon="home">
              {t.home}
            </Button>
            <ThanksFx label={t.share} />
          </div>
          <div className="flex w-full flex-col gap-1.5 border-t-[1.5px] border-line pt-3.5 text-sm leading-5 font-semibold text-ink-muted">
            <span>
              {t.retry}{' '}
              <Link href={localize(lang, '/support')} className="font-extrabold text-primary">
                {t.retryLink}
              </Link>
              .
            </span>
            <span>
              {t.questions}{' '}
              <a href={`mailto:${site.contact.support}`} className="font-extrabold text-primary">
                {site.contact.support}
              </a>
            </span>
          </div>
        </div>
      </section>
    </SiteFrame>
  );
}
