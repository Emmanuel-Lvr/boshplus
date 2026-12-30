import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import PapersTab from '@/app/(tabs)/past-questions';
import StudySettings from '@/app/settings/study';
import type { PastPaper } from '@/data/past-questions';
import { EXAM_CENTRE_ROLLOUT, examCentreOn, parseRollout } from '@/exam-centre/flag';
import { nextSubject, readyJob, stuckJob } from '@/exam-centre/home';
import type { Readiness } from '@/exam-centre/readiness';
import { scoreSummary, sectionFrom } from '@/exam-centre/summary';
import { usePremiumStore } from '@/premium/store';
import { useAcademicStore } from '@/store/academic';
import { useExams } from '@/exams/store';
import { useExamJobs, type LocalJob } from '@/exams/writer';
import { useAiPapers } from '@/store/ai-papers';
import { useMistakesStore } from '@/store/mistakes';
import { usePapersStore } from '@/store/papers';
import { useSettingsStore } from '@/store/settings';

// Every paper here is SYNTHETIC test data.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mockPush = jest.fn();
const mockSetParams = jest.fn();
const mockNavigate = jest.fn();
const mockParams: { section?: string } = {};
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, setParams: mockSetParams, back: jest.fn(), navigate: mockNavigate, canGoBack: () => true }),
  useLocalSearchParams: () => mockParams,
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/lib/haptics', () => ({ haptic: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn(), error: jest.fn() } }));
jest.mock('@/components/layout/AppHeader', () => ({ AppHeader: () => null }));
jest.mock('@/components/layout/Screen', () => ({ Screen: ({ children }: { children?: unknown }) => <>{children as never}</> }));
// The catalogue’s servers and downloads are covered in exam-catalogue.test.tsx: here they answer with nothing.
jest.mock('@/library/api', () => ({ ...jest.requireActual<typeof import('@/library/api')>('@/library/api'), libraryApi: { facets: async () => null, papers: async () => ({ items: [], next: null }) } }));
const mockFollow = jest.fn(async (_id: string) => 'writing');
jest.mock('@/exams/writer', () => ({ ...jest.requireActual<typeof import('@/exams/writer')>('@/exams/writer'), followJob: (id: string) => mockFollow(id) }));
jest.mock('@/exams/sync', () => ({ ...jest.requireActual<typeof import('@/exams/sync')>('@/exams/sync'), syncAttempt: jest.fn(async () => 'offline'), syncAll: jest.fn(async () => undefined) }));
jest.mock('@/hnd/api', () => ({ ...jest.requireActual<typeof import('@/hnd/api')>('@/hnd/api'), hndApi: { papers: async () => ({ items: [], next: null }) } }));
jest.mock('@/library/runtime', () => ({
  libraryManager: async () => ({}),
  useLocalLibrary: () => ({ ready: true, papers: [], queue: [], error: null }),
  useLibraryLive: (select: (s: { version: number; progress: Record<string, unknown> }) => unknown) => select({ version: 0, progress: {} }),
}));

const paper = (id: string, subjectId: string, subject: string, extra: Partial<PastPaper> = {}): PastPaper => ({
  id, academicPath: 'GCE_AL', subjectId, subject, year: 2099, paper: 1, label: 'Practice Paper 1', title: `SYNTHETIC ${id}`, durationMin: 20, difficulty: 'Medium', free: true,
  questions: Array.from({ length: 10 }, (_, i) => ({ id: `${id}-q${i}`, prompt: 'SYNTHETIC?', options: ['a', 'b', 'c', 'd'], correct: 0, explanation: [{ text: 'SYNTHETIC' }], xp: 10 })),
  ai: true, createdAt: 1, ...extra,
});

describe('the Exam Centre switch', () => {
  it('reads the rollout from the build, defaulting to beta in development and off in a store build', () => {
    expect(parseRollout('on', false)).toBe('on');
    expect(parseRollout(' BETA ', false)).toBe('beta');
    expect(parseRollout('off', true)).toBe('off');
    expect(parseRollout(undefined, true)).toBe('beta');
    expect(parseRollout(undefined, false)).toBe('off');
    expect(parseRollout('yes please', false)).toBe('off');
  });

  it('shows the Exam Centre to everyone when on, to students who opted in during beta, and to nobody when off', () => {
    expect(examCentreOn('on', false)).toBe(true);
    expect(examCentreOn('beta', true)).toBe(true);
    expect(examCentreOn('beta', false)).toBe(false);
    expect(examCentreOn('off', true)).toBe(false);
  });
});

describe('the score summary', () => {
  const papers = [paper('a1', 'al-math', 'Mathematics'), paper('a2', 'al-math', 'Mathematics'), paper('p1', 'al-physics', 'Physics'), paper('c1', 'al-chem', 'Chemistry')];

  it('adds up the best try at each finished paper, weakest subject first, and leaves out subjects with none', () => {
    const s = scoreSummary(papers, { a1: { correct: 8, total: 10 }, a2: { correct: 6, total: 10 }, p1: { correct: 4, total: 10 } });
    expect(s).toEqual({
      papers: 3,
      pct: 60,
      subjects: [
        { subjectId: 'al-physics', subject: 'Physics', papers: 1, pct: 40 },
        { subjectId: 'al-math', subject: 'Mathematics', papers: 2, pct: 70 },
      ],
    });
  });

  it('is empty with no results, and ignores results for papers that are not on this path', () => {
    expect(scoreSummary(papers, {})).toEqual({ papers: 0, pct: 0, subjects: [] });
    expect(scoreSummary(papers, { gone: { correct: 5, total: 5 }, c1: { correct: 0, total: 0 } }).papers).toBe(0);
  });

  it('opens Home unless a link names another part', () => {
    expect(sectionFrom('progress')).toBe('progress');
    expect(sectionFrom(undefined)).toBe('home');
    expect(sectionFrom('settings')).toBe('home');
  });
});

/* ------------------------------------------------------------------------------------------------ screens */

const textOf = (node: ReactTestInstance | string): string => (typeof node === 'string' ? node : node.children.map(textOf).join(''));
const mounted: ReactTestRenderer[] = [];
const render = (el: React.ReactElement) => {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(el);
  });
  mounted.push(r);
  return r;
};
const press = (r: ReactTestRenderer, match: (n: ReactTestInstance) => boolean) => {
  const found = r.root.findAll((n) => typeof n.props.onPress === 'function' && match(n))[0];
  if (!found) throw new Error('nothing to press');
  act(() => {
    found.props.onPress();
  });
};
const tab = (name: string) => (n: ReactTestInstance) => n.props.accessibilityRole === 'tab' && (n.props.accessibilityLabel ?? textOf(n)) === name;
const labelled = (start: string) => (n: ReactTestInstance) => typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.startsWith(start);

beforeEach(() => {
  mockPush.mockClear();
  mockSetParams.mockClear();
  mockNavigate.mockClear();
  delete mockParams.section;
  useSettingsStore.setState({ language: 'en', examCentreBeta: true });
  useAcademicStore.getState().commit({ path: 'GCE_AL', subjects: ['al-math'], examDate: '2099-06-01' });
  useAiPapers.setState({ papers: {} });
  usePapersStore.setState({ best: {}, sessions: {}, saved: [], downloads: {} });
  useMistakesStore.setState({ items: {} as never });
  useExams.getState().clear();
  useExamJobs.getState().clear();
  usePremiumStore.getState().reset();
  mockFollow.mockClear();
});
afterEach(() => {
  mounted.splice(0).forEach((r) =>
    act(() => {
      r.unmount();
    }),
  );
});

describe('the Papers tab', () => {
  it('is a development build, so the switch is in beta here', () => {
    expect(EXAM_CENTRE_ROLLOUT).toBe('beta');
  });

  it('keeps the old Papers list for students who have not switched the Exam Centre on', () => {
    useSettingsStore.setState({ examCentreBeta: false });
    const text = textOf(render(<PapersTab />).root);
    expect(text).toContain('Papers');
    expect(text).not.toContain('Exam Centre');
  });

  it('opens on Home with three parts along the top (no Revise), and switches part through the link', () => {
    const r = render(<PapersTab />);
    const text = textOf(r.root);
    expect(text).toContain('Exam Centre');
    for (const name of ['Home', 'Papers', 'Progress']) expect(r.root.findAll(tab(name)).length).toBeGreaterThan(0);
    expect(r.root.findAll(tab('Revise'))).toHaveLength(0);
    expect(r.root.findAll((n) => n.props.accessibilityRole === 'tab' && n.props.accessibilityState?.selected).map((n) => n.props.accessibilityLabel)).toContain('Home');
    press(r, tab('Progress'));
    expect(mockSetParams).toHaveBeenCalledWith({ section: 'progress' });
  });

  it('sends Home to each source of the catalogue, and shows the typed HND papers only to HND students', () => {
    const r = render(<PapersTab />);
    expect(textOf(r.root)).not.toContain('Typed past papers');
    press(r, labelled('Official past papers'));
    expect(mockSetParams).toHaveBeenCalledWith({ section: 'exams', source: 'official' });
    press(r, labelled('Ollie’s papers'));
    expect(mockSetParams).toHaveBeenLastCalledWith({ section: 'exams', source: 'ai' });
  });

  it('lists the papers under Papers without repeating the page title', () => {
    useAiPapers.setState({ papers: { a1: paper('a1', 'al-math', 'Mathematics') } });
    mockParams.section = 'exams';
    const text = textOf(render(<PapersTab />).root);
    expect(text).toContain('Mathematics');
    expect(text).not.toContain('Smart Practice');
  });

  it('keeps revision on the Practice tab, and an old Revise link opens Home', () => {
    mockParams.section = 'revise';
    const r = render(<PapersTab />);
    const text = textOf(r.root);
    for (const absent of ['Smart Revision', 'Smart Practice', 'Mistake bank', 'Revision cards', 'Practise by topic', 'Revise weak topics']) expect(text).not.toContain(absent);
  });

  it('keeps My Study Library on Progress', () => {
    mockParams.section = 'progress';
    press(render(<PapersTab />), labelled('My Study Library'));
    expect(mockPush).toHaveBeenCalledWith('/study-library');
  });

  it('says there are no scores yet instead of inventing any', () => {
    mockParams.section = 'progress';
    const r = render(<PapersTab />);
    expect(textOf(r.root)).toContain('No scores yet');
    press(r, (n) => textOf(n).includes('Find a paper'));
    expect(mockSetParams).toHaveBeenCalledWith({ section: 'exams' });
  });

  it('shows readiness by subject from exams handed in, and the recent exams', () => {
    const p = paper('a1', 'al-math', 'Mathematics');
    useAiPapers.setState({ papers: { a1: p } });
    const now = Date.now();
    for (let i = 0; i < 3; i++) {
      const id = useExams.getState().begin(p, 'exam', now - (3 - i) * 86_400_000, `ex_progress_${i}`);
      for (let q = 0; q < 10; q++) useExams.getState().choose(id, q, q < 9 ? 0 : 1);
      useExams.getState().handIn(id, p, 'student', now - (3 - i) * 86_400_000 + 1000);
    }
    mockParams.section = 'progress';
    const r = render(<PapersTab />);
    let text = textOf(r.root);
    expect(text).toContain('By subject');
    expect(text).toContain('On track');
    expect(text).toContain('3 exams handed in');
    expect(text).toContain('Your last 3 exams');
    expect(text).toContain('90%');
    expect(text).not.toContain('No score yet');
    // The bars open their marked paper, and "See all" lists every exam.
    press(r, labelled('Mathematics · Practice Paper 1'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/exam-results', params: { attempt: 'ex_progress_0' } });
    press(r, labelled('See all'));
    text = textOf(r.root);
    expect(text).toContain('9 of 10 marks');
    expect(text).toContain('Mathematics · Practice Paper 1');
  });
});

describe('the one big card on Home', () => {
  const job = (over: Partial<LocalJob> = {}): LocalJob => ({
    clientId: 'ex_job_1', serverId: 'srv', input: { clientId: 'ex_job_1', subjectId: 'al-math', kind: 'mock', topics: [], count: 20, minutes: 40, language: 'en' }, subject: 'Mathematics',
    snapshot: { questionCount: 20, written: 12, status: 'writing' } as never, paperRef: null, refusal: null, createdAt: 5, ...over,
  });

  it('offers a first paper to a student with nothing yet, and says the first is free', () => {
    const r = render(<PapersTab />);
    expect(textOf(r.root)).toContain('Let’s see what you can do');
    expect(textOf(r.root)).toContain('Your first paper in each subject is free.');
    press(r, labelled('Make my first paper'));
    expect(mockPush).toHaveBeenCalledWith('/exam-create');
  });

  it('puts an exam left open first, with the time still running', () => {
    const p = paper('a1', 'al-math', 'Mathematics');
    useAiPapers.setState({ papers: { a1: p } });
    useExamJobs.setState({ jobs: { ex_job_1: job() } });
    const id = useExams.getState().begin(p, 'exam', Date.now(), 'ex_open_1');
    useExams.getState().choose(id, 0, 1);
    useExams.getState().go(id, 7);
    const r = render(<PapersTab />);
    const text = textOf(r.root);
    expect(text).toContain('YOU LEFT AN EXAM OPEN');
    expect(text).toContain('Question 8 of 10');
    expect(text).toContain('The clock is still running.');
    expect(text).toMatch(/(20:00|19:5\d) left/);
    // The paper being written is not lost behind it.
    expect(text).toContain('12 of 20 questions ready');
    press(r, labelled('Continue the exam'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/exam', params: { attempt: 'ex_open_1' } });
  });

  it('does not say a clock is running in Learning mode, and leads to the marks once the time is up', () => {
    const p = paper('a1', 'al-math', 'Mathematics');
    useAiPapers.setState({ papers: { a1: p } });
    useExams.getState().begin(p, 'learning', Date.now(), 'ex_learn_1');
    let text = textOf(render(<PapersTab />).root);
    expect(text).toContain('YOU STARTED THIS PAPER');
    expect(text).not.toContain('clock');
    act(() => {
      useExams.getState().clear();
      useExams.getState().begin(p, 'exam', Date.now() - 3 * 3_600_000, 'ex_over_1');
    });
    const r = render(<PapersTab />);
    text = textOf(r.root);
    expect(text).toContain('Time is up. Your marks are ready.');
    expect(r.root.findAll(labelled('See my marks')).length).toBeGreaterThan(0);
  });

  it('shows a paper being written and keeps it going, then offers it when it is ready', () => {
    useExamJobs.setState({ jobs: { ex_job_1: job() } });
    let r = render(<PapersTab />);
    expect(textOf(r.root)).toContain('OLLIE IS WRITING');
    expect(mockFollow).toHaveBeenCalledWith('ex_job_1');
    press(r, labelled('See how it is going'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/exam-writing', params: { job: 'ex_job_1' } });
    act(() => {
      useAiPapers.setState({ papers: { a1: paper('a1', 'al-math', 'Mathematics') } });
      useExamJobs.setState({ jobs: { ex_job_1: job({ paperRef: 'a1' }) } });
    });
    r = render(<PapersTab />);
    expect(textOf(r.root)).toContain('READY TO SIT');
    press(r, labelled('Open my paper'));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/exam', params: { paper: 'a1' } });
  });

  it('says so when a paper could not be written while the student was away', () => {
    useExamJobs.setState({ jobs: { ex_job_1: job({ createdAt: Date.now(), snapshot: { questionCount: 20, written: 3, status: 'failed' } as never }) } });
    const r = render(<PapersTab />);
    expect(textOf(r.root)).toContain('This paper could not be written');
  });
});

describe('which subject comes next', () => {
  const at = (subjectId: string, score: number | null, sessions: number) => ({ subjectId, name: subjectId, score, sessions }) as unknown as Readiness;

  it('names the weakest only when there are two scores to compare', () => {
    expect(nextSubject([at('a', 80, 3), at('b', 50, 4), at('c', null, 0)])).toMatchObject({ subjectId: 'b', why: 'weakest' });
    expect(nextSubject([at('a', 80, 3), at('b', null, 1), at('c', null, 0)])).toMatchObject({ subjectId: 'c', why: 'new' });
    expect(nextSubject([at('a', null, 2), at('b', null, 3)])).toMatchObject({ subjectId: 'a', why: 'more', left: 1 });
    expect(nextSubject([at('a', 80, 3)])).toMatchObject({ subjectId: 'a', why: 'again' });
    expect(nextSubject([])).toBeUndefined();
  });

  it('stops mentioning a paper that failed after a day, or once a newer one was asked for', () => {
    const failed = { clientId: 'f', createdAt: 1000, paperRef: null, refusal: null, snapshot: { status: 'failed' } } as unknown as LocalJob;
    const newer = { ...failed, clientId: 'n', createdAt: 2000, snapshot: { status: 'writing' } } as unknown as LocalJob;
    expect(stuckJob({ f: failed }, 2000)?.clientId).toBe('f');
    expect(stuckJob({ f: failed }, 1000 + 25 * 3_600_000)).toBeUndefined();
    expect(stuckJob({ f: failed, n: newer }, 2000)).toBeUndefined();
  });

  it('offers a written paper only until it has been opened', () => {
    const done = { clientId: 'd', createdAt: 1, paperRef: 'p1' } as unknown as LocalJob;
    expect(readyJob({ d: done }, {}, {})?.clientId).toBe('d');
    expect(readyJob({ d: done }, { x: { paperRef: 'p1' } as never }, {})).toBeUndefined();
    expect(readyJob({ d: done }, {}, { p1: {} })).toBeUndefined();
  });
});

describe('Settings', () => {
  it('lets a student switch the Exam Centre on and off while it is in beta', () => {
    useSettingsStore.setState({ examCentreBeta: false });
    const r = render(<StudySettings />);
    press(r, (n) => n.props.accessibilityRole === 'switch' && n.props.accessibilityLabel === 'New Exam Centre');
    expect(useSettingsStore.getState().examCentreBeta).toBe(true);
  });
});
