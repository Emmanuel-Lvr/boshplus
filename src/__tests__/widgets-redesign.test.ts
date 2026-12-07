import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import fs from 'fs';
import path from 'path';

import type { BankQuestion } from '@/questions/bank';
import type { Card } from '@/srs/cards';
import type { CardState } from '@/srs/schedule';
import { useAcademicStore } from '@/store/academic';
import { useSessionStore } from '@/store/session';
import { useUserStore, type DayLog } from '@/store/user';
import { dailyTimeline, examPropsAt, pickQuestion, plain, questionLink, questionPropsAt, revisionPropsAt, whenDue, type QuestionCandidate } from '@/widgets/extras';
import { widgetPropsAt, type WidgetInput } from '@/widgets/snapshot';
import { readExamInput, readQuestionInput, syncWidget, type ExtraWidgetDeps, type WidgetDeps } from '@/widgets/sync';

const at = (y: number, m: number, d: number, h = 10) => new Date(y, m - 1, d, h, 0);
// 9 October 2026 is a Friday.
const FRI = '2026-10-09';
const LESSON = { title: 'Quadratic Equations', href: { pathname: '/lesson' as const, params: { id: 'lesson-7' } }, progress: 68, minutes: 4, unit: 'Unit 2 • Lesson 3', xp: 40, number: 3 };
const input = (over: Partial<WidgetInput> = {}): WidgetInput => ({
  signedIn: true,
  name: 'Amina Bello',
  path: 'GCE_AL',
  track: 'GCE A/L',
  totalXp: 0,
  streak: 0,
  longestStreak: 0,
  lastActive: null,
  daily: {},
  goal: 10,
  hasLessons: true,
  resume: LESSON,
  ...over,
});
const day = (questions: number, lessons: number): DayLog => ({ xp: questions * 10, questions, lessons, paths: { GCE_AL: { questions, lessons } } });
const emojiFree = (value: unknown) => expect(JSON.stringify(value)).not.toMatch(/\p{Extended_Pictographic}/u);

describe('the redesigned streak card: the pill, the small caption and the large card', () => {
  const card = (over: Partial<WidgetInput>, hour = 10) => widgetPropsAt(input(over), at(2026, 10, 9, hour));

  it('says where the streak stands in the pill, in every state', () => {
    expect(card({ streak: 12, lastActive: '2026-10-08' }, 9)).toMatchObject({ pill: 'NOT YET TODAY', pillTone: 'glass', caption: 'DAY STREAK' });
    expect(card({ streak: 12, lastActive: FRI, daily: { [FRI]: day(3, 1) } })).toMatchObject({ pill: 'SAFE TODAY', pillTone: 'green', caption: 'SAFE TODAY', badgeIcon: 'checkmark' });
    expect(card({ streak: 12, lastActive: FRI, daily: { [FRI]: day(10, 1) } })).toMatchObject({ pill: 'GOAL DONE', pillTone: 'green' });
    expect(card({ streak: 10, lastActive: FRI, daily: { [FRI]: day(3, 1) } })).toMatchObject({ pill: 'MILESTONE', pillTone: 'yellow', caption: 'NEW MILESTONE' });
    expect(card({ streak: 0, longestStreak: 21, lastActive: '2026-09-01' })).toMatchObject({ pill: 'BEST 21 DAYS', caption: 'BEST 21 DAYS' });
  });

  it('counts the real hours to midnight in the evening', () => {
    expect(card({ streak: 12, lastActive: '2026-10-08' }, 18)).toMatchObject({ scene: 'miss', pill: '6 HOURS LEFT', pillTone: 'orange', largeCta: 'Save my streak', largeCtaTone: 'orange' });
    expect(card({ streak: 12, lastActive: '2026-10-08' }, 23)).toMatchObject({ pill: 'UNDER 1 HOUR' });
  });

  it('never tells a new student "Day 1"; the pill and caption invite them instead of showing a zero', () => {
    const p = card({ streak: 0, longestStreak: 0 });
    expect(p).toMatchObject({ scene: 'new', pill: 'FIRST STREAK', caption: 'YOUR FIRST STREAK' });
    expect(JSON.stringify([p.pill, p.caption])).not.toMatch(/DAY 1|\b0\b/i);
  });

  it('lists today’s three missions in words on the large card', () => {
    const p = card({ streak: 12, lastActive: '2026-10-08', daily: { [FRI]: day(3, 0) } }, 9);
    expect(p.missionRows).toEqual([
      { id: 'lesson', icon: 'book.fill', label: 'Lesson: Quadratic Equations', state: 'START', done: false },
      { id: 'questions', icon: 'bolt.fill', label: 'Answer 10 questions', state: '3/10', done: false },
      { id: 'streak', icon: 'flame.fill', label: 'Keep your streak', state: 'TO DO', done: false },
    ]);
    // Once the lesson is done, `resume` already names the NEXT lesson, so the row does not.
    const later = card({ streak: 12, lastActive: FRI, daily: { [FRI]: day(10, 1) } });
    expect(later.missionRows.map((m) => [m.label, m.state])).toEqual([['Today’s lesson', 'DONE'], ['Answer 10 questions', 'DONE'], ['Keep your streak', 'DONE']]);
  });

  it('names the large button after what the card opens', () => {
    const lesson = card({ streak: 12, lastActive: '2026-10-08' }, 9);
    expect(lesson).toMatchObject({ largeCta: 'Start lesson', url: 'boshplus://lesson?id=lesson-7' });
    const questions = card({ streak: 12, lastActive: FRI, daily: { [FRI]: day(2, 1) } });
    expect(questions).toMatchObject({ largeCta: 'Answer questions', url: 'boshplus://quiz' });
    const done = card({ streak: 12, lastActive: FRI, daily: { [FRI]: day(10, 1) } });
    expect(done).toMatchObject({ largeCta: 'Bonus practice', largeCtaTone: 'yellow', url: 'boshplus://practice' });
  });

  it('shows nothing about a student when signed out, and no emoji anywhere', () => {
    const out = widgetPropsAt(input({ signedIn: false, streak: 12 }), at(2026, 10, 9));
    expect(out).toMatchObject({ pill: 'HI THERE', missionRows: [], streak: 0 });
    for (const h of [9, 18, 23]) emojiFree(card({ streak: 12, lastActive: '2026-10-08' }, h));
    emojiFree(card({ streak: 0, longestStreak: 4 }));
  });
});

const cardFor = (id: string, lessonTitle = 'Cell structure', front = 'What does **ATP** store?'): Card => ({ id, lessonId: `l-${id}`, lessonTitle, kind: 'definition', front, back: 'Energy' });
const state = (due: string, born = '2026-09-01'): CardState => ({ due, interval: 3, ease: 2.5, reps: 2, lapses: 0, born, last: '2026-10-01' });

describe('the Revision widget', () => {
  it('counts today’s session the way Revise does, and shows the next card without markup', () => {
    const cards = [cardFor('a'), cardFor('b'), cardFor('c')];
    const p = revisionPropsAt({ signedIn: true, cards, states: { a: state('2026-10-08'), b: state('2026-10-20') } }, at(2026, 10, 9));
    // a is overdue; c has never been seen (a new card for today); b is not due yet.
    expect(p).toMatchObject({ state: 'due', count: 2, countWords: 'cards today', cardLabel: 'CELL STRUCTURE', cardFront: 'What does ATP store?', url: 'boshplus://revise' });
  });

  it('says when the next cards come once everything is done', () => {
    const p = revisionPropsAt({ signedIn: true, cards: [cardFor('a')], states: { a: state('2026-10-12', FRI) } }, at(2026, 10, 9));
    expect(p).toMatchObject({ state: 'clear', count: 0, message: 'All caught up! Next cards on Mon.' });
    expect(whenDue('2026-10-10', FRI)).toBe('tomorrow');
    expect(whenDue('2026-10-30', FRI)).toBe('in 21 days');
  });

  it('asks for a finished lesson when there are no cards, and shows nothing when signed out', () => {
    expect(revisionPropsAt({ signedIn: true, cards: [], states: {} }, at(2026, 10, 9))).toMatchObject({ state: 'empty', url: 'boshplus://learn' });
    expect(revisionPropsAt({ signedIn: false, cards: [cardFor('a')], states: {} }, at(2026, 10, 9))).toMatchObject({ state: 'signedOut', count: 0, url: 'boshplus://' });
  });
});

describe('the Exam countdown widget', () => {
  const courses = [
    { name: 'Mathematics', color: '#8FA0FF', done: 6, total: 12 },
    { name: 'Physics', color: '#B39BFF', done: 0, total: 6 },
  ];

  it('counts whole days to the exam date and the course done', () => {
    const p = examPropsAt({ signedIn: true, exam: 'GCE O/L', examDate: '2027-06-01', courses }, at(2026, 10, 9, 22));
    expect(p).toMatchObject({ state: 'countdown', exam: 'GCE O/L', dateLabel: 'JUNE 2027', days: 235, daysWords: 'DAYS TO GO', coursePct: 33 });
    expect(p.subjects).toEqual([
      { name: 'Mathematics', pct: 50, color: '#8FA0FF' },
      { name: 'Physics', pct: 0, color: '#B39BFF' },
    ]);
    expect(examPropsAt({ signedIn: true, exam: 'GCE O/L', examDate: '2026-10-10', courses }, at(2026, 10, 9)).daysWords).toBe('DAY TO GO');
    expect(examPropsAt({ signedIn: true, exam: 'GCE O/L', examDate: FRI, courses }, at(2026, 10, 9)).state).toBe('today');
  });

  it('asks for an exam date when there is none, or it has passed', () => {
    expect(examPropsAt({ signedIn: true, exam: 'GCE O/L', courses }, at(2026, 10, 9))).toMatchObject({ state: 'noDate', url: 'boshplus://academic-profile' });
    expect(examPropsAt({ signedIn: true, exam: 'GCE O/L', examDate: '2026-06-01', courses }, at(2026, 10, 9)).state).toBe('noDate');
    expect(examPropsAt({ signedIn: false, exam: 'GCE O/L', examDate: '2027-06-01', courses }, at(2026, 10, 9))).toMatchObject({ state: 'signedOut', subjects: [], coursePct: 0 });
  });
});

const bankQ = (id: string, options = ['Ribosome', 'Mitochondrion', 'Nucleus', 'Golgi body']): BankQuestion => ({ id, prompt: `Which organelle **${id}**?`, options, correct: 1, explanation: 'It releases energy.' });

describe('Ollie’s question widget', () => {
  const candidates: QuestionCandidate[] = ['q3', 'q1', 'q2'].map((id) => ({ question: bankQ(id), subject: 'Biology' }));

  it('asks the same question all day and a different one on other days, whatever order they come in', () => {
    const today = pickQuestion(candidates, FRI)?.question.id;
    expect(pickQuestion([...candidates].reverse(), FRI)?.question.id).toBe(today);
    const week = new Set(['2026-10-09', '2026-10-10', '2026-10-11', '2026-10-12', '2026-10-13'].map((d) => pickQuestion(candidates, d)?.question.id));
    expect(week.size).toBeGreaterThan(1);
  });

  it('gives each answer its own link to the question in the app', () => {
    const p = questionPropsAt({ signedIn: true, candidates }, at(2026, 10, 9));
    expect(p.state).toBe('ask');
    expect(p.label).toBe('BIOLOGY');
    expect(p.prompt).not.toContain('**');
    expect(p.options.map((o) => o.letter)).toEqual(['A', 'B', 'C', 'D']);
    const id = pickQuestion(candidates, FRI)!.question.id;
    expect(p.url).toBe(questionLink(id));
    expect(p.options[1].url).toBe(`boshplus://daily-question?q=${id}&pick=1`);
  });

  it('invites a first lesson when no questions are saved, and shows nothing when signed out', () => {
    expect(questionPropsAt({ signedIn: true, candidates: [] }, at(2026, 10, 9))).toMatchObject({ state: 'empty', options: [], url: 'boshplus://learn' });
    expect(questionPropsAt({ signedIn: false, candidates }, at(2026, 10, 9))).toMatchObject({ state: 'signedOut', prompt: '', options: [] });
  });

  it('has a schedule that changes only at midnight', () => {
    const entries = dailyTimeline((d) => questionPropsAt({ signedIn: true, candidates }, d), at(2026, 10, 9));
    for (const { date } of entries.slice(1)) expect([date.getHours(), date.getMinutes()]).toEqual([0, 0]);
    expect(plain('a **b**\n c')).toBe('a b c');
  });
});

describe('the new widgets read the app’s own stores', () => {
  beforeEach(() => {
    useUserStore.setState({ name: 'Amina', streak: 2, longestStreak: 2, lastActive: '2026-10-08', daily: {}, lessonsDone: [] });
    useAcademicStore.setState({ profile: { path: 'GCE_AL', subjects: ['al-math'], examDate: '2027-06-01' }, epoch: 1 });
    useSessionStore.setState({ signedIn: true });
  });

  it('takes the exam date and the student’s courses from the profile', () => {
    const exam = readExamInput();
    expect(exam).toMatchObject({ signedIn: true, examDate: '2027-06-01' });
    expect(exam.courses.length).toBeGreaterThan(0);
    expect(exam.courses.every((c) => c.done === 0 && c.total > 0)).toBe(true);
  });

  it('only asks questions from finished lessons', () => {
    expect(readQuestionInput().candidates).toEqual([]);
    useSessionStore.setState({ signedIn: false });
    expect(readExamInput().signedIn).toBe(false);
  });

  it('sends each new widget its schedule once, and again only when it changes', async () => {
    const extras = { revision: jest.fn(), exam: jest.fn(), question: jest.fn(), prepareMascot: jest.fn(async (pose: string) => `file:///group/${pose}.png`) };
    const d: WidgetDeps = { update: jest.fn(), directory: 'file:///group/', prepareScene: async () => undefined, now: () => at(2026, 10, 9), extras: extras as unknown as ExtraWidgetDeps };
    await syncWidget(d);
    expect(extras.revision).toHaveBeenCalledTimes(1);
    expect(extras.exam).toHaveBeenCalledTimes(1);
    expect(extras.question).toHaveBeenCalledTimes(1);
    const examEntries = extras.exam.mock.calls[0][0] as { props: { state: string; mascot?: string } }[];
    expect(examEntries[0].props).toMatchObject({ state: 'countdown', mascot: 'file:///group/exam.png' });
    await syncWidget(d);
    expect(extras.exam).toHaveBeenCalledTimes(1);
    useAcademicStore.setState({ profile: { path: 'GCE_AL', subjects: ['al-math'] }, epoch: 2 });
    await syncWidget(d);
    expect(extras.exam).toHaveBeenCalledTimes(2);
    expect(extras.revision).toHaveBeenCalledTimes(1);
  });
});

describe('the widget fonts', () => {
  it('ships every font file the widget names, and lists the plugin before expo-widgets', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { FONTS } = require('../../plugins/withWidgetFonts') as { FONTS: [string, string][] };
    for (const [, source] of FONTS) expect(fs.existsSync(require.resolve(source))).toBe(true);
    const plugins = JSON.parse(fs.readFileSync(path.join(__dirname, '../../app.json'), 'utf8')).expo.plugins.map((p: unknown) => (Array.isArray(p) ? p[0] : p));
    expect(plugins.indexOf('./plugins/withWidgetFonts')).toBeLessThan(plugins.indexOf('expo-widgets'));
    const widgets = ['OllieWidget', 'RevisionWidget', 'ExamWidget', 'QuestionWidget'];
    for (const name of widgets) {
      const source = fs.readFileSync(path.join(__dirname, `../widgets/${name}.tsx`), 'utf8');
      for (const family of source.match(/family: (?:'[^']+'|[A-Z]+)/g) ?? []) expect(family).toMatch(/family: (LILITA|BOLD|SEMI)/);
      expect(source).toContain("const LILITA = 'LilitaOne'");
    }
  });
});
