'use client';

import { useEffect, useRef, type ReactNode } from 'react';

import { cn } from '@/lib/cn';

// Same spring as before (it used Motion's useSpring); a few lines of physics here keep Motion's animation engine
// out of the first-load bundle.
const SPRING = { stiffness: 180, damping: 18, mass: 0.6 };
const clamp = (v: number) => Math.max(-0.5, Math.min(0.5, v));

/** Tilts its child towards the pointer (mouse/pen only), springing back on leave. Off with reduced motion. */
export function Tilt({ children, max = 10, className }: { children: ReactNode; max?: number; className?: string }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = outer.current!;
    const face = inner.current!;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    // x → rotateY, y → rotateX, in degrees.
    const target = { x: 0, y: 0 };
    const pos = { x: 0, y: 0 };
    const vel = { x: 0, y: 0 };
    let frame = 0;
    let last = 0;

    function tick(now: number) {
      const dt = Math.min(0.032, (now - last) / 1000) || 0.016;
      last = now;
      let moving = false;
      for (const k of ['x', 'y'] as const) {
        const force = -SPRING.stiffness * (pos[k] - target[k]) - SPRING.damping * vel[k];
        vel[k] += (force / SPRING.mass) * dt;
        pos[k] += vel[k] * dt;
        if (Math.abs(vel[k]) > 0.1 || Math.abs(pos[k] - target[k]) > 0.01) moving = true;
        else {
          pos[k] = target[k];
          vel[k] = 0;
        }
      }
      face.style.transform = `rotateX(${pos.y}deg) rotateY(${pos.x}deg)`;
      frame = moving ? requestAnimationFrame(tick) : 0;
    }
    const kick = () => {
      if (frame) return;
      last = performance.now();
      frame = requestAnimationFrame(tick);
    };
    const onMove = (e: PointerEvent) => {
      if (reduce.matches || e.pointerType === 'touch') return;
      const r = el.getBoundingClientRect();
      target.x = clamp((e.clientX - r.left) / r.width - 0.5) * 2 * max;
      target.y = -clamp((e.clientY - r.top) / r.height - 0.5) * 2 * max;
      kick();
    };
    const onLeave = () => {
      target.x = 0;
      target.y = 0;
      kick();
    };
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerleave', onLeave);
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerleave', onLeave);
    };
  }, [max]);

  return (
    <div ref={outer} className={cn('[perspective:1400px]', className)}>
      <div ref={inner} style={{ transformStyle: 'preserve-3d' }}>
        {children}
      </div>
    </div>
  );
}
