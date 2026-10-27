import Link from 'next/link';

import type { ElementData } from '@/lib/tools';

import { ELEMENT_TINT } from './elementTints';
import { TableFilter } from './TableFilter';

/** Atomic masses on the tiles: up to 3 decimals, in the page's number format. */
const fmtMass = (n: number, locale: string, massKind: string) =>
  massKind === 'mass-number' ? `[${n}]` : n.toLocaleString(locale, { maximumFractionDigits: n < 10 ? 3 : 2 });

/**
 * The whole table as a CSS grid: 18 groups across, periods 1-7, then the lanthanide and actinide rows below with a gap.
 * Every tile is a link to that element's page. On phones the table scrolls sideways inside its card.
 */
export function PeriodicTable({
  list,
  locale,
  hrefFor,
  legend,
}: {
  list: ElementData[];
  locale: string;
  hrefFor: (slug: string) => string;
  legend: { all: string; title: string; labels: Record<string, string>; scrollHint: string };
}) {
  return (
    <div id="ptable" className="flex flex-col gap-4">
      <TableFilter legend={legend} />
      <p className="text-sm font-bold text-ink-muted xl:hidden">{legend.scrollHint}</p>
      <div className="no-scrollbar -mx-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
        <ol
          // Desktop: capped and centred, so the squares stay a comfortable size on wide screens.
          className="mx-auto grid max-w-[1200px] min-w-[880px] grid-cols-[repeat(18,minmax(0,1fr))] gap-1 sm:gap-1.5"
          style={{ gridTemplateRows: 'repeat(7, auto) 14px auto auto' }}
        >
          {list.map((e) => {
            const t = ELEMENT_TINT[e.category];
            // Rows 8 and 9 (the f-block series) sit below a spacer row.
            const row = e.row >= 8 ? e.row + 1 : e.row;
            return (
              <li key={e.number} data-cat={e.category} className="pcell transition-opacity duration-200" style={{ gridRow: row, gridColumn: e.column }}>
                <Link
                  href={hrefFor(e.slug)}
                  title={e.name}
                  className="flex aspect-square flex-col justify-between rounded-[9px] p-1 no-underline transition-transform duration-150 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 sm:p-1.5"
                  style={{ background: t.bg, boxShadow: `0 3px 0 ${t.lip}` }}
                >
                  <span className="text-[10px] leading-none font-extrabold sm:text-[11px]" style={{ color: t.num }}>
                    {e.number}
                  </span>
                  <span className="text-center text-[17px] leading-none font-black sm:text-[22px]" style={{ color: t.sym }}>
                    {e.symbol}
                  </span>
                  <span className="truncate text-center text-[8px] leading-none font-bold sm:text-[9px]" style={{ color: t.mass }}>
                    {fmtMass(e.mass, locale, e.massKind)}
                  </span>
                  <span className="sr-only">{e.name}</span>
                </Link>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
