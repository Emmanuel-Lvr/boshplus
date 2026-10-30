'use client';

import { useRef } from 'react';

import { useLazyGSAP } from '@/lib/gsap-lazy';

/** A thin indigo→purple bar at the very top that fills as you scroll the page (GSAP scrub). */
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
      className="pointer-events-none fixed inset-x-0 top-0 z-[60] h-1 origin-left scale-x-0 bg-gradient-to-r from-primary-fill via-ai to-xp motion-reduce:hidden"
    />
  );
}
