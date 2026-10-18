/** @jest-environment node */
import { describe, expect, it } from '@jest/globals';

import { buildQueue, chunksForListening, nextChunk, nextLesson, previousLesson, queueProgress, type QueueItem } from '@/lib/audio-queue';
import type { Lesson } from '@/content';

const lesson = (id: string, text: string): Lesson => ({ id, title: `Lesson ${id}`, minutes: 5, xp: 10, blocks: [{ type: 'text', text }], questions: [] });

describe('cutting a lesson into pieces to listen to', () => {
  it('keeps short text whole', () => {
    expect(chunksForListening('One. Two.')).toEqual(['One. Two.']);
  });
  it('cuts at sentence ends, never past the limit, and loses nothing', () => {
    const text = Array.from({ length: 40 }, (_, i) => `This is sentence number ${i}.`).join(' ');
    const chunks = chunksForListening(text, 200);
    expect(chunks.length).toBeGreaterThan(3);
    for (const c of chunks) expect(c.length).toBeLessThanOrEqual(200);
    expect(chunks.join(' ')).toBe(text);
  });
  it('cuts a sentence longer than the limit at a space', () => {
    const chunks = chunksForListening(`${'word '.repeat(100)}end.`, 120);
    for (const c of chunks) expect(c.length).toBeLessThanOrEqual(120);
    expect(chunks.join(' ').replace(/\s+/g, ' ')).toContain('end.');
  });
  it('returns nothing for empty text', () => {
    expect(chunksForListening('   ')).toEqual([]);
  });
});

describe('the queue', () => {
  const long = Array.from({ length: 200 }, (_, i) => `Fact number ${i} about computers.`).join(' ');
  const queue: QueueItem[] = buildQueue([lesson('a', long), lesson('b', 'Short one.'), lesson('c', 'Another short one.')]);

  it('has one item per lesson, the long one in several pieces, with the whole lesson in it', () => {
    expect(queue.map((q) => q.id)).toEqual(['a', 'b', 'c']);
    expect(queue[0].chunks.length).toBeGreaterThan(2);
    expect(queue[0].chunks.join(' ')).toContain('Fact number 199');
  });
  it('steps through the pieces, then the next lesson, then ends', () => {
    let p = { item: 0, chunk: 0 };
    let steps = 0;
    for (let n = nextChunk(queue, p); n; n = nextChunk(queue, p)) {
      p = n;
      steps += 1;
    }
    expect(p).toEqual({ item: 2, chunk: queue[2].chunks.length - 1 });
    expect(steps).toBe(queue.reduce((n, q) => n + q.chunks.length, 0) - 1);
  });
  it('skips to the next lesson, and to the start of this one before going back', () => {
    expect(nextLesson(queue, { item: 0, chunk: 2 })).toEqual({ item: 1, chunk: 0 });
    expect(nextLesson(queue, { item: 2, chunk: 0 })).toBeNull();
    expect(previousLesson({ item: 1, chunk: 0 })).toEqual({ item: 0, chunk: 0 });
    expect(previousLesson({ item: 1, chunk: 1 })).toEqual({ item: 1, chunk: 0 });
    expect(previousLesson({ item: 0, chunk: 3 })).toEqual({ item: 0, chunk: 0 });
  });
  it('reports progress from 0 to 100', () => {
    expect(queueProgress(queue, { item: 0, chunk: 0 })).toBe(0);
    const last = { item: 2, chunk: queue[2].chunks.length - 1 };
    expect(queueProgress(queue, last)).toBeGreaterThan(70);
    expect(queueProgress([], { item: 0, chunk: 0 })).toBe(0);
  });
});
