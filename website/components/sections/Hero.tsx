import Link from 'next/link';
import type { CSSProperties, ReactNode } from 'react';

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

/** A small "interface card" that floats beside the phone. Frosted only on large screens (blur is costly on phones). */
function FloatCard({ icon, tone, className, delay, children }: { icon: string; tone: Tone; className: string; delay: number; children: ReactNode }) {
  return (
    <span className={`absolute z-20 ${className}`} data-speed={delay > 0.9 ? '0.35' : '0.2'}>
      <span className="float block" style={{ ...d(delay), ['--r' as string]: '-1.5deg' }}>
        <span
          className="pop-in flex max-w-[200px] items-start gap-2.5 rounded-[20px] border-[1.5px] border-glass-line bg-card/95 p-3 pr-4 text-left shadow-soft lg:bg-glass lg:backdrop-blur-md"
          style={d(delay)}
        >
          <span style={toneVars(tone)} className="tone-fill tone-shadow inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl">
            <Icon name={icon} fill size={20} />
          </span>
          <span className="flex min-w-0 flex-col text-ink">{children}</span>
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
      <div aria-hidden className="pointer-events-none absolute inset-0 opacity-[0.5] [background-image:radial-gradient(var(--bp-line)_1.2px,transparent_1.2px)] [background-size:26px_26px] [mask-image:radial-gradient(ellipse_at_70%_40%,black,transparent_70%)]" />
      <div aria-hidden className="pointer-events-none absolute top-16 right-[6%] h-[520px] w-[520px] rounded-full bg-[radial-gradient(circle,rgba(124,77,255,0.28),rgba(61,90,254,0.1)_45%,transparent_70%)]" />
      <div aria-hidden className="pointer-events-none absolute top-[340px] -left-28 h-[420px] w-[420px] rounded-full bg-[radial-gradient(circle,rgba(61,90,254,0.16),transparent_70%)]" />

      <div className="relative z-10 flex min-w-0 flex-[1_1_520px] flex-col items-start gap-5">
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
          </div>
        ) : null}

        {/* Phones: the secondary action sits right under the form and the store badges (not live yet) drop to the bottom. */}
        <div className="intro sm:hidden" style={d(0.4)}>
          <Button href={localize(lang, '/#features')} variant="secondary" size="md" iconRight="south">
            {hero.exploreLabel}
          </Button>
        </div>

        <div id="download" className="intro flex scroll-mt-28 flex-wrap items-center gap-3 max-sm:order-last" style={d(0.4)}>
          <StoreBadges />
          <Button href={localize(lang, '/#features')} variant="secondary" size="md" iconRight="south" className="max-sm:hidden">
            {hero.exploreLabel}
          </Button>
        </div>

        <nav aria-label={hero.levelsLabel} className="intro flex flex-col gap-2" style={d(0.5)}>
          <span className="label text-ink-muted">{hero.levelsLabel}</span>
          <ul className="flex flex-wrap gap-2">
            {hero.levels.map((l) => (
              <li key={l.href}>
                <Link
                  href={localize(lang, l.href)}
                  className="tactile-sm inline-flex h-11 items-center gap-1.5 rounded-full border-[1.5px] border-line bg-card px-4 text-[15px] font-black text-ink no-underline hover:border-primary hover:text-primary"
                >
                  {l.label}
                  <Icon name="arrow_forward" size={16} />
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <ul className="intro flex flex-wrap gap-2" style={d(0.55)}>
          {hero.chips.filter((_, i) => i !== 1).map((c) => (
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

        <FloatCard icon="chat" tone="ai" delay={0.8} className="top-6 left-0 max-sm:hidden">
          <span className="text-[11px] font-black tracking-wide text-ink-muted uppercase">{hero.cards.chat.who}</span>
          <span className="text-[13px] leading-4 font-bold">{hero.cards.chat.q}</span>
          <span className="mt-1 rounded-lg bg-tint px-2 py-1 font-mono text-[13px] font-bold">{hero.cards.chat.a}</span>
        </FloatCard>
        <FloatCard icon="local_fire_department" tone="streak" delay={0.95} className="top-28 right-0 max-sm:hidden">
          <span className="text-[15px] leading-5 font-black">{hero.badges.streak}</span>
        </FloatCard>
        <FloatCard icon="style" tone="mint" delay={1.05} className="top-[360px] left-0 max-lg:hidden">
          <span className="text-[14px] leading-5 font-black">{hero.cards.revise.title}</span>
          <span className="text-[12px] font-bold text-ink-muted">{hero.cards.revise.meta}</span>
        </FloatCard>
        <FloatCard icon="workspace_premium" tone="primary" delay={1.15} className="top-[330px] right-0 max-lg:hidden">
          <span className="text-[14px] leading-5 font-black">{hero.cards.papers.title}</span>
          <span className="text-[12px] font-bold text-ink-muted">{hero.cards.papers.meta}</span>
        </FloatCard>
        <FloatCard icon="bolt" tone="xp" delay={1.1} className="right-0 bottom-20 max-sm:bottom-16">
          <span className="text-[13px] font-black text-mint-ink">{hero.cards.quiz.tag}</span>
          <span className="text-[13px] leading-4 font-bold">{hero.cards.quiz.text}</span>
          <span className="text-[12px] font-black">{hero.cards.quiz.xp}</span>
        </FloatCard>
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
