'use client';

import { useState } from 'react';

import { Icon } from '@/components/ui/Icon';

/** Filters the server-rendered formula cards on the page (matching their data-search text) and their topic headings. */
export function FormulaSearch({ label, placeholder, empty }: { label: string; placeholder: string; empty: string }) {
  const [q, setQ] = useState('');
  const [none, setNone] = useState(false);

  function run(text: string) {
    setQ(text);
    const words = text.toLowerCase().split(/\s+/).filter(Boolean);
    let shown = 0;
    document.querySelectorAll<HTMLElement>('[data-topic]').forEach((topic) => {
      let inTopic = 0;
      topic.querySelectorAll<HTMLElement>('.formula-card').forEach((card) => {
        const hit = words.every((w) => (card.dataset.search ?? '').includes(w));
        card.hidden = !hit;
        if (hit) inTopic += 1;
      });
      topic.hidden = inTopic === 0;
      shown += inTopic;
    });
    setNone(shown === 0);
  }

  return (
    <div className="flex flex-col gap-2">
      <label className="relative flex items-center">
        <span className="sr-only">{label}</span>
        <Icon name="search" className="pointer-events-none absolute left-4 text-ink-muted" />
        <input
          type="search"
          value={q}
          onChange={(e) => run(e.target.value)}
          placeholder={placeholder}
          className="h-14 w-full rounded-full border-[1.5px] border-line bg-card pr-5 pl-12 text-base font-bold text-ink placeholder:text-ink-disabled focus-visible:border-primary focus-visible:outline-none"
        />
      </label>
      <p role="status" className="min-h-6 text-sm font-bold text-ink-muted">
        {none ? empty : ''}
      </p>
    </div>
  );
}
