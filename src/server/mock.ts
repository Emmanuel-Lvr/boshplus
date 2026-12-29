import { isAcademicPath, type AcademicPath } from '@/academic';
import { lock, type LockedPack } from '@/mock/cipher';
import type { MockAnswerEvent, MockDay, MockOpened, MockResult, MockSit } from '@/mock/types';

import { avatarId, boardName } from './league';
import { rpc, type DbConfig } from './supabase';

/**
 * Mock Exam Day, server side (supabase/migrations/0032_mock_exam_day.sql). The database keeps the clock, the doors, the marks and the
 * ranks. This file checks what the app sends, and locks the questions before they leave early: the key stays on the server until
 * the paper's start hour.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EVENT = /^[a-z0-9][a-z0-9-]{2,39}$/;
export const isPaperId = (v: unknown): v is string => typeof v === 'string' && UUID.test(v);

/** Why the server said no. The app has a sentence for each. */
export type MockProblem = 'bad_request' | 'not_found' | 'too_late' | 'no_seat' | 'early' | 'doors_closed' | 'not_yet' | 'none';
export class MockRefusal extends Error {
  constructor(
    readonly code: MockProblem,
    readonly resultsAt?: string,
  ) {
    super(code);
  }
}

async function ask<T>(fn: string, args: Record<string, unknown>, config?: DbConfig | null): Promise<T> {
  const answer = await rpc<any>(fn, args, config);
  if (answer && typeof answer === 'object' && typeof answer.error === 'string') throw new MockRefusal(answer.error, typeof answer.resultsAt === 'string' ? answer.resultsAt : undefined);
  return answer as T;
}

export type MockChange =
  | { action: 'book'; event: string; papers: string[]; showName: boolean }
  | { action: 'cancel'; event: string }
  | { action: 'name'; event: string; showName: boolean }
  | { action: 'wait'; paper: string }
  | { action: 'open'; paper: string; late: boolean }
  | { action: 'save'; paper: string; answers: MockAnswerEvent[]; finishedAt: number | null }
  | { action: 'claim'; paper: string; token: string };

const whole = (v: unknown, max: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= max;

function parseEvents(raw: unknown): MockAnswerEvent[] | null {
  if (raw === undefined) return [];
  if (!Array.isArray(raw) || raw.length > 240) return null;
  const events: MockAnswerEvent[] = [];
  for (const e of raw) {
    if (!whole(e?.idx, 119) || !(e.choice === null || whole(e.choice, 4)) || !whole(e.seq, 1_000_000) || !whole(e.at, 9e15)) return null;
    events.push({ idx: e.idx, choice: e.choice, seq: e.seq, at: e.at });
  }
  return events;
}

export function parseMockChange(b: any): MockChange | null {
  switch (b?.action) {
    case 'book':
      return typeof b.event === 'string' && EVENT.test(b.event) && Array.isArray(b.papers) && b.papers.length >= 1 && b.papers.length <= 10 && b.papers.every(isPaperId)
        ? { action: 'book', event: b.event, papers: b.papers, showName: b.showName === true }
        : null;
    case 'cancel':
      return typeof b.event === 'string' && EVENT.test(b.event) ? { action: 'cancel', event: b.event } : null;
    case 'name':
      return typeof b.event === 'string' && EVENT.test(b.event) ? { action: 'name', event: b.event, showName: b.showName === true } : null;
    case 'wait':
      return isPaperId(b.paper) ? { action: 'wait', paper: b.paper } : null;
    case 'open':
      return isPaperId(b.paper) ? { action: 'open', paper: b.paper, late: b.late === true } : null;
    case 'save': {
      const answers = parseEvents(b.answers);
      const finishedAt = b.finishedAt ?? null;
      return isPaperId(b.paper) && answers && (finishedAt === null || whole(finishedAt, 9e15)) ? { action: 'save', paper: b.paper, answers, finishedAt } : null;
    }
    case 'claim':
      return isPaperId(b.paper) && typeof b.token === 'string' && /^[\w-]{8,64}$/.test(b.token) ? { action: 'claim', paper: b.paper, token: b.token } : null;
    default:
      return null;
  }
}

export const parsePath = (v: string | null): AcademicPath | null => (isAcademicPath(v) ? v : null);

export const mockHome = (userId: string, path: AcademicPath, config?: DbConfig | null) => rpc<MockDay | null>('mock_home', { p_user: userId, p_path: path }, config);

/** The paper's questions, locked. The key is used here and goes no further. */
export async function mockPack(userId: string, paper: string, config?: DbConfig | null): Promise<LockedPack> {
  const { key, questions } = await ask<{ key: string; questions: unknown[] }>('mock_pack', { p_user: userId, p_paper: paper }, config);
  // A fresh nonce for every copy, so no two are locked alike.
  return lock(questions, key, crypto.getRandomValues(new Uint8Array(12)));
}

export const bookMock = (userId: string, c: Extract<MockChange, { action: 'book' }>, config?: DbConfig | null) =>
  ask<{ ok: true }>('mock_book', { p_user: userId, p_event: c.event, p_papers: c.papers, p_show: c.showName }, config);
export const cancelMock = (userId: string, event: string, config?: DbConfig | null) => ask<{ ok: true }>('mock_cancel', { p_user: userId, p_event: event }, config);
export const nameMock = (userId: string, event: string, show: boolean, config?: DbConfig | null) => ask<{ ok: true }>('mock_show_name', { p_user: userId, p_event: event, p_show: show }, config);
export const waitMock = (userId: string, paper: string, config?: DbConfig | null) => rpc<number>('mock_wait', { p_user: userId, p_paper: paper }, config);
export const openMock = (userId: string, paper: string, late: boolean, config?: DbConfig | null) => ask<MockOpened>('mock_open', { p_user: userId, p_paper: paper, p_late: late }, config);
export const saveMock = (userId: string, c: Extract<MockChange, { action: 'save' }>, config?: DbConfig | null) =>
  ask<MockSit>('mock_save', { p_user: userId, p_paper: c.paper, p_answers: c.answers, p_finished: c.finishedAt === null ? null : new Date(c.finishedAt).toISOString() }, config);

export async function mockResult(userId: string, paper: string, config?: DbConfig | null): Promise<MockResult> {
  const r = await ask<MockResult>('mock_result', { p_user: userId, p_paper: paper }, config);
  // Names were typed by students: the same cleaning as the league board, and only for those who said yes.
  if (r.everyone) r.everyone.top = (r.everyone.top ?? []).map((x) => ({ score: x.score, mine: x.mine === true, name: x.name ? boardName(x.name) : null, avatar: x.name ? avatarId(x.avatar) : null }));
  return r;
}

/** Whether this opening of the envelope is the one that gives the XP. */
export const claimMock = (userId: string, paper: string, token: string, config?: DbConfig | null) => rpc<boolean>('mock_claim', { p_user: userId, p_paper: paper, p_token: token }, config);

/** Account deletion: seats, papers and answers. */
export const eraseMock = (userId: string, config?: DbConfig | null) => rpc<number>('mock_delete_user', { p_user: userId }, config);
