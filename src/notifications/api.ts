import type { AcademicPath } from '@/academic';
import type { BadgeId, InboxPage, NotificationJson, NotificationKind } from '@/server/notifications';
import { t } from '@/i18n';
import { currentToken } from '@/sync/auth';

export type { BadgeId, InboxPage, NotificationJson, NotificationKind };

/** A failed call to /api/notifications. `status` 0 means the network itself failed (offline, timed out). */
export class NotificationsError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export interface NotificationsApi {
  /** One page of the inbox, newest first; pass the previous page's `next` as `before` for the following one. */
  list(before?: string | null): Promise<InboxPage>;
  /** Just the number for the bell. */
  unread(): Promise<number>;
  /** Marks some (or, with null, all) as read; resolves to how many are still unread. */
  markRead(ids: string[] | null): Promise<number>;
  remove(id: string): Promise<number>;
  clear(): Promise<void>;
  /** Puts a badge the student just earned in their own inbox (once; a repeat is ignored). Resolves to the unread count. */
  badge(id: BadgeId): Promise<number>;
  /** Puts this week's study-time goal, reached, in their own inbox (once a week). */
  goal(week: string, minutes: number, goal: number): Promise<number>;
  /** Asks the server for last week's league result; it lands in the inbox only when the student was ranked. */
  league(path: AcademicPath): Promise<number>;
}

const TIMEOUT_MS = 15_000;

/** The client of our own `/api/notifications` route. `getToken` supplies the signed-in student's session token for every call. */
export function createNotificationsApi(getToken: () => Promise<string | null> = currentToken, fetchImpl: typeof fetch = fetch): NotificationsApi {
  async function call(method: 'GET' | 'POST', query: string, body?: unknown): Promise<any> {
    const token = await getToken();
    if (!token) throw new NotificationsError(401, 'unauthorized', t('community.loginAgain'));
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    let response: Response;
    try {
      response = await fetchImpl(`/api/notifications${query}`, {
        method,
        headers: { authorization: `Bearer ${token}`, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: controller.signal,
      });
    } catch {
      throw new NotificationsError(0, 'offline', t('notifications.offline'));
    } finally {
      clearTimeout(timer);
    }
    let data: any = null;
    try {
      data = await response.json();
    } catch {
      // Not JSON: handled below by status.
    }
    if (!response.ok) {
      throw new NotificationsError(response.status, typeof data?.error === 'string' ? data.error : 'server', typeof data?.message === 'string' ? data.message : t('community.genericError'));
    }
    return data;
  }

  const number = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0);

  return {
    async list(before) {
      const data = await call('GET', before ? `?before=${encodeURIComponent(before)}` : '');
      return { items: Array.isArray(data?.items) ? data.items : [], next: typeof data?.next === 'string' ? data.next : null, unread: number(data?.unread) };
    },
    async unread() {
      return number((await call('GET', '?count=1'))?.unread);
    },
    async markRead(ids) {
      return number((await call('POST', '', ids === null ? { action: 'read' } : { action: 'read', ids }))?.unread);
    },
    async remove(id) {
      return number((await call('POST', '', { action: 'delete', id }))?.unread);
    },
    async clear() {
      await call('POST', '', { action: 'clear' });
    },
    async badge(id) {
      return number((await call('POST', '', { action: 'badge', id }))?.unread);
    },
    async goal(week, minutes, goal) {
      return number((await call('POST', '', { action: 'goal', week, minutes, goal }))?.unread);
    },
    async league(path) {
      return number((await call('POST', '', { action: 'league', path }))?.unread);
    },
  };
}

export const notificationsApi: NotificationsApi = createNotificationsApi();
