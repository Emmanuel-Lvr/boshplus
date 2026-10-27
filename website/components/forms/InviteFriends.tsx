'use client';

import { useState } from 'react';

import { Button } from '@/components/ui/Button';
import { WhatsAppLogo } from '@/components/ui/WhatsAppLogo';
import { useDict } from '@/components/providers/LangProvider';
import { cn } from '@/lib/cn';
import { localize } from '@/lib/i18n';

/**
 * Shown once someone has joined the waitlist: send BoshPlus to friends. WhatsApp first (a ready-written message with the
 * link), then copy the link, and the phone's own share sheet where the browser has one. Nothing is tracked.
 */
export function InviteFriends({ onDark }: { onDark?: boolean }) {
  const { forms, ui, site, lang } = useDict();
  const w = forms.invite;
  const url = new URL(localize(lang, '/'), site.url).href;
  const [copied, setCopied] = useState(false);
  // Only rendered after a sign-up (never on the server), so checking for the share sheet here is safe.
  const [canShare] = useState(() => typeof navigator !== 'undefined' && typeof navigator.share === 'function');

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Clipboard blocked: the WhatsApp button still works.
    }
  }

  function share() {
    void navigator.share({ title: 'BoshPlus', text: w.message, url }).catch(() => {});
  }

  return (
    <div className={cn('flex flex-col gap-2.5 rounded-[22px] border-[1.5px] p-4', onDark ? 'border-white/25 bg-white/10 text-white' : 'border-line bg-card text-ink')}>
      <div className="flex flex-col gap-0.5">
        <span className="text-[16px] font-black">{w.title}</span>
        <span className={cn('text-sm font-semibold', onDark ? 'text-[#E2DFFF]' : 'text-ink-muted')}>{w.body}</span>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button href={`https://wa.me/?text=${encodeURIComponent(`${w.message} ${url}`)}`} external variant="whatsapp" size="sm">
          <WhatsAppLogo size={20} />
          {w.whatsapp}
        </Button>
        <Button onClick={copy} variant="secondary" size="sm" icon={copied ? 'check' : 'link'} aria-live="polite">
          {copied ? ui.thanks.copied : w.copy}
        </Button>
        {canShare ? (
          <Button onClick={share} variant="secondary" size="sm" icon="share">
            {w.more}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
