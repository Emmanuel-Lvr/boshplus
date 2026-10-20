'use client';

import { useDict } from '@/components/providers/LangProvider';
import { Icon } from '@/components/ui/Icon';

const BTN = 'tactile-sm hidden h-11 w-11 items-center justify-center rounded-full border-[1.5px] border-line bg-card text-ink sm:inline-flex';

/** The blog row's previous/next buttons: scroll the row (found by id) by about one card. */
export function BlogArrows({ row }: { row: string }) {
  const { ui } = useDict();
  const scrollBy = (dir: number) => document.getElementById(row)?.scrollBy({ left: dir * 340, behavior: 'smooth' });
  return (
    <>
      <button type="button" onClick={() => scrollBy(-1)} aria-label={ui.blog.previous} className={BTN}>
        <Icon name="arrow_back" />
      </button>
      <button type="button" onClick={() => scrollBy(1)} aria-label={ui.blog.next} className={BTN}>
        <Icon name="arrow_forward" />
      </button>
    </>
  );
}
