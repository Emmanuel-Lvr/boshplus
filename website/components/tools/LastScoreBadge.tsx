'use client';

import { Icon } from '@/components/ui/Icon';
import { fill } from '@/lib/i18n';
import { useLastScore } from '@/lib/readiness-memory';

/** On a subject card of the readiness check: the score this browser got last time, if any. */
export function LastScoreBadge({ slug, label }: { slug: string; label: string }) {
  const last = useLastScore(slug);
  if (!last) return null;
  return (
    <span className="inline-flex items-center gap-1 self-start rounded-full bg-tint px-2.5 py-1 text-xs font-extrabold text-ink">
      <Icon name="history" size={14} className="text-primary" />
      {fill(label, last)}
    </span>
  );
}
