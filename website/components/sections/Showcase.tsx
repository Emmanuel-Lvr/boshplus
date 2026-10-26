'use client';

import type { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useRef, useState, type KeyboardEvent } from 'react';

import { Tilt } from '@/components/motion/Tilt';
import { Icon } from '@/components/ui/Icon';
import { Pill } from '@/components/ui/Pill';
import { PhoneFrame } from '@/components/ui/PhoneFrame';
import { useDict } from '@/components/providers/LangProvider';

import { DemoVideo } from './DemoVideo';
import type { Screen } from '@/content';
import { fill } from '@/lib/i18n';
import { cn } from '@/lib/cn';
import { useLazyGSAP } from '@/lib/gsap-lazy';
import { AnimatePresence, m, type PanInfo } from '@/lib/motion';
import { toneVars } from '@/lib/tone';

function ScreenView({ s }: { s: Screen }) {
  return (
    <div style={toneVars(s.tone)} className="flex h-full flex-col gap-3 pb-4">
      <div className="flex items-center justify-between">
        <span className="text-xl font-black text-ink">{s.title}</span>
        <span className="tone-tint tone-ink inline-flex h-8 w-8 items-center justify-center rounded-full">
          <span className="ms ms-fill" style={{ fontSize: 18 }} aria-hidden>
            {s.icon}
          </span>
        </span>
      </div>
      <div className="tone-fill flex flex-col gap-1.5 rounded-[20px] p-3.5 shadow-[0_4px_0_var(--ce)]">
        <span className="label !text-[10px]">{s.kicker}</span>
        <span className="text-[17px] leading-[22px] font-black">{s.heroTitle}</span>
        <div className="h-2 rounded-full bg-black/15">
          <m.div
            className="h-full rounded-full bg-xp"
            initial={{ width: 0 }}
            animate={{ width: `${s.progress * 100}%` }}
            transition={{ duration: 0.8, ease: [0.2, 0.7, 0.2, 1], delay: 0.15 }}
          />
        </div>
        <span className="text-[11px] font-bold">{s.heroSub}</span>
      </div>
      {s.rows.map((r, i) => (
        <m.div
          key={r.label}
          initial={{ opacity: 0, x: 18 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 0.12 + i * 0.06, type: 'spring', stiffness: 380, damping: 30 }}
          className="flex items-center gap-2.5 rounded-2xl border-[1.5px] border-line bg-card px-3 py-2.5"
        >
          <span className="tone-tint tone-ink inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full">
            <span className="ms ms-fill" style={{ fontSize: 18 }} aria-hidden>
              {r.icon}
            </span>
          </span>
          <span className="min-w-0 flex-1 text-xs leading-4 font-extrabold text-ink">{r.label}</span>
          <span className="text-[10px] font-extrabold whitespace-nowrap text-ink-muted">{r.meta}</span>
        </m.div>
      ))}
    </div>
  );
}

/**
 * The app tour. Desktop: GSAP pins the section and scrolling flips through the six screens (with snapping);
 * clicking a tab scrolls to that screen. Phones and reduced motion: no pin — tabs plus swipe on the phone.
 * Motion animates the screen change, the tab indicator and the copy.
 */
export function Showcase() {
  const { showcase, ui } = useDict();
  const N = showcase.screens.length;
  const section = useRef<HTMLElement>(null);
  const pinned = useRef<HTMLDivElement>(null);
  const trigger = useRef<ScrollTrigger | null>(null);
  const [[index, dir], setState] = useState<[number, number]>([0, 1]);
  const s = showcase.screens[index];

  const go = (next: number) => setState(([cur]) => [((next % N) + N) % N, next >= cur ? 1 : -1]);

  useLazyGSAP(
    ({ gsap, MQ, ScrollTrigger }) => {
      const mm = gsap.matchMedia();
      mm.add(`${MQ.motion} and ${MQ.desktop}`, () => {
        trigger.current = ScrollTrigger.create({
          trigger: pinned.current,
          start: 'top 84px',
          end: `+=${(N - 1) * 520}`,
          pin: true,
          anticipatePin: 1,
          snap: { snapTo: 1 / (N - 1), duration: { min: 0.2, max: 0.5 }, delay: 0.05, ease: 'power1.inOut' },
          onUpdate: (self) => {
            const i = Math.round(self.progress * (N - 1));
            setState(([cur]) => (cur === i ? [cur, 1] : [i, i > cur ? 1 : -1]));
          },
        });
        return () => {
          trigger.current = null;
        };
      });
      return () => mm.revert();
    },
    { scope: section },
  );

  function select(i: number) {
    const st = trigger.current;
    if (st) {
      const y = st.start + (i / (N - 1)) * (st.end - st.start);
      window.scrollTo({ top: y + 1, behavior: 'smooth' });
    } else {
      go(i);
    }
  }

  function onTabKey(e: KeyboardEvent<HTMLButtonElement>, i: number) {
    let next = -1;
    if (e.key === 'ArrowRight') next = (i + 1) % N;
    if (e.key === 'ArrowLeft') next = (i - 1 + N) % N;
    if (e.key === 'Home') next = 0;
    if (e.key === 'End') next = N - 1;
    if (next < 0) return;
    e.preventDefault();
    select(next);
    document.getElementById(`tab-${showcase.screens[next].id}`)?.focus();
  }

  function onSwipe(_: unknown, info: PanInfo) {
    if (Math.abs(info.offset.x) < 50) return;
    go(index + (info.offset.x < 0 ? 1 : -1));
  }

  return (
    <section ref={section} id="app" aria-labelledby="app-title" className="relative">
      <div ref={pinned} className="flex flex-col gap-8 bg-card px-4 py-16 sm:px-14 lg:min-h-[calc(100vh-84px)] lg:py-12">
        <div className="flex flex-wrap items-end justify-between gap-5">
          <div className="flex flex-col gap-3.5">
            <Pill icon="phone_iphone" iconFill={false} className="self-start">
              {showcase.pill}
            </Pill>
            <h2 id="app-title" className="text-headline-lg font-black tracking-tight text-ink">
              {showcase.headline}
            </h2>
          </div>
          <div className="flex max-w-full flex-col items-end gap-2">
            <div role="tablist" aria-label={ui.showcase.tabs} className="no-scrollbar flex max-w-full gap-1 overflow-x-auto rounded-full border-[1.5px] border-line bg-canvas p-1.5">
              {showcase.screens.map((t, i) => {
                const on = i === index;
                return (
                  <button
                    key={t.id}
                    id={`tab-${t.id}`}
                    role="tab"
                    type="button"
                    aria-selected={on}
                    aria-controls="showcase-panel"
                    tabIndex={on ? 0 : -1}
                    onClick={() => select(i)}
                    onKeyDown={(e) => onTabKey(e, i)}
                    className={cn('relative inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-extrabold transition-colors', on ? 'text-white' : 'text-ink-muted hover:text-ink')}
                  >
                    {on ? (
                      <m.span
                        layoutId="showcase-tab"
                        className="tactile absolute inset-0 rounded-full bg-primary-fill"
                        style={{ ['--edge' as string]: 'var(--bp-primary-edge)' }}
                        transition={{ type: 'spring', stiffness: 480, damping: 36 }}
                      />
                    ) : null}
                    <Icon name={t.icon} size={18} className="relative" />
                    <span className="relative">{t.label}</span>
                  </button>
                );
              })}
            </div>
            <span className="hidden items-center gap-1.5 text-xs font-bold text-ink-muted lg:inline-flex motion-reduce:hidden">
              <Icon name="swipe_vertical" size={16} />
              {showcase.hint}
            </span>
          </div>
        </div>

        <div className="grid items-center gap-10 lg:grid-cols-[1.2fr_1fr]">
          <div id="showcase-panel" role="tabpanel" aria-labelledby={`tab-${s.id}`} className="relative flex flex-col items-center justify-center gap-4 lg:min-h-[600px]">
            <div
              aria-hidden
              className="absolute inset-10 rounded-full blur-2xl transition-[background] duration-500"
              style={{ ...toneVars(s.tone), background: 'radial-gradient(circle, color-mix(in srgb, var(--c) 35%, transparent), transparent 70%)' }}
            />
            <Tilt max={7}>
              <m.div drag="x" dragConstraints={{ left: 0, right: 0 }} dragElastic={0.18} onDragEnd={onSwipe} className="cursor-grab touch-pan-y active:cursor-grabbing lg:cursor-default">
                <PhoneFrame className="w-[min(300px,80vw)]" label={fill(ui.showcase.screenLabel, { screen: s.label })}>
                  <AnimatePresence mode="popLayout" initial={false} custom={dir}>
                    <m.div
                      key={s.id}
                      custom={dir}
                      variants={{
                        enter: (d: number) => ({ x: d * 60, opacity: 0 }),
                        center: { x: 0, opacity: 1 },
                        exit: (d: number) => ({ x: d * -60, opacity: 0 }),
                      }}
                      initial="enter"
                      animate="center"
                      exit="exit"
                      transition={{ type: 'spring', stiffness: 360, damping: 34 }}
                      className="h-full"
                    >
                      <ScreenView s={s} />
                    </m.div>
                  </AnimatePresence>
                </PhoneFrame>
              </m.div>
            </Tilt>
            <div className="flex w-full max-w-[340px] items-center justify-between lg:hidden">
              <button type="button" onClick={() => go(index - 1)} aria-label={ui.showcase.previous} className="tactile-sm inline-flex h-12 w-12 items-center justify-center rounded-full border-[1.5px] border-line bg-card text-ink">
                <Icon name="arrow_back" />
              </button>
              <button type="button" onClick={() => go(index + 1)} aria-label={ui.showcase.next} className="tactile inline-flex h-12 w-12 items-center justify-center rounded-full bg-primary-fill text-white">
                <Icon name="arrow_forward" />
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-5">
            <div className="flex items-center gap-2" aria-hidden>
              {showcase.screens.map((t, i) => (
                <m.span key={t.id} className="h-2 rounded-full" animate={{ width: i === index ? 28 : 8, backgroundColor: i === index ? 'var(--bp-primary-fill)' : 'var(--bp-line)' }} />
              ))}
            </div>
            <AnimatePresence mode="wait" initial={false}>
              <m.div key={s.id} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.28 }} className="flex flex-col gap-3">
                <span className="label self-start rounded-full bg-tint px-3 py-1.5 text-ink">
                  {index + 1} / {N} · {s.label}
                </span>
                <h3 className="text-[32px] leading-10 font-black text-ink" aria-live="polite">
                  {s.headline}
                </h3>
                <p className="text-[17px] leading-[26px] font-semibold text-ink-muted">{s.blurb}</p>
              </m.div>
            </AnimatePresence>
            <figure className="relative flex aspect-[16/10] items-center justify-center overflow-hidden rounded-card bg-hero shadow-[0_4px_0_var(--bp-hero-edge)]">
              <div aria-hidden className="absolute inset-0 bg-[radial-gradient(60%_60%_at_70%_30%,rgba(124,77,255,0.6),transparent_70%)]" />
              {showcase.video.src ? (
                <DemoVideo
                  src={showcase.video.src}
                  poster={showcase.video.poster}
                  label={showcase.video.label}
                  play={showcase.video.play}
                  pause={showcase.video.pause}
                  soundOn={showcase.video.soundOn}
                  soundOff={showcase.video.soundOff}
                />
              ) : (
                <>
                  <span role="img" aria-label={showcase.video.label} className="relative inline-flex h-[72px] w-[72px] items-center justify-center rounded-full bg-white text-primary-fill shadow-[0_4px_0_#E4E7F2]">
                    <Icon name="play_arrow" fill size={40} />
                  </span>
                  <figcaption className="label absolute bottom-3.5 left-4 rounded-full bg-black/25 px-2.5 py-1.5 text-white">{showcase.video.caption}</figcaption>
                </>
              )}
            </figure>
          </div>
        </div>
      </div>
    </section>
  );
}
