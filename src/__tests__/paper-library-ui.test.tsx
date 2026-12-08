import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import LibraryScreen from '@/app/(tabs)/paper-library';
import ReaderScreen from '@/app/paper-reader';
import type { LibraryPaper } from '@/library/api';
import type { LocalPaper, QueueItem } from '@/library/db';
import { canRead, rowState } from '@/library/state';
import { usePremiumStore } from '@/premium/store';
import { useAcademicStore } from '@/store/academic';
import { useSettingsStore } from '@/store/settings';

// All papers here are SYNTHETIC test data.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mockPush = jest.fn();
const mockParams: { id?: string } = {};
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn(), navigate: jest.fn(), canGoBack: () => true }),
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
  mockPush.mockClear();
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

describe('the library screen', () => {
  it('asks only for the student\'s path and lists the papers with "More papers"', async () => {
    await act(async () => {
      tree = create(<LibraryScreen />);
    });
    await flush();
    expect(mockApi.facets).toHaveBeenCalledWith('GCE_OL');
    expect(mockApi.papers.mock.calls[0][0]).toBe('GCE_OL');
    const t = texts(tree!.root);
    expect(t).toContain('SYNTHETIC pp_free_1');
    expect(t).toContain('SYNTHETIC premium');
    expect(t).toContain('More papers');
  });

  it('is in French when the app is in French, down to each paper\'s line and button', async () => {
    useSettingsStore.setState({ language: 'fr' });
    await act(async () => {
      tree = create(<LibraryScreen />);
    });
    await flush();
    const t = texts(tree!.root);
    for (const french of ['Anciennes épreuves', 'Bibliothèque', 'Sur ce téléphone', 'Toutes les matières', 'Année :', 'Les plus récentes d’abord', 'Plus d’épreuves', 'Premium']) expect(t).toContain(french);
    expect(t.some((line) => line.includes('Mathematics 0570 · Épreuve 1 · June 2099'))).toBe(true);
    expect(byLabel(tree!.root, 'Télécharger').length).toBeGreaterThan(0);
    for (const english of ['Past exam papers', 'Library', 'On this phone', 'All subjects', 'Year:', 'Newest first', 'More papers']) expect(t).not.toContain(english);
  });

  it('downloads a free paper, and sends a free student to Premium for a Premium one', async () => {
    await act(async () => {
      tree = create(<LibraryScreen />);
    });
    await flush();
    await act(async () => byLabel(tree!.root, 'Download')[0].props.onPress());
    await flush();
    expect(mockManager.enqueue).toHaveBeenCalledWith(expect.objectContaining({ id: 'pp_free_1' }), 'GCE_OL');
    await act(async () => byLabel(tree!.root, 'Premium paper: see Premium')[0].props.onPress());
    expect(mockPush).toHaveBeenCalledWith('/premium');
    expect(mockManager.enqueue).toHaveBeenCalledTimes(1);
  });

  it('says so when offline and points to the downloads', async () => {
    const { LibraryError } = jest.requireActual<typeof import('@/library/api')>('@/library/api');
    mockApi.papers.mockRejectedValue(new LibraryError(0, 'offline', 'Could not reach the server.'));
    mockLocal = { ready: true, papers: [local(paper('pp_free_1'), { lastPage: 3, pageCount: 8 })], queue: [], error: null };
    await act(async () => {
      tree = create(<LibraryScreen />);
    });
    await flush();
    expect(texts(tree!.root)).toContain('You are offline. Your downloaded papers are under "On this phone".');
    await act(async () => tree!.root.findAll((n) => n.props.label === 'Open my downloads' && typeof n.props.onPress === 'function')[0].props.onPress());
    await flush();
    const t = texts(tree!.root);
    expect(t).toContain('On this phone · page 3 of 8');
  });

  it('is honest when the library has nothing for this path yet', async () => {
    mockApi.facets.mockResolvedValue({ total: 0, subjects: [], years: [], kinds: [], languages: [] });
    mockApi.papers.mockResolvedValue({ items: [], next: null });
    await act(async () => {
      tree = create(<LibraryScreen />);
    });
    await flush();
    expect(texts(tree!.root).some((s) => s.startsWith('No GCE O/L papers in the library yet. A paper is added only after we have checked'))).toBe(true);
  });
});

describe('the reader', () => {
  it('keeps an expired Premium paper closed and offers Premium', async () => {
    mockParams.id = 'pp_prem_1';
    mockManager.local.mockResolvedValue(local(paper('pp_prem_1', { access: 'premium' })));
    await act(async () => {
      tree = create(<ReaderScreen />);
    });
    await flush();
    expect(mockManager.local).toHaveBeenCalledWith('GCE_OL', 'pp_prem_1');
    expect(texts(tree!.root).some((s) => s.startsWith('This is a Premium paper and your Premium has ended.'))).toBe(true);
  });

  it('opens a free paper at the saved page, with page controls, and lets it go to another app', async () => {
    mockParams.id = 'pp_free_1';
    mockManager.local.mockResolvedValue(local(paper('pp_free_1'), { lastPage: 5, pageCount: 8 }));
    await act(async () => {
      tree = create(<ReaderScreen />);
    });
    await flush();
    expect(texts(tree!.root)).toContain('Page 5 of 8');
    expect(mockManager.opened).toHaveBeenCalledWith('pp_free_1');
    expect(byLabel(tree!.root, 'Open with another app').length).toBe(1);
  });

  it('says plainly when the paper is not on the phone', async () => {
    mockParams.id = 'pp_gone_1';
    mockManager.local.mockResolvedValue(null);
    await act(async () => {
      tree = create(<ReaderScreen />);
    });
    await flush();
    expect(texts(tree!.root)).toContain('This paper is not on your phone. Download it again from the library.');
  });
});
