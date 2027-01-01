import { useEffect, useState } from 'react';

import { hndApi, type PaperSummary } from '@/hnd/api';

import type { LibraryPaper } from './api';
import { typedMatch } from './shelf';

const known = new Map<string, PaperSummary | null>();

/** The typed version of a scanned HND paper, when there is exactly one. Null while it is looked for, and with no connection. */
export function useTyped(paper: LibraryPaper | null | undefined): PaperSummary | null {
  const [found, setFound] = useState<{ id: string; typed: PaperSummary | null } | null>(null);
  const id = paper?.id;
  useEffect(() => {
    if (!paper || !id || paper.academicPath !== 'HND' || !paper.year || known.has(id)) return;
    let live = true;
    hndApi.papers({ year: paper.year }).then(
      async (page) => {
        const items = [...page.items];
        // A year holds a few pages of papers at most.
        for (let next = page.next, i = 0; next && i < 5; i++) {
          const more = await hndApi.papers({ year: paper.year! }, next);
          items.push(...more.items);
          next = more.next;
        }
        const typed = typedMatch(paper, items);
        known.set(id, typed);
        if (live) setFound({ id, typed });
      },
    ).catch(() => undefined);
    return () => {
      live = false;
    };
  }, [id, paper]);
  if (!id) return null;
  return known.get(id) ?? (found?.id === id ? found.typed : null);
}
