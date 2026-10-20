import Link from 'next/link';

import { EmailForm } from '@/components/forms/EmailForm';
import { Icon } from '@/components/ui/Icon';
import { Img } from '@/components/ui/Img';
import { StoreBadges } from '@/components/ui/StoreBadges';
import { appIsPublished } from '@/content';
import { dict } from '@/lib/dict';
import { localize } from '@/lib/i18n';

export async function CtaBanner() {
  const { cta, images, lang } = await dict();
  return (
    <section id="waitlist" aria-labelledby="cta-title" className="px-3 pt-16 pb-10 sm:px-8">
      <div className="on-dark relative flex flex-wrap items-center gap-10 overflow-hidden rounded-[32px] bg-[linear-gradient(120deg,#3D5AFE_0%,#5E25E1_60%,#7C4DFF_100%)] p-6 text-white shadow-[0_6px_0_var(--bp-hero-edge)] sm:p-14">
        <div aria-hidden className="absolute -top-32 -right-20 h-[420px] w-[420px] rounded-full bg-[radial-gradient(circle,rgba(255,201,60,0.35),transparent_65%)]" />
        <div className="relative flex min-w-0 flex-[1_1_480px] flex-col gap-5">
          <h2 id="cta-title" data-split className="max-w-[8.4em] text-[clamp(2.1rem,1.2rem+3.4vw,4rem)] leading-[1.04] font-black tracking-[-0.03em]">
            {cta.headline}
          </h2>
          <p className="max-w-[34em] text-[17px] leading-[26px] font-semibold text-[#E2DFFF]">{cta.body}</p>
          {!appIsPublished ? <EmailForm kind="waitlist" variant="onDark" className="max-w-[560px]" /> : null}
          <div className="flex flex-wrap items-center gap-3">
            <StoreBadges size="md" />
            <div className="hidden items-center gap-3 sm:flex">
              <div role="img" aria-label={cta.qrLabel} className="flex h-[76px] w-[76px] items-center justify-center rounded-[14px] bg-white text-hero">
                <Icon name="qr_code_2" size={44} />
              </div>
              <span className="max-w-[7.2em] text-xs font-bold text-[#E2DFFF]">{cta.qrCaption}</span>
            </div>
          </div>
        </div>
        <div data-speed="0.2" className="relative hidden flex-[0_1_300px] md:block">
          <Img src={images.mascot.phone.src} width={images.mascot.phone.width} height={images.mascot.phone.height} alt={images.mascot.phone.alt} sizes="300px" className="float h-auto w-[300px] drop-shadow-[0_20px_30px_rgba(0,0,0,0.25)]" />
        </div>
      </div>
      <div className="flex justify-center pt-5">
        <Link href={localize(lang, '/support')} className="inline-flex min-h-11 items-center gap-1.5 px-2 text-[15px] font-extrabold text-rose-ink no-underline hover:underline">
          {cta.support}
          <Icon name="favorite" fill size={18} />
        </Link>
      </div>
    </section>
  );
}
