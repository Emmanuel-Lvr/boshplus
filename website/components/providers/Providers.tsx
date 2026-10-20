'use client';

import type { ReactNode } from 'react';

import { LazyMotion, MotionConfig } from '@/lib/motion';

// Motion's features (animations, gestures, drag, layout) load on demand, right after hydration, off the critical
// path. Until they arrive (a moment later) `m` components render as plain elements and enter animations wait.
// An exit started before then would never finish, so nothing may leave an AnimatePresence during hydration (see
// ThemeToggle). Fetching them earlier, at boot, made their set-up land inside the hydration task: more TBT.
const features = () => import('@/lib/motion-features').then((r) => r.default);

/** Motion for React: lazy-loaded features, and every animation respects the visitor's reduced-motion setting. */
export function Providers({ children }: { children: ReactNode }) {
  return (
    <LazyMotion features={features} strict>
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </LazyMotion>
  );
}
