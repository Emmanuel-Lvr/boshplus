import { beforeEach, describe, expect, it } from '@jest/globals';

import { missedOf, topicsOf, toFixNow } from '@/data/paper-fixes';
import type { QuizQuestion } from '@/data/quiz';
import type { PaperSummary } from '@/hnd/api';
import type { LibraryPaper } from '@/library/api';
import type { LocalPaper } from '@/library/db';
import { carryOnWith, coverOf, findPapers, shelvesOf, shortTitle, spineLook, typedMatch } from '@/library/shelf';
import { clock, NO_WORK, questionKeys, spoken, ticked, timeLeft, usePaperWork, type WorkQuestion } from '@/library/work';

// Every paper here is SYNTHETIC test data.
const paper = (id: string, extra: Partial<LibraryPaper> = {}): LibraryPaper => ({
  id, academicPath: 'HND', subjectId: null, subject: 'Discrete Mathematics', subjectCode: null, specialtyIds: [], year: 2025, session: null, paperNumber: '1',
  kind: 'question_paper', language: 'en', title: `SYNTHETIC ${id}`, description: null, pages: 4, bytes: 1000, md5: 'a'.repeat(32), access: 'free', version: 1, publishedAt: null, enhanced: false, ...extra,
});
const local = (p: LibraryPaper, extra: Partial<LocalPaper> = {}): LocalPaper => ({ paper: p, academicPath: 'HND', fileName: 'x.pdf', downloadedAt: 1, lastOpenedAt: null, lastPage: null, pageCount: null, ...extra });
const typed = (id: string, extra: Partial<PaperSummary> = {}) => ({ id, year: 2025, subject: 'Discrete Mathematics', subjectCode: null, paperNumber: null, ...extra }) as PaperSummary;
const q = (key: string): WorkQuestion => ({ key, number: key, text: 'SYNTHETIC', marks: null, page: null, scanId: null, math: false });

describe('the shelf', () => {
  it('gives each subject a shelf, the newest paper first, and the subject being read on top', () => {
    const list = [paper('a', { year: 2023 }), paper('b'), paper('c', { subject: 'Algebra' }), paper('b')];
    expect(shelvesOf(list, null).map((s) => [s.name, s.papers.map((p) => p.id)])).toEqual([['Algebra', ['c']], ['Discrete Mathematics', ['b', 'a']]]);
    expect(shelvesOf(list, 'a')[0].name).toBe('Discrete Mathematics');
  });

  it('shows on a booklet what can be done with the paper', () => {
    const done = { ...NO_WORK, doneAt: 1 };
    expect(spineLook({ kind: 'download' }, undefined, false)).toBe('pale');
    expect(spineLook({ kind: 'read', local: local(paper('a')) }, undefined, false)).toBe('saved');
    expect(spineLook({ kind: 'read', local: local(paper('a')) }, undefined, true)).toBe('now');
    expect(spineLook({ kind: 'read', local: local(paper('a')) }, done, true)).toBe('done');
    // A stamp does not hide that a Premium paper is closed.
    expect(spineLook({ kind: 'expired', local: local(paper('a')) }, done, false)).toBe('closed');
  });

  it('carries on with the last paper opened that can be read and is not finished', () => {
    const papers = [local(paper('old'), { lastOpenedAt: 1 }), local(paper('new'), { lastOpenedAt: 9 }), local(paper('prem', { access: 'premium' }), { lastOpenedAt: 20 }), local(paper('never'))];
    expect(carryOnWith(papers, {}, false)?.paper.id).toBe('new');
    expect(carryOnWith(papers, {}, true)?.paper.id).toBe('prem');
    expect(carryOnWith(papers, { new: { ...NO_WORK, doneAt: 1 } }, false)?.paper.id).toBe('old');
    expect(carryOnWith([local(paper('never'))], {}, true)).toBeNull();
  });

  it('names and colours a paper the same way every time, and finds it without accents', () => {
    expect(shortTitle(paper('a', { paperNumber: '2' }))).toBe('Discrete Mathematics 2025 P2');
    expect(coverOf('Accounting')).toEqual(coverOf('accounting '));
    const list = [paper('a', { subject: 'Français', year: 2024 }), paper('b')];
    expect(findPapers(list, 'francais').map((p) => p.id)).toEqual(['a']);
    expect(findPapers(list, 'maths 2025')).toEqual([]);
    expect(findPapers(list, '', 2025).map((p) => p.id)).toEqual(['b']);
  });

  it('only pairs a scan with a typed paper when there is no doubt', () => {
    expect(typedMatch(paper('a'), [typed('t1'), typed('t2', { year: 2024 })])?.id).toBe('t1');
    expect(typedMatch(paper('a'), [typed('t1'), typed('t2')])).toBeNull();
    expect(typedMatch(paper('a'), [typed('t1', { paperNumber: '2' })])).toBeNull();
    expect(typedMatch(paper('a', { kind: 'marking_scheme' }), [typed('t1')])).toBeNull();
    expect(typedMatch(paper('a', { academicPath: 'GCE_AL' }), [typed('t1')])).toBeNull();
  });
});

describe('work on a paper', () => {
  beforeEach(() => {
    usePaperWork.setState({ papers: {} });
  });
  const of = (id: string) => usePaperWork.getState().papers[id];

  it('keeps ticks, and counts only questions still in the list', () => {
    const s = usePaperWork.getState();
    s.setQuestions('p', [q('1'), q('2')]);
    s.tick('p', '1');
    s.tick('p', '2');
    s.setQuestions('p', [q('1'), q('3')]);
    expect(ticked(of('p'))).toBe(1);
    s.tick('p', '1');
    expect(ticked(of('p'))).toBe(0);
  });

  it('times a sitting by the clock on the wall, and starts a second one clean', () => {
    const s = usePaperWork.getState();
    s.tick('p', '1');
    s.start('p', 3600, 1_000_000);
    expect(of('p').ticks).toEqual(['1']);
    expect(timeLeft(of('p').sitting!, 1_000_000 + 600_000)).toBe(3000);
    expect(timeLeft(of('p').sitting!, 1_000_000 + 9_999_000)).toBe(0);
    s.finish('p', 1_000_000 + 5_880_000);
    expect(of('p')).toMatchObject({ took: 5880, sitting: null });
    s.toggleHard('p', '1');
    s.start('p', 3600, 2_000_000_000);
    expect(of('p')).toMatchObject({ ticks: [], hard: [], took: null, doneAt: null });
  });

  it('gives no time to a paper done without a clock', () => {
    usePaperWork.getState().finish('p', 5);
    expect(of('p')).toMatchObject({ took: null, doneAt: 5 });
  });

  it('keeps two questions numbered 1 apart, and writes times plainly', () => {
    expect(questionKeys([{ number: '1', section: 'A' }, { number: '1', section: 'B' }, { number: null }, { number: '4' }, { number: '4' }])).toEqual(['a/1', 'b/1', '#3', '4', '4~2']);
    expect([clock(7198), clock(725), spoken(5880), spoken(7200), spoken(2700)]).toEqual(['1:59:58', '12:05', '1 h 38', '2 h', '45 min']);
  });
});

describe('fixing a practice paper', () => {
  const quiz = (id: string, topic?: string): QuizQuestion => ({ id, prompt: 'SYNTHETIC?', options: ['a', 'b', 'c'], correct: 0, explanation: [{ text: 'x' }], xp: 10, topic }) as QuizQuestion;

  it('lists what was missed, telling a wrong answer from an empty one', () => {
    const list = [quiz('1'), quiz('2'), quiz('3')];
    expect(missedOf(list, [0, 2, -1]).map((m) => [m.question.id, m.index, m.picked])).toEqual([['2', 1, 2], ['3', 2, undefined]]);
  });

  it('shows topics only when every question names one and there is more than one', () => {
    expect(topicsOf([quiz('1', 'A'), quiz('2', 'B'), quiz('3', 'A')], [0, 1, 1])).toEqual([{ topic: 'A', right: 1, total: 2 }, { topic: 'B', right: 0, total: 1 }]);
    expect(topicsOf([quiz('1', 'A'), quiz('2')], [0, 0])).toEqual([]);
    expect(topicsOf([quiz('1', 'A'), quiz('2', 'A')], [0, 0])).toEqual([]);
  });

  it('asks for five at a time after a hard paper', () => {
    expect([toFixNow(14, 30), toFixNow(3, 40), toFixNow(6, 70), toFixNow(0, 100)]).toEqual([5, 3, 6, 0]);
  });
});
