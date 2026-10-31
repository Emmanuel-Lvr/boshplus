import Link from 'next/link';
import type { CSSProperties, ReactNode } from 'react';

import { Icon } from '@/components/ui/Icon';
import { Img } from '@/components/ui/Img';
import { Pill } from '@/components/ui/Pill';
import type { Img as ImageData, Tone } from '@/content';
import { dict } from '@/lib/dict';

const d = (s: number) => ({ '--d': `${s}s` }) as CSSProperties;

/**
 * The top of a tools page: a breadcrumb back to its parent, a pill, the title and a short intro. Like the home hero it
 * rises in with plain CSS on first paint (the title and intro only slide, never start invisible), and Ollie pops in,
 * floats, and wiggles when hovered or tapped.
 */
export async function ToolHeader({
  crumbs,
  pill,
  icon,
  tone = 'primary',
  title,
  intro,
  art,
  artOnPhones = true,
  children,
}: {
  crumbs: { label: string; href: string }[];
  pill: string;
  icon: string;
  tone?: Tone;
  title: ReactNode;
  intro?: ReactNode;
  /** Ollie for this tool, shown on the right (below the text on phones). */
  art?: ImageData;
  /** false: no Ollie on phones, so what the page is for (a tool to start) comes into view sooner. */
  artOnPhones?: boolean;
  children?: ReactNode;
}) {
  const { ui } = await dict();
  const wide = !!art && art.width > art.height * 1.3;
  return (
    <header className="flex flex-wrap items-center justify-between gap-6 border-b-[1.5px] border-line bg-surface px-4 pt-10 pb-10 sm:px-14 sm:pt-12">
      <div className="flex min-w-0 flex-[1_1_420px] flex-col gap-4">
      {crumbs.length ? (
        <nav aria-label={ui.breadcrumb} className="intro flex flex-wrap items-center gap-1 text-sm font-extrabold">
          {crumbs.map((c) => (
            <span key={c.href} className="inline-flex items-center gap-1">
              <Link href={c.href} className="text-primary no-underline hover:underline">
                {c.label}
              </Link>
              <Icon name="chevron_right" size={18} className="text-ink-muted" />
            </span>
          ))}
        </nav>
      ) : null}
      <div className="intro self-start" style={d(0.05)}>
        <Pill tone={tone} icon={icon}>
          {pill}
        </Pill>
      </div>
      <h1 style={d(0.08)} className="intro-text max-w-[18em] text-[clamp(2.1rem,1.5rem+2.4vw,3.4rem)] leading-[1.06] font-black tracking-[-0.03em] text-ink">{title}</h1>
      {intro ? (
        <p style={d(0.14)} className="intro-text max-w-[36em] text-[17px] leading-[26px] font-semibold text-ink-muted">
          {intro}
        </p>
      ) : null}
      {children ? (
        <div style={d(0.22)} className="intro flex flex-col gap-4">
          {children}
        </div>
      ) : null}
      </div>
      {art ? (
        <div data-speed="0.12" className={artOnPhones ? 'mx-auto shrink-0 sm:mx-0' : 'mx-auto shrink-0 max-sm:hidden sm:mx-0'}>
          {/* One wrapper per motion (parallax, pop-in, wiggle, float): each owns its element's transform. */}
          <div className="pop-in" style={d(0.18)}>
          <span data-ollie className="block">
          <Img
            src={art.src}
            width={art.width}
            height={art.height}
            alt=""
            sizes={wide ? '(max-width: 640px) 220px, 360px' : '(max-width: 640px) 130px, 220px'}
            loading="eager"
            // A wide scene (several characters) gets more room than a single standing Ollie.
            className={wide ? 'float h-auto w-[220px] sm:w-[360px]' : 'float h-auto w-[130px] sm:w-[220px]'}
          />
          </span>
          </div>
        </div>
      ) : null}
    </header>
  );
}
