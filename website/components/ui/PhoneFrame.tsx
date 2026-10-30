import type { ReactNode } from 'react';

import { cn } from '@/lib/cn';

type Props = { children: ReactNode; label?: string; className?: string; screenClassName?: string };

/** A phone bezel with a notch. The screen content is whatever you pass in. */
export function PhoneFrame({ children, label, className, screenClassName }: Props) {
  return (
    <div
      role={label ? 'img' : undefined}
      aria-label={label}
      className={cn(
        'relative aspect-[316/660] w-[min(316px,82vw)] rounded-[52px] bg-night p-2.5 shadow-[0_40px_80px_rgba(31,38,96,0.35),inset_0_0_0_2px_#33344D]',
        className,
      )}
    >
      <div
        aria-hidden={label ? true : undefined}
        className={cn('relative flex h-full w-full flex-col gap-2.5 overflow-hidden rounded-[42px] bg-canvas px-3.5 pt-12', screenClassName)}
      >
        <div className="absolute top-3 left-1/2 h-[26px] w-24 -translate-x-1/2 rounded-full bg-night" />
        {children}
      </div>
    </div>
  );
}
