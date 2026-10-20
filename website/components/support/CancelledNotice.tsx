'use client';

import { useSearchParams } from 'next/navigation';

import { Icon } from '@/components/ui/Icon';

/** Shown when someone comes back from the hosted checkout without paying (/support?cancelled=1). */
export function CancelledNotice() {
  const params = useSearchParams();
  if (params.get('cancelled') !== '1') return null;
  return (
    <p role="status" className="flex items-center gap-2.5 rounded-2xl border-[1.5px] border-line bg-tint px-4 py-3 text-sm font-bold text-ink">
      <Icon name="info" className="text-primary" />
      No payment was taken. You can try again whenever you like.
    </p>
  );
}
