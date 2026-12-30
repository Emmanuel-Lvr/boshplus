import type { LessonBlock } from '@/content';

/**
 * A lesson, one idea at a time (canvas "BoshPlus Lesson + Quiz redesign"). The steps are made from the blocks a lesson
 * already has, so every lesson works this way without being rewritten, the ones downloaded later included.
 */

export interface LessonStep {
  /** Where the step starts and ends in `lesson.blocks` (`end` is the block after its last). */
  start: number;
  end: number;
  kind: 'read' | 'example' | 'last';
  /** What the step is called once it is folded away, or null when nothing in it has a name. */
  title: string | null;
}

/** Things to look at: the explanation before them belongs to them, and the next explanation starts something new. */
const SHOWS = new Set<LessonBlock['type']>(['formula', 'table', 'diagram', 'figure']);
/** Reading longer than this is split at the next paragraph, so a step stays about one phone screen. */
const MAX_READING = 420;

const readingLength = (b: LessonBlock): number => (b.type === 'text' || b.type === 'definition' ? b.text.length : b.type === 'list' ? b.items.join('').length : 0);

const nameOf = (b: LessonBlock): string | null => {
  if (b.type === 'heading') return b.text;
  if (b.type === 'definition') return b.term;
  if (b.type === 'formula' || b.type === 'list' || b.type === 'table' || b.type === 'diagram') return b.title;
  return null;
};

export function lessonSteps(blocks: readonly LessonBlock[]): LessonStep[] {
  const groups: number[][] = [];
  let now: number[] = [];
  const close = () => {
    if (now.length) groups.push(now);
    now = [];
  };
  const has = (test: (b: LessonBlock) => boolean) => now.some((i) => test(blocks[i]));

  blocks.forEach((block, i) => {
    // A heading waits for what it introduces.
    const onlyHeading = now.length > 0 && now.every((n) => blocks[n].type === 'heading');
    if (onlyHeading) {
      now.push(i);
      return;
    }
    // The credits belong to whatever comes last.
    if (block.type === 'sources' && now.length) {
      now.push(i);
      return;
    }
    const closing = block.type === 'takeaway' || block.type === 'check';
    const inClosing = has((b) => b.type === 'takeaway' || b.type === 'check');
    if (closing) {
      // The takeaway and the quick check share the last step; a check in the middle of a lesson gets its own.
      if (!inClosing) close();
    } else if (inClosing || block.type === 'heading' || block.type === 'example' || has((b) => b.type === 'example')) {
      close();
    } else if (SHOWS.has(block.type)) {
      if (has((b) => SHOWS.has(b.type))) close();
    } else if (has((b) => SHOWS.has(b.type))) {
      close();
    } else if (now.length && now.reduce((n, k) => n + readingLength(blocks[k]), 0) + readingLength(block) > MAX_READING) {
      close();
    }
    now.push(i);
  });
  close();

  return groups.map((g): LessonStep => {
    const parts = g.map((i) => blocks[i]);
    const example = parts.find((b) => b.type === 'example');
    const kind = example ? 'example' : parts.some((b) => b.type === 'takeaway' || b.type === 'check') ? 'last' : 'read';
    const title = parts.map(nameOf).find((n) => !!n?.trim()) ?? null;
    return { start: g[0], end: g[g.length - 1] + 1, kind, title: title?.trim() ?? null };
  });
}

/** The step that holds a block, so a place saved in a lesson opens on the right step (the first step when there is none). */
export function stepOfBlock(steps: readonly LessonStep[], block: number | undefined): number {
  if (block === undefined) return 0;
  const at = steps.findIndex((s) => block >= s.start && block < s.end);
  return at < 0 ? 0 : at;
}
