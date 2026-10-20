'use client';

import { useRef, useState } from 'react';

import { Button } from '@/components/ui/Button';
import { useDict } from '@/components/providers/LangProvider';
import { confetti } from '@/lib/confetti';
import { useGSAP } from '@/lib/gsap';
import { localize } from '@/lib/i18n';

/** Confetti on arrival, and a Share button (native share sheet, or copy the link). */
export function ThanksFx({ label }: { label: string }) {
  const { site, ui, lang } = useDict();
  const host = useRef<HTMLSpanElement>(null);
  const [copied, setCopied] = useState(false);

  useGSAP(() => {
    const card = host.current?.closest<HTMLElement>('[data-thanks-card]');
    if (!card) return;
    const t = setTimeout(() => {
      confetti(card, { y: 60, count: 50, power: 1.3 });
    }, 350);
    return () => clearTimeout(t);
  });

  async function share() {
    const url = new URL(localize(lang, '/'), site.url).href;
    const data = { title: site.name, text: site.tagline, url };
    try {
      if (navigator.share) await navigator.share(data);
      else {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
    } catch {
      // The visitor closed the share sheet.
    }
  }

  return (
    <span ref={host} className="contents">
      <Button variant="secondary" size="lg" icon={copied ? 'check' : 'share'} onClick={share}>
        {copied ? ui.thanks.copied : label}
      </Button>
    </span>
  );
}
