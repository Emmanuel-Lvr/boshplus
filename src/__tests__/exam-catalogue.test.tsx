import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import ExamPaperScreen from '@/app/exam-paper';
import { ExamCatalogue } from '@/components/exam-centre/ExamCatalogue';
import type { PastPaper } from '@/data/past-questions';
import { filtersFor, recallPaper, rememberPaper, searchTerm, sourceFrom, sourcesFor } from '@/exam-centre/catalogue';
import type { PaperSummary } from '@/hnd/api';
import type { LibraryPaper } from '@/library/api';
import type { LocalPaper, QueueItem } from '@/library/db';
import { usePremiumStore } from '@/premium/store';
import { useAcademicStore } from '@/store/academic';
import { useAiPapers } from '@/store/ai-papers';
import { usePapersStore } from '@/store/papers';
import { useSettingsStore } from '@/store/settings';

// Every paper here is SYNTHETIC test data.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mockPush = jest.fn();
const mockSetParams = jest.fn();
const mockParams: { source?: string; id?: string } = {};
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, setParams: mockSetParams, back: jest.fn(), navigate: jest.fn(), canGoBack: () => true }),
  useLocalSearchParams: () => mockParams,
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/lib/haptics', () => ({ haptic: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn(), error: jest.fn() } }));
jest.mock('@/components/layout/Screen', () => ({ Screen: ({ header, footer, children }: { header?: unknown; footer?: unknown; children?: unknown }) => <>{header as never}{children as never}{footer as never}</> }));

const mockLibrary = {
  facets: jest.fn<(path: string) => Promise<unknown>>(),
  papers: jest.fn<(path: string, filters: unknown, cursor?: string | null) => Promise<unknown>>(),
};
const mockHnd = { papers: jest.fn<(filters: unknown, cursor?: string | null) => Promise<unknown>>() };
const mockManager = { enqueue: jest.fn(async () => true), cancel: jest.fn(async () => undefined), retry: jest.fn(async () => undefined), remove: jest.fn(async () => undefined) };
let mockLocal: { ready: boolean; papers: LocalPaper[]; queue: QueueItem[]; error: string | null };
jest.mock('@/library/api', () => {
  const actual = jest.requireActual<typeof import('@/library/api')>('@/library/api');
  return { ...actual, libraryApi: { facets: (...a: [string]) => mockLibrary.facets(...a), papers: (...a: [string, unknown, string?]) => mockLibrary.papers(...a) } };
});
jest.mock('@/hnd/api', () => {
  const actual = jest.requireActual<typeof import('@/hnd/api')>('@/hnd/api');
  return { ...actual, hndApi: { papers: (...a: [unknown, string?]) => mockHnd.papers(...a) } };
});
jest.mock('@/library/runtime', () => ({
  libraryManager: async () => mockManager,
  useLocalLibrary: () => mockLocal,
  useLibraryLive: (select: (s: { version: number; progress: Record<string, unknown> }) => unknown) => select({ version: 0, progress: {} }),
}));

const official = (id: string, extra: Partial<LibraryPaper> = {}): LibraryPaper => ({
  id, academicPath: 'HND', subjectId: null, subject: 'Accounting', subjectCode: null, specialtyIds: [], year: 2099, session: 'June', paperNumber: '1',
  kind: 'question_paper', language: 'en', title: `SYNTHETIC ${id}`, description: null, pages: 8, bytes: 1_200_000, md5: 'a'.repeat(32), access: 'free', version: 1, publishedAt: null, enhanced: false, ...extra,
});
const typed = (id: string): PaperSummary => ({
  id, year: 2098, session: 'June', specialty: null, specialtyCodes: [], subject: 'Statistics', subjectCode: null, paperNumber: '1', paperType: null, duration: null, durationMinutes: 120, totalMarks: 100, questionCount: 6, language: 'en',
} as PaperSummary);
const ai = (id: string): PastPaper => ({
  id, academicPath: 'HND', subjectId: 'hnd-swe-math', subject: 'Mathematics', year: 2099, paper: 1, label: 'Practice Paper 1', title: `SYNTHETIC ${id}`, durationMin: 20, difficulty: 'Medium', free: true,
  questions: Array.from({ length: 10 }, (_, i) => ({ id: `${id}-q${i}`, prompt: 'SYNTHETIC?', options: ['a', 'b'], correct: 0, explanation: [{ text: 'SYNTHETIC' }], xp: 10 })), ai: true, createdAt: 1,
});

const textOf = (node: ReactTestInstance | string): string => (typeof node === 'string' ? node : node.children.map(textOf).join(''));
const flush = async () => {
  for (let i = 0; i < 5; i++) await act(async () => undefined);
};
let tree: ReactTestRenderer | null = null;
const render = async (el: React.ReactElement) => {
  await act(async () => {
    tree = create(el);
  });
  await act(async () => {
    jest.advanceTimersByTime(500);
  });
  await flush();
  return tree!;
};
const press = (r: ReactTestRenderer, match: (n: ReactTestInstance) => boolean) => {
  const found = r.root.findAll((n) => typeof n.props.onPress === 'function' && match(n))[0];
  if (!found) throw new Error('nothing to press');
  act(() => {
    found.props.onPress();
  });
};

describe('the catalogue rules', () => {
  it('offers typed papers to HND students only', () => {
    expect(sourcesFor('HND')).toEqual(['ai', 'official', 'typed']);
    expect(sourcesFor('GCE_OL')).toEqual(['ai', 'official']);
    expect(filtersFor('BTS')).toEqual(['all', 'ai', 'official', 'phone']);
    expect(sourceFrom('GCE_AL', 'typed')).toBe('all');
    expect(sourceFrom('HND', 'typed')).toBe('typed');
    expect(sourceFrom('HND', undefined)).toBe('all');
  });

  it('searches from two characters', () => {
    expect(searchTerm(' a ')).toBeUndefined();
    expect(searchTerm(' ac ')).toBe('ac');
  });

  it('hands a paper to its page, and forgets the oldest past a limit', () => {
    rememberPaper(official('keep'));
    expect(recallPaper('keep')?.title).toBe('SYNTHETIC keep');
    for (let i = 0; i < 200; i++) rememberPaper(official(`fill_${i}`));
    expect(recallPaper('keep')).toBeUndefined();
    expect(recallPaper(undefined)).toBeUndefined();
  });
});

beforeEach(() => {
  jest.useFakeTimers();
  mockPush.mockClear();
  mockSetParams.mockClear();
  delete mockParams.source;
  delete mockParams.id;
  for (const f of [...Object.values(mockLibrary), ...Object.values(mockHnd), ...Object.values(mockManager)]) (f as jest.Mock).mockClear();
  mockLocal = { ready: true, papers: [], queue: [], error: null };
  usePremiumStore.getState().reset();
  useSettingsStore.setState({ language: 'en' });
  useAcademicStore.setState({ profile: { path: 'HND', subjects: [] }, epoch: 1 });
  useAiPapers.setState({ papers: { a1: ai('a1') } });
  usePapersStore.setState({ best: { a1: { correct: 6, total: 10 } }, sessions: {}, saved: [], downloads: {} });
  mockLibrary.facets.mockResolvedValue({ total: 2, subjects: [], years: [2099, 2098], kinds: ['question_paper', 'marking_scheme'], languages: ['en'] });
  mockLibrary.papers.mockResolvedValue({ items: [official('o1'), official('o2'), official('o3'), official('o4')], next: null });
  mockHnd.papers.mockResolvedValue({ items: [typed('t1')], next: null });
});
afterEach(() => {
  act(() => tree?.unmount());
  tree = null;
  jest.useRealTimers();
});

describe('Exams', () => {
  it('shows every source under All, each part saying where it comes from, three official papers at most', async () => {
    const r = await render(<ExamCatalogue />);
    const text = textOf(r.root);
    expect(text).toContain('Official past papers');
    expect(text).toContain('Typed past papers');
    expect(text).toContain('Ollie’s papers');
    expect(text).toContain('SYNTHETIC o3');
    expect(text).not.toContain('SYNTHETIC o4');
    expect(text).toContain('Real HND papers typed up question by question.');
    expect(text).toContain('AI practice, not official papers.');
    // Each cover says it to a screen reader too.
    expect(r.root.findAll((n) => /AI practice · not an official paper/.test(n.props.accessibilityLabel ?? '')).length).toBeGreaterThan(0);
    expect(text).toContain('Best 60%');
    expect(mockLibrary.papers.mock.calls[0][0]).toBe('HND');
  });

  it('leaves typed papers out for students who are not on HND', async () => {
    useAcademicStore.setState({ profile: { path: 'GCE_AL', subjects: [] }, epoch: 1 });
    const r = await render(<ExamCatalogue />);
    expect(textOf(r.root)).not.toContain('Typed past papers');
    expect(mockHnd.papers).not.toHaveBeenCalled();
  });

  it('sends a search to each source', async () => {
    const r = await render(<ExamCatalogue />);
    const input = r.root.findAll((n) => typeof n.props.onChangeText === 'function')[0];
    act(() => input.props.onChangeText('acc'));
    await act(async () => {
      jest.advanceTimersByTime(500);
    });
    await flush();
    expect(mockLibrary.papers).toHaveBeenLastCalledWith('HND', { q: 'acc' });
    expect(mockHnd.papers).toHaveBeenLastCalledWith({ q: 'acc' });
  });

  it('opens a source from See all, an official paper on its own page, and a typed paper in the typed reader', async () => {
    const r = await render(<ExamCatalogue />);
    press(r, (n) => n.props.accessibilityLabel === 'See all: Official past papers');
    expect(mockSetParams).toHaveBeenCalledWith({ source: 'official' });
    press(r, (n) => typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.startsWith('SYNTHETIC o1'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/exam-paper', params: { id: 'o1' } });
    expect(recallPaper('o1')?.title).toBe('SYNTHETIC o1');
    press(r, (n) => typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.includes('Statistics'));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/hnd-paper', params: { id: 't1' } });
  });

  it('lists every official paper with year and type filters when that source is chosen', async () => {
    mockParams.source = 'official';
    const r = await render(<ExamCatalogue />);
    const text = textOf(r.root);
    expect(text).toContain('SYNTHETIC o4');
    expect(text).toContain('2098');
    expect(text).toContain('Marking guide');
    expect(text).not.toContain('AI practice');
  });

  it('says the official papers are unreachable offline without hiding the other sources', async () => {
    const { LibraryError } = jest.requireActual<typeof import('@/library/api')>('@/library/api');
    mockLibrary.papers.mockRejectedValue(new LibraryError(0, 'offline', 'offline'));
    const r = await render(<ExamCatalogue />);
    const text = textOf(r.root);
    expect(text).toContain('You are offline. Official papers you downloaded are under On this phone.');
    expect(text).toContain('HND 2098 · Statistics');
  });
});

describe('On this phone', () => {
  const kept = (id: string): LocalPaper => ({ paper: official(id), academicPath: 'HND', fileName: `${id}.pdf`, downloadedAt: 1, lastOpenedAt: null, lastPage: null, pageCount: null });

  it('lists the papers saved on this phone without asking the server', async () => {
    mockParams.source = 'phone';
    mockLocal = { ready: true, papers: [kept('k1')], queue: [], error: null };
    const r = await render(<ExamCatalogue />);
    expect(textOf(r.root)).toContain('SYNTHETIC k1');
    expect(textOf(r.root)).toContain('Saved');
    expect(mockLibrary.papers).not.toHaveBeenCalled();
    press(r, (n) => typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.startsWith('My Study Library'));
    expect(mockPush).toHaveBeenCalledWith('/study-library');
  });

  it('points to the official papers when nothing is saved', async () => {
    mockParams.source = 'phone';
    const r = await render(<ExamCatalogue />);
    expect(textOf(r.root)).toContain('Nothing downloaded yet.');
    press(r, (n) => n.props.accessibilityLabel === 'Find official papers');
    expect(mockSetParams).toHaveBeenCalledWith({ source: 'official' });
  });

  it('saves an official paper from its row', async () => {
    const r = await render(<ExamCatalogue />);
    press(r, (n) => n.props.accessibilityLabel === 'Download: SYNTHETIC o1');
    await flush();
    expect(mockManager.enqueue).toHaveBeenCalled();
  });
});

describe('an official paper’s page', () => {
  it('shows where the paper comes from and downloads it', async () => {
    rememberPaper(official('p1', { version: 2 }));
    mockParams.id = 'p1';
    const r = await render(<ExamPaperScreen />);
    const text = textOf(r.root);
    expect(text).toContain('Official past paper');
    expect(text).toContain('We checked this paper before we added it.');
    expect(text).toContain('This is a corrected copy (version 2).');
    expect(text).toContain('Free for everyone');
    press(r, (n) => n.props.accessibilityRole === 'button' && textOf(n).includes('Save to my phone'));
    await flush();
    expect(mockManager.enqueue).toHaveBeenCalled();
  });

  it('sends a student without Premium to Premium for a Premium paper', async () => {
    rememberPaper(official('p2', { access: 'premium' }));
    mockParams.id = 'p2';
    const r = await render(<ExamPaperScreen />);
    expect(textOf(r.root)).toContain('Included with Premium');
    press(r, (n) => n.props.accessibilityRole === 'button' && /Premium/.test(textOf(n)) && !/Included/.test(textOf(n)));
    expect(mockPush).toHaveBeenCalledWith('/premium');
  });

  it('says so when an old link points at a paper it cannot find', async () => {
    mockParams.id = 'gone';
    const r = await render(<ExamPaperScreen />);
    expect(textOf(r.root)).toContain('This paper is not on this phone.');
  });
});
