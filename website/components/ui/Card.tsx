import type { ComponentProps, ReactNode } from 'react';

import type { Tone } from '@/content';
import { cn } from '@/lib/cn';
import { toneVars } from '@/lib/tone';

type Props = {
  tone?: Tone;
  /** Coloured bottom edge in the tone's edge colour (feature cards). */
  edge?: boolean;
  /** Tinted background in the tone colour. */
  tinted?: boolean;
  /** Skip the default background and border colour (the caller sets its own). */
  plain?: boolean;
  lift?: boolean;
  as?: 'div' | 'article' | 'section' | 'li' | 'figure' | 'form';
  className?: string;
  children: ReactNode;
} & Omit<ComponentProps<'div'>, 'className' | 'children'>;

/** White 24px card with a 1.5px line border; optional tone tint, tactile bottom edge and hover lift. */
export function Card({ tone = 'primary', edge, tinted, plain, lift, as: Tag = 'div', className, children, style, ...rest }: Props) {
  return (
    <Tag
      style={{ ...toneVars(tone), ...style }}
      className={cn(
        'relative rounded-card border-[1.5px] shadow-soft',
        plain ? '' : tinted ? 'tone-tint-soft tone-border' : 'border-line bg-card',
        edge && 'tone-edge',
        lift && 'transition-[transform,box-shadow] duration-300 ease-out hover:-translate-y-1.5 hover:shadow-[0_18px_40px_rgba(47,58,133,0.14)] motion-reduce:hover:translate-y-0',
        className,
      )}
      {...(rest as object)}
    >
      {children}
    </Tag>
  );
}

/** Coloured circle holding an icon. */
export function IconCircle({ tone = 'primary', solid, size = 52, children }: { tone?: Tone; solid?: boolean; size?: number; children: ReactNode }) {
  return (
    <span
      style={{ ...toneVars(tone), width: size, height: size }}
      className={cn('inline-flex shrink-0 items-center justify-center rounded-full', solid ? 'tone-fill tone-shadow' : 'tone-tint tone-ink')}
    >
      {children}
    </span>
  );
}
