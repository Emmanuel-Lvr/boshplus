import type { ReactNode } from 'react';

import type { Tone } from '@/content';
import { cn } from '@/lib/cn';

import { Pill } from './Pill';

type Props = {
  id?: string;
  pill: string;
  pillIcon?: string;
  tone?: Tone;
  title: ReactNode;
  intro?: ReactNode;
  align?: 'left' | 'center' | 'split';
  aside?: ReactNode;
  className?: string;
};

/**
 * Pill + big headline (+ intro). `split` puts the pill and intro on the left and the headline on the right on
 * desktop; below lg it stacks pill → headline → intro, so the intro never reads before the headline.
 */
export function SectionHeading({ id, pill, pillIcon, tone, title, intro, align = 'left', aside, className }: Props) {
  if (align === 'split') {
    return (
      <div
        data-reveal
        className={cn('flex flex-wrap items-end justify-between gap-6 max-lg:flex-col max-lg:items-start max-lg:gap-3.5', className)}
      >
        <div className="flex max-w-sm flex-col gap-3.5 max-lg:contents">
          <Pill tone={tone} icon={pillIcon} className="self-start">
            {pill}
          </Pill>
          {intro ? <p className="text-[15px] leading-[22px] font-medium text-ink-muted max-lg:order-last max-lg:max-w-[36em]">{intro}</p> : null}
        </div>
        <h2 id={id} className="max-w-3xl flex-[1_1_520px] text-headline-lg font-black tracking-tight text-ink max-lg:flex-none lg:text-right">
          {title}
        </h2>
      </div>
    );
  }
  return (
    <div
      data-reveal
      className={cn(
        'flex gap-6',
        align === 'center' ? 'flex-col items-center text-center' : 'flex-wrap items-end justify-between',
        className,
      )}
    >
      <div className={cn('flex flex-col gap-3.5', align === 'center' && 'items-center')}>
        <Pill tone={tone} icon={pillIcon} className={align === 'center' ? '' : 'self-start'}>
          {pill}
        </Pill>
        <h2 id={id} className="max-w-[10.8em] text-headline-lg font-black tracking-tight text-ink">
          {title}
        </h2>
        {intro ? <p className="max-w-[36em] text-[17px] leading-[26px] font-semibold text-ink-muted">{intro}</p> : null}
      </div>
      {aside}
    </div>
  );
}
