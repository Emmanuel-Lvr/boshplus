import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import ExamCreateScreen from '@/app/exam-create';
import ExamWritingScreen from '@/app/exam-writing';
import { ExamError, type ExamsApi } from '@/exams/api';
import { examInput } from '@/exams/rules';
import type { JobSnapshot, StoredPaper } from '@/exams/types';
import { jobsInProgress, toPastPaper, useExamJobs, type LocalJob, type WriterDeps } from '@/exams/writer';
import { usePremiumStore } from '@/premium/store';
import { useAcademicStore } from '@/store/academic';
import { useAiPapers } from '@/store/ai-papers';
import { useSettingsStore } from '@/store/settings';

// Every paper here is SYNTHETIC test data.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockParams: { job?: string; subject?: string; topic?: string; count?: string } = {};
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace, back: jest.fn(), navigate: jest.fn(), canGoBack: () => true }),
  useLocalSearchParams: () => mockParams,
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/lib/haptics', () => ({ haptic: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn(), error: jest.fn() } }));
jest.mock('@/components/layout/Screen', () => ({ Screen: ({ header, footer, children }: { header?: unknown; footer?: unknown; children?: unknown }) => <>{header as never}{children as never}{footer as never}</> }));
jest.mock('@/lib/consent', () => ({ ensureAiConsent: async () => true }));
const mockTopics = jest.fn<() => Promise<unknown>>();
jest.mock('@/lib/practice', () => ({ ...jest.requireActual<typeof import('@/lib/practice')>('@/lib/practice'), fetchTopics: () => mockTopics() }));
const mockNewPaper = jest.fn<(...a: unknown[]) => Promise<string>>();
const mockFollowJob = jest.fn<(...a: unknown[]) => Promise<string>>();
jest.mock('@/exams/writer', () => {
  const actual = jest.requireActual<typeof import('@/exams/writer')>('@/exams/writer');
  // The screens' calls go to fakes; the tests of the writer itself use the real ones from `actual`.
  return { ...actual, newPaper: (...a: unknown[]) => mockNewPaper(...a), followJob: (...a: unknown[]) => mockFollowJob(...a), __actual: actual };
});
const real = (jest.requireMock('@/exams/writer') as { __actual: typeof import('@/exams/writer') }).__actual;

const JOB_ID = '3f8c9b0e-1b6a-4c52-9d0e-6a2f6f1c7a11';
const REF = 'job-3f8c9b0e1b6a4c529d0e6a2f6f1c7a11';
const snap = (over: Partial<JobSnapshot> = {}): JobSnapshot => ({
  id: JOB_ID, clientId: 'ex_local_1', status: 'writing', subjectId: 'ol-math', subject: 'Mathematics', kind: 'mock', language: 'en', questionCount: 10, durationMin: 20, free: true,
  topics: ['Algebra', 'Geometry'], batches: 2, done: 0, written: 0, dropped: 0, replaced: 0, error: null, paperRef: null, ...over,
});
const stored = (): StoredPaper => ({
  ref: REF, path: 'GCE_OL', subjectId: 'ol-math', subject: 'Mathematics', label: 'Mock exam 2', durationMin: 20, free: true, kind: 'mock', language: 'en', createdAt: '2099-01-02T00:00:00Z',
  questions: [{ ref: 'q0-0', prompt: 'SYNTHETIC?', options: ['A', 'B', 'C', 'D'], correct: 1, explanation: 'Because.', hint: 'Think.', topic: 'Algebra' }],
});
const localJob = (over: Partial<LocalJob> = {}): LocalJob => ({
  clientId: 'ex_local_1', serverId: null, input: { clientId: 'ex_local_1', subjectId: 'ol-math', kind: 'mock', topics: [], count: 10, minutes: 20, language: 'en' }, subject: 'Mathematics',
  snapshot: null, paperRef: null, refusal: null, createdAt: 1, ...over,
});
const fakeApi = (over: Partial<ExamsApi> = {}): ExamsApi =>
  ({
    create: jest.fn(async () => snap()),
    write: jest.fn(async () => snap({ done: 1, written: 5 })),
    paper: jest.fn(async () => stored()),
    cancel: jest.fn(async () => snap({ status: 'cancelled' })),
    job: jest.fn(async () => snap()),
    ...over,
  }) as unknown as ExamsApi;
const deps = (api: ExamsApi, saved: unknown[] = []): WriterDeps => ({ api, profile: () => ({ path: 'GCE_OL', subjects: ['ol-math'] }), save: (p) => saved.push(p) });

beforeEach(() => {
  mockPush.mockClear();
  mockReplace.mockClear();
  mockNewPaper.mockReset();
  mockFollowJob.mockReset();
  mockFollowJob.mockResolvedValue('writing');
  mockTopics.mockResolvedValue([{ id: 'ol-math', name: 'Mathematics', topics: [{ id: 'ol-math:0', title: 'Algebra' }, { id: 'ol-math:1', title: 'Geometry' }] }]);
  delete mockParams.job;
  delete mockParams.subject;
  delete mockParams.topic;
  delete mockParams.count;
  useExamJobs.getState().clear();
  usePremiumStore.getState().reset();
  useSettingsStore.setState({ language: 'en' });
  useAcademicStore.setState({ profile: { path: 'GCE_OL', subjects: ['ol-math'] }, epoch: 1 });
  useAiPapers.setState({ papers: {} });
});
let tree: ReactTestRenderer | null = null;
afterEach(async () => {
  await act(async () => tree?.unmount());
  tree = null;
});

describe('a paper written on the server, on the phone', () => {
  it('becomes a practice paper that sends no questions when it is sat', () => {
    const p = toPastPaper(stored());
    expect(p).toMatchObject({ id: REF, label: 'Mock exam 2', paper: 2, stored: true, ai: true, free: true, academicPath: 'GCE_OL' });
    expect(p.questions[0]).toMatchObject({ id: `${REF}:q0-0`, tip: 'Think.', topic: 'Algebra', explanation: [{ text: 'Because.' }] });
    expect(examInput(p).questions).toBeUndefined();
  });

  it('starts the job, writes batch by batch, and keeps the paper once it is ready', async () => {
    useExamJobs.getState().add(localJob());
    const saved: unknown[] = [];
    const api = fakeApi({ write: jest.fn<ExamsApi['write']>().mockResolvedValueOnce(snap({ done: 1, written: 5 })).mockResolvedValueOnce(snap({ status: 'ready', done: 2, written: 10, paperRef: REF })) });
    expect(await real.stepJob('ex_local_1', deps(api, saved))).toBe('writing');
    expect(api.create).toHaveBeenCalledTimes(1);
    expect(useExamJobs.getState().jobs.ex_local_1.serverId).toBe(JOB_ID);
    expect(await real.stepJob('ex_local_1', deps(api, saved))).toBe('ready');
    expect(saved).toHaveLength(1);
    expect(useExamJobs.getState().jobs.ex_local_1.paperRef).toBe(REF);
    expect(jobsInProgress(useExamJobs.getState().jobs)).toHaveLength(0);
  });

  it('keeps a refusal to show the student, and does not retry it', async () => {
    useExamJobs.getState().add(localJob());
    const api = fakeApi({ create: jest.fn(async () => Promise.reject(new ExamError(402, 'premium_required', 'More papers come with Premium.'))) as never });
    expect(await real.stepJob('ex_local_1', deps(api))).toBe('refused');
    expect(useExamJobs.getState().jobs.ex_local_1.refusal?.code).toBe('premium_required');
    expect(await real.stepJob('ex_local_1', deps(api))).toBe('refused');
    expect(api.create).toHaveBeenCalledTimes(1);
  });

  it('asks a signed-out student to sign in instead of retrying', async () => {
    useExamJobs.getState().add(localJob());
    const api = fakeApi({ create: jest.fn(async () => Promise.reject(new ExamError(401, 'unauthorized', 'Please sign in again.'))) as never });
    expect(await real.stepJob('ex_local_1', deps(api))).toBe('refused');
    expect(useExamJobs.getState().jobs.ex_local_1.refusal?.message).toBe('Please sign in again.');
  });

  it('keeps going until ready, waiting after a lost connection, and stops when the screen closes', async () => {
    useExamJobs.getState().add(localJob({ serverId: JOB_ID, snapshot: snap() }));
    const write = jest.fn<ExamsApi['write']>()
      .mockRejectedValueOnce(new ExamError(0, 'offline', 'x'))
      .mockResolvedValueOnce(snap({ done: 1, written: 5 }))
      .mockResolvedValueOnce(snap({ status: 'ready', done: 2, written: 10, paperRef: REF }));
    const waits: number[] = [];
    const outcome = await real.runJob('ex_local_1', () => true, deps(fakeApi({ write })), async (ms) => {
      waits.push(ms);
    });
    expect(outcome).toBe('ready');
    expect(waits).toEqual([3000]);
    useExamJobs.getState().add(localJob({ clientId: 'ex_local_2', serverId: JOB_ID, snapshot: snap() }));
    expect(await real.runJob('ex_local_2', () => false, deps(fakeApi()))).toBe('writing');
  });

  it('follows a job once however many screens ask, until it is over or no longer wanted', async () => {
    useExamJobs.getState().add(localJob({ serverId: JOB_ID, snapshot: snap() }));
    let end!: (o: 'ready') => void;
    let wanted: (() => boolean) | null = null;
    const run = jest.fn((_id: string, keepGoing: () => boolean) => {
      wanted = keepGoing;
      return new Promise<'ready'>((resolve) => {
        end = resolve;
      });
    });
    const a = real.followJob('ex_local_1', run);
    const b = real.followJob('ex_local_1', run);
    expect(run).toHaveBeenCalledTimes(1);
    expect(wanted!()).toBe(true);
    useExamJobs.getState().remove('ex_local_1');
    expect(wanted!()).toBe(false);
    end('ready');
    expect(await Promise.all([a, b])).toEqual(['ready', 'ready']);
    void real.followJob('ex_local_1', run);
    expect(run).toHaveBeenCalledTimes(2);
  });

  it('keeps nothing of a paper cancelled while it was on its way', async () => {
    useExamJobs.getState().add(localJob({ serverId: JOB_ID, snapshot: snap({ status: 'ready', paperRef: REF }) }));
    const save = jest.fn();
    const paper = jest.fn(async () => {
      useExamJobs.getState().remove('ex_local_1');
      return stored();
    });
    await real.stepJob('ex_local_1', { ...deps(fakeApi({ paper })), save });
    expect(save).not.toHaveBeenCalled();
  });

  it('reports a job that failed', async () => {
    useExamJobs.getState().add(localJob({ serverId: JOB_ID, snapshot: snap() }));
    expect(await real.stepJob('ex_local_1', deps(fakeApi({ write: jest.fn(async () => snap({ status: 'failed', error: 'too_few' })) as never })))).toBe('failed');
  });
});

/* ------------------------------------------------------------------------------------------------ screens */

const textOf = (node: ReactTestInstance | string): string => (typeof node === 'string' ? node : node.children.map(textOf).join(''));
const label = (n: ReactTestInstance) => textOf(n).replace(/[-]/g, '');
const flush = async () => {
  for (let i = 0; i < 5; i++) await act(async () => undefined);
};
const press = async (match: (n: ReactTestInstance) => boolean) => {
  const found = tree!.root.findAll((n) => typeof n.props.onPress === 'function' && match(n))[0];
  if (!found) throw new Error('nothing to press');
  await act(async () => {
    found.props.onPress();
  });
  await flush();
};
const button = (text: string) => (n: ReactTestInstance) => label(n) === text;

describe('the Create screen', () => {
  it('plans a full mock by default and sends the choices to the writer', async () => {
    mockNewPaper.mockResolvedValue('ex_new_1');
    await act(async () => {
      tree = create(<ExamCreateScreen />);
    });
    await flush();
    expect(textOf(tree!.root)).toContain('A bit of everything');
    expect(textOf(tree!.root)).toContain('Your first paper in each subject is free.');
    await press(button('40'));
    await press(button('Write my paper'));
    expect(mockNewPaper).toHaveBeenCalledWith({ subjectId: 'ol-math', kind: 'mock', topics: [], count: 40, minutes: 80, language: 'en' }, 'Mathematics');
    expect(mockReplace).toHaveBeenCalledWith({ pathname: '/exam-writing', params: { job: 'ex_new_1' } });
  });

  it('needs at least one topic for a topic paper', async () => {
    mockNewPaper.mockResolvedValue('ex_new_2');
    await act(async () => {
      tree = create(<ExamCreateScreen />);
    });
    await flush();
    await press((n) => n.props.accessibilityRole === 'radio' && textOf(n).includes('Topics I choose'));
    await press(button('Write my paper'));
    expect(mockNewPaper).not.toHaveBeenCalled();
    await press(button('Geometry'));
    await press(button('Write my paper'));
    expect(mockNewPaper.mock.calls[0][0]).toMatchObject({ kind: 'topics', topics: ['ol-math:1'] });
  });
});

describe('the Create screen opened on one topic', () => {
  it('chooses the topic and the length the link names', async () => {
    mockNewPaper.mockResolvedValue('ex_new_3');
    Object.assign(mockParams, { subject: 'ol-math', topic: 'geometry', count: '10' });
    await act(async () => {
      tree = create(<ExamCreateScreen />);
    });
    await flush();
    await press(button('Write my paper'));
    expect(mockNewPaper.mock.calls[0][0]).toMatchObject({ kind: 'topics', topics: ['ol-math:1'], count: 10 });
  });
});

describe('the Writing screen', () => {
  it('shows how far Ollie has got, and starts the paper once it is ready', async () => {
    useExamJobs.getState().add(localJob({ serverId: JOB_ID, snapshot: snap({ done: 1, written: 5, replaced: 2 }) }));
    mockParams.job = 'ex_local_1';
    await act(async () => {
      tree = create(<ExamWritingScreen />);
    });
    await flush();
    let text = textOf(tree!.root);
    expect(text).toContain('5 of 10 questions ready');
    expect(text).toContain('Ollie keeps writing while the app is open');
    expect(text).toContain('2 written again after a check disagreed');
    expect(mockFollowJob).toHaveBeenCalled();
    await act(async () => useExamJobs.getState().patch('ex_local_1', { paperRef: REF, snapshot: snap({ status: 'ready', done: 2, written: 10, paperRef: REF }) }));
    text = textOf(tree!.root);
    expect(text).toContain('Your exam is ready!');
    await press(button('Start the paper'));
    expect(mockReplace).toHaveBeenCalledWith({ pathname: '/exam', params: { paper: REF } });
  });

  it('explains a refusal and offers Premium', async () => {
    useExamJobs.getState().add(localJob({ refusal: { code: 'premium_required', message: 'More papers come with Premium.' } }));
    mockParams.job = 'ex_local_1';
    await act(async () => {
      tree = create(<ExamWritingScreen />);
    });
    await flush();
    expect(textOf(tree!.root)).toContain('More papers come with Premium.');
    await press(button('See Premium'));
    expect(mockPush).toHaveBeenCalledWith('/premium');
  });
});
