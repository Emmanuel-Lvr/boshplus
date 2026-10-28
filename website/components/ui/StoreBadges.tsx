import { dict } from '@/lib/dict';
import { localize } from '@/lib/i18n';
import { cn } from '@/lib/cn';

import { Button } from './Button';

/**
 * App Store / Google Play buttons. While the app isn't published the store URLs in content/en.ts are null, so the
 * badges say "Coming soon" and point to the waitlist instead. The logos are the stores' own marks, drawn inline.
 */

/** The Apple logo, in the text colour. */
function AppleLogo() {
  return (
    <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true" fill="currentColor" className="shrink-0">
      <path d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701" />
    </svg>
  );
}

/** The four-colour Google Play triangle. */
function GooglePlayLogo() {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" className="shrink-0" strokeLinejoin="round">
      <path d="M3 1.5 L12.4 12 L3 22.5 Z" fill="#4285F4" stroke="#4285F4" strokeWidth="1.2" />
      <path d="M3 1.5 L15.6 8.7 L12.4 12 Z" fill="#34A853" stroke="#34A853" strokeWidth="1.2" />
      <path d="M3 22.5 L15.6 15.3 L12.4 12 Z" fill="#EA4335" stroke="#EA4335" strokeWidth="1.2" />
      <path d="M15.6 8.7 L21.3 12 L15.6 15.3 L12.4 12 Z" fill="#FBBC04" stroke="#FBBC04" strokeWidth="1.2" />
    </svg>
  );
}

export async function StoreBadges({ className, size = 'lg' }: { className?: string; size?: 'md' | 'lg' }) {
  const { site, ui, lang } = await dict();
  const stores = [
    { key: 'apple', url: site.stores.appStore, logo: <AppleLogo />, soon: ui.stores.appleSoon, live: ui.stores.appleLive, name: 'App Store' },
    { key: 'google', url: site.stores.googlePlay, logo: <GooglePlayLogo />, soon: ui.stores.googleSoon, live: ui.stores.googleLive, name: 'Google Play' },
  ];
  const h = size === 'lg' ? 'h-[52px] sm:h-[60px]' : 'h-12 sm:h-14';
  return (
    <div className={cn('flex flex-wrap items-center gap-2 sm:gap-3', className)}>
      {stores.map((s) => (
        <Button
          key={s.key}
          variant="dark"
          href={s.url ?? localize(lang, '/#waitlist')}
          external={Boolean(s.url)}
          className={cn(h, 'gap-2 rounded-2xl! pr-3.5 pl-3 sm:gap-3 sm:pr-5 sm:pl-4')}
        >
          {s.logo}
          <span className="flex flex-col items-start leading-[1.1]">
            <span className="text-[10px] font-bold opacity-80 sm:text-[11px]">{s.url ? s.live : s.soon}</span>
            <span className="text-base font-black sm:text-lg">{s.name}</span>
          </span>
        </Button>
      ))}
    </div>
  );
}
