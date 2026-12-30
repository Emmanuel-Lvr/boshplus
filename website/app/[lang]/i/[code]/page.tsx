import type { Metadata } from 'next';
import Image from 'next/image';
import { Suspense } from 'react';

import { CopyCode } from '@/components/invite/CopyCode';
import { SiteFrame } from '@/components/layout/SiteFrame';
import { Button } from '@/components/ui/Button';
import { Pill } from '@/components/ui/Pill';
import { StoreBadges } from '@/components/ui/StoreBadges';
import { appIsPublished } from '@/content';
import { dict } from '@/lib/dict';
import { localize } from '@/lib/i18n';

type Params = { params: Promise<{ code: string }> };

/** Every code is its own address, so there is nothing to prepare at build time: the page is made when somebody opens it. */
export const instant = false;

/** The same words for every code: a preview in WhatsApp never shows more than "a friend invited you". */
export async function generateMetadata(): Promise<Metadata> {
  const { meta } = await dict();
  return { title: meta.invite.title, description: meta.invite.description, robots: { index: false } };
}

/** The same shape as the app's own codes (src/invite/code.ts): three letters and four characters, or nothing. */
function readCode(raw: string): string | null {
  const code = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return /^[A-Z]{3}[2-9A-HJKMNP-Z]{4}$/.test(code) ? `${code.slice(0, 3)}-${code.slice(3)}` : null;
}

/** /i/ADA-7K2M: where an invitation sent from the app points. It shows the code and how to use it; it does not check it. */
export default function InvitePage({ params }: Params) {
  return (
    <SiteFrame>
      <section className="relative flex min-h-[70vh] items-center justify-center px-4 py-12">
        <div className="relative flex w-full max-w-[600px] flex-col items-center gap-4 rounded-[32px] border-[1.5px] border-t-[6px] border-line border-t-primary bg-card p-6 text-center shadow-[0_30px_70px_rgba(47,58,133,0.14)] sm:p-10">
          <Suspense fallback={<div className="min-h-[480px]" />}>
            <Invitation params={params} />
          </Suspense>
        </div>
      </section>
    </SiteFrame>
  );
}

async function Invitation({ params }: Params) {
  const { code: raw } = await params;
  const { images, pages, lang } = await dict();
  const w = pages.invite;
  const code = readCode(raw);
  const art = code ? images.mascot.friends : images.mascot.thinking;
  return (
    <>
      <Image src={art.src} width={art.width} height={art.height} alt={art.alt} priority sizes="190px" className="pop-in -mt-1 h-auto w-[170px] sm:w-[190px]" />
      <Pill tone="primary" icon="favorite">
        {w.pill}
      </Pill>
      <h1 className="text-[clamp(1.8rem,1.4rem+1.8vw,2.6rem)] leading-[1.1] font-black tracking-[-0.02em] text-ink">{code ? w.title : w.badTitle}</h1>
      {code ? (
        <>
          <div className="flex w-full flex-col items-center gap-1 rounded-3xl bg-tint px-4 py-5">
            <span className="label text-ink-muted">{w.codeLabel}</span>
            <span className="text-[clamp(2.2rem,1.6rem+4vw,3.4rem)] leading-none font-black tracking-[0.04em] whitespace-nowrap text-ink select-all">{code}</span>
          </div>
          <CopyCode code={code} label={w.copy} done={w.copied} />
          <div className="w-full border-t-[1.5px] border-line pt-5 text-left">
            <h2 className="text-xl font-black text-ink">{w.stepsTitle}</h2>
            <ol className="mt-3 flex flex-col gap-3">
              {w.steps.map((s, i) => (
                <li key={s} className="flex items-start gap-3 text-[16px] leading-6 font-semibold text-ink">
                  <span aria-hidden className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary-fill text-sm font-black text-white">
                    {i + 1}
                  </span>
                  {s}
                </li>
              ))}
            </ol>
          </div>
          {appIsPublished ? null : <p className="text-[15px] leading-6 font-semibold text-ink-muted">{w.soon}</p>}
        </>
      ) : (
        <p className="max-w-[28em] text-[17px] leading-[26px] font-semibold text-ink-muted">{w.badBody}</p>
      )}
      {appIsPublished ? <StoreBadges /> : <Button href={localize(lang, '/download')} variant="secondary" size="lg" icon="notifications">{w.waitlist}</Button>}
    </>
  );
}
