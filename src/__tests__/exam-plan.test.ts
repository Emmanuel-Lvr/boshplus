/** @jest-environment node */
import { describe, expect, it } from '@jest/globals';

import { CATCHUP_MINUTES, MAX_WEEKS, buildExamPlan, daysBetween, itemsWithProgress, nextItem, type PlanInput, type PlanSubject } from '@/lib/exam-plan';

// Wednesday 15 July 2026; the week started Monday the 13th.
const TODAY = '2026-07-15';
const lessons = (prefix: string, n: number) => Array.from({ length: n }, (_, i) => ({ id: `${prefix}${i + 1}`, title: `${prefix} lesson ${i + 1}`, minutes: 20 }));
const SUBJECTS: PlanSubject[] = [
  { id: 'maths', name: 'Maths', progress: 20, weak: true, lessons: lessons('m', 8) },
  { id: 'physics', name: 'Physics', progress: 60, weak: false, lessons: lessons('p', 8) },
  { id: 'chem', name: 'Chemistry', progress: 0, weak: false, lessons: lessons('c', 8) },
  { id: 'bio', name: 'Biology', progress: 80, weak: false, lessons: lessons('b', 8) },
];
const input = (over: Partial<PlanInput> = {}): PlanInput => ({ today: TODAY, examDate: '2026-10-17', weeklyGoal: 150, minutesByDay: {}, subjects: SUBJECTS, dueCards: 0, mistakeCount: 0, hasPapers: true, ...over });
const plan = (over: Partial<PlanInput> = {}) => buildExamPlan(input(over))!;
const allDays = (p: ReturnType<typeof plan>) => p.weeks.flatMap((w) => w.days);

describe('when there is a plan', () => {
  it('needs an exam date that has not passed', () => {
    expect(buildExamPlan(input({ examDate: undefined }))).toBeNull();
    expect(buildExamPlan(input({ examDate: '2026-07-14' }))).toBeNull();
    expect(buildExamPlan(input({ examDate: TODAY }))).not.toBeNull();
  });
  it('counts days to the exam and picks the phase', () => {
    expect(daysBetween('2026-07-15', '2026-10-17')).toBe(94);
    expect(plan({ examDate: '2027-07-15' }).phase).toBe('foundation');
    expect(plan().phase).toBe('revision');
    expect(plan({ examDate: '2026-08-20' }).phase).toBe('sprint');
  });
  it('runs week by week from this Monday to the exam, at most twelve weeks', () => {
    const p = plan();
    expect(p.weeks[0].start).toBe('2026-07-13');
    expect(p.weeks[1].start).toBe('2026-07-20');
    // 94 days is more than twelve weeks: the plan shows the first twelve.
    expect(p.weeks).toHaveLength(MAX_WEEKS);
    expect(plan({ examDate: '2026-09-26' }).weeks).toHaveLength(11);
    expect(plan({ examDate: '2027-07-15' }).weeks).toHaveLength(MAX_WEEKS);
  });
  it('ends the last week on the exam day, which has no study in it', () => {
    const last = plan({ examDate: '2026-09-26' }).weeks.at(-1)!.days.at(-1)!;
    expect(last).toMatchObject({ date: '2026-09-26', state: 'exam', target: 0 });
    expect(last.items).toEqual([{ kind: 'exam', subjectId: null, subject: null, minutes: 0 }]);
  });
  it('is only the exam day when the exam is today', () => {
    const p = plan({ examDate: TODAY });
    expect(p.today?.state).toBe('exam');
    expect(nextItem(p.today)).toBeNull();
  });
});

describe('how long a day is', () => {
  const target = (over: Partial<PlanInput>) => plan(over).weeks[0].days.find((d) => d.date === '2026-07-16')!.target;
  it('follows the weekly goal, a little more as the exam gets closer', () => {
    expect(target({ examDate: '2027-07-15' })).toBe(25);
    expect(target({})).toBe(30);
    expect(target({ examDate: '2026-08-20' })).toBe(35);
    expect(target({ weeklyGoal: 300 })).toBeGreaterThan(target({ weeklyGoal: 150 }));
  });
  it('is lighter on Sundays', () => {
    const sunday = plan().weeks[0].days.find((d) => d.date === '2026-07-19')!;
    expect(sunday.target).toBeLessThan(30);
    expect(sunday.target).toBeGreaterThanOrEqual(15);
  });
  it('adds up its items', () => {
    for (const day of allDays(plan())) expect(day.target).toBe(day.items.reduce((n, i) => n + i.minutes, 0));
  });
});

describe('what each day holds', () => {
  const week = () => plan().weeks[1].days;
  it('is a lesson (or practice) plus a review on a study day', () => {
    for (const day of week().slice(0, 5)) {
      expect(['lesson', 'practice']).toContain(day.items[0].kind);
      expect(day.items[1]).toMatchObject({ kind: 'review', minutes: 10 });
    }
  });
  it('is mistakes and review on Sunday, or review alone when there are no mistakes', () => {
    expect(plan({ mistakeCount: 4 }).weeks[1].days[6].items.map((i) => i.kind)).toEqual(['mistakes', 'review']);
    expect(plan({ mistakeCount: 0 }).weeks[1].days[6].items.map((i) => i.kind)).toEqual(['review']);
  });
  it('gives weak and barely started subjects more of the week than strong ones', () => {
    const counts = new Map<string, number>();
    for (const day of plan().weeks[1].days.slice(0, 6)) counts.set(day.items[0].subjectId!, (counts.get(day.items[0].subjectId!) ?? 0) + 1);
    expect(counts.get('maths')!).toBeGreaterThan(counts.get('bio')!);
    expect(counts.get('chem')!).toBeGreaterThanOrEqual(counts.get('bio')!);
    expect([...counts.values()].reduce((a, b) => a + b, 0)).toBe(6);
  });
  it('does not put the same subject on two days in a row when it can avoid it', () => {
    const days = plan().weeks[1].days.slice(0, 6);
    for (let i = 1; i < days.length; i += 1) expect(days[i].items[0].subjectId).not.toBe(days[i - 1].items[0].subjectId);
  });
  it('starts each week at a different subject', () => {
    const p = plan();
    expect(p.weeks[0].days[0].items[0].subjectId).not.toBe(p.weeks[1].days[0].items[0].subjectId);
  });
  it('hands out each lesson once, in order, from today on', () => {
    const used = allDays(plan({ examDate: '2027-01-15' })).filter((d) => d.date >= TODAY).flatMap((d) => d.items).filter((i) => i.kind === 'lesson');
    const ids = used.map((i) => i.lessonId);
    expect(new Set(ids).size).toBe(ids.length);
    for (const s of SUBJECTS) {
      const mine = used.filter((i) => i.subjectId === s.id).map((i) => i.lessonId);
      expect(mine).toEqual(s.lessons.slice(0, mine.length).map((l) => l.id));
    }
  });
  it('falls back to practice when a subject has no lessons left', () => {
    const p = plan({ subjects: SUBJECTS.map((s) => ({ ...s, lessons: [] })) });
    expect(allDays(p).filter((d) => d.state === 'upcoming').every((d) => d.items[0].kind !== 'lesson')).toBe(true);
    expect(p.today?.items[0].kind).toBe('practice');
  });
  it('still gives practice days when there are no subjects', () => {
    const p = plan({ subjects: [] });
    expect(p.weeks[0].days[3].items[0]).toMatchObject({ kind: 'practice', subjectId: null });
  });
});

describe('closer to the exam', () => {
  const sprint = () => plan({ examDate: '2026-08-20' });
  it('keeps lessons for weak subjects and drills the rest', () => {
    const items = allDays(sprint()).filter((d) => d.date >= TODAY).flatMap((d) => d.items);
    for (const i of items.filter((x) => x.kind === 'lesson')) expect(i.subjectId).toBe('maths');
    expect(items.some((i) => i.kind === 'practice')).toBe(true);
  });
  it('makes Saturday a full past paper in the weakest subject', () => {
    const saturday = sprint().weeks[1].days[5];
    expect(saturday.items).toHaveLength(1);
    expect(saturday.items[0]).toMatchObject({ kind: 'paper', subjectId: 'maths' });
    expect(saturday.items[0].minutes).toBeGreaterThanOrEqual(45);
  });
  it('keeps Saturday a normal study day when there are no papers', () => {
    expect(plan({ examDate: '2026-08-20', hasPapers: false }).weeks[1].days[5].items[0].kind).not.toBe('paper');
  });
  it('is a single last look the day before the exam', () => {
    const eve = plan({ examDate: '2026-09-26' }).weeks.at(-1)!.days.find((d) => d.date === '2026-09-25')!;
    expect(eve.items).toEqual([{ kind: 'review', subjectId: null, subject: null, minutes: 15 }]);
  });
});

describe('adapting to the week so far', () => {
  // Thursday: Monday and Tuesday are behind, Wednesday was studied.
  const THURSDAY = '2026-07-16';
  const base = { today: THURSDAY, minutesByDay: { '2026-07-14': 30, '2026-07-15': 25 } };
  it('marks the days gone as done or missed', () => {
    const days = plan(base).weeks[0].days;
    expect(days.map((d) => d.state).slice(0, 4)).toEqual(['missed', 'done', 'done', 'today']);
    expect(days[4].state).toBe('upcoming');
  });
  it('makes up the missed day with a short catch-up on its subject today', () => {
    const p = plan(base);
    const missedSubject = p.weeks[0].days[0].items[0].subjectId;
    const catchup = p.today!.items.find((i) => i.kind === 'catchup');
    expect(missedSubject).toBeTruthy();
    if (p.today!.items[0].subjectId !== missedSubject) expect(catchup).toMatchObject({ subjectId: missedSubject, minutes: CATCHUP_MINUTES });
  });
  it('adds no catch-up when nothing was missed', () => {
    const p = plan({ today: THURSDAY, minutesByDay: { '2026-07-13': 20, '2026-07-14': 20, '2026-07-15': 20 } });
    expect(p.today!.items.some((i) => i.kind === 'catchup')).toBe(false);
  });
  it('puts review first, and longer, when cards are due', () => {
    const p = plan({ today: THURSDAY, dueCards: 30 });
    expect(p.today!.items[0]).toMatchObject({ kind: 'review', minutes: 20 });
    expect(plan({ today: THURSDAY, dueCards: 0 }).today!.items[0].kind).not.toBe('review');
  });
  it('does not let past days use up lessons', () => {
    const early = plan({ today: TODAY, minutesByDay: {} });
    const late = plan({ today: '2026-07-18', minutesByDay: {} });
    const first = (p: typeof early) => p.today!.items[0];
    expect(first(early)).toMatchObject({ kind: 'lesson' });
    expect(first(late)).toMatchObject({ kind: 'lesson' });
    expect(first(early).lessonId?.endsWith('1')).toBe(true);
    expect(first(late).lessonId?.endsWith('1')).toBe(true);
  });
});

describe('following the day', () => {
  const day = () => plan({ today: '2026-07-16', minutesByDay: { '2026-07-16': 0 } }).today!;
  it('has not started: the first item is next', () => {
    expect(nextItem(day())).toEqual(day().items[0]);
    expect(itemsWithProgress(day()).every((i) => !i.done)).toBe(true);
  });
  it('fills the list from the top as minutes are studied', () => {
    const d = { ...day(), studied: day().items[0].minutes };
    expect(itemsWithProgress(d).map((i) => i.done)).toEqual([true, false, ...d.items.slice(2).map(() => false)]);
    expect(nextItem(d)).toEqual(d.items[1]);
  });
  it('is finished when every item is covered', () => {
    const d = { ...day(), studied: day().target + 10 };
    expect(itemsWithProgress(d).every((i) => i.done)).toBe(true);
    expect(nextItem(d)).toBeNull();
  });
  it('has nothing next without a day', () => {
    expect(nextItem(null)).toBeNull();
  });
});

describe('days before the student started', () => {
  it('are neither missed nor made up later, while unstudied days after the start still count as missed', () => {
    const plan = buildExamPlan(input({ startedOn: TODAY }))!;
    const past = plan.weeks[0].days.filter((d) => d.date < TODAY);
    expect(past.length).toBeGreaterThan(0);
    expect(past.every((d) => d.state === 'before')).toBe(true);
    const today = plan.weeks[0].days.find((d) => d.date === TODAY)!;
    expect(today.items.some((i) => i.kind === 'catchup')).toBe(false);

    const older = buildExamPlan(input({ startedOn: '2026-01-01' }))!;
    expect(older.weeks[0].days.filter((d) => d.date < TODAY).every((d) => d.state === 'missed' || d.state === 'done')).toBe(true);
  });
});
