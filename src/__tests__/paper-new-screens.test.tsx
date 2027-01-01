import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import MyPaperScreen from '@/app/my-paper';
import PaperDoneScreen from '@/app/paper-done';
import PaperFixScreen from '@/app/paper-fix';
import PaperResultsScreen from '@/app/paper-results';
import PaperSearchScreen from '@/app/paper-search';
import PaperSitScreen from '@/app/paper-sit';
import type { PastPaper } from '@/data/past-questions';
import { useHndSelection } from '@/hnd/selection';
import type { LibraryPaper } from '@/library/api';
import type { LocalPaper } from '@/library/db';
import { useShelfCache } from '@/library/useShelf';
import { usePaperWork } from '@/library/work';
import { useAcademicStore } from '@/store/academic';
import { usePapersStore } from '@/store/papers';
import { useSettingsStore } from '@/store/settings';

// Every paper and question here is SYNTHETIC test data.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockNavigate = jest.fn();
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace, navigate: mockNavigate, back: jest.fn(), canGoBack: () => true }),
  useLocalSearchParams: () => mockParams,
  Redirect: ({ href }: { href: string }) => `redirect:${href}`,
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/lib/haptics', () => ({ haptic: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn(), error: jest.fn() } }));
jest.mock('@/components/layout/Screen', () => ({ Screen: ({ header, footer, children }: { header?: unknown; footer?: unknown; children?: unknown }) => <>{header as never}{children as never}{footer as never}</> }));
jest.mock('@/components/smartscan/LatexView', () => ({ LatexView: () => null }));
jest.mock('@/components/moments/PaperEnvelope', () => ({ PaperEnvelopeMoment: () => null }));
jest.mock('@/components/share/ShareCardButton', () => ({ ShareCardButton: () => null }));
const mockTutor = jest.fn();
jest.mock('@/lib/tutor-handoff', () => ({ openTutorWith: (...a: unknown[]) => mockTutor(...a) }));
const mockPdf = jest.fn<(x: unknown) => Promise<unknown>>();
jest.mock('@/hnd/api', () => {
  const actual = jest.requireActual<typeof import('@/hnd/api')>('@/hnd/api');
  return { ...actual, hndApi: { pdf: (x: unknown) => mockPdf(x), papers: async () => ({ items: [], next: null }) } };
});
const mockFind = jest.fn<(...a: unknown[]) => Promise<unknown>>();
jest.mock('@/library/api', () => {
  const actual = jest.requireActual<typeof import('@/library/api')>('@/library/api');
  return { ...actual, libraryApi: { papers: (...a: unknown[]) => mockFind(...a) } };
});
let mockLocal: { ready: boolean; papers: LocalPaper[]; queue: []; error: null };
jest.mock('@/library/runtime', () => ({
  libraryManager: async () => ({}),
  useLocalLibrary: () => mockLocal,
  useLibraryLive: (select: (s: { version: number; progress: Record<string, unknown> }) => unknown) => select({ version: 0, progress: {} }),
}));
const mockTopics = ['Sets', 'Graphs'];
const mockPractice: PastPaper = {
  id: 'ai-1', academicPath: 'HND', subjectId: 'hnd-swe-math', subject: 'Mathematics', year: 2099, paper: 1, label: 'Practice Paper 1', title: 'SYNTHETIC', durationMin: 20, difficulty: 'Medium', free: true, ai: true, createdAt: 1,
  questions: Array.from({ length: 4 }, (_, i) => ({ id: `q${i}`, prompt: `SYNTHETIC question ${i + 1}?`, options: ['right', 'wrong', 'other'], correct: 0, explanation: [{ text: `because ${i + 1}` }], xp: 10, topic: mockTopics[i % 2] })),
} as PastPaper;
jest.mock('@/data/past-questions', () => {
  const actual = jest.requireActual<typeof import('@/data/past-questions')>('@/data/past-questions');
  return { ...actual, getPaper: (_p: string, id?: string) => (id === 'ai-1' ? mockPractice : undefined) };
});

const lib = (id: string, extra: Partial<LibraryPaper> = {}): LibraryPaper => ({
  id, academicPath: 'HND', subjectId: null, subject: 'Discrete Mathematics', subjectCode: null, specialtyIds: [], year: 2025, session: null, paperNumber: '1',
  kind: 'question_paper', language: 'en', title: `SYNTHETIC ${id}`, description: null, pages: 4, bytes: 1000, md5: 'a'.repeat(32), access: 'free', version: 1, publishedAt: null, enhanced: false, ...extra,
});
const local = (p: LibraryPaper): LocalPaper => ({ paper: p, academicPath: 'HND', fileName: 'x.pdf', downloadedAt: 1, lastOpenedAt: null, lastPage: null, pageCount: null });

const textOf = (node: ReactTestInstance | string): string => (typeof node === 'string' ? node : node.children.map(textOf).join(' '));
let tree: ReactTestRenderer | null = null;
const flush = async () => {
  for (let i = 0; i < 5; i++) await act(async () => undefined);
};
const show = async (el: React.ReactElement) => {
  await act(async () => {
    tree = create(el);
  });
  await flush();
};
const text = () => textOf(tree!.root).replace(/\s+/g, ' ');
const press = async (label: string | RegExp) => {
  const fits = (n: ReactTestInstance) => [n.props.accessibilityLabel, n.props.label].some((x) => typeof x === 'string' && (typeof label === 'string' ? x === label : label.test(x)));
  const hit = tree!.root.findAll((n) => typeof n.props.onPress === 'function' && fits(n));
  if (!hit.length) throw new Error(`nothing to press called "${label}"`);
  await act(async () => hit[0].props.onPress());
  await flush();
};
const wait = async (ms: number) => {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
  await flush();
};

beforeEach(() => {
  jest.useFakeTimers();
  for (const f of [mockPush, mockReplace, mockNavigate, mockTutor, mockPdf, mockFind]) (f as jest.Mock).mockReset();
  mockFind.mockResolvedValue({ items: [], next: null });
  mockParams = {};
  mockLocal = { ready: true, papers: [], queue: [], error: null };
  useAcademicStore.setState({ profile: { path: 'HND', subjects: [] }, epoch: 1 } as never);
  usePaperWork.setState({ papers: {} });
  useShelfCache.setState({ path: null, specialty: null, items: [] });
  useHndSelection.setState({ chosen: [] });
});
afterEach(() => {
  act(() => tree?.unmount());
  tree = null;
  jest.useRealTimers();
  useSettingsStore.setState({ language: 'en' });
});

describe('sitting a paper', () => {
  it('starts the clock the student chose, then opens the paper at its first page', async () => {
    mockLocal.papers = [local(lib('p1'))];
    mockParams = { id: 'p1' };
    await show(<PaperSitScreen />);
    expect(text()).toContain('Look at the front page for the time allowed.');
    await press('1 h 30');
    await press('Break the seal and start');
    await wait(1200);
    expect(usePaperWork.getState().papers.p1.sitting?.limit).toBe(5400);
    expect(mockReplace).toHaveBeenCalledWith({ pathname: '/paper-reader', params: { id: 'p1', page: '1' } });
  });

  it('has nothing to start for a paper that is not on the phone', async () => {
    mockParams = { id: 'gone' };
    await show(<PaperSitScreen />);
    expect(text()).toContain('This paper is not on your phone');
    expect(text()).not.toContain('Break the seal');
  });
});

describe('a finished paper', () => {
  it('shows what was done with no score, and hands the hard questions to Ollie', async () => {
    mockLocal.papers = [local(lib('p1'))];
    mockParams = { id: 'p1' };
    const w = usePaperWork.getState();
    w.setQuestions('p1', ['1', '2', '3'].map((n) => ({ key: n, number: n, text: `SYNTHETIC text ${n}`, marks: 5, page: 1, scanId: null, math: false })));
    w.tick('p1', '1');
    w.start('p1', 7200, Date.now() - 5_880_000);
    w.finish('p1');
    await show(<PaperDoneScreen />);
    expect(text()).toContain('1 / 3');
    expect(text()).toContain('1 h 38');
    expect(text()).toContain('None, I am happy with it');
    await press('Question 2');
    await press('Practise it with Ollie');
    expect(mockTutor).toHaveBeenCalledWith(expect.stringContaining('SYNTHETIC text 2'));
    expect(mockTutor).not.toHaveBeenCalledWith(expect.stringContaining('SYNTHETIC text 1'));
  });
});

describe('search', () => {
  it('finds saved papers with no connection', async () => {
    mockFind.mockRejectedValue(new Error('offline'));
    mockLocal.papers = [local(lib('p1')), local(lib('p2', { subject: 'Accounting', year: 2024 }))];
    await show(<PaperSearchScreen />);
    await act(async () => tree!.root.findAll((n) => typeof n.props.onChangeText === 'function')[0].props.onChangeText('discrete'));
    await wait(500);
    expect(text()).toContain('Discrete Mathematics 2025');
    expect(text()).not.toContain('Accounting');
  });
});

describe('a practice paper', () => {
  const finish = (answers: number[]) => usePapersStore.setState({ last: { paperId: 'ai-1', answers, correct: answers.filter((a) => a === 0).length, total: 4, seconds: 725 } as never });

  it('says right, wrong and empty, and goes to the mistakes', async () => {
    finish([0, 1, 0, -1]);
    await show(<PaperResultsScreen />);
    expect(text()).toContain('12:05');
    expect(text()).toContain('To work on: Graphs');
    await press('Fix these 2 now');
    expect(mockPush).toHaveBeenCalledWith('/paper-fix');
    await press(/See my answers/);
    expect(text()).toContain('You left this one empty.');
    expect(text()).toContain('because 4');
  });

  it('has nothing to fix after a perfect paper', async () => {
    finish([0, 0, 0, 0]);
    await show(<PaperResultsScreen />);
    expect(text()).toContain('Every answer is right!');
    expect(text()).not.toContain('Fix');
  });

  it('goes through the mistakes one by one, then says it is over', async () => {
    finish([0, 1, 0, -1]);
    await show(<PaperFixScreen />);
    expect(text()).toContain('Fix 1 of 2');
    expect(text()).toContain('SYNTHETIC question 2?');
    expect(text()).toContain('because 2');
    await press('Try one like it');
    expect(mockTutor).toHaveBeenCalledWith(expect.stringContaining('SYNTHETIC question 2?'));
    await press('Next mistake');
    await wait(500);
    expect(text()).toContain('Fix 2 of 2');
    expect(text()).toContain('You left this one empty.');
    await press('That was the last one');
    await wait(500);
    expect(text()).toContain('You went through them all');
  });
});

describe('my own paper', () => {
  const pick = (n: string) => ({ id: `h${n}`, examId: 'e1', number: n, preview: `SYNTHETIC ${n}`, source: 'Discrete Mathematics 2025' });

  it('prints the chosen questions in the order asked for, and prints again after a change', async () => {
    useHndSelection.setState({ chosen: [pick('1'), pick('2')] });
    mockPdf.mockResolvedValue({ url: 'https://example.test/x.pdf', expiresAt: new Date(Date.now() + 900_000).toISOString() });
    await show(<MyPaperScreen />);
    expect(text()).toContain('it is not an official exam paper');
    await press('My order');
    await press(/up.*2|2.*up/i);
    await press('Print my paper');
    expect(mockPdf).toHaveBeenCalledWith({ kind: 'selection', questionIds: ['h2', 'h1'] });
    expect(text()).toContain('Open it');
    await press('By paper');
    expect(text()).toContain('Print my paper');
  });

  it('says when Premium is needed', async () => {
    const { HndError } = jest.requireActual<typeof import('@/hnd/api')>('@/hnd/api');
    useHndSelection.setState({ chosen: [pick('1')] });
    mockPdf.mockRejectedValue(new HndError(402, 'premium_required', 'x'));
    await show(<MyPaperScreen />);
    await press('Print my paper');
    expect(text()).toContain('Making your own paper comes with Premium.');
    await press('See Premium');
    expect(mockPush).toHaveBeenCalledWith('/premium');
  });
});
