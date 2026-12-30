import { getSubject } from '@/academic/subjects';
import { levelFor } from '@/lib/progress';
import { BREAK_MINUTES, CHEERS, FOCUS_MINUTES, MAX_ROUNDS, ROOM_CAPACITY, type Cheer } from '@/rooms/constants';

import { isId } from './community';
import { boardName } from './league';
import { rpc, type DbConfig } from './supabase';

/**
 * Study rooms, server side: a shared focus timer for a few friends (supabase/migrations/0007_study_rooms.sql, and 0033 for
 * avatars and cheers sent to one desk). There is no
 * free text: the subject is one of the app's own, the lengths come from a short list, and the only thing students can send each
 * other is one of a handful of preset cheers.
 */

export { BREAK_MINUTES, CHEERS, FOCUS_MINUTES, MAX_ROUNDS, ROOM_CAPACITY, type Cheer };

export interface NewRoom {
  subject: string;
  focusMin: number;
  breakMin: number;
  rounds: number;
}

const oneOf = <T extends number>(list: readonly T[], v: unknown): v is T => typeof v === 'number' && (list as readonly number[]).includes(v);

/** 'general', or the id of one of the app's subjects. */
export const subjectAllowed = (id: unknown): id is string => typeof id === 'string' && (id === 'general' || getSubject(id) !== undefined);

export function parseNewRoom(input: unknown): NewRoom | { error: string } {
  const b = (input ?? {}) as Record<string, unknown>;
  if (!subjectAllowed(b.subject)) return { error: 'Choose a subject from the list.' };
  if (!oneOf(FOCUS_MINUTES, b.focusMin)) return { error: 'Choose how long each focus block lasts.' };
  if (!oneOf(BREAK_MINUTES, b.breakMin)) return { error: 'Choose how long each break lasts.' };
  const rounds = b.rounds;
  if (typeof rounds !== 'number' || !Number.isInteger(rounds) || rounds < 1 || rounds > MAX_ROUNDS) return { error: 'Choose how many rounds.' };
  return { subject: b.subject, focusMin: b.focusMin, breakMin: b.breakMin, rounds };
}

/** A room code as typed: letters and digits only, any case, with spaces or dashes allowed between. */
export function parseCode(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const code = input.replace(/[\s-]+/g, '').toUpperCase();
  return /^[A-Z0-9]{6}$/.test(code) ? code : null;
}

export const parseRoomId = (input: unknown): string | null => (isId(input) ? input : null);

/** Whose desk a cheer is for: a seat from the room's own list, null for everybody, or undefined when it is not one. */
export const parseSeat = (input: unknown): string | null | undefined => (input === undefined || input === null ? null : isId(input) ? input : undefined);

export const parseCheer = (input: unknown): Cheer | null => (typeof input === 'string' && (CHEERS as readonly string[]).includes(input) ? (input as Cheer) : null);

/* ------------------------------------------------------------------ what the app receives */

export interface RoomMember {
  name: string;
  level: number;
  here: boolean;
  you: boolean;
  owner: boolean;
  cheer: Cheer | null;
  /** When the cheer was sent (ISO), so the app can show each one once. */
  cheerAt: string | null;
  /** The avatar they chose in the app, or null. Missing (like the two below) before migration 0033. The app shows only ids it knows. */
  avatar?: string | null;
  /** A random id for their stay in this room, never their account's: a cheer is sent to it. */
  seat?: string | null;
  /** The seat their cheer was for; null when it was for everybody. */
  cheerSeat?: string | null;
}

export interface RoomJson {
  id: string;
  code: string;
  subject: string;
  focusSec: number;
  breakSec: number;
  rounds: number;
  /** ISO time the timer was started by the owner, or null while the room is waiting. */
  startedAt: string | null;
  /** The caller owns the room (only they can start and stop the timer). */
  owner: boolean;
  members: RoomMember[];
}

export interface RoomState {
  /** The server's clock (ISO): the timer is worked out from this, not from the phone's clock. */
  now: string;
  room: RoomJson;
}

const num = (v: unknown, min: number, max: number, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : fallback);
const iso = (v: unknown): string | null => (typeof v === 'string' && Number.isFinite(Date.parse(v)) ? new Date(Date.parse(v)).toISOString() : null);

/** The database's answer, made safe for the app: clean names, a level instead of raw XP, only known cheers. */
export function shapeState(raw: any): RoomState | null {
  const r = raw?.room;
  if (!raw || raw.ok !== true || !r || !isId(r.id)) return null;
  const now = iso(raw.now);
  if (!now) return null;
  const members: RoomMember[] = (Array.isArray(r.members) ? r.members : []).slice(0, ROOM_CAPACITY).map((m: any) => ({
    name: boardName(m?.name),
    level: levelFor(Math.min(num(m?.totalXp, 0, 10_000_000, 0), 10_000_000)),
    here: m?.here === true,
    you: m?.you === true,
    owner: m?.owner === true,
    cheer: parseCheer(m?.cheer),
    cheerAt: iso(m?.cheerAt),
    avatar: typeof m?.avatar === 'string' && /^[a-z0-9-]{1,40}$/.test(m.avatar) ? m.avatar : null,
    seat: isId(m?.seat) ? m.seat : null,
    cheerSeat: isId(m?.cheerSeat) ? m.cheerSeat : null,
  }));
  return {
    now,
    room: {
      id: r.id,
      code: typeof r.code === 'string' && /^[A-Z0-9]{6}$/.test(r.code) ? r.code : '------',
      subject: subjectAllowed(r.subject) ? r.subject : 'general',
      focusSec: num(r.focusSec, 300, 7200, 1500),
      breakSec: num(r.breakSec, 60, 1800, 300),
      rounds: num(r.rounds, 1, MAX_ROUNDS, 4),
      startedAt: iso(r.startedAt),
      owner: r.owner === true,
      members,
    },
  };
}

/** What the database said when it refused: the reason, or null when it answered. */
export type RoomRefusal = 'not_found' | 'full' | 'not_member' | 'forbidden' | 'bad_request' | 'busy';
const REFUSALS: readonly string[] = ['not_found', 'full', 'not_member', 'forbidden', 'bad_request', 'busy'];

export function refusalOf(raw: any): RoomRefusal | null {
  if (raw?.ok === false && typeof raw.error === 'string') return (REFUSALS.includes(raw.error) ? raw.error : 'bad_request') as RoomRefusal;
  return null;
}

/* ------------------------------------------------------------------ the database calls */

type Answer = { state: RoomState } | { refusal: RoomRefusal };

function answer(raw: unknown): Answer {
  const refusal = refusalOf(raw);
  if (refusal) return { refusal };
  const state = shapeState(raw);
  return state ? { state } : { refusal: 'not_found' };
}

export async function createRoom(userId: string, r: NewRoom, config?: DbConfig | null): Promise<Answer> {
  return answer(await rpc<unknown>('room_create', { p_user: userId, p_subject: r.subject, p_focus: r.focusMin * 60, p_break: r.breakMin * 60, p_rounds: r.rounds }, config));
}
export async function joinRoom(userId: string, code: string, config?: DbConfig | null): Promise<Answer> {
  return answer(await rpc<unknown>('room_join', { p_user: userId, p_code: code }, config));
}
export async function roomState(userId: string, room: string, config?: DbConfig | null): Promise<Answer> {
  return answer(await rpc<unknown>('room_state', { p_user: userId, p_room: room }, config));
}
export async function startRoom(userId: string, room: string, config?: DbConfig | null): Promise<Answer> {
  return answer(await rpc<unknown>('room_start', { p_user: userId, p_room: room }, config));
}
export async function stopRoom(userId: string, room: string, config?: DbConfig | null): Promise<Answer> {
  return answer(await rpc<unknown>('room_stop', { p_user: userId, p_room: room }, config));
}
export async function cheerRoom(userId: string, room: string, kind: Cheer, seat: string | null = null, config?: DbConfig | null): Promise<Answer> {
  // The seat is only sent when there is one, so a database from before migration 0033 still takes a cheer for everybody.
  return answer(await rpc<unknown>('room_cheer', { p_user: userId, p_room: room, p_kind: kind, ...(seat ? { p_seat: seat } : null) }, config));
}
export async function leaveRoom(userId: string, room: string, config?: DbConfig | null): Promise<void> {
  await rpc<unknown>('room_leave', { p_user: userId, p_room: room }, config);
}
/** The room the student is in now (so the app can take them back to it), or null. */
export async function myRoom(userId: string, config?: DbConfig | null): Promise<string | null> {
  const raw = await rpc<{ id?: unknown } | null>('room_mine', { p_user: userId }, config);
  return isId(raw?.id) ? (raw?.id as string) : null;
}
/** Account deletion. */
export const eraseRooms = (userId: string, config?: DbConfig | null) => rpc<number>('room_delete_user', { p_user: userId }, config);
/** Account deletion, quiz battles (0016): their rooms pass on, and their games, rewards, chat and reports go. */
export const eraseQuizRooms = (userId: string, config?: DbConfig | null) => rpc<number>('qr_delete_user', { p_user: userId }, config);
