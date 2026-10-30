'use client';

import { useState } from 'react';

import { cn } from '@/lib/cn';

import { CATEGORY_ORDER, ELEMENT_TINT } from './elementTints';

/** The family legend. Picking a family fades every other tile (the table itself is server-rendered; this only dims tiles). */
export function TableFilter({ legend }: { legend: { all: string; title: string; labels: Record<string, string> } }) {
  const [active, setActive] = useState<string | null>(null);

  function pick(cat: string | null) {
    setActive(cat);
    document.querySelectorAll<HTMLElement>('#ptable .pcell').forEach((el) => {
      el.style.opacity = cat && el.dataset.cat !== cat ? '0.2' : '';
    });
  }

  const chip = 'inline-flex min-h-10 items-center gap-2 rounded-full border-[1.5px] px-3 text-[13px] font-extrabold';
  return (
    <div role="group" aria-label={legend.title} className="flex flex-wrap gap-1.5">
      <button type="button" aria-pressed={active === null} onClick={() => pick(null)} className={cn(chip, active === null ? 'border-primary bg-primary-fill text-white' : 'border-line bg-card text-ink')}>
        {legend.all}
      </button>
      {CATEGORY_ORDER.map((cat) => {
        const t = ELEMENT_TINT[cat];
        const on = active === cat;
        return (
          <button
            key={cat}
            type="button"
            aria-pressed={on}
            onClick={() => pick(on ? null : cat)}
            className={cn(chip, on ? 'border-ink text-ink' : 'border-line bg-card text-ink')}
            style={on ? { background: t.bg, color: t.sym } : undefined}
          >
            <span aria-hidden className="h-3.5 w-3.5 rounded-full" style={{ background: t.lip, boxShadow: `inset 0 0 0 2px ${t.bg}` }} />
            {legend.labels[cat]}
          </button>
        );
      })}
    </div>
  );
}
