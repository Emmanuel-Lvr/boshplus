import { rpc, type DbConfig } from './supabase';

/**
 * The notifications inbox, server side: checks what the app sends, then calls the database functions
 * (supabase/migrations/0009_notifications.sql). The notifications themselves are written by database triggers when
 * something happens in the forum; who is asking is decided in the route, from the session token.
 */

export const NOTIFICATION_KINDS = ['reply', 'answer', 'like', 'announcement'] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

export const PAGE_SIZE = 20;
/** Most ids one "mark as read" call may carry (an inbox page is 20; this leaves room for a few pages). */
export const MAX_IDS = 100;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isId = (value: unknown): value is string => typeof value === 'string' && UUID.test(value);

/** One row of the inbox as the app receives it. */
export interface NotificationJson {
  id: string;
  kind: NotificationKind;
  /** A first name, or null (a like carries no name; an announcement is from BoshPlus itself). */
  actor: string | null;
  /** The question's title, or the announcement's title. */
  subject: string;
  /** A preview of the reply, or the announcement's message. */
  body: string;
  postId: string | null;
  replyId: string | null;
  read: boolean;
  createdAt: string;
}

export interface InboxPage {
  items: NotificationJson[];
  next: string | null;
  unread: number;
}

/* ------------------------------------------------------------------ what the app sends */

export type InboxQuery = { before: string | null };

/** `?before=<iso>` of the previous page's `next`. Anything that is not a date is refused rather than guessed at. */
export function parseInboxQuery(params: URLSearchParams): InboxQuery | { error: string } {
  const before = params.get('before');
  if (before === null || before === '') return { before: null };
  if (before.length > 40 || Number.isNaN(Date.parse(before))) return { error: 'That page could not be found.' };
  return { before };
}

export type Change = { action: 'read'; ids: string[] | null } | { action: 'delete'; id: string } | { action: 'clear' };

/** `{action: 'read', ids}` marks some read, `{action: 'read'}` or `{action: 'read', all: true}` marks all of them. */
export function parseChange(input: unknown): Change | { error: string } {
  const b = (input ?? {}) as Record<string, unknown>;
  switch (b.action) {
    case 'read': {
      if (b.ids === undefined || b.all === true) return { action: 'read', ids: null };
      if (!Array.isArray(b.ids) || b.ids.length > MAX_IDS || !b.ids.every(isId)) return { error: 'Those notifications could not be found.' };
      return { action: 'read', ids: [...new Set(b.ids as string[])] };
    }
    case 'delete':
      return isId(b.id) ? { action: 'delete', id: b.id } : { error: 'That notification could not be found.' };
    case 'clear':
      return { action: 'clear' };
    default:
      return { error: 'Invalid request.' };
  }
}

/* ------------------------------------------------------------------ reading what the database says */

const text = (value: unknown, max: number) => (typeof value === 'string' ? value.slice(0, max) : '');
const idOrNull = (value: unknown) => (isId(value) ? value : null);

/** One database row, checked: a row that does not make sense is dropped rather than shown. */
function toItem(raw: any): NotificationJson | null {
  if (!isId(raw?.id) || !NOTIFICATION_KINDS.includes(raw.kind) || typeof raw.createdAt !== 'string') return null;
  return {
    id: raw.id,
    kind: raw.kind,
    actor: typeof raw.actor === 'string' && raw.actor ? raw.actor.slice(0, 40) : null,
    subject: text(raw.subject, 140),
    body: text(raw.body, 300),
    postId: idOrNull(raw.postId),
    replyId: idOrNull(raw.replyId),
    read: raw.read === true,
    createdAt: raw.createdAt,
  };
}

const count = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0);

export async function listInbox(userId: string, query: InboxQuery, config?: DbConfig | null): Promise<InboxPage> {
  const raw = await rpc<any>('notif_list', { p_user: userId, p_before: query.before, p_limit: PAGE_SIZE }, config);
  const items = Array.isArray(raw?.items) ? raw.items.flatMap((r: unknown) => toItem(r) ?? []) : [];
  return { items, next: typeof raw?.next === 'string' ? raw.next : null, unread: count(raw?.unread) };
}

export async function unreadCount(userId: string, config?: DbConfig | null): Promise<number> {
  return count(await rpc<unknown>('notif_unread', { p_user: userId }, config));
}

/** Applies a change and returns how many are still unread. */
export async function applyChange(userId: string, change: Change, config?: DbConfig | null): Promise<{ ok: true; unread: number } | { ok: false; error: 'not_found' }> {
  switch (change.action) {
    case 'read':
      return { ok: true, unread: count(await rpc<unknown>('notif_mark_read', { p_user: userId, p_ids: change.ids }, config)) };
    case 'delete': {
      const raw = await rpc<any>('notif_delete', { p_user: userId, p_id: change.id }, config);
      return raw?.ok === true ? { ok: true, unread: count(raw.unread) } : { ok: false, error: 'not_found' };
    }
    case 'clear':
      await rpc<unknown>('notif_clear', { p_user: userId }, config);
      return { ok: true, unread: 0 };
  }
}

/** Account deletion: the student's inbox. Returns how many notifications were removed. */
export const eraseNotifications = (userId: string, config?: DbConfig | null) => rpc<number>('notif_delete_user', { p_user: userId }, config);
