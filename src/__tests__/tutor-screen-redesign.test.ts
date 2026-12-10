import { describe, expect, it, jest } from '@jest/globals';

import { parseTrace, tracedPython } from '@/lib/code-trace';
import { answerAsText, checkBlock, checkBlocks } from '@/lib/tutor-blocks';

describe('key words and recap blocks', () => {
  it('keeps well-formed terms and drops empty ones', () => {
    const b = checkBlock('terms', { terms: [{ term: 'flux', meaning: 'field through the coil' }, { term: '', meaning: 'x' }] }, 'b1');
    expect(b).toEqual({ id: 'b1', kind: 'terms', terms: [{ term: 'flux', meaning: 'field through the coil' }] });
    expect(checkBlock('terms', { terms: [] }, 'b2')).toBeNull();
  });

  it('needs at least two recap points and keeps their questions for revision cards', () => {
    expect(checkBlock('recap', { points: [{ point: 'One', question: 'Q?' }] }, 'b1')).toBeNull();
    const b = checkBlock('recap', { points: [{ point: 'Only a changing flux induces an e.m.f.', question: 'What induces an e.m.f.?' }, 'Lenz: it opposes the change'] }, 'b2');
    expect(b).toMatchObject({ kind: 'recap', points: [{ question: 'What induces an e.m.f.?' }, { point: 'Lenz: it opposes the change', question: '' }] });
  });

  it('writes both out in words for history, copy and Listen', () => {
    const blocks = checkBlocks([
      { id: 'b1', kind: 'terms', terms: [{ term: 'flux', meaning: 'B × A' }] },
      { id: 'b2', kind: 'recap', points: ['First', 'Second'] },
    ]);
    const text = answerAsText('Idea.\n\n[[ollie:b1]]\n\n[[ollie:b2]]', blocks);
    expect(text).toContain('**flux**: B × A');
    expect(text).toContain('Remember these 2 things');
  });
});

describe('Python one line at a time', () => {
  it('wraps the code so its own line numbers are traced', () => {
    const src = tracedPython('x = 1\nprint(x)');
    expect(src).toContain("compile(_ollie_src, '<lesson>', 'exec')");
    expect(src).toContain(JSON.stringify('x = 1\nprint(x)'));
  });

  it('turns the marked lines into steps, with the output printed before each one', () => {
    const { steps } = parseTrace([
      { stream: 'out', text: '@@ollie-step@@{"l": 1, "f": "<module>", "v": {}}' },
      { stream: 'out', text: '@@ollie-step@@{"l": 2, "f": "<module>", "v": {"x": "1"}}' },
      { stream: 'out', text: '1' },
    ]);
    expect(steps.map((s) => s.line)).toEqual([1, 2, 0]);
    expect(steps[1].vars).toEqual([['x', '1']]);
    expect(steps[1].out).toEqual([]);
    expect(steps[2].out).toEqual([{ stream: 'out', text: '1' }]);
  });
});

describe('lesson tags the model writes its own way', () => {
  it('draws <callout> and <sim> shorthand as blocks instead of printing the tags', () => {
    const { parseLesson } = jest.requireActual<typeof import('@/lib/tutor-blocks')>('@/lib/tutor-blocks');
    const raw = 'Idea.\n<sim>\n{"model": "transformer", "start": {"np": 100, "ns": 200, "vp": 120}}\n</sim>\n<callout>\ntone: tip\ntitle: Try the simulator\ntext: Move the sliders for each coil.\n</callout>\nDone.';
    const lesson = parseLesson(raw, true);
    expect(lesson.blocks.map((b) => b.kind)).toEqual(['sim', 'callout']);
    expect(lesson.blocks[1]).toMatchObject({ tone: 'tip', title: 'Try the simulator', text: 'Move the sliders for each coil.' });
    expect(lesson.text).not.toMatch(/<\/?(sim|callout)>/);
  });

  it('reads key words written as a YAML-style list', () => {
    const { parseLesson } = jest.requireActual<typeof import('@/lib/tutor-blocks')>('@/lib/tutor-blocks');
    const raw = 'The ratio.\n<terms>\nterms:\n- term: primary coil\n  meaning: the input coil connected to the supply\n- term: secondary coil\nmeaning: the output coil\n- term: magnetic flux\n  meaning: "the field linking the coils"\n</terms>\nNext.';
    const lesson = parseLesson(raw, true);
    expect(lesson.blocks.map((b) => b.kind)).toEqual(['terms']);
    expect(lesson.blocks[0]).toMatchObject({
      terms: [
        { term: 'primary coil', meaning: 'the input coil connected to the supply' },
        { term: 'secondary coil', meaning: 'the output coil' },
        { term: 'magnetic flux', meaning: 'the field linking the coils' },
      ],
    });
    expect(lesson.text).not.toMatch(/<\/?terms>|term:/);
  });

  it('repairs an old saved answer that still holds a raw key-words tag, keeping its blocks', () => {
    const { repairLesson, segmentsOf } = jest.requireActual<typeof import('@/lib/tutor-blocks')>('@/lib/tutor-blocks');
    const old = [{ id: 'b1', kind: 'equation', latex: 'V_s/V_p = N_s/N_p' }] as never;
    const text = 'Intro.\n\n[[ollie:b1]]\n\n<terms>\nterms:\n- term: core\n  meaning: soft iron\n</terms>\nEnd.';
    const fixed = repairLesson(text, old);
    expect(fixed.blocks?.map((b) => `${b.id}:${b.kind}`)).toEqual(['b1:equation', 'b2:terms']);
    expect(segmentsOf(fixed.text, fixed.blocks ?? []).map((x) => (x.type === 'block' ? x.block.kind : x.text))).toEqual(['Intro.', 'equation', 'terms', 'End.']);
    // Nothing to repair: the same objects come back.
    const plain = repairLesson('Just words.', old);
    expect(plain.blocks).toBe(old);
  });

  it('leaves an HTML lesson’s own tags as words', () => {
    const { parseLesson } = jest.requireActual<typeof import('@/lib/tutor-blocks')>('@/lib/tutor-blocks');
    const lesson = parseLesson('Write `<table>` then rows, and close with </table>. Unclosed <code> stays too.', true);
    expect(lesson.blocks).toHaveLength(0);
    expect(lesson.text).toBe('Write `<table>` then rows, and close with </table>. Unclosed <code> stays too.');
  });
});
