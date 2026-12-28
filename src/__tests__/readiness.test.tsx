import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import PracticeTab from '@/app/(tabs)/practice';
import type { PastPaper } from '@/data/past-questions';
import { band, evidenceFrom, MIN_ANSWERED, overall, readinessFor, smartRevision, topicStats, week, type Evidence, type SubjectRef } from '@/exam-centre/readiness';
import { useExams, type LocalAttempt } from '@/exams/store';
import type { TopicRecord } from '@/lib/topic-practice';
import { dayKey } from '@/lib/progress';
import { useAcademicStore } from '@/store/academic';
import { useAiPapers } from '@/store/ai-papers';
import { useMistakesStore } from '@/store/mistakes';
import { useSettingsStore } from '@/store/settings';
import { useTopicPractice } from '@/store/topicPractice';
import { useUserStore } from '@/store/user';

// Every paper and result here is SYNTHETIC test data.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, navigate: jest.fn(), replace: jest.fn() }), useLocalSearchParams: () => ({}) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/lib/haptics', () => ({ haptic: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn(), error: jest.fn() } }));
jest.mock('@/components/layout/AppHeader', () => ({ AppHeader: () => null }));
jest.mock('@/components/layout/Screen', () => ({ Screen: ({ children }: { children?: unknown }) => <>{children as never}</> }));
const mockRevision = { due: 0, fresh: 0, total: 0 };
jest.mock('@/srs/summary', () => ({ useRevisionSummary: () => mockRevision }));

const DAY = 86_400_000;
const NOW = Date.parse('2099-03-20T12:00:00Z');
const maths: SubjectRef = { subjectId: 'ol-math', name: 'Mathematics', ids: ['ol-math'] };
const ev = (daysAgo: number, right: number, total = 10, topics: Evidence['topics'] = [], kind: Evidence['kind'] = 'exam'): Evidence => ({ subjectId: 'ol-math', at: NOW - daysAgo * DAY, right, total, kind, topics });

describe('readiness', () => {
  it('waits for enough practice before giving a number', () => {
    const r = readinessFor(maths, [ev(2, 8), ev(1, 9)], NOW);
    expect(r).toMatchObject({ score: null, sessions: 2, answered: 20, trend: null });
    expect(readinessFor(maths, [ev(3, 2, 5), ev(2, 2, 5), ev(1, 2, 5)], NOW).score).toBeNull();
    expect(MIN_ANSWERED).toBe(30);
  });

  it('weighs recent practice more and adds a little for how much was done', () => {
    const steady = readinessFor(maths, [ev(3, 7), ev(2, 7), ev(1, 7)], NOW);
    expect(steady.score).toBe(Math.round(100 * (0.85 * 0.7 + 0.15 * (30 / 150))));
    // An old poor result counts less than a recent good one.
    const improved = readinessFor(maths, [ev(60, 2), ev(2, 9), ev(1, 9)], NOW);
    expect(improved.score!).toBeGreaterThan(70);
  });

  it('reads the trend from the last two sittings against the two before', () => {
    expect(readinessFor(maths, [ev(4, 4), ev(3, 4), ev(2, 8), ev(1, 8)], NOW).trend).toBe('rising');
    expect(readinessFor(maths, [ev(4, 8), ev(3, 8), ev(2, 4), ev(1, 4)], NOW).trend).toBe('falling');
    expect(readinessFor(maths, [ev(4, 6), ev(3, 6), ev(2, 6), ev(1, 6)], NOW).trend).toBe('steady');
  });

  it('names the weakest topic with at least three questions', () => {
    const r = readinessFor(maths, [ev(2, 5, 10, [{ topic: 'Algebra', right: 4, total: 5 }, { topic: 'Probability', right: 1, total: 5 }]), ev(1, 1, 2, [{ topic: 'Vectors', right: 0, total: 2 }])], NOW);
    expect(r.weakest?.topic).toBe('Probability');
  });

  it('averages the subjects that have a number, and bands it', () => {
    expect(overall([{ score: 80 }, { score: 60 }, { score: null }] as never)).toBe(70);
    expect(overall([{ score: null }] as never)).toBeNull();
    expect([band(75), band(55), band(30)]).toEqual(['strong', 'getting', 'weak']);
  });
});

describe('Smart Revision', () => {
  it('picks the topic with the lowest share right, and says how long it has been', () => {
    const evidence = [
      ev(10, 3, 5, [{ topic: 'Probability', right: 1, total: 5 }]),
      ev(1, 4, 5, [{ topic: 'Algebra', right: 4, total: 5 }]),
    ];
    expect(smartRevision([maths], evidence, NOW)).toEqual({ subjectId: 'ol-math', subject: 'Mathematics', topic: 'Probability', missed: 4, asked: 5, daysSince: 10 });
  });

  it('has nothing to pick before any topic has three questions, or when nothing was missed', () => {
    expect(smartRevision([maths], [ev(1, 1, 2, [{ topic: 'Algebra', right: 1, total: 2 }])], NOW)).toBeNull();
    expect(smartRevision([maths], [ev(1, 5, 5, [{ topic: 'Algebra', right: 5, total: 5 }])], NOW)).toBeNull();
  });

  it('files an HND programme’s drills under the student’s subject', () => {
    const hnd: SubjectRef = { subjectId: 'hnd-swe', name: 'Software Engineering', ids: ['hnd-swe', 'swe-programme'] };
    const drill = { ...ev(1, 1, 5, [{ topic: 'Databases', right: 1, total: 5 }], 'drill'), subjectId: 'swe-programme' };
    expect(smartRevision([hnd], [drill], NOW)?.subjectId).toBe('hnd-swe');
    expect(topicStats([drill])[0]).toMatchObject({ topic: 'Databases', right: 1, total: 5 });
  });
});

describe('the evidence', () => {
  it('takes handed-in exams and topic drills, oldest first, and leaves out the rest', () => {
    const p: PastPaper = { id: 'p1', academicPath: 'GCE_OL', subjectId: 'ol-math', subject: 'Mathematics', year: 2099, paper: 1, label: 'Practice Paper 1', title: 'SYNTHETIC', durationMin: 10, difficulty: 'Medium', free: true, questions: [], ai: true };
    const done = { clientId: 'a', paperRef: 'p1', status: 'handed_in', startedAt: 5, handedInAt: 6, result: { score: 3, max: 4, right: 3, wrong: 1, blank: 0, answers: [], topics: [] } } as unknown as LocalAttempt;
    const open = { ...done, clientId: 'b', status: 'in_progress', result: null } as LocalAttempt;
    const drills: Record<string, TopicRecord> = { k: { title: 'Algebra', subjectId: 'ol-math', subjectName: 'Mathematics', best: 4, total: 5, last: 3, attempts: 2, at: 1 } };
    const e = evidenceFrom({ a: done, b: open }, [p], drills);
    expect(e.map((x) => [x.kind, x.right, x.total])).toEqual([['drill', 3, 5], ['exam', 3, 4]]);
    expect(e[1].label).toBe('Mathematics · Practice Paper 1');
  });

  it('counts the last seven days, oldest first', () => {
    const w = week({ '2099-03-20': { questions: 12 }, '2099-03-14': { questions: 3 } }, '2099-03-20');
    expect(w).toHaveLength(7);
    expect(w[0]).toEqual({ day: '2099-03-14', questions: 3 });
    expect(w[6]).toEqual({ day: '2099-03-20', questions: 12 });
  });
});

/* ------------------------------------------------------------------------------------------------ the Practice tab */

const textOf = (node: ReactTestInstance | string): string => (typeof node === 'string' ? node : node.children.map(textOf).join(''));
let tree: ReactTestRenderer | null = null;
const render = () => {
  act(() => {
    tree = create(<PracticeTab />);
  });
  return tree!;
};

beforeEach(() => {
  mockPush.mockClear();
  Object.assign(mockRevision, { due: 0, fresh: 0, total: 0 });
  useSettingsStore.setState({ language: 'en', examCentreBeta: true });
  useAcademicStore.getState().commit({ path: 'GCE_OL', subjects: ['ol-math'], examDate: '2099-06-01' });
  useAiPapers.setState({ papers: {} });
  useExams.getState().clear();
  useTopicPractice.setState({ history: {} });
  useMistakesStore.setState({ items: {} as never });
  useUserStore.setState({ daily: {} });
});
afterEach(() => {
  act(() => tree?.unmount());
  tree = null;
});

describe('the Practice tab with the Exam Centre on', () => {
  // Someone who has practised before: a first day has its own card (see practice-screen.test.tsx).
  beforeEach(() => {
    useUserStore.setState({ pathStats: { GCE_OL: { answered: 20, correct: 10 }, GCE_AL: { answered: 20, correct: 10 } } });
  });

  it('is the same Practice for students who have not switched the Exam Centre on, with a link to Papers instead', () => {
    useSettingsStore.setState({ examCentreBeta: false });
    const text = textOf(render().root);
    expect(text).toContain('Today’s training');
    expect(text).toContain('Open Papers');
    expect(text).not.toContain('Open the Exam Centre');
  });

  it('starts the day with a drill when nothing waits, and offers the quick starts but not the Exam Centre’s', () => {
    const text = textOf(render().root);
    expect(text).not.toContain('Create an exam');
    expect(text).toContain('Ready for a full paper?');
    expect(text).toContain('Today’s training');
    expect(text).toContain('Start today with a quick drill');
    expect(text).toContain('Quick Power-Ups');
    expect(text).toContain('Practise a topic and it shows up here');
  });

  it('plans the day from what is due, the mistakes and the weakest topic, and counts today’s questions', () => {
    Object.assign(mockRevision, { due: 12, total: 40 });
    useUserStore.setState({ daily: { [dayKey()]: { xp: 0, questions: 9, lessons: 0 } } as never });
    useTopicPractice.setState({ history: { k: { title: 'Probability', subjectId: 'ol-math', subjectName: 'Mathematics', best: 2, total: 5, last: 1, attempts: 1, at: Date.now() - 2 * DAY } } });
    const r = render();
    const text = textOf(r.root);
    expect(text).toContain('21 more and today’s goal is done');
    expect(text).toContain('Review 12 cards');
    expect(text).toContain('A quick drill on Probability');
    expect(text).toContain('Needs work');
    // Drills start here: nothing sends the student to the Exam Centre to revise.
    const drill = r.root.findAll((n) => typeof n.props.onPress === 'function' && typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.includes('A quick drill on Probability'))[0];
    act(() => drill.props.onPress());
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/practice-topic', params: { subject: 'ol-math', topic: 'Probability' } });
  });
});
