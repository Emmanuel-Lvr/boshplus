/**
 * Text helpers shared by the knowledge downloader and the knowledge service: cleaning, cutting articles into passages,
 * hashing, and spotting near-duplicates. Pure functions, no I/O, so they run the same in scripts, the server and tests.
 */

import { createHash } from 'node:crypto';

/** sha256 of a string, hex. Used for content hashes (versioning and duplicate prevention). */
export const sha256 = (text: string): string => createHash('sha256').update(text).digest('hex');

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" };

/**
 * Removes all markup from outside text (HTML from Commons descriptions, for example) so it can never carry a script or a
 * link into the app: tags are dropped, the common entities decoded, whitespace folded. The result is plain text.
 */
export function stripMarkup(input: string, max = 2000): string {
  return input
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(#?\w+);/g, (m, name: string) => {
      if (ENTITIES[name] !== undefined) return ENTITIES[name];
      const code = name.startsWith('#x') ? parseInt(name.slice(2), 16) : name.startsWith('#') ? parseInt(name.slice(1), 10) : NaN;
      return Number.isFinite(code) && code > 31 && code < 0x10ffff ? String.fromCodePoint(code) : ' ';
    })
    .replace(/[<>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

/** Lower case, accents removed, punctuation to spaces: for matching words, never for display. */
export function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const STOP = new Set(
  'a an and are as at be by for from has have how in is it its of on or that the this to was were what when where which who why with de des du la le les un une et en est pour par dans sur au aux que qui quoi comment pourquoi ce cette ces il elle ils elles se sa son ses ne pas plus ou'.split(' '),
);

/** The meaningful words of a text (folded, no stop words, at least two letters). */
export function words(text: string): string[] {
  return fold(text)
    .split(' ')
    .filter((w) => w.length > 1 && !STOP.has(w));
}

/** Word 3-shingles, for near-duplicate detection. */
export function shingles(text: string, size = 3): Set<string> {
  const w = words(text);
  const out = new Set<string>();
  if (w.length < size) {
    if (w.length) out.add(w.join(' '));
    return out;
  }
  for (let i = 0; i + size <= w.length; i++) out.add(w.slice(i, i + size).join(' '));
  return out;
}

/** Jaccard similarity of two shingle sets (0 = nothing shared, 1 = the same). */
export function similarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let shared = 0;
  for (const s of a) if (b.has(s)) shared++;
  return shared / (a.size + b.size - shared);
}

export interface Section {
  heading: string;
  body: string;
}

/** Sections an encyclopaedia article has that teach nothing (lists of links, references and the like). */
const SKIP_SECTIONS =
  /^(see also|references|notes|further reading|external links|bibliography|sources|citations|footnotes|gallery|voir aussi|références|notes et références|bibliographie|liens externes|articles connexes|annexes|galerie)$/i;

/**
 * Splits a plain-text article (as Wikipedia's TextExtracts gives it: "== Heading ==" lines) into its sections, without
 * the ones that only list links or references.
 */
export function splitSections(title: string, text: string): Section[] {
  const out: Section[] = [];
  let heading = title;
  let lines: string[] = [];
  let skip = false;
  const flush = () => {
    const body = lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
    if (body && !skip) out.push({ heading, body });
    lines = [];
  };
  for (const line of text.split('\n')) {
    const m = line.match(/^\s*(={2,6})\s*(.+?)\s*\1\s*$/);
    if (m) {
      flush();
      const name = m[2].trim();
      // A subsection of a skipped section is skipped too.
      if (m[1].length === 2) skip = SKIP_SECTIONS.test(name);
      heading = m[1].length === 2 ? name : `${heading.split(' › ')[0]} › ${name}`;
      continue;
    }
    lines.push(line);
  }
  flush();
  return out;
}

/**
 * Cuts sections into passages of at most `max` characters, on paragraph and then sentence boundaries, so each passage is
 * a readable unit a search can return on its own.
 */
export function chunkSections(sections: Section[], max = 1200, min = 120): Section[] {
  const out: Section[] = [];
  for (const { heading, body } of sections) {
    let current = '';
    const push = () => {
      const t = current.trim();
      if (t.length >= min || (t && out.length === 0)) out.push({ heading, body: t });
      else if (t && out.length && out[out.length - 1].heading === heading && out[out.length - 1].body.length + t.length < max * 1.3) out[out.length - 1].body += `\n${t}`;
      current = '';
    };
    for (const para of body.split(/\n+/)) {
      const p = para.trim();
      if (!p) continue;
      if (current.length + p.length + 1 <= max) {
        current += (current ? '\n' : '') + p;
        continue;
      }
      if (current) push();
      if (p.length <= max) {
        current = p;
        continue;
      }
      // A very long paragraph: cut it on sentence ends.
      for (const sentence of p.split(/(?<=[.!?])\s+/)) {
        if (current.length + sentence.length + 1 > max && current) push();
        current += (current ? ' ' : '') + sentence.slice(0, max);
      }
    }
    if (current) push();
  }
  return out;
}

/** The first `n` sentences of a text. */
export function firstSentences(text: string, n = 2, max = 600): string {
  const parts = text.replace(/\s+/g, ' ').trim().split(/(?<=[.!?])\s+/);
  return parts.slice(0, n).join(' ').slice(0, max);
}
