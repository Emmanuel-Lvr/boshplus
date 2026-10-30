'use client';

import { useRef } from 'react';

import { Icon } from '@/components/ui/Icon';
import { Img } from '@/components/ui/Img';
import { useDict } from '@/components/providers/LangProvider';
import type { Subject } from '@/content';
import { cn } from '@/lib/cn';
import { useLazyGSAP } from '@/lib/gsap-lazy';

function Chip({ s }: { s: Subject }) {
  const color = `var(--bp-subject-${s.color})`;
  return (
    <li
      className="inline-flex shrink-0 items-center gap-2.5 rounded-full border-[1.5px] py-1.5 pr-4 pl-1.5 whitespace-nowrap"
      style={{
        background: `color-mix(in srgb, ${color} 12%, var(--bp-card))`,
        borderColor: `color-mix(in srgb, ${color} 40%, transparent)`,
        boxShadow: `0 3px 0 ${color}`,
      }}
    >
      <span className="inline-flex h-[38px] w-[38px] items-center justify-center rounded-full bg-card">
        <Img src={s.image.src} width={30} height={30} alt="" className="h-[30px] w-[30px] object-contain" />
      </span>
      <span className="text-[15px] font-extrabold text-ink">{s.name}</span>
      <span className={cn('label', s.soon ? 'rounded-full bg-card px-2 py-0.5 text-ink' : 'text-ink-muted')}>{s.level}</span>
    </li>
  );
}

/**
 * Endless subject strip. GSAP drives the loop; scrolling the page speeds it up (and scrolling up reverses it),
 * then it eases back to its cruising speed. Hover or keyboard focus pauses it. With reduced motion it becomes
 * a plain, swipeable row.
 */
export function SubjectsMarquee() {
  const { subjects } = useDict();
  const root = useRef<HTMLElement>(null);
  const track = useRef<HTMLDivElement>(null);

  useLazyGSAP(
    ({ gsap, MQ, ScrollTrigger }) => {
      const mm = gsap.matchMedia();
      mm.add(MQ.motion, () => {
        const loop = gsap.to(track.current, { xPercent: -50, ease: 'none', duration: 38, repeat: -1 });
        loop.totalTime(loop.duration() * 500); // room to run backwards
        let direction = 1;
        let paused = false;
        const cruise = gsap.quickTo(loop, 'timeScale', { duration: 1.2, ease: 'power2.out' });

        const st = ScrollTrigger.create({
          start: 0,
          end: 'max',
          onUpdate: (self) => {
            if (paused) return;
            direction = self.direction;
            const boost = gsap.utils.clamp(1, 5, 1 + Math.abs(self.getVelocity()) / 500);
            gsap.set(loop, { timeScale: boost * direction });
            cruise(direction);
          },
        });

        const el = root.current!;
        const pause = () => {
          paused = true;
          gsap.to(loop, { timeScale: 0, duration: 0.5, overwrite: true });
        };
        const resume = () => {
          paused = false;
          gsap.to(loop, { timeScale: direction, duration: 0.6, overwrite: true });
        };
        el.addEventListener('pointerenter', pause);
        el.addEventListener('pointerleave', resume);
        el.addEventListener('focusin', pause);
        el.addEventListener('focusout', resume);
        return () => {
          st.kill();
          el.removeEventListener('pointerenter', pause);
          el.removeEventListener('pointerleave', resume);
          el.removeEventListener('focusin', pause);
          el.removeEventListener('focusout', resume);
        };
      });
      return () => mm.revert();
    },
    { scope: root },
  );

  return (
    <section
      ref={root}
      id="subjects"
      aria-labelledby="subjects-label"
      className="flex flex-col items-stretch gap-3.5 border-y-[1.5px] border-line bg-surface py-5 sm:flex-row sm:items-center sm:gap-5"
    >
      <h2
        id="subjects-label"
        className="label relative z-10 ml-4 inline-flex shrink-0 items-center gap-1.5 self-start rounded-full bg-hero px-3.5 py-2 text-white shadow-[0_3px_0_var(--bp-hero-edge)] sm:ml-8 sm:self-auto"
      >
        <Icon name="menu_book" size={16} />
        {subjects.label}
      </h2>
      <div className="fade-x no-scrollbar min-w-0 flex-1 overflow-hidden motion-reduce:overflow-x-auto">
        <div ref={track} className="flex w-max gap-3.5 pt-1 pb-2">
          <ul className="flex gap-3.5">
            {subjects.items.map((s) => (
              <Chip key={s.name} s={s} />
            ))}
          </ul>
          <ul className="flex gap-3.5 motion-reduce:hidden" aria-hidden>
            {subjects.items.map((s) => (
              <Chip key={s.name} s={s} />
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
