'use client';

import { useRef } from 'react';

import { useLazyGSAP } from '@/lib/gsap-lazy';

/**
 * A thin indigo→purple bar along the header's bottom edge that fills as you scroll the page (GSAP scrub). On the bottom edge, not the top: at
 * the top it split the header from the phone's status bar, so the strip above the logo looked like an empty band.
 */
export function ScrollProgress() {
  const bar = useRef<HTMLDivElement>(null);
  useLazyGSAP(({ gsap, MQ }) => {
    const mm = gsap.matchMedia();
    mm.add(MQ.motion, () => {
      gsap.fromTo(
        bar.current,
        { scaleX: 0 },
        { scaleX: 1, ease: 'none', scrollTrigger: { trigger: document.documentElement, start: 0, end: 'max', scrub: 0.3 } },
      );
    });
    return () => mm.revert();
  });
  return (
    <div
      ref={bar}
      aria-hidden
      className="pointer-events-none absolute inset-x-0 -bottom-[1.5px] z-[60] h-[3px] origin-left scale-x-0 bg-gradient-to-r from-primary-fill via-ai to-xp motion-reduce:hidden"
    />
  );
}
