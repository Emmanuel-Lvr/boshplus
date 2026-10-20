import type { ReactNode } from 'react';

import type { Tone } from '@/content';
import { cn } from '@/lib/cn';
import { toneVars } from '@/lib/tone';

import { Icon } from './Icon';

type Props = { tone?: Tone; icon?: string; children: ReactNode; className?: string; solid?: boolean };

/** Small uppercase section label ("FEATURES", "SUPPORT US"). */
export function Pill({ tone = 'primary', icon, children, className, solid }: Props) {
  return (
    <span
      style={toneVars(tone)}
      className={cn(
        'label inline-flex items-center gap-1.5 rounded-full px-3.5 py-2',
        solid ? 'tone-fill tone-shadow' : 'tone-tint-soft tone-ink border-[1.5px] tone-border',
        className,
      )}
    >
      {icon ? <Icon name={icon} fill size={16} /> : null}
      {children}
    </span>
  );
}
