'use client';

import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/Button';

/** Copies the code, and says so for two seconds. */
export function CopyCode({ code, label, done }: { code: string; label: string; done: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(t);
  }, [copied]);
  return (
    <Button
      size="lg"
      icon={copied ? 'check' : undefined}
      onClick={() => {
        // Without permission to copy, the code is still on the page to read or select.
        navigator.clipboard?.writeText(code).then(
          () => setCopied(true),
          () => undefined,
        );
      }}
    >
      <span aria-live="polite">{copied ? done : label}</span>
    </Button>
  );
}
