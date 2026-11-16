import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import { Alert } from 'react-native';

import StudyLibraryScreen from '@/app/study-library';
import type { PastPaper } from '@/data/past-questions';
import { bytesUsed, officialEntries, pdfEntries, usedShare } from '@/exam-centre/library';
import type { LibraryPaper } from '@/library/api';
import type { LocalPaper, QueueItem } from '@/library/db';
import { parseReport } from '@/server/reports';
import { usePremiumStore } from '@/premium/store';
import { useAcademicStore } from '@/store/academic';
import { useAiPapers } from '@/store/ai-papers';
import { usePapersStore } from '@/store/papers';
import { useSettingsStore } from '@/store/settings';

// Every paper here is SYNTHETIC test data.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: jest.fn(), back: jest.fn(), navigate: jest.fn(), canGoBack: () => true }),
  useLocalSearchParams: () => ({}),
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/lib/haptics', () => ({ haptic: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn(), error: jest.fn() } }));
jest.mock('@/components/layout/Screen', () => ({ Screen: ({ header, footer, children }: { header?: unknown; footer?: unknown; children?: unknown }) => <>{header as never}{children as never}{footer as never}</> }));
jest.mock('@/lib/pdf', () => ({ ...jest.requireActual<typeof import('@/lib/pdf')>('@/lib/pdf'), pdfExists: () => true, openPdf: jest.fn(async () => true), deletePdf: jest.fn() }));
const mockCheck = jest.fn<(path: string, ids: string[]) => Promise<unknown>>();
jest.mock('@/library/api', () => ({ ...jest.requireActual<typeof import('@/library/api')>('@/library/api'), libraryApi: { check: (...a: [string, string[]]) => mockCheck(...a) } }));
let mockLocal: { ready: boolean; papers: LocalPaper[]; queue: QueueItem[]; error: string | null };
jest.mock('@/library/runtime', () => ({
  libraryManager: async () => ({ enqueue: jest.fn(), cancel: jest.fn(), retry: jest.fn(), remove: jest.fn() }),
  useLocalLibrary: () => mockLocal,
  freeSpace: () => 5_100_000_000,
  useLibraryLive: (select: (s: { version: number; progress: Record<string, unknown> }) => unknown) => select({ version: 0, progress: { pp_down: { bytesWritten: 300, totalBytes: 1200 } } }),
}));
const mockReport = jest.fn<(input: unknown) => Promise<unknown>>();
jest.mock('@/exams/api', () => ({ ...jest.requireActual<typeof import('@/exams/api')>('@/exams/api'), examsApi: { report: (i: unknown) => mockReport(i) } }));

const paper = (id: string, extra: Partial<LibraryPaper> = {}): LibraryPaper => ({
  id, academicPath: 'GCE_OL', subjectId: 'ol-math', subject: 'Mathematics', subjectCode: '0570', specialtyIds: [], year: 2099, session: 'June', paperNumber: '1',
  kind: 'question_paper', language: 'en', title: `SYNTHETIC ${id}`, description: null, pages: 8, bytes: 2_000_000, md5: 'a'.repeat(32), access: 'free', version: 1, publishedAt: null, enhanced: false, ...extra,
});
const local = (p: LibraryPaper, extra: Partial<LocalPaper> = {}): LocalPaper => ({ paper: p, academicPath: 'GCE_OL', fileName: `${p.id}.v${p.version}.pdf`, downloadedAt: 1, lastOpenedAt: null, lastPage: null, pageCount: null, ...extra });
const queued = (p: LibraryPaper, extra: Partial<QueueItem> = {}): QueueItem => ({ paper: p, academicPath: 'GCE_OL', status: 'queued', attempts: 0, error: null, retryable: true, nextAttemptAt: 0, createdAt: 1, ...extra });
const ai = (id: string): PastPaper => ({
  id, academicPath: 'GCE_OL', subjectId: 'ol-math', subject: 'Mathematics', year: 2099, paper: 1, label: 'Practice Paper 1', title: 'SYNTHETIC', durationMin: 20, difficulty: 'Medium', free: true,
  questions: [{ id: `${id}-q0`, prompt: 'SYNTHETIC?', options: ['A', 'B'], correct: 0, explanation: [{ text: 'x' }], xp: 10 }], ai: true, createdAt: 1,
});

describe('what the library lists', () => {
  it('puts papers still downloading first, then downloads by when they were last used, with updates and withdrawals', () => {
    const list = officialEntries(
      [local(paper('pp_old'), { downloadedAt: 1 }), local(paper('pp_recent'), { downloadedAt: 2, lastOpenedAt: 9 }), local(paper('pp_gone'), { downloadedAt: 3 })],
      [queued(paper('pp_wait')), queued(paper('pp_recent'))],
      { pp_old: { id: 'pp_old', status: 'published', version: 3 }, pp_gone: { id: 'pp_gone', status: 'gone' } },
    );
    expect(list.map((e) => e.paper.id)).toEqual(['pp_wait', 'pp_recent', 'pp_gone', 'pp_old']);
    expect(list[0].onPhone).toBe(false);
    expect(list.find((e) => e.paper.id === 'pp_old')!.paper.version).toBe(3);
    expect(list.find((e) => e.paper.id === 'pp_gone')!.gone).toBe(true);
  });

  it('lists Ollie\'s PDFs newest first, and adds up the space', () => {
    const pdfs = pdfEntries({ a1: { bytes: 100_000, at: 1 }, a2: { bytes: 200_000, at: 5 }, missing: { bytes: 9, at: 9 } }, [ai('a1'), ai('a2')]);
    expect(pdfs.map((p) => p.paper.id)).toEqual(['a2', 'a1']);
    expect(bytesUsed([local(paper('pp_1'))], pdfs)).toBe(2_300_000);
    expect(usedShare(0, 1000)).toBe(0);
    expect(usedShare(10, 1_000_000)).toBe(2);
    expect(usedShare(500, 500)).toBe(50);
    expect(usedShare(5, null)).toBe(2);
  });

  it('takes a report only with a known source and reason, and a safe reference', () => {
    expect(parseReport({ source: 'official', ref: 'pp_1', reason: 'missing_pages', note: '  Page\n4 blank ', title: 'Paper' })).toEqual({ source: 'official', ref: 'pp_1', reason: 'missing_pages', note: 'Page 4 blank', title: 'Paper' });
    expect(parseReport({ source: 'ai', ref: 'job-1#job-1:q0-0', reason: 'wrong_answer' })).toMatchObject({ ref: 'job-1#job-1:q0-0', note: '' });
    expect(parseReport({ source: 'forum', ref: 'x', reason: 'other' })).toBeNull();
    expect(parseReport({ source: 'official', ref: 'a b', reason: 'other' })).toBeNull();
    expect(parseReport({ source: 'official', ref: 'pp_1', reason: 'boring' })).toBeNull();
  });
});

/* ------------------------------------------------------------------------------------------------ the screen */

const textOf = (node: ReactTestInstance | string): string => (typeof node === 'string' ? node : node.children.map(textOf).join(''));
const label = (n: ReactTestInstance) => textOf(n).replace(/[-]/g, '');
const flush = async () => {
  for (let i = 0; i < 6; i++) await act(async () => undefined);
};
let tree: ReactTestRenderer | null = null;
const render = async () => {
  await act(async () => {
    tree = create(<StudyLibraryScreen />);
  });
  await flush();
  return tree!;
};

beforeEach(() => {
  mockPush.mockClear();
  mockReport.mockReset();
  mockReport.mockResolvedValue({ ok: true, already: false });
  mockCheck.mockResolvedValue([{ id: 'pp_done', status: 'published', version: 2 }]);
  mockLocal = { ready: true, papers: [local(paper('pp_done'))], queue: [queued(paper('pp_down'), { status: 'downloading' })], error: null };
  usePremiumStore.getState().reset();
  useSettingsStore.setState({ language: 'en' });
  useAcademicStore.setState({ profile: { path: 'GCE_OL', subjects: ['ol-math'] }, epoch: 1 });
  useAiPapers.setState({ papers: { a1: ai('a1') } });
  usePapersStore.setState({ best: {}, sessions: {}, saved: ['a1'], downloads: { a1: { bytes: 300_000, at: 2 } } });
});
afterEach(async () => {
  await act(async () => tree?.unmount());
  tree = null;
  jest.restoreAllMocks();
});

describe('My Study Library', () => {
  it('shows the space used, every download with its source and state, and a waiting update', async () => {
    const r = await render();
    const text = textOf(r.root);
    expect(text).toContain('2.3 MB used by BoshPlus');
    expect(text).toContain('5.1 GB free');
    expect(text).toContain('SYNTHETIC pp_down');
    expect(text).toContain('25%');
    expect(text).toContain('SYNTHETIC pp_done');
    expect(text).toContain('Official past paper');
    expect(text).toContain("Ollie's papers as PDF");
    expect(text).toContain('AI practice · not an official paper');
    expect(mockCheck).toHaveBeenCalledWith('GCE_OL', ['pp_done']);
    expect(text).toMatch(/update|newer|corrected/i);
  });

  it('lists the saved papers on their own tab', async () => {
    const r = await render();
    await act(async () => r.root.findAll((n) => typeof n.props.onPress === 'function' && label(n) === 'Saved (1)')[0].props.onPress());
    expect(textOf(r.root)).toContain('Mathematics · Practice Paper 1');
  });

  it('reports a problem with a downloaded paper', async () => {
    const r = await render();
    jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons) => buttons?.find((b) => b.text === 'Report a problem')?.onPress?.());
    const row = r.root.findAll((n) => typeof n.props.onLongPress === 'function' && typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.startsWith('SYNTHETIC pp_done'))[0];
    await act(async () => row.props.onLongPress());
    expect(textOf(r.root)).toContain('Pages are missing or unreadable');
    await act(async () => r.root.findAll((n) => n.props.accessibilityRole === 'radio' && label(n) === 'Pages are missing or unreadable')[0].props.onPress());
    await act(async () => r.root.findAll((n) => typeof n.props.onChangeText === 'function' && n.props.multiline)[0].props.onChangeText('Page 4 is blank'));
    await act(async () => r.root.findAll((n) => typeof n.props.onPress === 'function' && label(n) === 'Send report')[0].props.onPress());
    await flush();
    expect(mockReport).toHaveBeenCalledWith({ source: 'official', ref: 'pp_done', reason: 'missing_pages', note: 'Page 4 is blank', title: 'SYNTHETIC pp_done' });
    expect(textOf(r.root)).toContain('Thank you!');
  });

  it('says when nothing is downloaded yet', async () => {
    mockLocal = { ready: true, papers: [], queue: [], error: null };
    usePapersStore.setState({ downloads: {} });
    const r = await render();
    expect(textOf(r.root)).toContain('Nothing downloaded yet.');
  });
});
