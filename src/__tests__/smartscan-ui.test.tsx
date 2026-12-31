import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import ReaderScreen from '@/app/paper-reader';
import AdminScreen from '@/app/smartscan-admin';
import QuestionScreen from '@/app/smartscan-question';
import SearchScreen from '@/app/smartscan-search';
import { AskPanel } from '@/components/smartscan/AskPanel';
import { scanPercent } from '@/components/smartscan/ScanParts';
import type { LibraryPaper } from '@/library/api';
import type { LocalPaper } from '@/library/db';
import { fromScan } from '@/library/usePaperQuestions';
import { usePaperWork } from '@/library/work';
import { usePremiumStore } from '@/premium/store';
import { plainMath, splitMath, type AdminDocDetail, type ScanDoc, type ScanPaper, type ScanQuestion } from '@/smartscan/api';
import { useScanFavourites } from '@/smartscan/favourites';
import { useReaderJump } from '@/smartscan/jump';
import { useAcademicStore } from '@/store/academic';

// All papers and questions here are SYNTHETIC test data.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mockPush = jest.fn();
const mockBack = jest.fn();
const mockReplace = jest.fn();
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: mockBack, replace: mockReplace, navigate: jest.fn(), canGoBack: () => true }),
  useLocalSearchParams: () => mockParams,
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/components/library/PdfReader', () => ({ readerKind: () => 'native', PdfReader: () => null }));
jest.mock('@/components/smartscan/LatexView', () => {
  const { createElement } = jest.requireActual<typeof import('react')>('react');
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
  return { LatexView: ({ label }: { label: string }) => createElement(Text, null, label) };
});

const mockScan = {
  status: jest.fn<(...a: unknown[]) => Promise<unknown>>(),
  questions: jest.fn<(...a: unknown[]) => Promise<unknown>>(),
  question: jest.fn<(...a: unknown[]) => Promise<unknown>>(),
  related: jest.fn<(...a: unknown[]) => Promise<unknown>>(),
  search: jest.fn<(...a: unknown[]) => Promise<unknown>>(),
  extract: jest.fn<(...a: unknown[]) => Promise<unknown>>(),
  ask: jest.fn<(...a: unknown[]) => Promise<unknown>>(),
  report: jest.fn<(...a: unknown[]) => Promise<unknown>>(),
};
const mockAdmin = {
  docs: jest.fn<(...a: unknown[]) => Promise<unknown>>(),
  doc: jest.fn<(...a: unknown[]) => Promise<unknown>>(),
  unscanned: jest.fn<(...a: unknown[]) => Promise<unknown>>(),
  save: jest.fn<(...a: unknown[]) => Promise<unknown>>(),
  remove: jest.fn<(...a: unknown[]) => Promise<unknown>>(),
  retry: jest.fn<(...a: unknown[]) => Promise<unknown>>(),
  reprocess: jest.fn<(...a: unknown[]) => Promise<unknown>>(),
  queue: jest.fn<(...a: unknown[]) => Promise<unknown>>(),
};
jest.mock('@/smartscan/api', () => {
  const actual = jest.requireActual<typeof import('@/smartscan/api')>('@/smartscan/api');
  // Looked up on every call: the stand-ins are defined after this factory runs.
  const route = (o: () => Record<string, (...a: unknown[]) => unknown>) => new Proxy({}, { get: (_t, k: string) => (...a: unknown[]) => o()[k](...a) });
  return { ...actual, smartScanApi: route(() => mockScan as never), smartScanAdminApi: route(() => mockAdmin as never) };
});

const libPaper: LibraryPaper = {
  id: 'pp_al_acc_2099', academicPath: 'GCE_AL', subjectId: 'al-acc', subject: 'Accounting', subjectCode: '0710', specialtyIds: [], year: 2099, session: 'June', paperNumber: '1',
  kind: 'question_paper', language: 'en', title: 'SYNTHETIC Accounting 2099', description: null, pages: 8, bytes: 1_200_000, md5: 'a'.repeat(32), access: 'free', version: 1, publishedAt: null, enhanced: false,
};
const mockManager = {
  local: jest.fn(async (): Promise<LocalPaper | null> => ({ paper: libPaper, academicPath: 'GCE_AL', fileName: 'pp_al_acc_2099.v1.pdf', downloadedAt: 1, lastOpenedAt: null, lastPage: 2, pageCount: 8 })),
  fileExists: jest.fn(() => true),
  uri: jest.fn((name: string) => `file:///docs/library/${name}`),
  opened: jest.fn(async () => undefined),
  savePage: jest.fn(async () => undefined),
};
jest.mock('@/library/runtime', () => ({
  libraryManager: async () => mockManager,
  useLocalLibrary: () => ({ ready: true, papers: [], queue: [], error: null }),
  useLibraryLive: (select: (s: { version: number; progress: Record<string, unknown> }) => unknown) => select({ version: 0, progress: {} }),
}));

const PAPER: ScanPaper = { id: 'pp_al_acc_2099', title: 'SYNTHETIC Accounting 2099', subjectId: 'al-acc', subject: 'Accounting', year: 2099, paperNumber: '1', kind: 'question_paper', academicPath: 'GCE_AL', access: 'free' };
const doc = (over: Partial<ScanDoc> = {}): ScanDoc => ({ id: 41, status: 'ready', step: null, pagesTotal: 8, pagesDone: 8, pagesFailed: [], pagesScanned: 2, questions: 3, held: 0, updatedAt: null, finishedAt: 'x', ...over });
const q = (id: number, number: string, over: Partial<ScanQuestion> = {}): ScanQuestion => ({ id, ord: id, number, section: 'A', text: `SYNTHETIC question ${number}.`, marks: 4, pageStart: 2, pageEnd: 2, hasMath: false, status: 'auto', parts: [], assets: [], ...over });
const QS = [q(1, '1', { status: 'checked' }), q(2, '3', { text: 'Distinguish between:', parts: [{ label: 'a', text: 'a trial balance and a balance sheet;', marks: 4 }] }), q(3, '7', { section: 'B', pageStart: 3, pageEnd: 4, marks: null, assets: [{ id: 5, kind: 'table', page: 3, caption: 'Figure 2', url: 'https://x.test/f.png' }] })];

const texts = (root: ReactTestInstance) =>
  root
    .findAll((n) => typeof n.props.children === 'string' || (Array.isArray(n.props.children) && n.props.children.every((c: unknown) => typeof c === 'string' || typeof c === 'number')))
    .map((n) => (Array.isArray(n.props.children) ? n.props.children.join('') : n.props.children));
const textOf = (node: ReactTestInstance | string): string => (typeof node === 'string' ? node : node.children.map(textOf).join(''));
const has = (root: ReactTestInstance, s: string) => texts(root).some((t) => t.includes(s));
const press = async (root: ReactTestInstance, label: string) => {
  const hit = root.findAll((n) => typeof n.props.onPress === 'function' && (n.props.accessibilityLabel === label || texts(n).some((t) => t === label)));
  if (!hit.length) throw new Error(`nothing to press called "${label}"`);
  await act(async () => hit[hit.length - 1].props.onPress());
};
const flush = async () => {
  for (let i = 0; i < 6; i++) await act(async () => undefined);
};

let tree: ReactTestRenderer | null = null;
beforeEach(() => {
  jest.useFakeTimers();
  for (const f of [...Object.values(mockScan), ...Object.values(mockAdmin), mockPush, mockBack, mockReplace]) (f as jest.Mock).mockReset();
  mockParams = {};
  usePremiumStore.getState().reset();
  useAcademicStore.setState({ profile: { path: 'GCE_AL', subjects: ['al-acc'] }, epoch: 1 });
  useScanFavourites.setState({ items: [] });
  mockScan.related.mockResolvedValue([]);
});
afterEach(() => {
  act(() => tree?.unmount());
  tree = null;
  jest.useRealTimers();
});

async function render(el: React.ReactElement) {
  await act(async () => {
    tree = create(el);
  });
  await flush();
  return tree!.root;
}

describe('maths in question text', () => {
  it('splits $...$ and $$...$$, and leaves a lone price alone', () => {
    expect(splitMath('Find $x^2$ when $$\\frac{a}{b}$$ costs $5')).toEqual([
      { math: false, display: false, value: 'Find ' },
      { math: true, display: false, value: 'x^2' },
      { math: false, display: false, value: ' when ' },
      { math: true, display: true, value: '\\frac{a}{b}' },
      { math: false, display: false, value: ' costs $5' },
    ]);
    expect(plainMath('Show $\\int_0^2 x dx$')).toBe('Show  int_0^2 x dx');
  });

  it('turns a scan into a percentage that only goes up', () => {
    expect(scanPercent(doc({ status: 'queued' }))).toBe(2);
    expect(scanPercent(doc({ status: 'reading', pagesDone: 4, pagesTotal: 8 }))).toBe(40);
    expect(scanPercent(doc({ status: 'structuring', step: 'saving' }))).toBe(97);
    expect(scanPercent(doc())).toBe(100);
  });
});

describe('the reader with SmartScan', () => {
  beforeEach(() => {
    mockParams = { id: 'pp_al_acc_2099' };
    usePaperWork.setState({ papers: {} });
  });
  const ready = (over: Partial<ScanDoc> = {}) => {
    mockScan.status.mockResolvedValue({ doc: doc(over), paper: PAPER });
    mockScan.questions.mockResolvedValue({ doc: doc(over), paper: PAPER, meta: {}, questions: QS });
  };

  it('offers to find the questions of a paper that was never scanned, then shows progress', async () => {
    mockScan.status.mockResolvedValue({ doc: null, paper: PAPER });
    mockScan.extract.mockResolvedValue({ doc: doc({ status: 'reading', pagesDone: 3, pagesFailed: [] }), paper: PAPER });
    const root = await render(<ReaderScreen />);
    expect(has(root, 'Page 2 of 8')).toBe(true);
    await press(root, 'Questions. Tick them off');
    expect(has(root, 'Let Ollie find the questions')).toBe(true);
    expect(mockScan.extract).not.toHaveBeenCalled();
    await press(root, 'Find the questions');
    await flush();
    expect(mockScan.extract).toHaveBeenCalledWith('GCE_AL', 'pp_al_acc_2099');
    expect(has(root, 'Ollie is reading the paper')).toBe(true);
    // It keeps following the scan by itself.
    ready();
    await act(async () => {
      jest.advanceTimersByTime(4100);
    });
    await flush();
    expect(has(root, '0 of 3')).toBe(true);
  });

  it('lists the questions to tick off, keeps the ticks, and says when some are missing', async () => {
    ready({ held: 2, pagesFailed: [7, 8] });
    const root = await render(<ReaderScreen />);
    await press(root, 'Questions. 0 of 3 done');
    expect(textOf(root)).toContain('3. Distinguish between: (a) a trial balance and a balance sheet;');
    expect(has(root, '4 marks, page 2')).toBe(true);
    expect(has(root, 'Some questions could not be read, so they are missing here.')).toBe(true);
    await press(root, 'Question 3 done');
    expect(has(root, '1 of 3')).toBe(true);
    expect(usePaperWork.getState().papers['pp_al_acc_2099'].ticks).toHaveLength(1);
    await press(root, 'Finish this paper');
    expect(usePaperWork.getState().papers['pp_al_acc_2099'].doneAt).toBeTruthy();
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/paper-done', params: { id: 'pp_al_acc_2099', fresh: '1' } });
  });

  it('gives hints one at a time on the question chosen', async () => {
    ready();
    mockScan.ask.mockResolvedValueOnce('SYNTHETIC first hint').mockResolvedValueOnce('SYNTHETIC second hint');
    const root = await render(<ReaderScreen />);
    await press(root, 'Questions. 0 of 3 done');
    await press(root, 'Ask Ollie about Question 7');
    await press(root, 'A hint. Just a small push');
    await flush();
    expect(mockScan.ask).toHaveBeenCalledWith('GCE_AL', 3, { mode: 'hint', step: 1, language: 'en' });
    expect(has(root, 'SYNTHETIC first hint')).toBe(true);
    expect(has(root, 'Hint 1 of 3')).toBe(true);
    await press(root, 'Another hint');
    await flush();
    expect(mockScan.ask).toHaveBeenLastCalledWith('GCE_AL', 3, { mode: 'hint', step: 2, language: 'en' });
    expect(has(root, 'SYNTHETIC second hint')).toBe(true);
  });

  it('says plainly when a PDF has no questions', async () => {
    mockScan.status.mockResolvedValue({ doc: doc({ status: 'empty', questions: 0 }), paper: { ...PAPER, kind: 'marking_scheme' } });
    mockScan.questions.mockResolvedValue({ doc: doc({ status: 'empty', questions: 0 }), paper: { ...PAPER, kind: 'marking_scheme' }, meta: {}, questions: [] });
    const root = await render(<ReaderScreen />);
    await press(root, 'Questions. Tick them off');
    expect(has(root, 'No questions to list')).toBe(true);
  });

  it('works offline for the PDF, and keeps a list it has had before', async () => {
    const { SmartScanError } = jest.requireActual<typeof import('@/smartscan/api')>('@/smartscan/api');
    mockScan.status.mockRejectedValue(new SmartScanError(0, 'offline', 'Could not reach BoshPlus.'));
    const root = await render(<ReaderScreen />);
    expect(has(root, 'Page 2 of 8')).toBe(true);
    await press(root, 'Questions. Tick them off');
    expect(has(root, 'This needs internet')).toBe(true);
    await act(async () => usePaperWork.getState().setQuestions('pp_al_acc_2099', fromScan(QS)));
    await flush();
    expect(has(root, 'This needs internet')).toBe(false);
    expect(has(root, '0 of 3')).toBe(true);
  });

  it('turns to a page when a question asks for it', async () => {
    ready();
    const root = await render(<ReaderScreen />);
    await press(root, 'Questions. 0 of 3 done');
    expect(has(root, 'Finish this paper')).toBe(true);
    await act(async () => useReaderJump.getState().jump('pp_al_acc_2099', 3));
    await flush();
    await act(async () => {
      jest.advanceTimersByTime(600);
    });
    expect(has(root, 'Finish this paper')).toBe(false);
  });
});

describe('a question in full', () => {
  beforeEach(() => {
    mockParams = { id: '3', paper: 'pp_al_acc_2099', from: 'reader' };
    mockScan.question.mockResolvedValue({ question: QS[2], paper: PAPER, meta: {} });
    mockScan.questions.mockResolvedValue({ doc: doc(), paper: PAPER, meta: {}, questions: QS });
    mockScan.related.mockResolvedValue([{ question: q(9, '9'), paper: { ...PAPER, id: 'pp_al_acc_2098', year: 2098 } }]);
  });

  it('shows the question, its diagram, its neighbours and the same skill in other years', async () => {
    const root = await render(<QuestionScreen />);
    expect(has(root, 'Question 7')).toBe(true);
    expect(has(root, 'Pages 3–4')).toBe(true);
    expect(has(root, 'Figure 2 · cropped from page 3')).toBe(true);
    expect(has(root, 'Similar questions in 1 other paper')).toBe(true);
    expect(has(root, 'From 2098')).toBe(true);
    expect(has(root, 'Question 3')).toBe(true);
    await press(root, 'Give me a hint');
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/smartscan-ask', params: { id: '3', action: 'hint' } });
  });

  it('goes back to the reader at the right page', async () => {
    const root = await render(<QuestionScreen />);
    const seen: number[] = [];
    const stop = useReaderJump.subscribe((s) => seen.push(s.page));
    await press(root, 'Open on page 3');
    stop();
    expect(seen).toEqual([3]);
    expect(mockBack).toHaveBeenCalled();
  });

  it('saves a favourite on the phone', async () => {
    const root = await render(<QuestionScreen />);
    await press(root, 'Add to favourites');
    expect(useScanFavourites.getState().items.map((f) => f.id)).toEqual([3]);
    await press(root, 'Remove from favourites');
    expect(useScanFavourites.getState().items).toEqual([]);
  });

  it('sends a report with the reason chosen', async () => {
    mockScan.report.mockResolvedValue({ ok: true });
    const root = await render(<QuestionScreen />);
    await press(root, 'Something wrong with this question? Tell us');
    await press(root, 'The diagram is wrong or cut off');
    await press(root, 'Send');
    await flush();
    expect(mockScan.report).toHaveBeenCalledWith('GCE_AL', 3, 'wrong_figure');
    expect(has(root, 'Thank you')).toBe(true);
  });
});

describe('Ask AI', () => {
  it('gives hints one at a time, then the answer, on the real question', async () => {
    mockScan.ask.mockResolvedValueOnce('Look at the sales line first.').mockResolvedValueOnce('Now subtract the cost of sales.').mockResolvedValueOnce('Gross profit is $900 - 400$.');
    const root = await render(<AskPanel path="GCE_AL" question={QS[2]} paper={PAPER} />);
    expect(has(root, 'Ollie only sees this question (not its diagram) and its marks.')).toBe(true);
    await press(root, 'Hint');
    await flush();
    expect(mockScan.ask).toHaveBeenLastCalledWith('GCE_AL', 3, { mode: 'hint', step: 1 });
    expect(has(root, 'Hint 1 of 3')).toBe(true);
    await press(root, 'Next hint');
    await flush();
    expect(mockScan.ask).toHaveBeenLastCalledWith('GCE_AL', 3, { mode: 'hint', step: 2 });
    await press(root, 'Show the answer');
    await flush();
    expect(mockScan.ask).toHaveBeenLastCalledWith('GCE_AL', 3, { mode: 'solve', step: undefined });
    expect(has(root, 'Gross profit is 900 - 400.')).toBe(true);
  });

  it('marks a written answer, and shows a failure without pretending', async () => {
    const { SmartScanError } = jest.requireActual<typeof import('@/smartscan/api')>('@/smartscan/api');
    mockScan.ask.mockRejectedValueOnce(new SmartScanError(429, 'rate_limited', 'You have reached the daily limit for this feature.'));
    const root = await render(<AskPanel path="GCE_AL" question={QS[1]} paper={PAPER} />);
    await press(root, 'Practise');
    const input = root.find((n) => n.props.accessibilityLabel === 'Your answer' && typeof n.props.onChangeText === 'function');
    await act(async () => input.props.onChangeText('A trial balance lists balances; a balance sheet shows position.'));
    await press(root, 'Send my answer');
    await flush();
    expect(mockScan.ask).toHaveBeenCalledWith('GCE_AL', 2, { mode: 'check', step: undefined, answer: 'A trial balance lists balances; a balance sheet shows position.' });
    expect(has(root, 'You have reached the daily limit for this feature.')).toBe(true);
    expect(has(root, 'AI help can be wrong')).toBe(false);
  });

  it('shows related questions from the library, not from the AI', async () => {
    mockScan.related.mockResolvedValue([{ question: q(9, '9', { text: 'SYNTHETIC related.' }), paper: { ...PAPER, year: 2097 } }]);
    const root = await render(<AskPanel path="GCE_AL" question={QS[0]} paper={PAPER} />);
    await press(root, 'Related');
    await flush();
    expect(mockScan.related).toHaveBeenCalledWith('GCE_AL', 1);
    expect(mockScan.ask).not.toHaveBeenCalled();
    expect(has(root, 'SYNTHETIC related.')).toBe(true);
  });
});

describe('search', () => {
  it('searches as the student types, in this paper or all papers', async () => {
    mockParams = { paper: 'pp_al_acc_2099' };
    mockScan.search.mockImplementation(async (...a: unknown[]) => {
      const filters = a[2] as { paper?: string };
      return filters.paper
        ? { items: [{ question: q(1, '12', { text: 'Use integration by parts.' }), paper: PAPER }], total: 1, years: [2099], papers: 1 }
        : { items: [{ question: q(1, '12', { text: 'Use integration by parts.' }), paper: PAPER }], total: 6, years: [2019, 2021, 2024], papers: 3 };
    });
    const root = await render(<SearchScreen />);
    const input = root.find((n) => n.props.accessibilityLabel === 'Search questions' && typeof n.props.onChangeText === 'function');
    await act(async () => input.props.onChangeText('integration'));
    await act(async () => {
      jest.advanceTimersByTime(400);
    });
    await flush();
    expect(mockScan.search).toHaveBeenCalledWith('GCE_AL', 'integration', { paper: 'pp_al_acc_2099' });
    expect(has(root, '1 QUESTION · BEST MATCH FIRST')).toBe(true);
    expect(has(root, 'This paper · 1')).toBe(true);
    expect(has(root, 'All papers · 6')).toBe(true);
    await press(root, 'All papers · 6');
    await act(async () => {
      jest.advanceTimersByTime(400);
    });
    await flush();
    expect(has(root, 'Came up in 3 different years')).toBe(true);
    expect(has(root, '6 QUESTIONS · BEST MATCH FIRST')).toBe(true);
  });
});

describe('the admin review', () => {
  const detail: AdminDocDetail = {
    doc: { ...doc({ held: 1 }), lastError: null, meta: {} },
    paper: PAPER,
    pages: [{ page: 7, kind: 'scanned', status: 'done', source: 'tesseract', confidence: 61, rotation: 0.6, imageUrl: 'https://x.test/p7.jpg', error: null }],
    questions: [{ ...q(8, '8', { status: 'review', text: 'Calculate on 1 5OO OOO FCFA.', pageStart: 7, pageEnd: 7 }), confidence: 64, flags: ['unreadable_symbols'], reports: 0, bbox: { page: 7, b: [0.1, 0.3, 0.9, 0.4] }, editedBy: null, checkedBy: null }],
  };

  it('lists papers, opens one and saves a correction as checked', async () => {
    mockAdmin.docs.mockResolvedValue([{ ...doc({ held: 1 }), paper: PAPER, current: true, checked: 0, reported: 0, lastError: null }]);
    mockAdmin.unscanned.mockResolvedValue([]);
    mockAdmin.doc.mockResolvedValue(detail);
    mockAdmin.save.mockResolvedValue({ ok: true });
    const root = await render(<AdminScreen />);
    await act(async () => {
      jest.advanceTimersByTime(400);
    });
    expect(has(root, 'To check · 1')).toBe(true);
    await press(root, 'SYNTHETIC Accounting 2099');
    await flush();
    await press(root, 'Section A · Question 8');
    expect(has(root, 'Symbols that could not be read')).toBe(true);
    expect(has(root, '64% · Needs review')).toBe(true);
    const text = root.find((n) => n.props.accessibilityLabel === 'Question text (as printed; LaTeX between $ signs)' && typeof n.props.onChangeText === 'function');
    await act(async () => text.props.onChangeText('Calculate on 1 500 000 FCFA.'));
    await press(root, 'Save and mark checked');
    await flush();
    expect(mockAdmin.save).toHaveBeenCalledWith(8, { text: 'Calculate on 1 500 000 FCFA.' }, true);
  });

  it('tells a student that the review is for the owner', async () => {
    const { SmartScanError } = jest.requireActual<typeof import('@/smartscan/api')>('@/smartscan/api');
    mockAdmin.docs.mockRejectedValue(new SmartScanError(403, 'forbidden', 'Only the owner can do that.'));
    const root = await render(<AdminScreen />);
    expect(has(root, 'Only the owner can open the SmartScan review.')).toBe(true);
  });
});
