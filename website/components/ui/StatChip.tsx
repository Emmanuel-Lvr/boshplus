import type { Tone } from '@/content';
import { toneVars } from '@/lib/tone';

import { Icon } from './Icon';

/** Chunky counter pill: streak, XP, level. */
export function StatChip({ tone, icon, value, label }: { tone: Tone; icon: string; value: string; label?: string }) {
  return (
    <span style={toneVars(tone)} className="tone-tint tone-shadow inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-sm font-black text-ink">
      <Icon name={icon} fill size={18} className="tone-ink" />
      {value}
      {label ? <span className="sr-only">{label}</span> : null}
    </span>
  );
}
