import { authConfigFromEnv, userIdOf } from '@/server/auth';
import { guard } from '@/server/guard';
import { DbError, dbConfigFromEnv } from '@/server/supabase';
import {
  cheerRoom,
  createRoom,
  joinRoom,
  leaveRoom,
  myRoom,
  parseCheer,
  parseCode,
  parseNewRoom,
  parseRoomId,
  parseSeat,
  roomState,
  startRoom,
  stopRoom,
  type RoomRefusal,
} from '@/server/room';

/**
 * Study rooms: a shared focus timer for a few friends. Every call needs `Authorization: Bearer <Clerk session token>`.
 *
 *   GET  ?room=<id>                        -> { now, room }     the room as it is now. Reading it also tells the others you are here.
 *   GET  ?mine=1                           -> { room: id|null }  the room you are in (to take you back to it)
 *   POST { action: 'create', subject, focusMin, breakMin, rounds }   -> { now, room }
 *   POST { action: 'join',   code }                                  -> { now, room }
 *   POST { action: 'start',  room }        owner only: starts the timer  -> { now, room }
 *   POST { action: 'stop',   room }        owner only: stops it          -> { now, room }
 *   POST { action: 'cheer',  room, kind, seat? }  one of clap | fire | strong | coffee | star, for one desk or for all -> { now, room }
 *   POST { action: 'leave',  room }                                   -> { ok: true }
 *
 * There is no free text in any of this: the subject, lengths and cheers all come from fixed lists.
 */

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

const REFUSALS: Record<RoomRefusal, { status: number; message: string }> = {
  not_found: { status: 404, message: 'That room is not there any more. Check the code, or start a new one.' },
  full: { status: 409, message: 'That room is full.' },
  not_member: { status: 404, message: 'You are not in that room any more.' },
  forbidden: { status: 403, message: 'Only the student who started the room can do that.' },
  bad_request: { status: 400, message: 'That did not work. Please try again.' },
  busy: { status: 503, message: 'Could not make a room just now. Please try again.' },
};

const refuse = (r: RoomRefusal) => json({ error: r, message: REFUSALS[r].message }, REFUSALS[r].status);

async function caller(request: Request): Promise<{ userId: string } | { response: Response }> {
  if (!authConfigFromEnv() || !dbConfigFromEnv()) {
    return { response: json({ error: 'not_configured', message: 'Study rooms are not set up on the server yet.' }, 503) };
  }
  const userId = await userIdOf(request);
  if (!userId) return { response: json({ error: 'unauthorized', message: 'Please sign in again.' }, 401) };
  const blocked = await guard(request, 'room');
  return blocked ? { response: blocked } : { userId };
}

function failure(error: unknown): Response {
  if (error instanceof DbError) return json({ error: error.code, message: error.message }, error.status);
  console.error('[room] unexpected', error instanceof Error ? error.message : error);
  return json({ error: 'server', message: 'Something went wrong. Please try again.' }, 500);
}

const reply = (a: Awaited<ReturnType<typeof roomState>>) => ('refusal' in a ? refuse(a.refusal) : json({ now: a.state.now, room: a.state.room }));

export async function GET(request: Request) {
  const who = await caller(request);
  if ('response' in who) return who.response;
  const params = new URL(request.url).searchParams;
  try {
    if (params.get('mine') !== null) return json({ room: await myRoom(who.userId) });
    const id = parseRoomId(params.get('room'));
    if (!id) return json({ error: 'bad_request', message: 'That room could not be found.' }, 400);
    return reply(await roomState(who.userId, id));
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request: Request) {
  const who = await caller(request);
  if ('response' in who) return who.response;
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return json({ error: 'bad_request', message: 'Invalid request.' }, 400);
  }
  try {
    switch (body.action) {
      case 'create': {
        const room = parseNewRoom(body);
        if ('error' in room) return json({ error: 'bad_request', message: room.error }, 400);
        return reply(await createRoom(who.userId, room));
      }
      case 'join': {
        const code = parseCode(body.code);
        if (!code) return json({ error: 'bad_request', message: 'A room code has 6 letters and numbers.' }, 400);
        return reply(await joinRoom(who.userId, code));
      }
      case 'start':
      case 'stop':
      case 'cheer':
      case 'leave': {
        const id = parseRoomId(body.room);
        if (!id) return json({ error: 'bad_request', message: 'That room could not be found.' }, 400);
        if (body.action === 'leave') {
          await leaveRoom(who.userId, id);
          return json({ ok: true });
        }
        if (body.action === 'start') return reply(await startRoom(who.userId, id));
        if (body.action === 'stop') return reply(await stopRoom(who.userId, id));
        const kind = parseCheer(body.kind);
        if (!kind) return json({ error: 'bad_request', message: 'Choose one of the cheers.' }, 400);
        const seat = parseSeat(body.seat);
        if (seat === undefined) return json({ error: 'bad_request', message: 'Choose one of the desks.' }, 400);
        return reply(await cheerRoom(who.userId, id, kind, seat));
      }
      default:
        return json({ error: 'bad_request', message: 'Unknown request.' }, 400);
    }
  } catch (error) {
    return failure(error);
  }
}
