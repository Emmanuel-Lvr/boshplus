'use client';

import type { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useRef, useState, useSyncExternalStore, type KeyboardEvent } from 'react';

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
import { MQ } from '@/lib/mq';
import { toneVars } from '@/lib/tone';

/** The phone at its full size on desktop (316px wide, so 660px tall). */
const PHONE_HEIGHT = 660;
/** While the tour is pinned, everything above and below the phone (nav, header, tabs, paddings) takes about this much. */
const PINNED_CHROME = 384;
/** Not pinned (a short desktop window): the phone only has to fit under the nav, with a little room around it. */
const SCROLLING_CHROME = 140;

function subscribeResize(onChange: () => void) {
  window.addEventListener('resize', onChange);
  return () => window.removeEventListener('resize', onChange);
}

function phoneZoom() {
  if (!window.matchMedia(MQ.desktop).matches) return 1;
  const room = window.innerHeight - (window.matchMedia(MQ.pin).matches ? PINNED_CHROME : SCROLLING_CHROME);
  return Math.min(1, Math.max(0.5, room / PHONE_HEIGHT));
}

/**
 * On desktop the whole phone should be visible at once: while the tour is pinned (MQ.pin) its bottom would otherwise be
 * out of reach until the pin ends, and in a short window it would never fit on screen. Rather than squeezing it (its
 * rows would wrap and overflow the screen), the whole phone is zoomed down evenly.
 */
function usePhoneZoom() {
  return useSyncExternalStore(subscribeResize, phoneZoom, () => 1);
}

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
          className="flex items-center gap-2.5 rounded-2xl border-[1.5px] border-line bg-card px-3 py-2.5 max-sm:gap-2 max-sm:px-2.5 max-sm:py-2"
        >
          <span className="tone-tint tone-ink inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full max-sm:h-7 max-sm:w-7">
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
 * The app tour. Desktop windows tall enough for all of it (MQ.pin, the `pin:` variant): GSAP pins the section and
 * scrolling flips through the six screens (with snapping), and the phone and video are sized from the window height so
 * nothing is ever below the edge while it is pinned; clicking a tab scrolls to that screen. Everywhere else, and with
 * reduced motion: no pin — tabs, arrows and swipe on the phone.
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
  const zoom = usePhoneZoom();

  const go = (next: number) => setState(([cur]) => [((next % N) + N) % N, next >= cur ? 1 : -1]);

  useLazyGSAP(
    ({ gsap, MQ, ScrollTrigger }) => {
      const mm = gsap.matchMedia();
      mm.add(`${MQ.motion} and ${MQ.pin}`, () => {
        trigger.current = ScrollTrigger.create({
          trigger: pinned.current,
          start: 'top 84px',
          end: `+=${(N - 1) * 520}`,
          pin: true,
          anticipatePin: 1,
          // Snap only once the visitor has really stopped (a short pause mid-scroll must not pull the page).
          snap: { snapTo: 1 / (N - 1), duration: { min: 0.25, max: 0.6 }, delay: 0.15, ease: 'power2.inOut' },
          onUpdate: (self) => {
            const i = Math.round(self.progress * (N - 1));
            // This runs on every scroll frame: hand React the same state unless the screen changed, so it only
            // re-renders on a real flip (a new array every frame re-rendered the whole tour 60 times a second).
            setState((prev) => (prev[0] === i ? prev : [i, i > prev[0] ? 1 : -1]));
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
      <div ref={pinned} className="flex flex-col gap-5 bg-card px-4 pt-8 pb-12 sm:gap-8 sm:px-14 sm:py-16 pin:h-[calc(100vh-84px)] pin:gap-6 pin:py-8">
        <div className="flex flex-wrap items-end justify-between gap-5">
          <div className="flex flex-col gap-3.5">
            <Pill icon="phone_iphone" iconFill={false} className="self-start">
              {showcase.pill}
            </Pill>
            <h2 id="app-title" className="text-headline-lg font-black tracking-tight text-ink">
              {showcase.headline}
            </h2>
          </div>
          <div className="flex max-w-full flex-col items-end gap-2 max-sm:w-full">
            {/* Phones: all six tabs at once in a 3 x 2 grid (icon above label), never a row to swipe sideways. */}
            <div
              role="tablist"
              aria-label={ui.showcase.tabs}
              className="no-scrollbar flex max-w-full gap-1 overflow-x-auto rounded-full border-[1.5px] border-line bg-canvas p-1.5 max-sm:grid max-sm:w-full max-sm:grid-cols-3 max-sm:rounded-[24px]"
            >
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
                    className={cn(
                      'relative inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-extrabold transition-colors max-sm:h-[52px] max-sm:flex-col max-sm:justify-center max-sm:gap-0.5 max-sm:rounded-[18px] max-sm:px-1 max-sm:text-xs',
                      on ? 'text-white' : 'text-ink-muted hover:text-ink',
                    )}
                  >
                    {on ? (
                      <m.span
                        layoutId="showcase-tab"
                        className="tactile absolute inset-0 rounded-full bg-primary-fill max-sm:rounded-[18px]"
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
            <span className="hidden items-center gap-1.5 text-xs font-bold text-ink-muted motion-reduce:hidden pin:inline-flex">
              <Icon name="swipe_vertical" size={16} />
              {showcase.hint}
            </span>
          </div>
        </div>

        <div className="grid items-center gap-10 lg:grid-cols-[1.2fr_1fr]">
          <div id="showcase-panel" role="tabpanel" aria-labelledby={`tab-${s.id}`} className="relative flex flex-col items-center justify-center gap-4">
            <div
              aria-hidden
              className="absolute inset-10 rounded-full blur-2xl transition-[background] duration-500"
              style={{ ...toneVars(s.tone), background: 'radial-gradient(circle, color-mix(in srgb, var(--c) 35%, transparent), transparent 70%)' }}
            />
            <div className="flex items-center gap-2 sm:gap-4">
              <button
                type="button"
                onClick={() => go(index - 1)}
                aria-label={ui.showcase.previous}
                className="tactile-sm relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-[1.5px] border-line bg-card text-ink sm:h-12 sm:w-12 pin:hidden"
              >
                <Icon name="arrow_back" />
              </button>
              <div style={zoom < 1 ? { zoom } : undefined}>
                <Tilt max={7}>
                  <m.div drag="x" dragConstraints={{ left: 0, right: 0 }} dragElastic={0.18} onDragEnd={onSwipe} className="cursor-grab touch-pan-y active:cursor-grabbing pin:cursor-default">
                    <PhoneFrame
                      className="w-[min(300px,80vw)] max-sm:aspect-auto max-sm:w-[min(244px,68vw)] max-sm:rounded-[44px] max-sm:p-2"
                      screenClassName="max-sm:h-[464px] max-[359px]:h-[500px]! max-sm:rounded-[36px] max-sm:px-3 max-sm:pt-10"
                      label={fill(ui.showcase.screenLabel, { screen: s.label })}>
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
              </div>
              <button
                type="button"
                onClick={() => go(index + 1)}
                aria-label={ui.showcase.next}
                className="tactile relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-fill text-white sm:h-12 sm:w-12 pin:hidden"
              >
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
            <figure className="relative flex aspect-[16/10] items-center justify-center overflow-hidden rounded-card bg-hero shadow-[0_4px_0_var(--bp-hero-edge)] pin:w-[min(100%,calc((100vh-84px-580px)*1.6))]">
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
                  fullscreen={showcase.video.fullscreen}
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
