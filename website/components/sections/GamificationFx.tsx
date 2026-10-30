'use client';

import { useDict } from '@/components/providers/LangProvider';
import { confetti } from '@/lib/confetti';
import { useLazyGSAP } from '@/lib/gsap-lazy';
import { HTML_LANG } from '@/lib/i18n';


/**
 * The game section's first-view moment (the markup is server-rendered in Gamification.tsx): confetti, the streak
 * and XP counting up, the XP bar filling, the rank badges popping and the league sliding in. Renders nothing.
 */
export function GamificationFx() {
  const { gamification: g, lang } = useDict();
  const fmt = (n: number) => Math.round(n).toLocaleString(HTML_LANG[lang]);
  useLazyGSAP(
    ({ gsap, MQ }) => {
      const mm = gsap.matchMedia();
      mm.add(MQ.motion, () => {
        const host = document.getElementById('game')!;
        const streak = host.querySelector<HTMLElement>('[data-count="streak"]')!;
        const xp = host.querySelector<HTMLElement>('[data-count="xp"]')!;
        const counters = { streak: 0, xp: 0 };
        gsap.set('[data-xp-fill]', { scaleX: 0 });
        gsap.set('[data-day]', { scale: 0, autoAlpha: 0 });
        gsap.set('[data-rank]', { scale: 0.4, autoAlpha: 0, y: 20 });
        gsap.set('[data-league-row]', { x: 60, autoAlpha: 0 });
        streak.textContent = '0';
        xp.textContent = '0 XP';

        const tl = gsap.timeline({
          scrollTrigger: { trigger: '[data-game-grid]', start: 'top 75%', once: true },
          onStart: () => {
            confetti(host, { x: host.clientWidth * 0.3, y: 200, count: 40, power: 1.2 });
            confetti(host, { x: host.clientWidth * 0.7, y: 200, count: 40, power: 1.2 });
          },
        });
        tl.to(counters, { streak: g.streak.days, duration: 1.2, ease: 'power2.out', onUpdate: () => void (streak.textContent = String(Math.round(counters.streak))) }, 0)
          .to('[data-day]', { scale: 1, autoAlpha: 1, stagger: 0.07, ease: 'back.out(2.5)', duration: 0.4 }, 0.1)
          .to(counters, { xp: g.xp.total, duration: 1.6, ease: 'power2.out', onUpdate: () => void (xp.textContent = `${fmt(counters.xp)} XP`) }, 0)
          .to('[data-xp-fill]', { scaleX: 1, duration: 1.6, ease: 'power2.out' }, 0.1)
          .to('[data-rank]', { scale: 1, autoAlpha: (_, el: HTMLElement) => (el.dataset.locked ? 0.45 : 1), y: 0, stagger: 0.09, ease: 'back.out(2)', duration: 0.5 }, 0.25)
          .to('[data-league-row]', { x: 0, autoAlpha: 1, stagger: 0.1, duration: 0.5 }, 0.35)
          .fromTo('[data-me]', { scale: 1 }, { scale: 1.04, yoyo: true, repeat: 1, duration: 0.25, ease: 'power1.inOut' }, '>-0.1');
      });
      return () => mm.revert();
    },
    { scope: '#game' },
  );

  return null;
}
