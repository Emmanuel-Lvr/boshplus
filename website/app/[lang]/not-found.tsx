import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';

import { SiteFrame } from '@/components/layout/SiteFrame';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { Pill } from '@/components/ui/Pill';
import { dict } from '@/lib/dict';
import { localize } from '@/lib/i18n';

export async function generateMetadata(): Promise<Metadata> {
  const { meta } = await dict();
  return { title: meta.notFound.title, robots: { index: false } };
}

export default async function NotFound() {
  const { images, notFound, ui, lang } = await dict();
  return (
    <SiteFrame>
      <section className="relative flex min-h-[72vh] flex-wrap items-center justify-center gap-12 px-4 py-14">
        <div aria-hidden className="pointer-events-none absolute top-1/2 left-1/2 h-[640px] w-[640px] max-w-full -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(124,77,255,0.18),rgba(61,90,254,0.08)_45%,transparent_70%)]" />
        <div className="relative flex flex-col items-center">
          <span aria-hidden className="outline-numeral text-[150px] leading-[0.9] [--c:var(--bp-primary-fill)] sm:text-[220px]">
            404
          </span>
          <div className="float -mt-16 sm:-mt-24" style={{ ['--r' as string]: '-3deg' }}>
            <span data-ollie className="block">
              <Image src={images.mascot.oops.src} width={images.mascot.oops.width} height={images.mascot.oops.height} alt={images.mascot.oops.alt} priority sizes="240px" className="h-auto w-[200px] sm:w-[240px]" />
            </span>
          </div>
        </div>
        <div className="relative flex max-w-[480px] flex-col gap-4.5">
          <Pill tone="ai" icon="search_off" className="self-start">
            {notFound.pill}
          </Pill>
          <h1 className="text-[clamp(2.2rem,1.6rem+2.4vw,3.5rem)] leading-[1.06] font-black tracking-[-0.03em] text-ink">{notFound.headline}</h1>
          <p className="text-[17px] leading-[26px] font-semibold text-ink-muted">{notFound.body}</p>
          <Button href={localize(lang, '/')} size="lg" icon="home" className="self-start">
            {notFound.home}
          </Button>
          <nav aria-label={ui.notFound.popular} className="flex flex-col gap-2.5 pt-2">
            <span className="label text-ink-muted">{notFound.tryTitle}</span>
            <ul className="flex flex-wrap gap-2">
              {notFound.links.map((l) => (
                <li key={l.label}>
                  <Link
                    href={l.href}
                    className="tactile-sm inline-flex h-11 items-center gap-1.5 rounded-full border-[1.5px] border-line bg-card px-4 text-[15px] font-extrabold text-ink no-underline hover:bg-tint"
                  >
                    <Icon name={l.icon} size={18} className={l.icon === 'favorite' ? 'text-rose-ink' : 'text-primary'} />
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </section>
    </SiteFrame>
  );
}
