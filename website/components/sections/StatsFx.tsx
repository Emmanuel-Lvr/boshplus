'use client';

import { useDict } from '@/components/providers/LangProvider';
import { useLazyGSAP } from '@/lib/gsap-lazy';
import { HTML_LANG } from '@/lib/i18n';

/**
 * The stats card's first-view moment (the markup is server-rendered in Stats.tsx): each number counts up from zero
 * to its real value, one after another, and gives a small pop when it lands. The final numbers are in the HTML, so
 * without JavaScript or with reduced motion they simply show. Renders nothing.
 */
export function StatsFx() {
  const locale = HTML_LANG[useDict().lang];
  useLazyGSAP(
    ({ gsap, MQ }) => {
      const mm = gsap.matchMedia();
      mm.add(MQ.motion, () => {
        const els = gsap.utils.toArray<HTMLElement>('#stats [data-stat-count]');
        const finals = els.map((el) => el.textContent);
        const tl = gsap.timeline({ scrollTrigger: { trigger: '#stats dl', start: 'top 80%', once: true } });
        els.forEach((el, i) => {
          const to = Number(el.dataset.statCount);
          const suffix = el.dataset.suffix ?? '';
          const show = (n: number) => void (el.textContent = `${Math.round(n).toLocaleString(locale)}${suffix}`);
          const counter = { n: 0 };
          show(0);
          tl.to(counter, { n: to, duration: 1.4, ease: 'power2.out', onUpdate: () => show(counter.n), onComplete: () => void (el.textContent = finals[i]) }, i * 0.15).fromTo(
            el,
            { scale: 1 },
            { scale: 1.08, duration: 0.18, yoyo: true, repeat: 1, ease: 'power1.inOut', transformOrigin: 'left bottom' },
            '>-0.05',
          );
        });
        // If the effect is torn down early (navigating away, motion setting changed), leave the real numbers showing.
        return () => els.forEach((el, i) => (el.textContent = finals[i]));
      });
      return () => mm.revert();
    },
    { scope: '#stats' },
  );

  return null;
}
