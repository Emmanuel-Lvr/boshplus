import { beforeEach, describe, expect, it } from '@jest/globals';

import type { AcademicProfile } from '@/academic';
import { paperHtml } from '@/lib/pdf';
import { getPaper, getPaperSubject, getPastPapers, getPaperSubjects, getSamplePapers, papersFor } from '@/data/past-questions';
import { LibraryContext, librarySubjects, matchesSearch, papersForChip } from '@/data/library';
import type { PracticeQuestion } from '@/lib/practice';
import { nextPaperNumber, PAPER_BATCHES, PAPER_MAX, PAPER_MIN, paperIsFree, paperSubjects, writePaper, type WriteDeps } from '@/papers/write';
import type { BankScope } from '@/questions/scope';
import { useAiPapers } from '@/store/ai-papers';
import { wipeLocalAccountData } from '@/sync/documents';

const maths: AcademicProfile = { path: 'GCE_AL', subjects: ['al-math', 'al-physics'] };
const subject = { subjectId: 'al-math', name: 'Pure Mathematics with Mechanics', group: 'al-math' };

let n = 0;
const q = (verified = true): PracticeQuestion => ({ prompt: `Question number ${++n} about the syllabus?`, options: ['a', 'b', 'c', 'd'].map((o) => `${o}${n}`), correct: 1, explanation: `Because ${n}.`, verified });
const batch = (size: number, verified = true) => Array.from({ length: size }, () => q(verified));


function world(fetch?: WriteDeps['fetch']) {
  const saved: unknown[] = [];
  const calls: BankScope[] = [];
  const deps: WriteDeps = {
    fetch: fetch ?? (async (_p, scope) => {
      calls.push(scope);
      return batch(8);
    }),
    consented: () => true,
    save: (p) => {
      saved.push(p);
      useAiPapers.getState().add(p);
    },
    now: () => 1_800_000_000_000,
    random: () => 0.5,
  };
  return { deps, saved, calls };
}

beforeEach(() => {
  n = 0;
  useAiPapers.setState({ papers: {} });
});

describe('writePaper', () => {
  it('writes a paper from three batches on different parts of the syllabus, saves it, and labels it honestly', async () => {
    const w = world();
    const result = await writePaper(maths, subject, 1, 'en', () => true, w.deps);
    expect(result.status).toBe('ok');
    expect(w.calls).toEqual([0, 1, 2].map((round) => ({ kind: 'mixed', group: 'al-math', round })));
    const paper = result.paper!;
    expect(paper).toMatchObject({ academicPath: 'GCE_AL', subjectId: 'al-math', paper: 1, label: 'Practice Paper 1', title: 'AI-written · exam style', ai: true, free: true });
    expect(paper.questions).toHaveLength(PAPER_MAX);
    expect(paper.durationMin).toBe(PAPER_MAX * 2);
    expect(w.saved).toHaveLength(1);
  });

  it('moves along the syllabus with each paper in a series, and only the first paper is free', async () => {
    const w = world();
    await writePaper(maths, subject, 3, 'en', () => true, w.deps);
    expect(w.calls.map((c) => (c as { round: number }).round)).toEqual([2 * PAPER_BATCHES, 2 * PAPER_BATCHES + 1, 2 * PAPER_BATCHES + 2]);
    expect(paperIsFree(1)).toBe(true);
    expect(paperIsFree(2)).toBe(false);
  });

  it('keeps only double-checked questions, drops duplicates across batches, and never goes over the maximum', async () => {
    const dup = q();
    let call = 0;
    const w = world(async () => (++call === 1 ? [dup, ...batch(9), q(false), q(false)] : [dup, ...batch(15)]));
    const paper = (await writePaper(maths, subject, 1, 'en', () => true, w.deps)).paper!;
    expect(paper.questions.length).toBeLessThanOrEqual(PAPER_MAX);
    expect(new Set(paper.questions.map((x) => x.id)).size).toBe(paper.questions.length);
    expect(paper.questions.filter((x) => x.prompt === dup.prompt)).toHaveLength(1);
  });

  it('still makes a paper when one of the batches fails', async () => {
    let call = 0;
    const w = world(async () => {
      if (++call === 1) throw Object.assign(new Error('busy'), { code: 'server' });
      return batch(9);
    });
    const result = await writePaper(maths, subject, 1, 'en', () => true, w.deps);
    expect(result.status).toBe('ok');
    expect(result.paper!.questions).toHaveLength(18);
  });

  it('does not save a paper with too few good questions', async () => {
    const w = world(async () => batch(2));
    expect(PAPER_BATCHES * 2).toBeLessThan(PAPER_MIN);
    expect((await writePaper(maths, subject, 1, 'en', () => true, w.deps)).status).toBe('too-few');
    expect(w.saved).toHaveLength(0);
    expect(getPastPapers('GCE_AL')).toHaveLength(0);
  });

  it('says offline or failed when nothing came back, and saves nothing', async () => {
    const offline = world(async () => { throw Object.assign(new Error('x'), { code: 'offline' }); });
    expect((await writePaper(maths, subject, 1, 'en', () => true, offline.deps)).status).toBe('offline');
    const failed = world(async () => { throw Object.assign(new Error('The writer is busy.'), { code: 'server' }); });
    expect(await writePaper(maths, subject, 1, 'en', () => true, failed.deps)).toMatchObject({ status: 'failed', message: 'The writer is busy.' });
    expect(failed.saved).toHaveLength(0);
  });

  it('asks nothing without the student’s agreement to use AI', async () => {
    const w = world();
    expect((await writePaper(maths, subject, 1, 'en', () => false, { ...w.deps, consented: () => false })).status).toBe('no-consent');
    expect(w.calls).toHaveLength(0);
  });
});

describe('paperSubjects and numbering', () => {
  it('offers one series per subject the student has, and skips ones that are not on their path', () => {
    expect(paperSubjects(maths).map((s) => s.subjectId)).toEqual(['al-math', 'al-physics']);
    expect(paperSubjects({ path: 'GCE_AL', subjects: ['al-math', 'ol-math', 'nope'] }).map((s) => s.subjectId)).toEqual(['al-math']);
    expect(paperSubjects({ path: 'GCE_AL', subjects: [] })).toEqual([]);
  });

  it('numbers the next paper after the highest one in that subject only', async () => {
    const w = world();
    await writePaper(maths, subject, 1, 'en', () => true, w.deps);
    await writePaper(maths, subject, 2, 'en', () => true, { ...w.deps, now: () => 1_800_000_001_000 });
    const papers = getPastPapers('GCE_AL');
    expect(nextPaperNumber(papers, 'al-math')).toBe(3);
    expect(nextPaperNumber(papers, 'al-physics')).toBe(1);
    expect(nextPaperNumber([], 'al-math')).toBe(1);
  });
});

describe('a paper is named after what it is about', () => {
  it('keeps the colour and icon of its subject but the name of its own title, so an HND programme paper is not called "Computer Science"', () => {
    const programme = { subjectId: 'hnd-cs', name: 'Information Systems Management', group: 'hnd-information-systems-management' };
    const hnd: AcademicProfile = { path: 'HND', subjects: ['hnd-cs'], specialization: 'hnd-information-systems-management' };
    const w = world();
    return writePaper(hnd, programme, 1, 'en', () => true, w.deps).then(({ paper }) => {
      const subject = getPaperSubject(paper!);
      expect(subject.name).toBe('Information Systems Management');
      expect(subject.id).toBe('hnd-cs');
      expect(subject.key).toBe('compsci');
    });
  });

  it('is unchanged for a GCE paper, whose title is its subject', async () => {
    const w = world();
    const { paper } = await writePaper(maths, subject, 1, 'en', () => true, w.deps);
    expect(getPaperSubject(paper!).name).toBe('Pure Mathematics with Mechanics');
    expect(getPaperSubject(getSamplePapers('GCE_AL')[0]).name).toBe(getSamplePapers('GCE_AL')[0].subject);
  });
});

describe('where papers are looked up', () => {
  it('lists only AI papers as papers, newest first, and only for their own path', async () => {
    const w = world();
    await writePaper(maths, subject, 1, 'en', () => true, w.deps);
    await writePaper(maths, subject, 2, 'en', () => true, { ...w.deps, now: () => 1_800_000_005_000 });
    const mine = getPastPapers('GCE_AL');
    expect(mine.map((p) => p.label)).toEqual(['Practice Paper 2', 'Practice Paper 1']);
    expect(getPastPapers('GCE_OL')).toEqual([]);
    expect(getPastPapers('HND')).toEqual([]);
    expect(papersFor('GCE_AL', 'al-math')).toHaveLength(2);
    expect(getPaperSubjects('GCE_AL').map((s) => s.id)).toEqual(['al-math']);
  });

  it('never lists the old hand-written samples as papers, but can still open one by id for an old mistake', () => {
    const sample = getSamplePapers('GCE_AL')[0];
    expect(getPastPapers('GCE_AL')).toEqual([]);
    expect(getPaper('GCE_AL', sample.id)?.label).toBe(sample.label);
    expect(getPaper('GCE_OL', sample.id)).toBeUndefined();
  });

  it('finds a written paper by id, on its own path only', async () => {
    const w = world();
    const paper = (await writePaper(maths, subject, 1, 'en', () => true, w.deps)).paper!;
    expect(getPaper('GCE_AL', paper.id)?.ai).toBe(true);
    expect(getPaper('GCE_OL', paper.id)).toBeUndefined();
  });

  it('is wiped when the phone forgets the student', async () => {
    const w = world();
    await writePaper(maths, subject, 1, 'en', () => true, w.deps);
    wipeLocalAccountData();
    expect(getPastPapers('GCE_AL')).toEqual([]);
  });
});

describe('the library', () => {
  const ctxFor = (papers = getPastPapers('GCE_AL')): LibraryContext => ({ academicPath: 'GCE_AL', papers, subjectIds: ['al-math', 'al-physics'], saved: [], downloads: {}, sessions: {} });

  it('shows every subject the student has, with its paper count, even before any paper is written', async () => {
    expect(librarySubjects(ctxFor()).map((s) => [s.id, s.papers])).toEqual([['al-math', 0], ['al-physics', 0]]);
    const w = world();
    await writePaper(maths, subject, 1, 'en', () => true, w.deps);
    expect(librarySubjects(ctxFor()).map((s) => [s.id, s.papers])).toEqual([['al-math', 1], ['al-physics', 0]]);
  });

  it('for HND and BTS lists the programmes that have papers, named as the papers name them, and nothing before the first paper', async () => {
    const hnd: AcademicProfile = { path: 'HND', subjects: ['hnd-cs', 'hnd-db', 'hnd-network'], specialization: 'hnd-information-systems-management' };
    const hndCtx = (): LibraryContext => ({ academicPath: 'HND', papers: getPastPapers('HND'), subjectIds: hnd.subjects, saved: [], downloads: {}, sessions: {} });
    expect(librarySubjects(hndCtx())).toEqual([]);
    const w = world();
    await writePaper(hnd, { subjectId: 'hnd-cs', name: 'Information Systems Management', group: 'hnd-information-systems-management' }, 1, 'en', () => true, w.deps);
    expect(librarySubjects(hndCtx()).map((s) => [s.id, s.name, s.papers])).toEqual([['hnd-cs', 'Information Systems Management', 1]]);
  });

  it('falls back to every subject of the path when the student picked none', () => {
    expect(librarySubjects({ ...ctxFor(), subjectIds: [] }).length).toBeGreaterThan(2);
  });

  it('lists free papers first, then newest, and filters by chip and by search on the label', async () => {
    const w = world();
    await writePaper(maths, subject, 1, 'en', () => true, w.deps);
    await writePaper(maths, subject, 2, 'en', () => true, { ...w.deps, now: () => 1_800_000_005_000 });
    const ctx = ctxFor();
    expect(papersForChip('all', ctx).map((p) => p.label)).toEqual(['Practice Paper 1', 'Practice Paper 2']);
    expect(papersForChip('saved', ctx)).toEqual([]);
    expect(papersForChip('for-you', ctx)).toHaveLength(2);
    expect(papersForChip('for-you', { ...ctx, subjectIds: ['al-physics'] })).toHaveLength(0);
    const [first] = ctx.papers;
    expect(matchesSearch(first, 'paper 2')).toBe(true);
    expect(matchesSearch(first, 'mathematics')).toBe(true);
    expect(matchesSearch(first, 'physics')).toBe(false);
    expect(matchesSearch(first, '2019')).toBe(false);
  });
});

describe('the PDF of an AI paper', () => {
  it('is titled with the paper’s own label and name, numbers every question, escapes markup, and gives a marking scheme with the right letters', async () => {
    const w = world(async () => batch(9).map((x, i) => (i === 0 ? { ...x, prompt: 'Is 3 < 5 & 5 > 3?' } : x)));
    const { paper } = await writePaper(maths, subject, 2, 'en', () => true, w.deps);
    const html = paperHtml(paper!);
    expect(html).toContain('Pure Mathematics with Mechanics');
    expect(html).toContain('Practice Paper 2');
    expect(html).toContain('AI-written · exam style');
    expect(html).not.toMatch(/\b20(19|2\d)\b.*Paper 2/);
    expect(html).toContain('3 &lt; 5 &amp; 5 &gt; 3');
    expect(html).not.toContain('3 < 5 & 5');
    const marks = [...html.matchAll(/<p><b>(\d+)\. ([A-D])<\/b>/g)];
    expect(marks).toHaveLength(paper!.questions.length);
    marks.forEach((m, i) => expect(m[2]).toBe('ABCD'[paper!.questions[i].correct]));
  });
});
