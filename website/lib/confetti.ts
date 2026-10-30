'use client';

import { loadGsap } from '@/lib/gsap-lazy';

const COLORS = ['#3D5AFE', '#7C4DFF', '#FFC93C', '#FF8F1F', '#22C55E', '#FF4D6D', '#19C6E6'];

/**
 * A burst of tactile confetti from a point inside `host` (which must be position: relative/absolute).
 * Pure DOM + GSAP (loaded on demand), cleaned up when it lands. Does nothing when the visitor prefers reduced
 * motion.
 */
export function confetti(host: HTMLElement, opts: { x?: number; y?: number; count?: number; spread?: number; power?: number } = {}) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  void loadGsap().then(({ gsap }) => burst(gsap, host, opts));
}

type Gsap = Awaited<ReturnType<typeof loadGsap>>['gsap'];

function burst(gsap: Gsap, host: HTMLElement, opts: { x?: number; y?: number; count?: number; spread?: number; power?: number }) {
  const { count = 36, spread = 1, power = 1 } = opts;
  const rect = host.getBoundingClientRect();
  const x0 = opts.x ?? rect.width / 2;
  const y0 = opts.y ?? rect.height / 2;
  const layer = document.createElement('div');
  layer.setAttribute('aria-hidden', 'true');
  Object.assign(layer.style, { position: 'absolute', inset: '0', pointerEvents: 'none', overflow: 'visible', zIndex: '40' });
  host.appendChild(layer);

  const pieces = Array.from({ length: count }, (_, i) => {
    const p = document.createElement('span');
    const w = gsap.utils.random(7, 12, 1);
    Object.assign(p.style, {
      position: 'absolute',
      left: `${x0}px`,
      top: `${y0}px`,
      width: `${w}px`,
      height: `${Math.round(w * 1.4)}px`,
      borderRadius: i % 3 === 0 ? '999px' : '3px',
      background: COLORS[i % COLORS.length],
      boxShadow: 'inset 0 -2px 0 rgba(0,0,0,0.18)',
    });
    layer.appendChild(p);
    return p;
  });

  const tl = gsap.timeline({ onComplete: () => layer.remove() });
  pieces.forEach((p) => {
    const angle = -Math.PI / 2 + gsap.utils.random(-1, 1) * spread * (Math.PI / 2.2);
    const v = gsap.utils.random(140, 320) * power;
    const dx = Math.cos(angle) * v;
    const dy = Math.sin(angle) * v;
    tl.to(
      p,
      {
        keyframes: [
          { x: dx * 0.6, y: dy, rotation: gsap.utils.random(-200, 200), duration: 0.45, ease: 'power2.out' },
          { x: dx, y: dy + gsap.utils.random(220, 380), rotation: gsap.utils.random(-540, 540), opacity: 0, duration: 1.1, ease: 'power1.in' },
        ],
      },
      gsap.utils.random(0, 0.08),
    );
  });
}
