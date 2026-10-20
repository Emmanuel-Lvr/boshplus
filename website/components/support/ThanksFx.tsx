'use client';

import { useRef, useState } from 'react';

import { Button } from '@/components/ui/Button';
import { site } from '@/content';
import { confetti } from '@/lib/confetti';
import { useGSAP } from '@/lib/gsap';

/** Confetti on arrival, and a Share button (native share sheet, or copy the link). */
export function ThanksFx({ label }: { label: string }) {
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
    const data = { title: site.name, text: site.tagline, url: site.url };
    try {
      if (navigator.share) await navigator.share(data);
      else {
        await navigator.clipboard.writeText(site.url);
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
        {copied ? 'Link copied' : label}
      </Button>
    </span>
  );
}
