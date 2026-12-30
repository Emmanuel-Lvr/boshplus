import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import MockCheck from '@/app/mock-check';
import MockDayScreen from '@/app/mock-day';
import MockEveryone from '@/app/mock-everyone';
import MockHanded from '@/app/mock-handed';
import MockPaper from '@/app/mock-paper';
import MockPlan from '@/app/mock-plan';
import MockReady from '@/app/mock-ready';
import MockResult from '@/app/mock-result';
import MockReveal from '@/app/mock-reveal';
import MockSeat from '@/app/mock-seat';
import MockShare from '@/app/mock-share';
import MockWait from '@/app/mock-wait';
import type { LocalSit } from '@/mock/store';
import { useMock } from '@/mock/store';
import type { MockDay, MockResult as Result } from '@/mock/types';
import { useAcademicStore } from '@/store/academic';
import { useMistakesStore } from '@/store/mistakes';
import { useSettingsStore } from '@/store/settings';
import { useStudyLog } from '@/store/studyLog';
import { useUserStore } from '@/store/user';

const mockPush = jest.fn();
const mockReplace = jest.fn();
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace, navigate: jest.fn(), back: jest.fn(), canGoBack: () => true, canDismiss: () => false, dismissAll: jest.fn() }),
  useLocalSearchParams: () => mockParams,
  usePreventRemove: jest.fn(),
  Redirect: ({ href }: { href: unknown }) => {
    mockReplace(href);
    return null;
  },
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }) }));
jest.mock('expo-status-bar', () => ({ StatusBar: () => null }));
jest.mock('@/components/layout/Screen', () => ({ Screen: ({ header, belowHeader, footer, children }: Record<string, unknown>) => <>{header as never}{belowHeader as never}{children as never}{footer as never}</> }));
jest.mock('@/lib/sounds', () => ({ playSound: jest.fn(), playEvent: jest.fn(), audioSessionChanged: jest.fn(), warmSounds: jest.fn() }));
jest.mock('@/lib/haptics', () => ({ haptic: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn(), error: jest.fn() } }));
jest.mock('@/lib/share-card', () => ({ canShareCards: true, CARD_SITE: 'boshplus.vercel.app', sharePicture: jest.fn(async () => undefined) }));
jest.mock('@/components/community/parts', () => ({ useReauth: () => jest.fn() }));
jest.mock('@/lessons/online', () => ({ useOnline: () => true }));
jest.mock('@/reminders', () => ({ ensureReminderPermission: jest.fn(async () => true) }));
jest.mock('@/mock/reminders', () => ({ syncMockReminders: jest.fn(async () => 'on') }));
const mockCheckPhone = jest.fn<() => Promise<unknown>>();
jest.mock('@/mock/phone-check', () => ({ ...(jest.requireActual('@/mock/phone-check') as object), checkPhone: () => mockCheckPhone() }));
const mockSync = jest.fn(async () => 'ok');
const mockOpen = jest.fn(async () => 'offline');
const mockFetch = jest.fn(async () => 'not_yet');
jest.mock('@/mock/sync', () => ({ syncSit: () => mockSync(), openPaper: () => mockOpen(), fetchResult: () => mockFetch(), savePapers: jest.fn(async () => true), refreshDay: jest.fn(async () => 'ok'), syncAllSits: jest.fn(async () => undefined) }));
const mockApiWait = jest.fn(async () => 38);
jest.mock('@/mock/api', () => ({ mockApi: { wait: () => mockApiWait(), claim: jest.fn(async () => true), book: jest.fn(async () => undefined), cancel: jest.fn(async () => undefined), showName: jest.fn(async () => undefined) } }));
jest.mock('@/mock/keep-fresh', () => ({ freshenMockDay: jest.fn(async () => 'ok'), startMockDay: jest.fn() }));

const mounted: ReactTestRenderer[] = [];
const textOf = (n: ReactTestInstance | string): string => (typeof n === 'string' ? n : n.children.map(textOf).join(''));
const show = async (Page: () => React.ReactNode, params: Record<string, string> = {}) => {
  mockParams = params;
  let r!: ReactTestRenderer;
  await act(async () => {
    r = create(<Page />);
  });
  mounted.push(r);
  return r;
};
const all = (r: ReactTestRenderer) => textOf(r.root);
const press = async (r: ReactTestRenderer, text: string) => {
  const hits = r.root.findAll((n) => typeof n.props.onPress === 'function' && !n.props.disabled && (textOf(n).includes(text) || String(n.props.accessibilityLabel ?? '').startsWith(text)));
  if (!hits.length) throw new Error(`nothing to press with "${text}"`);
  await act(async () => hits[hits.length - 1].props.onPress());
};
const wait = (ms: number) => act(async () => void (await new Promise((done) => setTimeout(done, ms))));

const MIN = 60_000;
/** A day whose first paper starts in `inMinutes` (negative: it has started). */
const dayFor = (inMinutes: number, o: Partial<MockDay> = {}): MockDay => {
  const start = Date.now() + inMinutes * MIN;
  const iso = (m: number) => new Date(start + m * MIN).toISOString();
  const paper = (id: string, subjectId: string, subject: string, subjectFr: string, at: number) => ({ id, subjectId, subject, subjectFr, startsAt: iso(at), minutes: 90, doors: 15, answersUntil: iso(at + 180), questions: 50, sat: null });
  return {
    id: 'e1', path: 'GCE_AL', day: new Date(start).toISOString().slice(0, 10), resultsAt: iso(2880), rankMin: 20, serverNow: new Date().toISOString(),
    papers: [paper('p1', 'al-math', 'Mathematics', 'Mathématiques', 0), paper('p2', 'al-physics', 'Physics', 'Physique', 300)],
    seat: { seat: 214, papers: ['p1', 'p2'], showName: false, roomTaken: 3, takenSeats: [1, 2, 13] }, sits: [], ...o,
  };
};
const sitFor = (o: Partial<LocalSit> = {}): LocalSit => {
  const n = 50;
  const now = Date.now();
  return {
    paper: 'p1', event: 'e1', late: false, questions: Array.from({ length: n }, (_, i) => ({ prompt: `Question text ${i + 1}`, options: ['one', 'two', 'three', 'four'], topic: 'Algebra' })) as LocalSit['questions'],
    openedAt: now - 45 * MIN, deadline: now + 45 * MIN, answers: Array(n).fill(null), flags: Array(n).fill(false), seqs: Array(n).fill(0), ats: Array(n).fill(0), seq: 0, synced: 0, current: 0,
    status: 'open', finishedAt: null, receivedAt: null, ranked: null, ...o,
  };
};
const resultFor = (o: Partial<Result> = {}): Result => ({
  paper: 'p1', event: 'e1', subjectId: 'al-math', subject: 'Mathematics', subjectFr: 'Mathématiques', day: '2027-04-10', path: 'GCE_AL', score: 47, max: 50, late: false, inTime: true, enough: true, rankMin: 20, students: 412, rank: 37, betterThan: 91,
  topics: [{ topic: 'Algebra', right: 16, total: 16 }, { topic: 'Vectors', right: 31, total: 34 }],
  wrong: [1, 4, 9].map((idx) => ({ idx, prompt: `Q${idx + 1}`, options: ['a', 'b', 'c', 'd'], choice: 0, correct: 1, topic: 'Vectors', explanation: 'x' })),
  everyone: { spread: [18, 74, 160, 108, 52], average: 27, best: 48, hardest: { idx: 40, topic: 'Vectors', right: 69 }, top: [{ score: 48, name: 'Nkem', avatar: 'tabe', mine: false }, { score: 47, name: null, avatar: null, mine: false }, { score: 47, name: null, avatar: null, mine: true }] },
  ...o,
});

beforeEach(() => {
  [mockPush, mockReplace, mockSync, mockOpen, mockFetch, mockApiWait].forEach((m) => m.mockClear());
  mockCheckPhone.mockReset();
  useMock.getState().reset();
  useSettingsStore.setState({ language: 'en' });
  useAcademicStore.setState({ profile: { path: 'GCE_AL', subjects: ['al-math', 'al-physics'] } });
  useUserStore.setState({ name: 'Ada Ngo', lessonsDone: [], totalXp: 0 });
  useMistakesStore.setState({ items: {}, lastReview: null, fixedToday: null });
  useStudyLog.getState().reset();
});
afterEach(async () => {
  for (const r of mounted.splice(0)) await act(async () => r.unmount());
});

describe('before the day', () => {
  it('shows the papers to book, and the ticket once booked', async () => {
    useMock.getState().setDay(dayFor(20 * 1440, { seat: null }));
    expect(all(await show(MockDayScreen))).toMatch(/Mathematics[\s\S]*Physics/);
    useMock.getState().setDay(dayFor(20 * 1440));
    expect(all(await show(MockSeat))).toMatch(/Room 5/);
  });
  it('gives one thing to do today, with a way to do it', async () => {
    useMock.getState().setDay(dayFor(8 * 1440));
    const r = await show(MockReady);
    expect(all(r)).toContain('Get ready');
    await press(r, 'Do today');
    expect(mockPush).toHaveBeenCalledTimes(1);
  });
  it('checks the phone line by line and says what is wrong', async () => {
    useMock.getState().setDay(dayFor(1440));
    mockCheckPhone.mockResolvedValue({ papers: true, room: true, clockOff: 0, reminders: 'off', signal: true });
    const r = await show(MockCheck);
    await wait(3500);
    expect(all(r)).toContain('Turn on');
    expect(useMock.getState().ready?.checkedOn).toBeTruthy();
    await press(r, 'Turn on');
    expect(all(r)).not.toContain('Turn on');
  });
});

describe('the exam', () => {
  it('waits for the hour with the real number of students', async () => {
    useMock.getState().setDay(dayFor(6));
    const r = await show(MockWait, { paper: 'p1' });
    expect(all(r)).toContain('38 students');
    expect(mockOpen).not.toHaveBeenCalled();
  });
  it('knocks by itself at the hour, and says so when there is no signal', async () => {
    useMock.getState().setDay(dayFor(-1));
    const r = await show(MockWait, { paper: 'p1' });
    await wait(1500);
    expect(mockOpen).toHaveBeenCalled();
    expect(all(r)).toMatch(/signal/i);
  });
  it('shuts the doors after fifteen minutes, and offers the next paper', async () => {
    useMock.getState().setDay(dayFor(-20));
    expect(all(await show(MockWait, { paper: 'p1' }))).toMatch(/The doors are closed[\s\S]*Physics is still open/);
  });
  it('offers the paper without a rank once the day is over', async () => {
    useMock.getState().setDay(dayFor(-2000));
    expect(all(await show(MockWait, { paper: 'p1' }))).toMatch(/Sit Mathematics now[\s\S]*no rank/);
  });
  it('keeps every answer, moves on, flags, and asks before handing in', async () => {
    useMock.getState().setDay(dayFor(-45));
    useMock.setState({ sits: { p1: sitFor() } });
    const r = await show(MockPaper, { paper: 'p1' });
    expect(all(r)).toContain('0 of 50 answered');
    await press(r, 'B. two');
    await press(r, 'Flag');
    expect(useMock.getState().sits.p1.answers[0]).toBe(1);
    expect(useMock.getState().sits.p1.flags[0]).toBe(true);
    await press(r, 'Next');
    expect(all(r)).toContain('Question text 2');
    await press(r, 'All 50');
    await press(r, 'Hand in my paper');
    expect(all(r)).toContain('49 questions are empty');
    expect(useMock.getState().sits.p1.status).toBe('open');
    await press(r, 'Hand in now');
    expect(useMock.getState().sits.p1.status).toBe('finished');
  });
  it('hands itself in when the time is up', async () => {
    useMock.getState().setDay(dayFor(-91));
    useMock.setState({ sits: { p1: sitFor({ deadline: Date.now() + 700 }) } });
    await show(MockPaper, { paper: 'p1' });
    await wait(1300);
    expect(useMock.getState().sits.p1.status).toBe('finished');
  });
  it('sends the paper and shows when it arrived', async () => {
    useMock.getState().setDay(dayFor(-60));
    useMock.setState({ sits: { p1: sitFor({ status: 'finished', finishedAt: Date.now() }) } });
    const r = await show(MockHanded, { paper: 'p1', fresh: '1' });
    await wait(50);
    expect(mockSync).toHaveBeenCalled();
    expect(all(r)).toContain('Sending your paper');
    await act(async () => {
      useMock.setState({ sits: { p1: sitFor({ status: 'finished', finishedAt: Date.now(), receivedAt: Date.now(), ranked: true }) } });
    });
    await wait(700);
    expect(all(r)).toContain('Your paper is in');
  });
});

describe('the results', () => {
  beforeEach(() => {
    useMock.getState().setDay(dayFor(-3000));
    useMock.getState().setResult(resultFor());
  });
  it('says when the results come when they are not out', async () => {
    useMock.setState({ results: {} });
    const r = await show(MockResult, { paper: 'p1' });
    await wait(20);
    expect(all(r)).toContain('No result here yet');
  });
  it('keeps the score secret until the seal is broken', async () => {
    const r = await show(MockReveal, { paper: 'p1' });
    expect(all(r)).toContain('Your results are in');
    expect(all(r)).not.toContain('47 out of 50');
    await press(r, 'Break the seal');
    await wait(50);
    expect(all(r)).toContain('Great work, Ada!');
    expect(all(r)).toContain('+470 XP');
    expect(Object.keys(useMistakesStore.getState().items)).toHaveLength(3);
    expect(useUserStore.getState().totalXp).toBe(470);
    await press(r, 'Seal it again');
    await press(r, 'Break the seal');
    await wait(50);
    expect(useUserStore.getState().totalXp).toBe(470);
  });
  it('shows the rank only when there is one, and otherwise why not', async () => {
    const r = await show(MockResult, { paper: 'p1' });
    expect(all(r)).toContain('of 412 students');
    expect(all(r)).toContain('Better than 91 of every 100');
    await press(r, 'Turn my 3 mistakes');
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/mock-plan', params: { paper: 'p1' } });
    const none = { rank: null, betterThan: null };
    for (const [o, words] of [
      [{ ...none, enough: false, everyone: null, students: 9 }, 'Too few to rank'],
      [{ ...none, late: true, inTime: false }, 'Sat after the day'],
      [{ ...none, inTime: false }, 'arrived too late'],
      [{ rank: 412, betterThan: 0 }, 'Everyone climbs from somewhere'],
      [{ wrong: [], score: 50 }, 'Full marks!'],
    ] as [Partial<Result>, string][]) {
      useMock.getState().setResult(resultFor(o));
      expect(all(await show(MockResult, { paper: 'p1' }))).toContain(words);
    }
  });
  it('shows how everyone did without naming anyone who did not agree', async () => {
    const r = await show(MockEveryone, { paper: 'p1' });
    expect(all(r)).toContain('You are here with 47, next to 51 other students.');
    expect(all(r)).toContain('17 in 100 got it right');
    await press(r, '160 of 412');
    expect(all(r)).toContain('160 of 412 students scored 20 to 29.');
    await press(r, 'Top ten');
    expect(all(r)).toMatch(/Nkem[\s\S]*A student[\s\S]*Ada/);
  });
  it('makes a plan that raises the weekly goal, never lowers it', async () => {
    const r = await show(MockPlan, { paper: 'p1' });
    await wait(20);
    expect(all(r)).toMatch(/This week[\s\S]*Vectors[\s\S]*A second full paper/);
    await press(r, '25');
    await press(r, 'Add it to my study plan');
    expect(useStudyLog.getState().weeklyGoal).toBe(180);
    await press(r, 'Start with Vectors');
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/practice-topic', params: { subject: 'al-math', topic: 'Vectors' } });
    await press(r, '10');
    await press(r, 'Add it to my study plan');
    expect(useStudyLog.getState().weeklyGoal).toBe(180);
  });
  it('leaves the score and the rank off the certificate until they are switched on', async () => {
    const r = await show(MockShare, { paper: 'p1' });
    expect(all(r)).toContain('one of 412 students');
    expect(all(r)).not.toContain('47/50');
    const toggle = r.root.findAll((n) => n.props.accessibilityRole === 'switch' && n.props.accessibilityLabel === 'My score' && typeof n.props.onPress === 'function')[0];
    await act(async () => toggle.props.onPress());
    expect(all(r)).toContain('47/50');
    expect(all(r)).not.toContain('37th of 412');
  });
  it('speaks French too', async () => {
    useSettingsStore.setState({ language: 'fr' });
    expect(all(await show(MockResult, { paper: 'p1' }))).toMatch(/Mathématiques[\s\S]*37e/);
  });
});
