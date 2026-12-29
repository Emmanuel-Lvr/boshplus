import { cleanCode, isCode, withDash } from '@/invite/code';
import type { CheerKind, InviteState, InviteWeek, RedeemAnswer } from '@/invite/types';

import { avatarId, boardName } from './league';
import { rpc, type DbConfig } from './supabase';

/**
 * "Invite a friend", server side (supabase/migrations/0031_invites.sql). The database decides everything: who gets days, when, and
 * how often. This file checks what the app sends and cleans what goes back: first names only, never an account id.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const count = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
const day = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '');
const time = (v: unknown) => (typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? v : null);
const status = (v: unknown) => (v === 'done' ? 'done' : 'waiting');
const cheerKind = (v: unknown): CheerKind | null => (v === 1 || v === 2 || v === 3 ? v : null);

function shapeWeek(w: any): InviteWeek {
  return {
    id: String(w?.id ?? ''),
    name: boardName(w?.name),
    avatar: avatarId(w?.avatar),
    start: day(w?.start),
    days: (Array.isArray(w?.days) ? w.days : []).slice(0, 7).map((d: any) => ({ day: day(d?.day), you: d?.you === true, friend: d?.friend === true })),
    shared: count(w?.shared),
    claimed: w?.claimed === true,
    cheered: w?.cheered === true,
    cheer: cheerKind(w?.cheer),
  };
}

export function shapeInvites(raw: any): InviteState {
  return {
    code: withDash(String(raw?.code ?? '')),
    month: count(raw?.month),
    limit: count(raw?.limit) || 5,
    resets: day(raw?.resets),
    gold: raw?.gold === true,
    friends: (Array.isArray(raw?.friends) ? raw.friends : []).map((f: any) => ({
      id: String(f?.id ?? ''),
      name: boardName(f?.name),
      avatar: avatarId(f?.avatar),
      status: status(f?.status),
      paid: f?.paid === true,
      cheered: f?.cheered === true,
    })),
    gift: raw?.gift
      ? { id: String(raw.gift.id ?? ''), name: raw.gift.name ? boardName(raw.gift.name) : null, avatar: avatarId(raw.gift.avatar), status: status(raw.gift.status), doneAt: time(raw.gift.doneAt) }
      : null,
    canEnter: raw?.canEnter === true,
    weeks: (Array.isArray(raw?.weeks) ? raw.weeks : []).map(shapeWeek),
  };
}

export type InviteChange = { action: 'redeem'; code: string } | { action: 'cheer'; id: string; kind: CheerKind } | { action: 'claim'; id: string };

export function parseInviteChange(body: any): InviteChange | null {
  if (body?.action === 'redeem' && typeof body.code === 'string' && body.code.length <= 200) return { action: 'redeem', code: cleanCode(body.code) };
  if (typeof body?.id !== 'string' || !UUID.test(body.id)) return null;
  const kind = cheerKind(body.kind);
  if (body.action === 'cheer' && kind) return { action: 'cheer', id: body.id, kind };
  return body.action === 'claim' ? { action: 'claim', id: body.id } : null;
}

export const invitesOf = async (userId: string, config?: DbConfig | null): Promise<InviteState> => shapeInvites(await rpc<unknown>('invite_state', { p_user: userId }, config));

/** Whose code it is: a first name and a picture, or null for a code nobody has. */
export async function lookupInvite(raw: string, config?: DbConfig | null): Promise<{ name: string; avatar: string | null } | null> {
  const code = cleanCode(raw);
  if (!isCode(code)) return null;
  const found = await rpc<any>('invite_lookup', { p_code: code }, config);
  return found ? { name: boardName(found.name), avatar: avatarId(found.avatar) } : null;
}

export async function redeemInvite(userId: string, code: string, device: string, config?: DbConfig | null): Promise<RedeemAnswer> {
  const answer = await rpc<any>('invite_redeem', { p_user: userId, p_code: code, p_device: device }, config);
  if (answer?.ok === true) return { ok: true };
  return { problem: answer?.error === 'own' || answer?.error === 'not_new' ? answer.error : 'unknown' };
}

export const cheerInvite = async (userId: string, id: string, kind: CheerKind, config?: DbConfig | null) =>
  (await rpc<any>('invite_cheer', { p_user: userId, p_invite: id, p_kind: kind }, config))?.ok === true;

/** The XP earned by five days together: 50 the first time it is asked for, 0 after that. */
export const claimInviteWeek = async (userId: string, id: string, config?: DbConfig | null) => count(await rpc<number>('invite_claim_week', { p_user: userId, p_invite: id }, config));

/** Account deletion: the student leaves every invitation. */
export const eraseInvites = (userId: string, config?: DbConfig | null) => rpc<number>('invite_delete_user', { p_user: userId }, config);
