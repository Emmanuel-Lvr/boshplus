import { describe, expect, it, jest } from '@jest/globals';

import { createRoomApi, RoomError } from '@/rooms/api';

const ROOM = { id: '3f8c9b0e-1b6a-4c52-9d0e-6a2f6f1c7a11', code: 'K7M3QP', subject: 'general', focusSec: 1500, breakSec: 300, rounds: 4, startedAt: null, owner: true, members: [] };

const respond = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('the study room client', () => {
  it('sends the student\'s token, and measures how far the server clock is from this phone', async () => {
    let seen: { url: string; init: RequestInit } | null = null;
    const times = [10_000, 10_400];
    const api = createRoomApi(
      async () => 'tok',
      (async (url: string, init: RequestInit) => {
        seen = { url, init };
        return respond(200, { now: new Date(15_200).toISOString(), room: ROOM });
      }) as never,
      () => times.shift() as number,
    );
    const a = await api.state(ROOM.id);
    expect(a.room.code).toBe('K7M3QP');
    // Sent at 10,000 and heard back at 10,400: the server stamped it at about 10,200, but its clock said 15,200.
    expect(a.offsetMs).toBe(5000);
    expect(seen!.url).toBe(`/api/room?room=${ROOM.id}`);
    expect((seen!.init.headers as Record<string, string>).authorization).toBe('Bearer tok');
  });

  it('posts each action with its own fields', async () => {
    const calls: { url: string; body: any }[] = [];
    const api = createRoomApi(
      async () => 'tok',
      (async (url: string, init: RequestInit) => {
        calls.push({ url, body: init.body ? JSON.parse(String(init.body)) : null });
        return respond(200, { now: new Date().toISOString(), room: ROOM, ok: true });
      }) as never,
    );
    await api.create({ subject: 'general', focusMin: 25, breakMin: 5, rounds: 4 });
    await api.join('K7M3QP');
    await api.start(ROOM.id);
    await api.stop(ROOM.id);
    await api.cheer(ROOM.id, 'fire');
    await api.leave(ROOM.id);
    expect(calls.map((c) => c.body.action)).toEqual(['create', 'join', 'start', 'stop', 'cheer', 'leave']);
    expect(calls[0].body).toMatchObject({ subject: 'general', focusMin: 25, breakMin: 5, rounds: 4 });
    expect(calls[4].body).toMatchObject({ room: ROOM.id, kind: 'fire' });
  });

  it('says which room the student is in', async () => {
    const api = createRoomApi(async () => 'tok', (async () => respond(200, { room: ROOM.id })) as never);
    expect(await api.mine()).toBe(ROOM.id);
    const none = createRoomApi(async () => 'tok', (async () => respond(200, { room: null })) as never);
    expect(await none.mine()).toBeNull();
  });

  it('needs a login, and says plainly when there is no connection', async () => {
    const noLogin = createRoomApi(async () => null, (async () => respond(200, {})) as never);
    await expect(noLogin.state(ROOM.id)).rejects.toMatchObject({ status: 401 });
    const offline = createRoomApi(async () => 'tok', (async () => {
      throw new Error('network');
    }) as never);
    const e = await offline.state(ROOM.id).catch((x) => x as RoomError);
    expect(e).toBeInstanceOf(RoomError);
    expect(e).toMatchObject({ status: 0, code: 'offline', retryable: true });
  });

  it('knows a room that is gone from a server that is busy', async () => {
    const gone = createRoomApi(async () => 'tok', (async () => respond(404, { error: 'not_member', message: 'You are not in that room any more.' })) as never);
    const e = await gone.state(ROOM.id).catch((x) => x as RoomError);
    expect(e).toMatchObject({ status: 404, gone: true, retryable: false });
    const busy = createRoomApi(async () => 'tok', (async () => respond(503, { error: 'unavailable', message: 'busy' })) as never);
    expect(await busy.state(ROOM.id).catch((x) => x as RoomError)).toMatchObject({ status: 503, gone: false, retryable: true });
    const full = createRoomApi(async () => 'tok', (async () => respond(409, { error: 'full', message: 'That room is full.' })) as never);
    expect(await full.join('K7M3QP').catch((x) => x as RoomError)).toMatchObject({ status: 409, message: 'That room is full.', retryable: false });
  });

  it('refuses an answer that is not a room', async () => {
    const api = createRoomApi(async () => 'tok', (async () => respond(200, { hello: 1 })) as never);
    await expect(api.state(ROOM.id)).rejects.toBeInstanceOf(RoomError);
    jest.restoreAllMocks();
  });
});
