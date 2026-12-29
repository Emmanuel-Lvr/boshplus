import type { AcademicPath } from '@/academic/types';
import { createStudentCall } from '@/lib/student-api';
import type { currentToken } from '@/sync/auth';

import type { LockedPack, MockAnswerEvent, MockDay, MockOpened, MockResult, MockSit } from './types';

export interface MockApi {
  day(path: AcademicPath): Promise<MockDay | null>;
  /** The questions, locked until the start hour. */
  pack(paper: string): Promise<LockedPack>;
  book(event: string, papers: string[], showName: boolean): Promise<void>;
  cancel(event: string): Promise<void>;
  showName(event: string, showName: boolean): Promise<void>;
  /** Says this student is in the waiting room; resolves to how many are. */
  wait(paper: string): Promise<number>;
  open(paper: string, late: boolean): Promise<MockOpened>;
  save(paper: string, answers: MockAnswerEvent[], finishedAt: number | null): Promise<MockSit>;
  result(paper: string): Promise<MockResult>;
  /** Whether the opening that made this token is the one that gives the XP. */
  claim(paper: string, token: string): Promise<boolean>;
}

/** The client of our own `/api/mock` route. */
export function createMockApi(getToken?: typeof currentToken, fetchImpl?: typeof fetch): MockApi {
  const call = createStudentCall(getToken, fetchImpl);
  const post = <T>(body: unknown) => call<T>('/api/mock', body);
  return {
    day: async (path) => (await call<{ day: MockDay | null }>(`/api/mock?path=${path}`)).day,
    pack: (paper) => call(`/api/mock?pack=${paper}`),
    book: async (event, papers, showName) => void (await post({ action: 'book', event, papers, showName })),
    cancel: async (event) => void (await post({ action: 'cancel', event })),
    showName: async (event, showName) => void (await post({ action: 'name', event, showName })),
    wait: async (paper) => (await post<{ waiting: number }>({ action: 'wait', paper })).waiting,
    open: (paper, late) => post({ action: 'open', paper, late }),
    save: (paper, answers, finishedAt) => post({ action: 'save', paper, answers, finishedAt }),
    result: (paper) => call(`/api/mock?result=${paper}`),
    claim: async (paper, token) => (await post<{ first: boolean }>({ action: 'claim', paper, token })).first,
  };
}

export const mockApi = createMockApi();
