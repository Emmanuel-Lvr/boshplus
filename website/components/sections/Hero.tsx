import Link from 'next/link';
import type { CSSProperties } from 'react';

import { EmailForm } from '@/components/forms/EmailForm';
import { Tilt } from '@/components/motion/Tilt';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { Img } from '@/components/ui/Img';
import { StoreBadges } from '@/components/ui/StoreBadges';
import { appIsPublished, type Tone } from '@/content';
import { dict } from '@/lib/dict';
import { localize } from '@/lib/i18n';
import { toneVars } from '@/lib/tone';

import { PhoneHome } from './PhoneHome';

const d = (s: number) => ({ '--d': `${s}s` }) as CSSProperties;

function GlassBadge({ icon, tone, label, className, delay }: { icon: string; tone: Tone; label: string; className: string; delay: number }) {
  return (
    <span className={`absolute z-20 ${className}`} data-speed={delay > 0.9 ? '0.35' : '0.2'}>
      <span className="float block" style={{ ...d(delay), ['--r' as string]: '-1.5deg' }}>
        <span
          className="pop-in inline-flex items-center gap-2 rounded-full border-[1.5px] border-glass-line bg-glass py-2.5 pr-4 pl-2.5 text-sm font-extrabold whitespace-nowrap text-ink shadow-soft backdrop-blur-md"
          style={d(delay)}
        >
          <span style={toneVars(tone)} className="tone-fill tone-shadow inline-flex h-[30px] w-[30px] items-center justify-center rounded-full">
            <Icon name={icon} fill size={18} />
          </span>
          {label}
        </span>
      </span>
    </span>
  );
}

export async function Hero() {
  const { hero, images, lang } = await dict();
  return (
    // On a computer the hero fills the window under the nav (84 px), so the next section starts just below the fold instead
    // of peeking in under the phone. Phones and tablets keep their natural height.
    <section id="top" aria-labelledby="hero-title" className="relative flex flex-wrap items-center gap-12 px-4 pt-10 pb-16 sm:px-14 sm:pt-14 sm:pb-20 lg:min-h-[calc(100svh-84px)] lg:pr-20">
      <div aria-hidden className="pointer-events-none absolute top-16 right-[6%] h-[520px] w-[520px] rounded-full bg-[radial-gradient(circle,rgba(124,77,255,0.28),rgba(61,90,254,0.1)_45%,transparent_70%)]" />
      <div aria-hidden className="pointer-events-none absolute top-[340px] -left-28 h-[420px] w-[420px] rounded-full bg-[radial-gradient(circle,rgba(61,90,254,0.16),transparent_70%)]" />

      <div className="relative z-10 flex min-w-0 flex-[1_1_520px] flex-col items-start gap-6">
        <span className="intro label inline-flex items-center gap-2 rounded-full border-[1.5px] border-[color-mix(in_srgb,var(--bp-ai)_25%,transparent)] bg-ai-tint py-2 pr-4 pl-2.5 text-ai-ink">
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-ai text-white">
            <Icon name="auto_awesome" fill size={16} />
          </span>
          {hero.tag}
        </span>

        <h1 id="hero-title" className="max-w-[7.8em] text-display font-black tracking-[-0.03em] text-ink">
          <span className="intro-text block" style={d(0.05)}>
            {hero.headline[0]}
          </span>
          <span className="intro-text block" style={d(0.12)}>
            {hero.headline[1]} <span className="text-primary">{hero.headline[2]}</span>
            <span className="ml-2 inline-flex items-center gap-3 align-middle">
              <span role="img" aria-label={hero.avatarsLabel} className="inline-flex">
                {images.avatars.map((a, i) => (
                  <Img
                    key={a.src}
                    src={a.src}
                    width={52}
                    height={52}
                    alt=""
                    className="pop-in h-11 w-11 rounded-full border-[3px] border-card object-cover sm:h-[52px] sm:w-[52px]"
                    style={{ ...d(0.45 + i * 0.08), marginLeft: i ? -16 : 0 }}
                  />
                ))}
              </span>
              <span className="pop-in inline-flex" style={d(0.7)}>
                <Button href={localize(lang, '/#download')} size="icon-lg" icon="arrow_outward" aria-label={hero.ctaLabel} className="max-sm:h-14 max-sm:w-14" />
              </span>
            </span>
          </span>
        </h1>

        <p className="intro-text max-w-[30em] text-lg leading-7 font-semibold text-ink-muted" style={d(0.3)}>
          {hero.sub}
        </p>

        {/* The one thing a visitor can do today is join the waitlist, so the form sits in the hero, not three screens down. */}
        {!appIsPublished ? (
          <div className="intro w-full max-w-[560px]" style={d(0.35)}>
            <EmailForm kind="waitlist" />
            <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm font-semibold text-ink-muted">
              <span>{hero.formNote}</span>
              <Link href={localize(lang, '/#features')} className="inline-flex min-h-11 items-center gap-1 font-extrabold text-primary no-underline hover:underline">
                {hero.exploreLabel}
                <Icon name="south" size={16} />
              </Link>
            </p>
          </div>
        ) : null}

        <div id="download" className="intro scroll-mt-28" style={d(0.4)}>
          <StoreBadges className="max-sm:flex-nowrap max-sm:gap-2 max-sm:[&>a]:h-12 max-sm:[&>a]:min-w-0 max-sm:[&>a]:flex-1 max-sm:[&>a]:px-3" />
        </div>

        <ul className="intro flex flex-wrap gap-2" style={d(0.5)}>
          {hero.chips.map((c) => (
            <li key={c} className="inline-flex items-center gap-1.5 rounded-full bg-tint px-3 py-1.5 text-[13px] font-bold text-ink">
              <Icon name="check_circle" size={18} className="text-mint-ink" />
              {c}
            </li>
          ))}
        </ul>
      </div>

      <div className="relative z-[1] flex min-h-[600px] min-w-0 flex-[1_1_420px] justify-center sm:min-h-[690px]">
        <div aria-hidden className="absolute inset-x-10 inset-y-16 rounded-full bg-[radial-gradient(circle,rgba(61,90,254,0.3),rgba(124,77,255,0.18)_45%,transparent_72%)]" />
        <div data-speed="0.12" className="relative">
          <Tilt max={8}>
            <div className="intro" style={d(0.2)}>
              <div className="float" style={{ ['--r' as string]: '0deg' }}>
                <PhoneHome />
              </div>
            </div>
          </Tilt>
        </div>

        <div data-speed="-0.15" className="absolute bottom-0 left-[max(-4px,calc(50%-330px))] z-30 w-[120px] sm:w-[210px]">
          <div className="float" style={{ ...d(0.6), ['--r' as string]: '-3deg' }}>
            <span data-ollie className="block">
            <Img
              src={images.mascot.wave.src}
              width={images.mascot.wave.width}
              height={images.mascot.wave.height}
              alt={images.mascot.wave.alt}
              sizes="(max-width: 640px) 120px, 210px"
              className="pop-in h-auto w-full drop-shadow-[0_16px_20px_rgba(31,38,96,0.22)]"
              style={d(0.6)}
            />
            </span>
          </div>
        </div>

        <GlassBadge icon="auto_awesome" tone="ai" label={hero.badges.ai} delay={0.8} className="top-16 left-[max(0px,calc(50%-300px))] max-sm:hidden" />
        <GlassBadge icon="local_fire_department" tone="streak" label={hero.badges.streak} delay={0.95} className="top-56 right-[max(0px,calc(50%-300px))] max-sm:hidden" />
        <GlassBadge icon="bolt" tone="xp" label={hero.badges.xp} delay={1.1} className="right-[max(0px,calc(50%-290px))] bottom-28 max-sm:right-0 max-sm:bottom-20" />
      </div>

      <a
        href="#subjects"
        className="absolute top-1/2 right-5 hidden -translate-y-1/2 flex-col items-center gap-2.5 text-[11px] font-extrabold tracking-[1.2px] text-ink-muted uppercase no-underline lg:flex"
      >
        <span className="[writing-mode:vertical-rl]">{hero.scrollCue}</span>
        <Icon name="south" size={18} className="float" />
      </a>
    </section>
  );
}
