import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import LibraryScreen from '@/app/(tabs)/paper-library';
import ReaderScreen from '@/app/paper-reader';
import type { LibraryPaper } from '@/library/api';
import type { LocalPaper, QueueItem } from '@/library/db';
import { canRead, rowState } from '@/library/state';
import { useShelfCache } from '@/library/useShelf';
import { usePaperWork } from '@/library/work';
import { usePremiumStore } from '@/premium/store';
import { useAcademicStore } from '@/store/academic';
import { useSettingsStore } from '@/store/settings';

// All papers here are SYNTHETIC test data.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mockPush = jest.fn();
let mockParams: { id?: string; view?: string; sheet?: string } = {};
const mockSetParams = jest.fn();
const mockNavigate = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, setParams: mockSetParams, back: jest.fn(), replace: jest.fn(), navigate: mockNavigate, canGoBack: () => true }),
  useLocalSearchParams: () => mockParams,
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/components/layout/Screen', () => ({ Screen: ({ header, footer, children }: { header?: unknown; footer?: unknown; children?: unknown }) => <>{header as never}{children as never}{footer as never}</> }));
jest.mock('@/lib/haptics', () => ({ haptic: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn() } }));

const paper = (id: string, extra: Partial<LibraryPaper> = {}): LibraryPaper => ({
  id, academicPath: 'GCE_OL', subjectId: 'ol-math', subject: 'Mathematics', subjectCode: '0570', specialtyIds: [], year: 2099, session: 'June', paperNumber: '1',
  kind: 'question_paper', language: 'en', title: `SYNTHETIC ${id}`, description: null, pages: 8, bytes: 1_200_000, md5: 'a'.repeat(32), access: 'free', version: 1, publishedAt: null, enhanced: false, ...extra,
});
const local = (p: LibraryPaper, extra: Partial<LocalPaper> = {}): LocalPaper => ({ paper: p, academicPath: 'GCE_OL', fileName: `${p.id}.v${p.version}.pdf`, downloadedAt: 1, lastOpenedAt: null, lastPage: null, pageCount: null, ...extra });
const queued = (p: LibraryPaper, extra: Partial<QueueItem> = {}): QueueItem => ({ paper: p, academicPath: 'GCE_OL', status: 'queued', attempts: 0, error: null, retryable: true, nextAttemptAt: 0, createdAt: 1, ...extra });

describe('what a paper\'s button does', () => {
  const p = paper('pp_a_1');
  it('downloads, locks or reads', () => {
    expect(rowState(p, undefined, undefined, undefined, false).kind).toBe('download');
    expect(rowState(paper('pp_a_2', { access: 'premium' }), undefined, undefined, undefined, false).kind).toBe('locked');
    expect(rowState(paper('pp_a_2', { access: 'premium' }), undefined, undefined, undefined, true).kind).toBe('download');
    expect(rowState(p, local(p), undefined, undefined, false).kind).toBe('read');
  });
  it('shows progress, waiting and failure', () => {
    expect(rowState(p, undefined, queued(p, { status: 'downloading' }), { bytesWritten: 300, totalBytes: 1200 }, false)).toEqual({ kind: 'downloading', pct: 25 });
    // Some phones report byte counts as BigInt: mixing them with numbers used to crash the library screen.
    expect(rowState(p, undefined, queued(p, { status: 'downloading' }), { bytesWritten: BigInt(480) as never, totalBytes: BigInt(1200) as never }, false)).toEqual({ kind: 'downloading', pct: 40 });
    expect(rowState(p, undefined, queued(p, { attempts: 2, error: 'Waiting for a connection.' }), undefined, false)).toEqual({ kind: 'waiting', note: 'Waiting for a connection.' });
    expect(rowState(p, undefined, queued(p, { status: 'failed', error: 'No space', retryable: false }), undefined, false)).toEqual({ kind: 'failed', message: 'No space', retryable: false });
  });
  it('offers a newer copy, and keeps an expired Premium copy closed', () => {
    expect(rowState(paper('pp_a_1', { version: 2 }), local(p), undefined, undefined, false).kind).toBe('update');
    const prem = paper('pp_a_3', { access: 'premium' });
    expect(rowState(prem, local(prem), undefined, undefined, false).kind).toBe('expired');
    expect(canRead(local(prem), false)).toBe(false);
    expect(canRead(local(prem), true)).toBe(true);
    expect(canRead(local(p), false)).toBe(true);
  });
});

/* ------------------------------------------------------------------------------------------------ screens */

const mockApi = {
  facets: jest.fn<(path: string) => Promise<unknown>>(),
  papers: jest.fn<(path: string, filters: unknown, cursor?: string | null) => Promise<unknown>>(),
  check: jest.fn<(path: string, ids: string[]) => Promise<unknown>>(),
  link: jest.fn(),
};
const mockManager = {
  enqueue: jest.fn(async (_paper: LibraryPaper, _path: string) => true),
  cancel: jest.fn(async () => undefined),
  retry: jest.fn(async () => undefined),
  remove: jest.fn(async () => undefined),
  local: jest.fn<(path: string, id: string) => Promise<LocalPaper | null>>(),
  fileExists: jest.fn(() => true),
  uri: jest.fn((name: string) => `file:///docs/library/${name}`),
  opened: jest.fn(async (_id: string) => undefined),
  savePage: jest.fn(async () => undefined),
};
let mockLocal: { ready: boolean; papers: LocalPaper[]; queue: QueueItem[]; error: string | null };
jest.mock('@/library/api', () => {
  const actual = jest.requireActual<typeof import('@/library/api')>('@/library/api');
  // Each call goes to `mockApi` when it is made: the factory runs before `mockApi` exists (imports are hoisted).
  const call = (k: keyof typeof mockApi) => (...a: unknown[]) => (mockApi[k] as (...x: unknown[]) => unknown)(...a);
  return { ...actual, libraryApi: { facets: call('facets'), papers: call('papers'), check: call('check'), link: call('link') } };
});
jest.mock('@/library/runtime', () => ({
  libraryManager: async () => mockManager,
  useLocalLibrary: () => mockLocal,
  useLibraryLive: (select: (s: { version: number; progress: Record<string, unknown> }) => unknown) => select({ version: 0, progress: {} }),
}));
jest.mock('@/components/library/PdfReader', () => ({
  readerKind: () => 'native',
  PdfReader: () => null,
}));
// SmartScan in the reader: not scanned yet (its own screens are tested in smartscan-ui.test.tsx).
jest.mock('@/components/smartscan/LatexView', () => ({ LatexView: () => null }));
jest.mock('@/smartscan/api', () => {
  const actual = jest.requireActual<typeof import('@/smartscan/api')>('@/smartscan/api');
  return { ...actual, smartScanApi: { status: jest.fn(async () => ({ doc: null, paper: {} })), questions: jest.fn(), extract: jest.fn() } };
});

const texts = (root: ReactTestInstance) =>
  root
    .findAll((n) => typeof n.props.children === 'string' || (Array.isArray(n.props.children) && n.props.children.every((c: unknown) => typeof c === 'string' || typeof c === 'number')))
    .map((n) => (Array.isArray(n.props.children) ? n.props.children.join('') : n.props.children));
const byLabel = (root: ReactTestInstance, label: string) => root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function');
const flush = async () => {
  for (let i = 0; i < 5; i++) await act(async () => undefined);
};

let tree: ReactTestRenderer | null = null;
beforeEach(() => {
  jest.useFakeTimers();
  for (const f of [...Object.values(mockApi), ...Object.values(mockManager)]) (f as jest.Mock).mockClear();
  for (const f of [mockPush, mockSetParams, mockNavigate]) f.mockClear();
  mockParams = {};
  usePaperWork.setState({ papers: {} });
  useShelfCache.setState({ path: null, specialty: null, items: [] });
  mockLocal = { ready: true, papers: [], queue: [], error: null };
  usePremiumStore.getState().reset();
  useAcademicStore.setState({ profile: { path: 'GCE_OL', subjects: ['ol-math'] }, epoch: 1 });
  mockApi.facets.mockResolvedValue({ total: 3, subjects: [{ id: 'ol-math', name: 'Mathematics', code: '0570', papers: 2 }, { id: 'ol-physics', name: 'Physics', code: '0580', papers: 1 }], years: [2099, 2098], kinds: ['question_paper'], languages: ['en'] });
  mockApi.papers.mockResolvedValue({ items: [paper('pp_free_1'), paper('pp_prem_1', { access: 'premium', title: 'SYNTHETIC premium' })], next: 'abc' });
  mockApi.check.mockResolvedValue([]);
});
afterEach(() => {
  act(() => tree?.unmount());
  tree = null;
  jest.useRealTimers();
  useSettingsStore.setState({ language: 'en' });
});

const pressLabel = async (label: string | RegExp) => {
  const hit = tree!.root.findAll((n) => typeof n.props.onPress === 'function' && (typeof label === 'string' ? n.props.accessibilityLabel === label || n.props.label === label : label.test(n.props.accessibilityLabel ?? n.props.label ?? '')));
  if (!hit.length) throw new Error(`nothing to press called "${label}"`);
  await act(async () => hit[0].props.onPress());
  await flush();
};
const show = async (el: React.ReactElement) => {
  await act(async () => {
    tree = create(el);
  });
  await flush();
};

describe('the shelf', () => {
  it('asks only for the student\'s path and stands every paper on its subject\'s shelf', async () => {
    await show(<LibraryScreen />);
    expect(mockApi.papers.mock.calls[0][0]).toBe('GCE_OL');
    const t = texts(tree!.root);
    expect(t).toContain('Past papers');
    expect(t).toContain('Mathematics');
    expect(byLabel(tree!.root, 'SYNTHETIC pp_free_1, not on your phone').length).toBeGreaterThan(0);
    expect(byLabel(tree!.root, 'SYNTHETIC premium, part of Premium').length).toBeGreaterThan(0);
    // Four pages were asked for and there is still more: the count says what is saved, not a total it does not know.
    expect(mockApi.papers).toHaveBeenCalledTimes(4);
    expect(t).toContain('0 saved');
    expect(t).toContain('More papers');
  });

  it('counts the papers of a subject once the whole list is known', async () => {
    mockApi.papers.mockResolvedValue({ items: [paper('pp_free_1'), paper('pp_free_2', { year: 2098 })], next: null });
    mockLocal = { ready: true, papers: [local(paper('pp_free_1'))], queue: [], error: null };
    await show(<LibraryScreen />);
    expect(texts(tree!.root)).toContain('1 of 2');
    expect(texts(tree!.root)).not.toContain('More papers');
  });

  it('is in French when the app is in French', async () => {
    useSettingsStore.setState({ language: 'fr' });
    await show(<LibraryScreen />);
    const t = texts(tree!.root);
    for (const french of ['Anciennes épreuves', 'Toutes', 'Sur mon téléphone', 'Plus d’épreuves', '0 sur le téléphone']) expect(t).toContain(french);
    for (const english of ['Past papers', 'All papers', 'On my phone', 'More papers']) expect(t).not.toContain(english);
  });

  it('opens a paper\'s own page from its booklet', async () => {
    await show(<LibraryScreen />);
    await pressLabel(/^SYNTHETIC pp_free_1/);
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/exam-paper', params: { id: 'pp_free_1' } });
  });

  it('carries on with the paper being read, at its page', async () => {
    mockLocal = { ready: true, papers: [local(paper('pp_free_1'), { lastOpenedAt: 5, lastPage: 3, pageCount: 8 })], queue: [], error: null };
    await show(<LibraryScreen />);
    await pressLabel(/^Carry on: Mathematics.2099. Page 3 of 8/);
    expect(mockPush).toHaveBeenCalledWith(expect.objectContaining({ pathname: '/paper-reader' }));
  });

  it('keeps the saved papers on the shelf with no connection, and says so', async () => {
    const { LibraryError } = jest.requireActual<typeof import('@/library/api')>('@/library/api');
    mockApi.papers.mockRejectedValue(new LibraryError(0, 'offline', 'Could not reach the server.'));
    mockLocal = { ready: true, papers: [local(paper('pp_free_1'))], queue: [], error: null };
    await show(<LibraryScreen />);
    const t = texts(tree!.root);
    expect(t).toContain('No internet');
    expect(t).toContain('1 open');
    expect(byLabel(tree!.root, 'SYNTHETIC pp_free_1, on your phone').length).toBeGreaterThan(0);
  });

  it('"On my phone" says where each paper is up to, and which are closed since Premium ended', async () => {
    mockParams = { view: 'phone' };
    mockLocal = {
      ready: true,
      papers: [local(paper('pp_free_1'), { lastOpenedAt: 5, lastPage: 3, pageCount: 8 }), local(paper('pp_free_2')), local(paper('pp_prem_1', { access: 'premium' }))],
      queue: [],
      error: null,
    };
    await show(<LibraryScreen />);
    const t = texts(tree!.root).join('\n');
    expect(t).toContain('On my phone, 3');
    expect(t).toContain('3 of 8');
    expect(t).toContain('Not opened yet');
    expect(t).toContain('1 paper is closed until you renew');
  });

  it('is honest when the library has nothing for this path yet, and offers Ollie\'s papers', async () => {
    mockApi.papers.mockResolvedValue({ items: [], next: null });
    await show(<LibraryScreen />);
    const t = texts(tree!.root);
    expect(t).toContain('No GCE O/L papers yet');
    expect(t.some((x) => x.startsWith('We add a paper only after we have checked'))).toBe(true);
    await pressLabel(/Practise with Ollie/);
    expect(mockNavigate).toHaveBeenCalledWith({ pathname: '/past-questions', params: { section: 'exams', source: 'ai' } });
  });
});

describe('the reader', () => {
  it('keeps an expired Premium paper closed, says nothing is lost and offers Premium', async () => {
    mockParams.id = 'pp_prem_1';
    const prem = local(paper('pp_prem_1', { access: 'premium' }));
    mockManager.local.mockResolvedValue(prem);
    mockLocal = { ready: true, papers: [prem, local(paper('pp_free_1'))], queue: [], error: null };
    await show(<ReaderScreen />);
    expect(mockManager.local).toHaveBeenCalledWith('GCE_OL', 'pp_prem_1');
    expect(mockManager.opened).not.toHaveBeenCalled();
    const t = texts(tree!.root).join('\n');
    expect(t).toContain('Your Premium has ended');
    expect(t).toContain('Your free paper still opens.');
    expect(t).toContain('your place, your ticks and your stamps are kept');
    await pressLabel('See Premium');
    expect(mockPush).toHaveBeenCalledWith('/premium');
  });

  it('opens a free paper at the saved page, and lets it go to another app from the menu', async () => {
    mockParams.id = 'pp_free_1';
    mockManager.local.mockResolvedValue(local(paper('pp_free_1'), { lastPage: 5, pageCount: 8 }));
    await show(<ReaderScreen />);
    expect(texts(tree!.root)).toContain('Page 5 of 8');
    expect(mockManager.opened).toHaveBeenCalledWith('pp_free_1');
    await pressLabel('More');
    expect(texts(tree!.root)).toContain('Open with another app');
  });

  it('does not let a Premium paper go to another app', async () => {
    mockParams.id = 'pp_prem_1';
    usePremiumStore.getState().setFromServer({ premium: true, source: 'manual', expiresAt: null });
    mockManager.local.mockResolvedValue(local(paper('pp_prem_1', { access: 'premium' })));
    await show(<ReaderScreen />);
    await pressLabel('More');
    expect(texts(tree!.root)).toContain('Search this paper’s questions');
    expect(texts(tree!.root)).not.toContain('Open with another app');
  });

  it('gets a file again when it has gone from the phone, without losing the paper', async () => {
    mockParams.id = 'pp_free_1';
    mockManager.local.mockResolvedValue(local(paper('pp_free_1'), { lastPage: 5, pageCount: 8 }));
    mockManager.fileExists.mockReturnValueOnce(false);
    await show(<ReaderScreen />);
    expect(texts(tree!.root)).toContain('This file is broken');
    await pressLabel('Get it again');
    expect(mockManager.retry).toHaveBeenCalled();
    expect(mockManager.remove).not.toHaveBeenCalled();
  });

  it('says plainly when the paper is not on the phone', async () => {
    mockParams.id = 'pp_gone_1';
    mockManager.local.mockResolvedValue(null);
    await show(<ReaderScreen />);
    expect(texts(tree!.root)).toContain('This paper is not on your phone');
  });
});
