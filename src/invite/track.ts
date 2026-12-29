import type { InviteFriend, InviteState } from './types';

/** One of this month's five places: a friend, the next free place, or a later one. The fifth wins the gold frame. */
export type Place = { kind: 'done' | 'waiting'; friend: InviteFriend } | { kind: 'free' } | { kind: 'later' };

/** The first day of the month `resets` ends, as YYYY-MM-DD. */
function monthStart(resets: string): string {
  const [y, m] = resets.split('-').map(Number);
  return m === 1 ? `${y - 1}-12-01` : `${y}-${String(m - 1).padStart(2, '0')}-01`;
}

/** The day in Cameroon (UTC+1, no summer time), as the server counts it. */
const dayOf = (iso: string) => new Date(Date.parse(iso) + 3_600_000).toISOString().slice(0, 10);

/** This month's places in order: friends who finished a lesson, friends still to finish, then free ones. */
export function placesOf(state: InviteState): Place[] {
  const start = monthStart(state.resets);
  const done = state.friends.filter((f) => f.status === 'done' && f.paid && (!f.doneAt || dayOf(f.doneAt) >= start)).slice(-state.month || undefined).slice(0, state.month);
  const waiting = state.friends.filter((f) => f.status === 'waiting');
  const places: Place[] = [...done.map((friend): Place => ({ kind: 'done', friend })), ...waiting.map((friend): Place => ({ kind: 'waiting', friend }))].slice(0, state.limit);
  while (places.length < state.limit) places.push({ kind: places.some((p) => p.kind === 'free') ? 'later' : 'free' });
  return places;
}

/** The place to open first: the newest friend still waiting, else the newest one done, else the free one. */
export function firstPlace(places: Place[]): number {
  const last = (kind: Place['kind']) => places.findLastIndex((p) => p.kind === kind);
  return Math.max(0, last('waiting') >= 0 ? last('waiting') : last('done') >= 0 ? last('done') : 0);
}
