import { describe, expect, it } from '@jest/globals';

import type { AcademicPath } from '@/academic/types';
import { getCourses, type LessonBlock } from '@/content';
import { lessonSteps, stepOfBlock } from '@/data/lesson-steps';
import { isAllMaths, mathsRuns } from '@/lib/maths-runs';

const text = (t = 'Words.'): LessonBlock => ({ type: 'text', text: t });
const formula = (title: string): LessonBlock => ({ type: 'formula', title, lines: ['a = b'] });
const example: LessonBlock = { type: 'example', title: 'Worked example', question: 'Q', steps: ['one', 'two'], answer: '2' };
const takeaway: LessonBlock = { type: 'takeaway', text: 'Remember.' };
const check: LessonBlock = { type: 'check', prompt: 'P', options: ['1', '2'], correct: 0, right: 'yes', wrong: 'no' };
const heading = (t: string): LessonBlock => ({ type: 'heading', text: t });
const sources: LessonBlock = { type: 'sources', items: ['s'] };
const spans = (blocks: LessonBlock[]) => lessonSteps(blocks).map((s) => [s.start, s.end]);

describe('a lesson as steps', () => {
  it('keeps every block of every lesson, in order, in a handful of steps', () => {
    let lessons = 0;
    for (const path of ['GCE_AL', 'GCE_OL'] as AcademicPath[])
      for (const course of getCourses(path))
        for (const unit of course.units)
          for (const lesson of unit.lessons) {
            if (lesson.remote) continue;
            lessons += 1;
            const steps = lessonSteps(lesson.blocks);
            expect(steps[0].start).toBe(0);
            expect(steps[steps.length - 1].end).toBe(lesson.blocks.length);
            steps.slice(1).forEach((s, i) => expect(s.start).toBe(steps[i].end));
            expect({ id: lesson.id, few: steps.length >= 3 && steps.length <= 10 }).toEqual({ id: lesson.id, few: true });
          }
    expect(lessons).toBeGreaterThan(50);
  });

  it('puts an explanation with what it explains, each example alone, and the takeaway with the quick check', () => {
    const blocks = [text(), formula('Laws'), example, text(), formula('Rules'), example, takeaway, check];
    expect(spans(blocks)).toEqual([[0, 2], [2, 3], [3, 5], [5, 6], [6, 8]]);
    expect(lessonSteps(blocks).map((s) => [s.kind, s.title])).toEqual([['read', 'Laws'], ['example', null], ['read', 'Rules'], ['example', null], ['last', null]]);
  });

  it('keeps a heading with what follows it, and the sources with the end', () => {
    const blocks = [heading('Enzymes'), text(), heading('Practice'), example, takeaway, sources];
    expect(spans(blocks)).toEqual([[0, 2], [2, 4], [4, 6]]);
    expect(lessonSteps(blocks)[1]).toMatchObject({ kind: 'example', title: 'Practice' });
  });

  it('splits long reading into screens', () => {
    expect(lessonSteps([text('x'.repeat(300)), text('y'.repeat(300))])).toHaveLength(2);
    expect(lessonSteps([text('x'.repeat(100)), text('y'.repeat(100))])).toHaveLength(1);
    expect(lessonSteps([])).toEqual([]);
  });

  it('opens a saved place on the step that holds it', () => {
    const steps = lessonSteps([text(), formula('Laws'), example, takeaway, check]);
    expect([undefined, 0, 1, 2, 4, 99].map((b) => stepOfBlock(steps, b))).toEqual([0, 0, 0, 1, 2, 0]);
  });
});

describe('maths inside a line of text', () => {
  const maths = (s: string) => mathsRuns(s).filter((r) => r.maths).map((r) => r.text);
  it('finds the sum and leaves the words', () => {
    expect(maths('Square each factor: (2x³)² = 4x⁶')).toEqual(['(2x³)² = 4x⁶']);
    expect(maths('Multiply by x⁻⁴: 4x⁶ × x⁻⁴')).toEqual(['x⁻⁴:', '4x⁶ × x⁻⁴']);
    expect(maths('What is the value of 2⁻³?')).toEqual(['2⁻³?']);
    expect(maths('√a × √b = √(ab)')).toEqual(['√a × √b = √(ab)']);
    expect(maths('Add the powers: 6 + (−4) = 2')).toEqual(['6 + (−4) = 2']);
    expect(maths('such as √2 or √7.')).toEqual(['√2', '√7.']);
  });
  it('does not take ordinary words, units or numbers for maths', () => {
    for (const s of ['An **index** says how many times', 'Add 25 cm³ of acid', 'A plant needs light', 'In 1990 there were 6 types', 'Rate = moles per second']) expect({ s, m: maths(s) }).toEqual({ s, m: [] });
  });
  it('loses nothing, and keeps bold', () => {
    for (const s of ['Write 6 / √3 with a whole number', 'a √2 is a surd', '  spaced  out  ', 'x² + 2x − 3 = 0']) expect(mathsRuns(s).map((r) => r.text).join('')).toBe(s);
    expect(mathsRuns('the **largest square number** that')).toContainEqual({ text: 'largest square number', bold: true, maths: false });
    expect(isAllMaths('4x²')).toBe(true);
    expect(isAllMaths('The answer is 4x²')).toBe(false);
  });
});
