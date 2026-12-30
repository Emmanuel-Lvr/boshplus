import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import { bandOf, boxesOf, myBand, pilesOf, weeklyFor, weekNow, weeksOf } from '@/mock/after-plan';
import type { MockApi } from '@/mock/api';
import { faceOf } from '@/mock/face';
import { readyDays } from '@/mock/ready-plan';
import { claimXp, mockBank, NOT_OURS, rewardMock } from '@/mock/reward';
import { clash, paceOf, type SitView } from '@/mock/rules';
import { useMock } from '@/mock/store';
import type { MockDay, MockPaper, MockResult } from '@/mock/types';
import { mistakeKey, useMistakesStore } from '@/store/mistakes';
import { useUserStore } from '@/store/user';

const at = (hhmm: string, day = '2027-04-10') => new Date(`${day}T${hhmm}:00+01:00`).toISOString();
const paper = (id: string, start: string, o: Partial<MockPaper> = {}): MockPaper => ({ id, subjectId: id === 'p1' ? 'al-math' : 'al-physics', subject: id === 'p1' ? 'Mathematics' : 'Physics', subjectFr: null, startsAt: at(start), minutes: 90, doors: 15, answersUntil: at('18:00'), questions: 50, sat: null, ...o });
const day = (o: Partial<MockDay> = {}): MockDay => ({ id: 'e1', path: 'GCE_AL', day: '2027-04-10', resultsAt: at('10:00', '2027-04-12'), rankMin: 20, serverNow: at('08:00'), booked: 412, papers: [paper('p1', '09:00'), paper('p2', '14:00')], seat: { seat: 214, papers: ['p1', 'p2'], showName: false, roomTaken: 3, takenSeats: [1, 2, 13] }, sits: [], ...o }) as MockDay;
const sit = (o: Partial<SitView> = {}): SitView => ({ status: 'finished', receivedAt: Date.parse(at('10:31')), finishedAt: Date.parse(at('10:30')), late: false, ranked: true, ...o }) as SitView;
const result = (o: Partial<MockResult> = {}): MockResult => ({
  paper: 'p1', event: 'e1', subjectId: 'al-math', subject: 'Mathematics', subjectFr: null, day: '2027-04-10', path: 'GCE_AL', score: 3, max: 5, late: false, inTime: true, enough: true, rankMin: 20, students: 412, rank: 37, betterThan: 91,
  topics: [{ topic: 'Algebra', right: 2, total: 2 }, { topic: 'Vectors', right: 1, total: 3 }],
  wrong: [
    { idx: 1, prompt: 'Q2', options: ['a', 'b', 'c', 'd'], choice: 0, correct: 1, topic: 'Vectors', explanation: 'x' },
    { idx: 4, prompt: 'Q5', options: ['a', 'b', 'c', 'd'], choice: null, correct: 2, topic: 'Vectors', explanation: 'y' },
  ],
  everyone: null, ...o,
});

describe('the card on Practice', () => {
  const face = (time: string, d = day(), sits: Record<string, SitView> = {}, seen: string[] = [], on = '2027-04-10') => faceOf(d, Date.parse(at(time, on)), sits, seen);
  it('follows the day from booking to results', () => {
    expect(face('08:00', day({ seat: null }), {}, [], '2027-04-01')).toMatchObject({ kind: 'open', step: 0 });
    expect(face('08:00', day(), {}, [], '2027-04-01')).toMatchObject({ kind: 'booked', step: 1 });
    expect(face('20:00', day(), {}, [], '2027-04-09')).toMatchObject({ kind: 'tomorrow' });
    expect(face('07:00')).toMatchObject({ kind: 'today' });
    expect(face('09:05')).toMatchObject({ kind: 'now', paper: { id: 'p1' } });
    expect(face('09:30', day(), { p1: sit({ status: 'open', receivedAt: null, finishedAt: null }) })).toMatchObject({ kind: 'sitting', paper: { id: 'p1' } });
    expect(face('11:00', day(), { p1: sit() })).toMatchObject({ kind: 'today', paper: { id: 'p2' } });
    expect(face('19:00', day(), { p1: sit(), p2: sit() })).toMatchObject({ kind: 'in' });
  });
  it('asks for one envelope after the other, then shows the results again', () => {
    const both = { p1: sit(), p2: sit() };
    const on = '2027-04-12';
    expect(face('11:00', day(), both, [], on)).toMatchObject({ kind: 'results', paper: { id: 'p1' } });
    expect(face('11:00', day(), both, ['p1'], on)).toMatchObject({ kind: 'results', paper: { id: 'p2' } });
    expect(face('11:00', day(), both, ['p1', 'p2'], on)).toMatchObject({ kind: 'seen' });
    expect(face('11:00', day(), {}, [], on)).toMatchObject({ kind: 'over' });
  });
  it('knows two papers that cannot both be sat', () => {
    expect(clash(paper('p1', '09:00'), paper('p2', '10:00'))).toBe(true);
    expect(clash(paper('p1', '09:00'), paper('p2', '10:30'))).toBe(false);
  });
});

describe('the pace', () => {
  it('says nothing at the start, then counts questions ahead or behind', () => {
    expect(paceOf(0, 50, 5, 100)).toBeNull();
    expect(paceOf(20, 50, 50, 100)).toEqual({ at: 25, ahead: -5 });
    expect(paceOf(26, 50, 50, 100)).toEqual({ at: 25, ahead: 1 });
  });
});

describe('get ready', () => {
  const plan = (from: string, today: string, studied: string[] = [], hasMistakes = true) => readyDays({ exam: '2027-04-10', from, today, studied: (d) => studied.includes(d), hasMistakes });
  it('ends with a rest from new work, the phone check and the exam', () => {
    const { days, total } = plan('2027-03-30', '2027-03-30');
    expect(total).toBe(12);
    expect(days.map((d) => d.task).slice(-2)).toEqual(['check', 'exam']);
    expect(days[0]).toMatchObject({ n: 1, state: 'today' });
  });
  it('counts a day only when the student studied, and never blames them for a rest day', () => {
    const { days } = plan('2027-03-30', '2027-04-07', ['2027-03-30']);
    expect(days[0].state).toBe('done');
    expect(days[1].state).toBe('missed');
    expect(days.find((d) => d.task === 'rest')?.state).toBe('done');
  });
  it('keeps to twelve circles when the exam is far away, the last one always the exam', () => {
    const { days, total } = plan('2027-01-01', '2027-02-15');
    expect(total).toBe(100);
    expect(days).toHaveLength(12);
    expect(days.some((d) => d.state === 'today')).toBe(true);
    expect(days[11]).toMatchObject({ task: 'exam', date: '2027-04-10' });
  });
  it('gives practice instead of mistakes to a student who has none', () => {
    expect(plan('2027-03-30', '2027-03-30', [], false).days.some((d) => d.task === 'fix')).toBe(false);
  });
});

describe('the envelope', () => {
  const api = (first: boolean | Error) => ({ claim: jest.fn(async () => { if (first instanceof Error) throw first; return first; }) }) as unknown as MockApi;
  beforeEach(() => {
    useMock.getState().reset();
    useMock.getState().setResult(result());
    useMistakesStore.setState({ items: {}, lastReview: null, fixedToday: null });
    useUserStore.setState({ totalXp: 0 });
  });
  const settle = () => new Promise((r) => setTimeout(r, 0));

  it('puts the wrong answers in the mistakes pile and gives the XP once', async () => {
    const server = api(true);
    rewardMock(result(), 'Mock: Mathematics', server);
    rewardMock(result(), 'Mock: Mathematics', server);
    await settle();
    await claimXp(server);
    expect(server.claim).toHaveBeenCalledTimes(1);
    expect(useUserStore.getState().totalXp).toBe(30);
    const { items } = useMistakesStore.getState();
    expect(Object.keys(items).sort()).toEqual([mistakeKey(mockBank(result()), 'q2'), mistakeKey(mockBank(result()), 'q5')].sort());
  });
  it('gives nothing when the envelope was opened before on another phone', async () => {
    rewardMock(result(), 'x', api(false));
    await settle();
    expect(useUserStore.getState().totalXp).toBe(0);
    expect(useMock.getState().claims.p1).toBe(NOT_OURS);
    const later = api(true);
    await claimXp(later);
    expect(later.claim).not.toHaveBeenCalled();
  });
  it('asks again later when there was no signal', async () => {
    rewardMock(result(), 'x', api(new Error('offline')));
    await settle();
    expect(useUserStore.getState().totalXp).toBe(0);
    await claimXp(api(true));
    expect(useUserStore.getState().totalXp).toBe(30);
  });
  it('learns nothing from an empty paper', () => {
    const empty = result({ score: 0, wrong: result().wrong.map((w) => ({ ...w, choice: null })) });
    const server = api(true);
    rewardMock(empty, 'x', server);
    expect(Object.keys(useMistakesStore.getState().items)).toHaveLength(0);
    expect(server.claim).not.toHaveBeenCalled();
  });
});

describe('the plan after the mock', () => {
  const topics = [{ topic: 'A', right: 14, total: 16 }, { topic: 'B', right: 7, total: 10 }, { topic: 'C', right: 5, total: 5 }, { topic: 'D', right: 8, total: 10 }, { topic: 'E', right: 1, total: 2 }, { topic: 'F', right: 3, total: 4 }];
  it('puts the worst topic first and leaves out what was all right', () => {
    const piles = pilesOf({ topics });
    expect(piles).toEqual([{ topic: 'B', wrong: 3 }, { topic: 'D', wrong: 2 }, { topic: 'A', wrong: 2 }, { topic: 'E', wrong: 1 }, { topic: 'F', wrong: 1 }]);
    expect(boxesOf(piles)).toEqual([{ topic: 'B', wrong: 3 }, { topic: 'D', wrong: 2 }, { topic: 'A', wrong: 2 }, { topic: null, wrong: 2 }]);
    expect(weeksOf(piles).map((w) => w.kind)).toEqual(['topic', 'topic', 'fix', 'paper']);
    expect(weeksOf(piles.slice(0, 1)).map((w) => w.kind)).toEqual(['topic', 'fix', 'topic', 'paper']);
    expect(weeksOf([])).toEqual([]);
  });
  it('moves on week by week and stays on the last', () => {
    expect(['2027-04-12', '2027-04-18', '2027-04-19', '2027-05-03', '2027-07-01'].map((d) => weekNow('2027-04-12', d))).toEqual([0, 0, 1, 3, 3]);
  });
  it('never asks for less than the minutes chosen', () => {
    expect([10, 15, 25].map(weeklyFor)).toEqual([90, 120, 180]);
  });
});

describe('how everyone did', () => {
  it('names the same five groups of marks the server counts', () => {
    for (const max of [5, 6, 40, 47, 50]) {
      const bands = [0, 1, 2, 3, 4].map((b) => bandOf(b, max));
      for (let score = 0; score <= max; score++) {
        const [a, b] = bands[Math.min(4, Math.floor((score * 5) / max))];
        expect(score >= a && score <= b).toBe(true);
        expect(myBand(score, max)).toBe(bands.findIndex(([x, y]) => score >= x && score <= y));
      }
    }
    expect([0, 1, 2, 3, 4].map((b) => bandOf(b, 50))).toEqual([[0, 9], [10, 19], [20, 29], [30, 39], [40, 50]]);
  });
});
