import { t } from '@/i18n';
import type { StringKey } from '@/i18n/strings';
import { currentToken } from '@/sync/auth';

import type { Reaction, ReportReason, Team } from './rules';
import type {
  ExploreFilters,
  GameDetail,
  HistoryGame,
  LiveStats,
  NewRoomInput,
  QuickMatchInput,
  RematchKind,
  RewardsSummary,
  RoomCard,
  RoomPeek,
  RoomState,
} from './types';

/** A failed call to /api/study-rooms. `status` 0 means the network itself failed (offline, timed out). */
export class QuizRoomError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }

  /** The student is not in this room any more. */
  get gone(): boolean {
    return this.code === 'not_member' || this.code === 'not_found' || this.code === 'removed';
  }

  /** Worth trying again at the next poll: no connection, or the server is busy. */
  get retryable(): boolean {
    return this.status === 0 || this.status === 429 || this.status >= 500;
  }
}

/** The student's own words for a refusal (the server's are English only). */
const KNOWN = new Set([
  'not_found', 'expired', 'removed', 'blocked', 'locked', 'password', 'wrong_password', 'full', 'not_member', 'forbidden', 'not_open',
  'spectator', 'pending', 'no_questions', 'chat_off', 'slow_down', 'busy', 'offline', 'unauthorized', 'not_configured', 'rate_limited',
]);
export function errorText(code: string, fallback?: string): string {
  if (KNOWN.has(code)) return t(`qr.err.${code}` as StringKey);
  return fallback || t('qr.err.generic');
}

/** An answer with the room in it, and how far the server's clock is from this phone's. */
export interface StateAnswer {
  state: RoomState;
  /** Server time minus phone time, in ms. */
  offsetMs: number;
  match?: { tier: number | null; created: boolean };
}

export interface QuizRoomApi {
  state(room: string, since: number | null): Promise<StateAnswer>;
  explore(filters: ExploreFilters): Promise<{ rooms: RoomCard[]; offsetMs: number }>;
  peek(code: string): Promise<RoomPeek>;
  mine(): Promise<{ id: string; status: string; name: string } | null>;
  live(): Promise<LiveStats>;
  history(): Promise<HistoryGame[]>;
  game(session: string): Promise<GameDetail>;
  rewards(): Promise<RewardsSummary>;
  ack(ids: string[]): Promise<number>;
  create(settings: NewRoomInput, country: string | null): Promise<StateAnswer>;
  quick(prefs: QuickMatchInput, country: string | null): Promise<StateAnswer>;
  join(by: { code?: string; room?: string }, opts?: { password?: string; spectate?: boolean; country?: string | null }): Promise<StateAnswer>;
  answer(room: string, index: number, choice: number): Promise<StateAnswer>;
  ready(room: string, ready: boolean): Promise<StateAnswer>;
  start(room: string): Promise<StateAnswer>;
  host(room: string, op: string, target?: string | null, value?: string | null): Promise<StateAnswer>;
  settings(room: string, settings: NewRoomInput): Promise<StateAnswer>;
  rematch(room: string, kind: RematchKind, topic?: string | null): Promise<StateAnswer>;
  team(room: string, team: Team): Promise<StateAnswer>;
  react(room: string, kind: Reaction): Promise<StateAnswer>;
  chat(room: string, body: string): Promise<StateAnswer>;
  leave(room: string): Promise<void>;
  report(room: string, target: string, reason: ReportReason | null, block: boolean): Promise<void>;
}

const TIMEOUT_MS = 15_000;
// Writing AI questions takes a while (a draft and a check): creating such a room waits longer.
const SLOW_TIMEOUT_MS = 75_000;

/** The client of our own `/api/study-rooms` route. */
export function createQuizRoomApi(getToken: () => Promise<string | null> = currentToken, fetchImpl: typeof fetch = fetch, clock: () => number = Date.now): QuizRoomApi {
  // `x-quiz-awards` tells the server this app can draw every award there is.
  async function call(path: string, init: RequestInit = {}, timeoutMs = TIMEOUT_MS): Promise<{ data: any; sentAt: number; receivedAt: number }> {
    const token = await getToken();
    if (!token) throw new QuizRoomError(401, 'unauthorized', errorText('unauthorized'));
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const sentAt = clock();
    let response: Response;
    try {
      response = await fetchImpl(path, { ...init, headers: { ...(init.headers as Record<string, string> | undefined), authorization: `Bearer ${token}`, 'x-quiz-awards': '2' }, signal: controller.signal });
    } catch {
      throw new QuizRoomError(0, 'offline', errorText('offline'));
    } finally {
      clearTimeout(timer);
    }
    const receivedAt = clock();
    let data: any = null;
    try {
      data = await response.json();
    } catch {
      // Not JSON: handled below by status.
    }
    if (!response.ok || !data) {
      const code = typeof data?.error === 'string' ? data.error : 'server';
      throw new QuizRoomError(response.status, code, code === 'chat_blocked' || code === 'bad_request' ? (data?.message ?? errorText(code)) : errorText(code, data?.message));
    }
    return { data, sentAt, receivedAt };
  }

  const get = (query: string) => call(`/api/study-rooms?${query}`);
  const post = (body: Record<string, unknown>, timeoutMs?: number) =>
    call('/api/study-rooms', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }, timeoutMs);

  /** The server's clock is read halfway through the round trip. */
  const offset = (serverIso: unknown, sentAt: number, receivedAt: number) => {
    const server = typeof serverIso === 'string' ? Date.parse(serverIso) : NaN;
    return Number.isFinite(server) ? server - (sentAt + receivedAt) / 2 : 0;
  };
  const asState = ({ data, sentAt, receivedAt }: { data: any; sentAt: number; receivedAt: number }): StateAnswer => {
    if (!data?.room || typeof data.now !== 'string') throw new QuizRoomError(500, 'server', errorText('server'));
    const { match, ...state } = data;
    return { state: state as RoomState, offsetMs: offset(data.now, sentAt, receivedAt), ...(match ? { match } : {}) };
  };
  const q = (params: Record<string, string | number | boolean | undefined | null>) =>
    Object.entries(params)
      .filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== false)
      .map(([k, v]) => `${k}=${encodeURIComponent(v === true ? '1' : String(v))}`)
      .join('&');

  return {
    state: async (room, since) => asState(await get(q({ view: 'state', room, since }))),
    explore: async (filters) => {
      const r = await get(q({ view: 'explore', ...filters }));
      return { rooms: Array.isArray(r.data?.rooms) ? r.data.rooms : [], offsetMs: offset(r.data?.now, r.sentAt, r.receivedAt) };
    },
    peek: async (code) => (await get(q({ view: 'peek', code }))).data.room as RoomPeek,
    mine: async () => (await get('view=mine')).data.room ?? null,
    live: async () => (await get('view=live')).data as LiveStats,
    history: async () => (await get('view=history')).data.games ?? [],
    game: async (session) => (await get(q({ view: 'game', session }))).data.game as GameDetail,
    rewards: async () => (await get('view=rewards')).data as RewardsSummary,
    ack: async (ids) => Number((await post({ action: 'ack', ids })).data?.claimed ?? 0),
    create: async (settings, country) => asState(await post({ action: 'create', settings, country }, settings.source === 'ai' ? SLOW_TIMEOUT_MS : TIMEOUT_MS)),
    quick: async (prefs, country) => asState(await post({ action: 'quick', prefs, country })),
    join: async (by, opts = {}) => asState(await post({ action: 'join', ...by, password: opts.password, spectate: opts.spectate === true, country: opts.country ?? null })),
    answer: async (room, index, choice) => asState(await post({ action: 'answer', room, index, choice })),
    ready: async (room, ready) => asState(await post({ action: 'ready', room, ready })),
    start: async (room) => asState(await post({ action: 'start', room })),
    host: async (room, op, target, value) => asState(await post({ action: 'host', room, op, target: target ?? null, value: value ?? null })),
    settings: async (room, settings) => asState(await post({ action: 'settings', room, settings }, settings.source === 'ai' ? SLOW_TIMEOUT_MS : TIMEOUT_MS)),
    rematch: async (room, kind, topic) => asState(await post({ action: 'rematch', room, kind, topic: topic ?? null }, SLOW_TIMEOUT_MS)),
    team: async (room, team) => asState(await post({ action: 'team', room, team })),
    react: async (room, kind) => asState(await post({ action: 'react', room, kind })),
    chat: async (room, body) => asState(await post({ action: 'chat', room, body })),
    leave: async (room) => {
      await post({ action: 'leave', room });
    },
    report: async (room, target, reason, block) => {
      await post({ action: 'report', room, target, reason, block });
    },
  };
}

export const quizRoomApi: QuizRoomApi = createQuizRoomApi();
