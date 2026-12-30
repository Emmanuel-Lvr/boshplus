import type { Cheer } from './constants';
import type { NewRoom, RoomJson, RoomMember, RoomRefusal } from '@/server/room';
import { t, type StringKey } from '@/i18n';
import { currentToken } from '@/sync/auth';

export type { Cheer, NewRoom, RoomJson, RoomMember, RoomRefusal };

/** A failed call to /api/room. `status` 0 means the network itself failed (offline, timed out). */
export class RoomError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }

  /** The student is not in this room any more (it was removed, or they were dropped for being away). */
  get gone(): boolean {
    return this.code === 'not_member' || this.code === 'not_found';
  }

  /** Worth trying again at the next poll: no connection, or the server is busy. */
  get retryable(): boolean {
    return this.status === 0 || this.status === 429 || this.status >= 500;
  }
}

/** What an answer carries: the room, and how far the server's clock is from this phone's. */
export interface RoomAnswer {
  room: RoomJson;
  /** Server time minus phone time, in ms. */
  offsetMs: number;
}

export interface RoomApi {
  create(room: NewRoom): Promise<RoomAnswer>;
  join(code: string): Promise<RoomAnswer>;
  state(id: string): Promise<RoomAnswer>;
  start(id: string): Promise<RoomAnswer>;
  stop(id: string): Promise<RoomAnswer>;
  /** A ready-made cheer, for one desk (`seat`) or for everybody. */
  cheer(id: string, kind: Cheer, seat?: string | null): Promise<RoomAnswer>;
  leave(id: string): Promise<void>;
  /** The id of the room the student is in, or null. */
  mine(): Promise<string | null>;
}

const TIMEOUT_MS = 12_000;

/** What the server refuses, in the student's language (the server only speaks English). */
const REFUSED: Record<string, StringKey> = {
  not_found: 'sr.err.not_found',
  full: 'sr.err.full',
  not_member: 'sr.err.not_member',
  forbidden: 'sr.err.forbidden',
  busy: 'sr.err.busy',
};

/** The client of our own `/api/room` route. `getToken` supplies the signed-in student's session token. */
export function createRoomApi(getToken: () => Promise<string | null> = currentToken, fetchImpl: typeof fetch = fetch, clock: () => number = Date.now): RoomApi {
  async function call(path: string, init: RequestInit = {}): Promise<{ data: any; sentAt: number; receivedAt: number }> {
    const token = await getToken();
    if (!token) throw new RoomError(401, 'unauthorized', t('community.loginAgain'));
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    const sentAt = clock();
    let response: Response;
    try {
      response = await fetchImpl(path, { ...init, headers: { ...(init.headers as Record<string, string> | undefined), authorization: `Bearer ${token}` }, signal: controller.signal });
    } catch {
      throw new RoomError(0, 'offline', t('league.offline'));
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
      throw new RoomError(response.status, code, REFUSED[code] ? t(REFUSED[code]) : typeof data?.message === 'string' ? data.message : t('community.genericError'));
    }
    return { data, sentAt, receivedAt };
  }

  const post = (body: unknown) => call('/api/room', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

  const asRoom = ({ data, sentAt, receivedAt }: { data: any; sentAt: number; receivedAt: number }): RoomAnswer => {
    const serverNow = Date.parse(data?.now);
    if (!data?.room || !Number.isFinite(serverNow)) throw new RoomError(500, 'server', t('community.genericError'));
    return { room: data.room as RoomJson, offsetMs: serverNow - (sentAt + receivedAt) / 2 };
  };

  return {
    create: async (room) => asRoom(await post({ action: 'create', ...room })),
    join: async (code) => asRoom(await post({ action: 'join', code })),
    state: async (id) => asRoom(await call(`/api/room?room=${encodeURIComponent(id)}`)),
    start: async (id) => asRoom(await post({ action: 'start', room: id })),
    stop: async (id) => asRoom(await post({ action: 'stop', room: id })),
    cheer: async (id, kind, seat) => asRoom(await post({ action: 'cheer', room: id, kind, ...(seat ? { seat } : null) })),
    leave: async (id) => {
      await post({ action: 'leave', room: id });
    },
    mine: async () => {
      const { data } = await call('/api/room?mine=1');
      return typeof data?.room === 'string' ? data.room : null;
    },
  };
}

export const roomApi: RoomApi = createRoomApi();
