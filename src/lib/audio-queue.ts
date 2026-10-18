import { lessonForSpeech } from './speech-text';
import type { Lesson } from '@/content';

/** Pure rules for listening to a whole unit: lessons are cut into pieces short enough for the voice, and played in order. */

/** The most characters read in one go: below the limit the speech engine keeps for one reading, so nothing is cut off. */
export const MAX_CHUNK = 1800;

/** Cuts text into pieces of whole sentences, each at most `max` characters. */
export function chunksForListening(text: string, max: number = MAX_CHUNK): string[] {
  const sentences = text.replace(/\s+/g, ' ').trim().match(/[^.!?…]+(?:[.!?…]+["')\]]*|$)/g) ?? [];
  const chunks: string[] = [];
  let current = '';
  for (const raw of sentences) {
    let s = raw.trim();
    if (!s) continue;
    while (s.length > max) {
      let cut = s.lastIndexOf(' ', max);
      if (cut <= 0) cut = max;
      if (current) {
        chunks.push(current);
        current = '';
      }
      chunks.push(s.slice(0, cut).trim());
      s = s.slice(cut).trim();
    }
    if (current && current.length + 1 + s.length > max) {
      chunks.push(current);
      current = s;
    } else current = current ? `${current} ${s}` : s;
  }
  if (current) chunks.push(current);
  return chunks;
}

export interface QueueItem {
  id: string;
  title: string;
  minutes: number;
  chunks: string[];
}

export const buildQueue = (lessons: readonly Lesson[]): QueueItem[] =>
  lessons.map((l) => ({ id: l.id, title: l.title, minutes: l.minutes, chunks: chunksForListening(lessonForSpeech(l)) })).filter((q) => q.chunks.length > 0);

export interface Position {
  item: number;
  chunk: number;
}

/** The position after this one, or null at the end of the queue. */
export function nextChunk(queue: readonly QueueItem[], p: Position): Position | null {
  if (p.chunk + 1 < queue[p.item].chunks.length) return { item: p.item, chunk: p.chunk + 1 };
  return p.item + 1 < queue.length ? { item: p.item + 1, chunk: 0 } : null;
}

/** Start of the next lesson, or null at the last one. */
export const nextLesson = (queue: readonly QueueItem[], p: Position): Position | null => (p.item + 1 < queue.length ? { item: p.item + 1, chunk: 0 } : null);

/** Start of this lesson, or of the one before when already near its start. */
export function previousLesson(p: Position): Position {
  return p.chunk > 0 || p.item === 0 ? { item: p.item, chunk: 0 } : { item: p.item - 1, chunk: 0 };
}

/** 0 to 100: how far through the whole queue the position is, counting pieces. */
export function queueProgress(queue: readonly QueueItem[], p: Position): number {
  const total = queue.reduce((n, q) => n + q.chunks.length, 0);
  if (!total) return 0;
  const before = queue.slice(0, p.item).reduce((n, q) => n + q.chunks.length, 0) + p.chunk;
  return Math.round((before / total) * 100);
}

export const SLEEP_CHOICES = [0, 15, 30, 60] as const;
