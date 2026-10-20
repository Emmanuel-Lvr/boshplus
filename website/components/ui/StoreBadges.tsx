import { site } from '@/content';
import { cn } from '@/lib/cn';

import { Button } from './Button';

/**
 * App Store / Google Play buttons. While the app isn't published the store URLs in content.ts are null, so the
 * badges say "Coming soon" and point to the waitlist instead. Swap in the official badge artwork at launch.
 */
export function StoreBadges({ className, size = 'lg' }: { className?: string; size?: 'md' | 'lg' }) {
  const stores = [
    { key: 'apple', url: site.stores.appStore, icon: 'phone_iphone', soon: 'Coming soon to the', live: 'Download on the', name: 'App Store' },
    { key: 'google', url: site.stores.googlePlay, icon: 'play_arrow', soon: 'Coming soon on', live: 'Get it on', name: 'Google Play' },
  ];
  const h = size === 'lg' ? 'h-[60px]' : 'h-14';
  return (
    <div className={cn('flex flex-wrap items-center gap-3', className)}>
      {stores.map((s) => (
        <Button
          key={s.key}
          variant="dark"
          href={s.url ?? '/#waitlist'}
          external={Boolean(s.url)}
          className={cn(h, 'gap-3 rounded-2xl! pr-5 pl-4')}
          icon={s.icon}
          iconFill
        >
          <span className="flex flex-col items-start leading-[1.1]">
            <span className="text-[11px] font-bold opacity-80">{s.url ? s.live : s.soon}</span>
            <span className="text-lg font-black">{s.name}</span>
          </span>
        </Button>
      ))}
    </div>
  );
}
