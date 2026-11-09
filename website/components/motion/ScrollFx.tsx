'use client';

import { usePathname } from 'next/navigation';

import type { SplitText } from 'gsap/SplitText';

import { useLazyGSAP } from '@/lib/gsap-lazy';

/**
 * Runs `steps` (in order) when the browser is idle, a few milliseconds at a time, so the set-up never holds the
 * main thread for long. Steps may queue more steps. Returns a cancel function.
 */
function whenIdle(steps: Array<() => void>, budgetMs = 8) {
  const idle = typeof window.requestIdleCallback === 'function';
  let handle = 0;
  const schedule = () => {
    handle = idle ? window.requestIdleCallback(run, { timeout: 1200 }) : window.setTimeout(run, 200);
  };
  function run() {
    const end = performance.now() + budgetMs;
    while (steps.length && performance.now() < end) steps.shift()!();
    if (steps.length) schedule();
  }
  schedule();
  return () => {
    steps.length = 0;
    if (idle) window.cancelIdleCallback(handle);
    else window.clearTimeout(handle);
  };
}

/**
 * Page-wide scroll effects, driven by data attributes so sections stay plain server components:
 *
 *   data-reveal          fades and rises in when it enters the viewport (batched, so neighbours stagger)
 *   data-reveal-group    its direct children reveal one after another
 *   data-split           a headline that rises in line by line, each word sliding up out of a mask
 *   data-speed="0.2"     parallax: moves slower (positive) or faster (negative) than the page
 *   data-count-up        the first number in its text counts up from zero when it comes into view
 *
 * GSAP loads after hydration, and the set-up runs in short slices of idle time (keeps the main thread free while
 * the page loads).
 * Only content below the fold is hidden before it reveals, so nothing on screen flickers, and with
 * prefers-reduced-motion nothing moves at all.
 */
export function ScrollFx() {
  const pathname = usePathname();

  useLazyGSAP(
    ({ gsap, MQ, ScrollTrigger, SplitText }) => {
      const mm = gsap.matchMedia();
      mm.add(MQ.motion, (context) => {
        const splits: SplitText[] = [];
        // Count-ups write into the text; the real text goes back when they finish or are torn down.
        const counted = new Map<HTMLElement, string>();
        // Each step runs inside the matchMedia context (context.add), so mm.revert() still undoes it.
        const steps: Array<() => void> = [];
        const step = (fn: () => void) => steps.push(() => context.add(fn));
        step(() => {
          const fold = window.innerHeight * 0.92;
          const targets = gsap.utils
            .toArray<HTMLElement>('[data-reveal], [data-reveal-group] > *')
            .filter((el) => el.getBoundingClientRect().top > fold);
          gsap.set(targets, { autoAlpha: 0, y: 32 });
          ScrollTrigger.batch(targets, {
            start: 'top 92%',
            once: true,
            onEnter: (batch) => {
              // A jump (a nav link, the Home key) passes many elements at once. Those already above the screen just
              // appear, and the stagger for the rest is capped, so what the visitor lands on never waits seconds.
              const passed = batch.filter((el) => el.getBoundingClientRect().bottom <= 0);
              const showing = batch.filter((el) => !passed.includes(el));
              if (passed.length) gsap.set(passed, { autoAlpha: 1, y: 0, overwrite: true, clearProps: 'transform' });
              if (showing.length) {
                gsap.to(showing, {
                  autoAlpha: 1,
                  y: 0,
                  duration: 0.8,
                  ease: 'power3.out',
                  stagger: Math.min(0.09, 0.45 / showing.length),
                  overwrite: true,
                  clearProps: 'transform',
                });
              }
            },
          });

          // One headline per step: splitting text is the costly part.
          gsap.utils
            .toArray<HTMLElement>('[data-split]')
            .filter((el) => el.getBoundingClientRect().top > fold)
            .forEach((el) =>
              step(() => {
                splits.push(
                  SplitText.create(el, {
                    type: 'lines,words',
                    mask: 'lines',
                    autoSplit: true,
                    onSplit: (self) =>
                      gsap.from(self.words, {
                        yPercent: 110,
                        autoAlpha: 0,
                        duration: 0.75,
                        stagger: 0.035,
                        ease: 'power3.out',
                        scrollTrigger: { trigger: el, start: 'top 88%', once: true },
                      }),
                  }),
                );
              }),
            );

          step(() => {
            const locale = document.documentElement.lang || undefined;
            gsap.utils
              .toArray<HTMLElement>('[data-count-up]')
              // Only numbers still off screen: one already in sight keeps its value rather than dropping to zero.
              .filter((el) => el.getBoundingClientRect().top > window.innerHeight)
              .forEach((el) => {
                const text = el.textContent ?? '';
                const match = text.match(/\d+(?:[.,\s\u00a0\u202f]\d{3})*/);
                if (!match) return;
                const to = Number(match[0].replace(/\D/g, ''));
                const show = (n: number) => void (el.textContent = text.replace(match[0], Math.round(n).toLocaleString(locale)));
                const restore = () => {
                  el.textContent = text;
                  el.style.minWidth = '';
                  counted.delete(el);
                };
                counted.set(el, text);
                // Hold the final width, so the text around it never moves while the digits change.
                el.style.minWidth = `${el.getBoundingClientRect().width}px`;
                const counter = { n: 0 };
                show(0);
                gsap.to(counter, {
                  n: to,
                  duration: 1.2,
                  ease: 'power2.out',
                  onUpdate: () => show(counter.n),
                  onComplete: restore,
                  scrollTrigger: { trigger: el, start: 'top 92%', once: true },
                });
              });
          });

          // Parallax moves big pieces of the page on every scroll frame: not worth it on a phone, where it only costs smoothness.
          if (window.matchMedia(MQ.parallax).matches) {
            step(() =>
              gsap.utils.toArray<HTMLElement>('[data-speed]').forEach((el) => {
                const speed = Number(el.dataset.speed) || 0;
                gsap.to(el, {
                  yPercent: speed * -100,
                  ease: 'none',
                  scrollTrigger: { trigger: el.closest('section') ?? el, start: 'top bottom', end: 'bottom top', scrub: true },
                });
              }),
            );
          }
        });
        const cancel = whenIdle(steps);
        return () => {
          cancel();
          splits.forEach((s) => s.revert());
          counted.forEach((text, el) => {
            el.textContent = text;
            el.style.minWidth = '';
          });
        };
      });

      // Images and fonts change the page height after load; re-measure once everything is in.
      const refresh = () => ScrollTrigger.refresh();
      window.addEventListener('load', refresh, { once: true });
      document.fonts?.ready.then(refresh).catch(() => {});
      return () => {
        window.removeEventListener('load', refresh);
        mm.revert();
      };
    },
    { dependencies: [pathname] },
  );

  return null;
}
