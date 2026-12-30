import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import { Alert } from 'react-native';

import ExamScreen from '@/app/exam';
import ExamAnswersScreen from '@/app/exam-answers';
import ExamResultsScreen from '@/app/exam-results';
import { reviewBatch } from '@/data/mistakes';
import type { PastPaper } from '@/data/past-questions';
import { resultLine, topicToStart } from '@/exam-centre/result';
import { ExamError, type ExamsApi } from '@/exams/api';
import { rewardAttempt } from '@/exams/rewards';
import { clock, counts, examInput, localDeadline, markLocal, newClientId, pendingEvents, secondsLeft } from '@/exams/rules';
import { MAX_KEPT, openAttemptFor, useExams } from '@/exams/store';
import type { SyncDeps } from '@/exams/sync';
import type { AttemptSnapshot } from '@/exams/types';
import { usePremiumStore } from '@/premium/store';
import { useAcademicStore } from '@/store/academic';
import { useAiPapers } from '@/store/ai-papers';
import { useMistakesStore } from '@/store/mistakes';
import { usePapersStore } from '@/store/papers';
import { useSettingsStore } from '@/store/settings';
import { useUserStore } from '@/store/user';

// Every paper here is SYNTHETIC test data.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockParams: { paper?: string; attempt?: string } = {};
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace, back: jest.fn(), navigate: jest.fn(), canGoBack: () => true }),
  useLocalSearchParams: () => mockParams,
  Redirect: ({ href }: { href: unknown }) => {
    mockReplace(href);
    return null;
  },
}));
jest.mock('@/lib/sounds', () => ({ playSound: jest.fn(), playEvent: jest.fn(), audioSessionChanged: jest.fn(), warmSounds: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/lib/haptics', () => ({ haptic: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn(), error: jest.fn() } }));
jest.mock('@/components/layout/Screen', () => ({
  Screen: ({ header, footer, children }: { header?: unknown; footer?: unknown; children?: unknown }) => (
    <>
      {header as never}
      {children as never}
      {footer as never}
    </>
  ),
}));
// The screens send changes in the background: here the server is never reached.
jest.mock('@/exams/sync', () => ({ ...jest.requireActual<typeof import('@/exams/sync')>('@/exams/sync'), syncAttempt: jest.fn(async () => 'offline'), syncAll: jest.fn(async () => undefined) }));

const paper = (id = 'ai-HND-math-1', n = 4): PastPaper => ({
  id, academicPath: 'HND', subjectId: 'hnd-swe-math', subject: 'Mathematics', year: 2099, paper: 1, label: 'Practice Paper 1', title: `SYNTHETIC ${id}`, durationMin: 8, difficulty: 'Medium', free: true,
  questions: Array.from({ length: n }, (_, i) => ({ id: `${id}-q${i}`, prompt: `SYNTHETIC question ${i}?`, options: ['Alpha', 'Beta', 'Gamma', 'Delta'], correct: i % 4, explanation: [{ text: `Because ${i}.` }], xp: 10, tip: `Tip ${i}` })),
  ai: true, createdAt: 1,
});

beforeEach(() => {
  jest.useFakeTimers();
  mockPush.mockClear();
  mockReplace.mockClear();
  delete mockParams.paper;
  delete mockParams.attempt;
  useExams.getState().clear();
  usePremiumStore.getState().reset();
  useSettingsStore.setState({ language: 'en' });
  useAcademicStore.setState({ profile: { path: 'HND', subjects: [] }, epoch: 1 });
  useAiPapers.setState({ papers: { 'ai-HND-math-1': paper() } });
  usePapersStore.setState({ best: {}, sessions: {}, saved: [], downloads: {} });
  useMistakesStore.setState({ items: {}, lastReview: null });
});
let tree: ReactTestRenderer | null = null;
afterEach(() => {
  act(() => tree?.unmount());
  tree = null;
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('the rules', () => {
  it('marks like the server: one mark each, blanks score nothing, topics when the paper names them', () => {
    const r = markLocal([{ correct: 0, topic: 'B' }, { correct: 1, topic: 'A' }, { correct: 2 }, { correct: 3, marks: 2 }], [0, 2, null, 3]);
    expect(r).toMatchObject({ score: 3, max: 5, right: 2, wrong: 1, blank: 1 });
    expect(r.topics).toEqual([{ topic: 'A', right: 0, total: 1 }, { topic: 'B', right: 1, total: 1 }]);
    expect(r.answers[1]).toEqual({ idx: 1, choice: 2, correct: 1, right: false });
  });

  it('counts, times and names attempts', () => {
    expect(counts([0, null, 2], [false, true, true])).toEqual({ answered: 2, unanswered: 1, flagged: 2 });
    expect(clock(2292)).toBe('38:12');
    expect(clock(3900)).toBe('1:05:00');
    expect(secondsLeft(10_500, 1_000)).toBe(10);
    expect(secondsLeft(1_000, 5_000)).toBe(0);
    expect(secondsLeft(null, 0)).toBeNull();
    expect(newClientId(() => 0.5, 1000)).toMatch(/^ex_[a-z0-9]+_[a-z0-9]{10}$/);
  });

  it('turns the server deadline into the phone\'s clock, whatever the phone\'s clock says', () => {
    // The phone is 60 s behind the server: the deadline is 60 s earlier on the phone's clock.
    expect(localDeadline('2026-11-04T09:20:00.000Z', '2026-11-04T09:00:00.000Z', Date.parse('2026-11-04T08:59:00.000Z'))).toBe(Date.parse('2026-11-04T09:19:00.000Z'));
    expect(localDeadline(null, '2026-11-04T09:00:00.000Z', 0)).toBeNull();
  });

  it('sends only the changes the server has not confirmed', () => {
    expect(pendingEvents([1, null, 2], [false, true, false], [3, 5, 0], 3)).toEqual([{ idx: 1, choice: null, flagged: true, seq: 5 }]);
  });

  it('sends a paper as it is, with its explanation as plain text', () => {
    const input = examInput(paper());
    expect(input.paper).toEqual({ ref: 'ai-HND-math-1', source: 'ai', path: 'HND', subjectId: 'hnd-swe-math', subject: 'Mathematics', label: 'Practice Paper 1', durationMin: 8 });
    expect(input.questions?.[2]).toEqual({ ref: 'ai-HND-math-1-q2', prompt: 'SYNTHETIC question 2?', options: ['Alpha', 'Beta', 'Gamma', 'Delta'], correct: 2, explanation: 'Because 2.' });
  });
});

describe('an attempt on the phone', () => {
  it('keeps every change with a new change number, and stops after handing in', () => {
    const s = useExams.getState();
    const id = s.begin(paper(), 'exam', 1_000, 'ex_test_0001');
    let a = useExams.getState().attempts[id];
    expect(a.deadline).toBe(1_000 + 8 * 60_000);
    s.choose(id, 0, 2);
    s.toggleFlag(id, 1);
    s.choose(id, 0, 2);
    a = useExams.getState().attempts[id];
    expect(a.answers).toEqual([2, null, null, null]);
    expect(a.flags).toEqual([false, true, false, false]);
    expect(a.seqs).toEqual([1, 2, 0, 0]);
    s.handIn(id, paper(), 'student', 5_000);
    a = useExams.getState().attempts[id];
    expect(a.status).toBe('handed_in');
    expect(a.result).toMatchObject({ score: 0, right: 0, wrong: 1, blank: 3 });
    s.choose(id, 1, 1);
    expect(useExams.getState().attempts[id].answers[1]).toBeNull();
    expect(openAttemptFor(useExams.getState().attempts, paper().id)).toBeUndefined();
  });

  it('locks a checked answer in Learning mode', () => {
    const s = useExams.getState();
    const id = s.begin(paper(), 'learning', 0, 'ex_test_0002');
    expect(useExams.getState().attempts[id].deadline).toBeNull();
    s.check(id, 0);
    expect(useExams.getState().attempts[id].checked[0]).toBe(false);
    s.choose(id, 0, 1);
    s.check(id, 0);
    s.choose(id, 0, 0);
    expect(useExams.getState().attempts[id].answers[0]).toBe(1);
  });

  it('keeps the server\'s earlier deadline and its result', () => {
    const s = useExams.getState();
    const id = s.begin(paper(), 'exam', Date.parse('2026-11-04T09:00:00Z'), 'ex_test_0003');
    const snap = (over: Partial<AttemptSnapshot> = {}): AttemptSnapshot => ({
      id: 'srv-1', clientId: id, paperRef: paper().id, mode: 'exam', status: 'in_progress', startedAt: '', deadlineAt: '2026-11-04T09:05:00.000Z', submittedAt: null, submittedBy: null,
      serverNow: '2026-11-04T09:00:00.000Z', count: 4, answers: [], result: null, ...over,
    });
    s.applyServer(id, snap(), Date.parse('2026-11-04T09:00:00Z'), 0);
    expect(useExams.getState().attempts[id].deadline).toBe(Date.parse('2026-11-04T09:05:00Z'));
    s.applyServer(id, snap({ status: 'submitted', submittedBy: 'time', result: { score: 1, max: 4, right: 1, wrong: 0, blank: 3, answers: [], topics: [] } }), 9, 0);
    const a = useExams.getState().attempts[id];
    expect(a).toMatchObject({ status: 'handed_in', by: 'time', confirmed: true });
  });

  it('keeps at most a set number, dropping the oldest finished ones', () => {
    const s = useExams.getState();
    for (let i = 0; i < MAX_KEPT + 3; i++) {
      const id = s.begin(paper(), 'learning', i, `ex_trim_${String(i).padStart(4, '0')}`);
      useExams.getState().handIn(id, paper(), 'student', i);
      useExams.getState().markLocalOnly(id);
    }
    expect(Object.keys(useExams.getState().attempts).length).toBeLessThanOrEqual(MAX_KEPT + 1);
  });

  it('gives XP, the best score and the mistake bank once', () => {
    const s = useExams.getState();
    const id = s.begin(paper(), 'exam', 0, 'ex_test_0004');
    s.choose(id, 0, 0);
    s.choose(id, 1, 0);
    s.handIn(id, paper(), 'student', 60_000);
    const before = useUserStore.getState().totalXp;
    rewardAttempt(id, paper());
    rewardAttempt(id, paper());
    expect(useUserStore.getState().totalXp - before).toBeGreaterThanOrEqual(10);
    expect(usePapersStore.getState().best[paper().id]).toEqual({ correct: 1, total: 4 });
    // The wrong one, and the two left empty.
    expect(Object.values(useMistakesStore.getState().items).map((m) => m.lastPicked).sort()).toEqual([-1, -1, 0]);
  });

  it('keeps a paper handed in with no answer at all out of the mistake bank', () => {
    const s = useExams.getState();
    const id = s.begin(paper(), 'exam', 0, 'ex_test_empty');
    s.handIn(id, paper(), 'time', 60_000);
    rewardAttempt(id, paper());
    expect(useMistakesStore.getState().items).toEqual({});
  });
});

describe('sending an attempt to the server', () => {
  const realSync = jest.requireActual<typeof import('@/exams/sync')>('@/exams/sync').syncAttempt;
  const server = (over: Partial<ExamsApi> = {}): ExamsApi => {
    const snap = (status: 'in_progress' | 'submitted' = 'in_progress'): AttemptSnapshot => ({
      id: 'srv-9', clientId: 'x', paperRef: paper().id, mode: 'exam', status, startedAt: '', deadlineAt: null, submittedAt: null, submittedBy: status === 'submitted' ? 'student' : null,
      serverNow: new Date(0).toISOString(), count: 4, answers: [], result: status === 'submitted' ? { score: 1, max: 4, right: 1, wrong: 0, blank: 3, answers: [], topics: [] } : null,
    });
    return {
      start: jest.fn(async () => snap()),
      save: jest.fn(async () => snap()),
      submit: jest.fn(async () => snap('submitted')),
      attempt: jest.fn(async () => snap()),
      history: jest.fn(async () => []),
      ...over,
    } as ExamsApi;
  };
  const deps = (api: ExamsApi): SyncDeps => ({ api, path: () => 'HND', now: () => 0 });

  it('starts the attempt once, then sends only new changes, then hands it in', async () => {
    const api = server();
    const id = useExams.getState().begin(paper(), 'exam', 0, 'ex_sync_0001');
    useExams.getState().choose(id, 0, 1);
    expect(await realSync(id, deps(api))).toBe('synced');
    expect(api.start).toHaveBeenCalledTimes(1);
    expect(api.save).toHaveBeenCalledWith('srv-9', [{ idx: 0, choice: 1, flagged: false, seq: 1 }]);
    expect(await realSync(id, deps(api))).toBe('nothing');
    useExams.getState().handIn(id, paper(), 'student', 1);
    await realSync(id, deps(api));
    expect(api.submit).toHaveBeenCalledWith('srv-9', []);
    expect(useExams.getState().attempts[id].confirmed).toBe(true);
  });

  it('waits when offline, and keeps a paper the server refuses on the phone only', async () => {
    const offline = server({ start: jest.fn(async () => Promise.reject(new ExamError(0, 'offline', 'x'))) as never });
    const id = useExams.getState().begin(paper(), 'exam', 0, 'ex_sync_0002');
    expect(await realSync(id, deps(offline))).toBe('offline');
    expect(useExams.getState().attempts[id].localOnly).toBe(false);
    const changed = server({ start: jest.fn(async () => Promise.reject(new ExamError(409, 'paper_changed', 'x'))) as never });
    expect(await realSync(id, deps(changed))).toBe('local-only');
    expect(useExams.getState().attempts[id].localOnly).toBe(true);
  });

  it('runs one send per attempt at a time', async () => {
    const api = server();
    const id = useExams.getState().begin(paper(), 'exam', 0, 'ex_sync_0003');
    useExams.getState().choose(id, 0, 1);
    await Promise.all([realSync(id, deps(api)), realSync(id, deps(api))]);
    expect(api.start).toHaveBeenCalledTimes(1);
  });
});

/* ------------------------------------------------------------------------------------------------ screens */

const textOf = (node: ReactTestInstance | string): string => (typeof node === 'string' ? node : node.children.map(textOf).join(''));
const render = (el: React.ReactElement) => {
  act(() => {
    tree = create(el);
  });
  return tree!;
};
const press = (match: (n: ReactTestInstance) => boolean) => {
  const found = tree!.root.findAll((n) => typeof n.props.onPress === 'function' && match(n))[0];
  if (!found) throw new Error('nothing to press');
  act(() => {
    found.props.onPress();
  });
};
// Icons are drawn as private-use characters of the symbol font: a button's text is its label without them.
const label = (n: ReactTestInstance) => textOf(n).replace(/[\uE000-\uF8FF]/g, '');
const button = (text: string) => (n: ReactTestInstance) => n.props.accessibilityLabel === text || label(n) === text;

describe('the exam screen', () => {
  it('asks for a mode first, then shows the first question with the clock', () => {
    mockParams.paper = 'ai-HND-math-1';
    render(<ExamScreen />);
    expect(textOf(tree!.root)).toContain('How do you want to sit it?');
    press(button('Start the exam'));
    const text = textOf(tree!.root);
    expect(text).toContain('Question 1 of 4');
    expect(text).toContain('SYNTHETIC question 0?');
    expect(text).toContain('8:00');
  });

  it('keeps answers and flags, moves through the paper, and hands in from the grid', () => {
    mockParams.paper = 'ai-HND-math-1';
    render(<ExamScreen />);
    press(button('Start the exam'));
    press((n) => n.props.letter === 'A' && typeof n.props.onPress === 'function');
    press(button('Flag'));
    press(button('Next'));
    expect(textOf(tree!.root)).toContain('Question 2 of 4');
    const id = Object.keys(useExams.getState().attempts)[0];
    expect(useExams.getState().attempts[id]).toMatchObject({ answers: [0, null, null, null], flags: [true, false, false, false], current: 1 });
    press(button('All questions'));
    expect(textOf(tree!.root)).toContain('Ready to hand in?');
    const alert = jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons) => buttons?.find((b) => b.text === 'Hand in')?.onPress?.());
    press(button('Hand in my exam'));
    expect(alert).toHaveBeenCalled();
    expect(useExams.getState().attempts[id].status).toBe('handed_in');
    expect(mockReplace).toHaveBeenCalledWith({ pathname: '/exam-results', params: { attempt: id } });
  });

  it('hands in by itself when the time runs out', () => {
    mockParams.paper = 'ai-HND-math-1';
    render(<ExamScreen />);
    press(button('Start the exam'));
    act(() => {
      jest.advanceTimersByTime(8 * 60_000 + 1500);
    });
    const a = Object.values(useExams.getState().attempts)[0];
    expect(a).toMatchObject({ status: 'handed_in', by: 'time' });
  });

  it('checks each answer in Learning mode and shows the working', () => {
    mockParams.paper = 'ai-HND-math-1';
    render(<ExamScreen />);
    press((n) => n.props.accessibilityRole === 'radio' && textOf(n).includes('Learning mode'));
    press(button('Start learning'));
    press((n) => n.props.letter === 'B' && typeof n.props.onPress === 'function');
    press(button('Check'));
    expect(Object.values(useExams.getState().attempts)[0].checked[0]).toBe(true);
    const text = textOf(tree!.root);
    expect(text).toContain('Because 0.');
    expect(text).toContain('Not quite');
    expect(text).toContain('Now you know it for the exam.');
    press(button('Next question'));
    expect(textOf(tree!.root)).toContain('Question 2 of 4');
  });

  it('gives a hint in Learning mode, and never in Exam mode', () => {
    useExams.getState().begin(paper(), 'learning', Date.now(), 'ex_hint_01');
    mockParams.attempt = 'ex_hint_01';
    render(<ExamScreen />);
    expect(textOf(tree!.root)).toContain('No timer');
    expect(textOf(tree!.root)).not.toContain('Tip 0');
    press((n) => String(n.props.accessibilityLabel ?? '').startsWith('Need a hint?'));
    expect(textOf(tree!.root)).toContain('Tip 0');
    act(() => tree?.unmount());
    useExams.getState().begin(paper(), 'exam', Date.now(), 'ex_hint_02');
    mockParams.attempt = 'ex_hint_02';
    render(<ExamScreen />);
    expect(textOf(tree!.root)).not.toContain('Need a hint?');
  });

  it('warns in the last five minutes with how many questions are empty, and leads to one', () => {
    const id = useExams.getState().begin(paper(), 'exam', Date.now(), 'ex_low_01');
    useExams.getState().choose(id, 0, 0);
    mockParams.attempt = id;
    render(<ExamScreen />);
    expect(textOf(tree!.root)).not.toContain('Last 5 minutes');
    act(() => {
      jest.advanceTimersByTime(3 * 60_000 + 1500);
    });
    expect(textOf(tree!.root)).toContain('Last 5 minutes. 3 questions are empty.');
    press(button('All questions'));
    press(button('Go to an empty question'));
    expect(useExams.getState().attempts[id].current).toBe(1);
    act(() => {
      for (const i of [1, 2, 3]) useExams.getState().choose(id, i, 0);
    });
    expect(textOf(tree!.root)).toContain('Every question has an answer.');
    expect(tree!.root.findAll((n) => n.props.accessibilityLabel === 'Go to an empty question')).toHaveLength(0);
  });

  it('sends a student without Premium to the paywall for a Premium paper', () => {
    useAiPapers.setState({ papers: { 'ai-HND-math-1': { ...paper(), free: false } } });
    mockParams.paper = 'ai-HND-math-1';
    render(<ExamScreen />);
    press(button('Start the exam'));
    expect(mockPush).toHaveBeenCalledWith('/paywall');
    expect(Object.keys(useExams.getState().attempts)).toHaveLength(0);
  });

  it('carries on an unfinished attempt instead of starting again', () => {
    const id = useExams.getState().begin(paper(), 'exam', Date.now(), 'ex_resume_01');
    useExams.getState().go(id, 2);
    mockParams.paper = 'ai-HND-math-1';
    render(<ExamScreen />);
    expect(textOf(tree!.root)).toContain('Question 3 of 4');
  });
});

describe('the results screen', () => {
  it('shows the phone\'s marking straight away, says it is not confirmed yet, and gives XP once', () => {
    const id = useExams.getState().begin(paper(), 'exam', 0, 'ex_result_01');
    useExams.getState().choose(id, 0, 0);
    useExams.getState().choose(id, 1, 3);
    useExams.getState().handIn(id, paper(), 'student', 120_000);
    mockParams.attempt = id;
    render(<ExamResultsScreen />);
    const text = textOf(tree!.root);
    expect(text).toContain('25%');
    expect(tree!.root.findAll((n) => n.props.accessibilityLabel === '1 of 4 marks').length).toBeGreaterThan(0);
    expect(text).toContain('Not confirmed yet');
    expect(useExams.getState().attempts[id].rewarded).toBe(true);
    // One wrong and two empty: all three are in the pile, and the button asks just those.
    press(button('Fix these 3 now'));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/quiz', params: { mode: 'mistakes', from: 'ai-HND-math-1' } });
    expect(reviewBatch('HND', useMistakesStore.getState().items, undefined, 'ai-HND-math-1')).toHaveLength(3);
    press(button('See my answers'));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/exam-answers', params: { attempt: id } });
  });

  it('stops offering to fix what has been fixed since', () => {
    const id = useExams.getState().begin(paper(), 'exam', 0, 'ex_result_02');
    useExams.getState().choose(id, 0, 3);
    useExams.getState().handIn(id, paper(), 'student', 120_000);
    mockParams.attempt = id;
    render(<ExamResultsScreen />);
    expect(textOf(tree!.root)).toContain('Fix these 4 now');
    act(() => {
      useMistakesStore.setState({ items: {} });
    });
    expect(textOf(tree!.root)).not.toContain('Fix these');
    expect(textOf(tree!.root)).toContain('See my answers');
  });
});

describe('the answers screen', () => {
  const sat = () => {
    const id = useExams.getState().begin(paper(), 'exam', 0, 'ex_answers_01');
    useExams.getState().choose(id, 0, 0);
    useExams.getState().choose(id, 1, 3);
    useExams.getState().handIn(id, paper(), 'student', 120_000);
    mockParams.attempt = id;
    render(<ExamAnswersScreen />);
  };

  it('starts with what is to fix, the first one open with both answers and the working', () => {
    sat();
    const text = textOf(tree!.root);
    expect(text).toContain('3 to fix');
    expect(text).toContain('1 right');
    expect(text).not.toContain('SYNTHETIC question 0?');
    expect(text).toContain('You said');
    expect(text).toContain('Delta');
    expect(text).toContain('Right answer');
    expect(text).toContain('Because 1.');
    expect(text).toContain('You left this one empty');
    expect(text).not.toContain('Because 2.');
  });

  it('shows the right ones on their own, and opens and closes a question', () => {
    sat();
    press(button('1 right'));
    expect(textOf(tree!.root)).toContain('SYNTHETIC question 0?');
    expect(textOf(tree!.root)).not.toContain('SYNTHETIC question 1?');
    press((n) => String(n.props.accessibilityLabel ?? '').startsWith('Question 1, right'));
    expect(textOf(tree!.root)).toContain('Because 0.');
    press((n) => String(n.props.accessibilityLabel ?? '').startsWith('Question 1, right'));
    expect(textOf(tree!.root)).not.toContain('Because 0.');
  });
});

describe('the line under the marks', () => {
  const topics = [
    { topic: 'Algebra', right: 5, total: 6 },
    { topic: 'Calculus', right: 1, total: 6 },
  ];

  it('says "your best" only when it beats an earlier exam', () => {
    expect(resultLine({ pct: 70, missed: 3, earlier: [60, 50], topics })).toEqual({ kind: 'best' });
    expect(resultLine({ pct: 70, missed: 3, earlier: [], topics })).toEqual({ kind: 'topic', topic: 'Calculus' });
    expect(resultLine({ pct: 70, missed: 3, earlier: [70], topics })).toEqual({ kind: 'topic', topic: 'Calculus' });
    expect(resultLine({ pct: 30, missed: 7, earlier: [20], topics: [] })).toEqual({ kind: 'plain' });
    expect(resultLine({ pct: 100, missed: 0, earlier: [100], topics })).toEqual({ kind: 'perfect' });
  });

  it('names a topic only from two questions up, and only when it is low', () => {
    expect(topicToStart([{ topic: 'One', right: 0, total: 1 }])).toBeNull();
    expect(topicToStart([topics[0]])).toBeNull();
  });
});
