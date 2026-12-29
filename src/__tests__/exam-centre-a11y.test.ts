import { describe, expect, it } from '@jest/globals';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Accessibility basics across the Exam Centre's screens, read from the source: every tappable element says what it is to a
 * screen reader, every icon-only button has a name, and no screen sets text smaller than the app's smallest size.
 */

const ROOT = join(__dirname, '..');
const FILES = [
  ...readdirSync(join(ROOT, 'components/exam-centre')).map((f) => `components/exam-centre/${f}`),
  'components/practice/PracticeNext.tsx',
  'app/exam.tsx',
  'app/exam-results.tsx',
  'app/exam-answers.tsx',
  'app/exam-create.tsx',
  'app/exam-writing.tsx',
  'app/exam-paper.tsx',
  'app/study-library.tsx',
].filter((f) => f.endsWith('.tsx'));

/** The opening tags of every `<Pressable ...>` in a file, with nested braces and arrows kept whole. */
function openingTags(src: string, tag: string): string[] {
  const out: string[] = [];
  let at = src.indexOf(`<${tag}`);
  while (at !== -1) {
    let depth = 0;
    let i = at + tag.length + 1;
    for (; i < src.length; i++) {
      const c = src[i];
      if (c === '{') depth++;
      else if (c === '}') depth--;
      else if (c === '>' && depth === 0 && src[i - 1] !== '=') break;
    }
    out.push(src.slice(at, i + 1));
    at = src.indexOf(`<${tag}`, i);
  }
  return out;
}

describe('Exam Centre accessibility', () => {
  it.each(FILES)('%s: every tappable element has a role', (file) => {
    const src = readFileSync(join(ROOT, file), 'utf8');
    for (const t of openingTags(src, 'Pressable').filter((x) => /\bon(Press|LongPress)=/.test(x))) {
      expect({ file, tag: t.slice(0, 160), role: /accessibilityRole=/.test(t) }).toMatchObject({ role: true });
    }
  });

  it.each(FILES)('%s: every button made of an icon alone has a name', (file) => {
    const src = readFileSync(join(ROOT, file), 'utf8');
    let at = 0;
    for (const t of openingTags(src, 'Pressable')) {
      at = src.indexOf(t, at) + t.length;
      // Its only child is one <Icon .../>.
      if (/^\s*<Icon [^>]*\/>\s*<\/Pressable>/.test(src.slice(at))) expect({ file, tag: t.slice(0, 160), named: /accessibilityLabel=/.test(t) }).toMatchObject({ named: true });
    }
  });

  it.each(FILES)('%s: no text below the smallest size', (file) => {
    const src = readFileSync(join(ROOT, file), 'utf8');
    const sizes = [...src.matchAll(/fontSize:\s*(\d+)/g)].map((m) => Number(m[1]));
    expect(sizes.filter((n) => n < 12)).toEqual([]);
  });
});
