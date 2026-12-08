import type { AcademicPath } from '@/academic';
import type { ForumPostJson, ForumReplyJson, MyQuestion, ReportReason, TargetKind } from '@/server/community';
import { t, type StringKey } from '@/i18n';
import { currentToken } from '@/sync/auth';

export type ForumPost = ForumPostJson;
export type ForumReply = ForumReplyJson;
export type { MyQuestion, ReportReason, TargetKind };

/** A failed call to /api/community. `status` 0 means the network itself failed (offline, timed out). */
export class CommunityError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    /** For `blocked`: why the safety check refused the text. */
    readonly reason?: string,
  ) {
    super(message);
  }

  /** Worth trying again: no connection, the server is busy or down, or we were told to slow down. */
  get retryable(): boolean {
    return this.status === 0 || this.status === 429 || this.status >= 500;
  }

  /** The safety check refused the text, so the student must change it. */
  get blocked(): boolean {
    return this.code === 'blocked';
  }
}

export interface FeedQuery {
  path: AcademicPath;
  /** A topic id, or 'all'. */
  topic: string;
  q?: string;
  /** The `next` of the previous page. */
  before?: string | null;
}

export interface FeedPage {
  posts: ForumPost[];
  next: string | null;
}

export interface Discussion {
  post: ForumPost;
  replies: ForumReply[];
}

export interface ActivityItem {
  id: string;
  title: string;
  /** How many replies other students have written on this question. */
  replies: number;
  latestAt: string;
}

export interface CommunityApi {
  feed(query: FeedQuery): Promise<FeedPage>;
  discussion(id: string): Promise<Discussion>;
  ask(input: { path: AcademicPath; topic: string; title: string; body: string; name: string }): Promise<ForumPost>;
  reply(input: { post: string; body: string; name: string }): Promise<ForumReply>;
  like(kind: TargetKind, id: string): Promise<{ liked: boolean; likes: number }>;
  /** The student's own questions that other students have replied to. */
  activity(): Promise<ActivityItem[]>;
  /** All of the student's own questions, for "Your questions" (an empty list until migration 0030 has been run). */
  myQuestions(): Promise<MyQuestion[]>;
  /** The asker picks the answer; `null` takes the choice back. */
  solve(post: string, reply: string | null): Promise<void>;
  report(kind: TargetKind, id: string, reason: ReportReason): Promise<{ hidden: boolean }>;
  remove(kind: TargetKind, id: string): Promise<void>;
}

const READ_TIMEOUT_MS = 20_000;
/** A new post or reply waits for the server's safety check, which may try two AI models (up to ~24 s). Giving up sooner could leave a post saved that the student then posts again. */
const WRITE_TIMEOUT_MS = 45_000;

/** The client of our own `/api/community` route. `getToken` supplies the signed-in student's session token for every call. */
export function createCommunityApi(getToken: () => Promise<string | null> = currentToken, fetchImpl: typeof fetch = fetch): CommunityApi {
  async function call(method: 'GET' | 'POST', query: string, body?: unknown): Promise<any> {
    const token = await getToken();
    if (!token) throw new CommunityError(401, 'unauthorized', t('community.loginAgain'));
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), method === 'GET' ? READ_TIMEOUT_MS : WRITE_TIMEOUT_MS);
    let response: Response;
    try {
      response = await fetchImpl(`/api/community${query}`, {
        method,
        headers: { authorization: `Bearer ${token}`, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: controller.signal,
      });
    } catch {
      throw new CommunityError(0, 'offline', t('community.offline'));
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
      throw new CommunityError(
        response.status,
        typeof data?.error === 'string' ? data.error : 'server',
        typeof data?.message === 'string' ? data.message : t('community.genericError'),
        typeof data?.reason === 'string' ? data.reason : undefined,
      );
    }
    return data;
  }

  const send = (body: Record<string, unknown>) => call('POST', '', body);

  return {
    async feed({ path, topic, q, before }) {
      const params = new URLSearchParams({ path, topic });
      if (q?.trim()) params.set('q', q.trim());
      if (before) params.set('before', before);
      const data = await call('GET', `?${params}`);
      return { posts: Array.isArray(data?.posts) ? data.posts : [], next: typeof data?.next === 'string' ? data.next : null };
    },
    async discussion(id) {
      const data = await call('GET', `?post=${encodeURIComponent(id)}`);
      return { post: data.post, replies: Array.isArray(data.replies) ? data.replies : [] };
    },
    async activity() {
      const data = await call('GET', '?mine=1');
      return Array.isArray(data?.items) ? data.items : [];
    },
    async myQuestions() {
      const data = await call('GET', '?mine=all');
      return Array.isArray(data?.items) ? data.items : [];
    },
    async ask(input) {
      return (await send({ action: 'post', ...input })).post;
    },
    async reply(input) {
      return (await send({ action: 'reply', ...input })).reply;
    },
    async like(kind, id) {
      const data = await send({ action: 'like', kind, id });
      return { liked: !!data.liked, likes: Number(data.likes) || 0 };
    },
    async solve(post, reply) {
      await send({ action: 'solve', post, reply });
    },
    async report(kind, id, reason) {
      const data = await send({ action: 'report', kind, id, reason });
      return { hidden: !!data.hidden };
    },
    async remove(kind, id) {
      await send({ action: 'delete', kind, id });
    },
  };
}

export const communityApi: CommunityApi = createCommunityApi();

/** What to tell the student about a failed call, in their language: the safety refusals are worded here from the server's reason code. */
export function messageOf(e: unknown): string {
  if (!(e instanceof CommunityError)) return t('community.genericError');
  if (e.blocked && e.reason) {
    const key = `blocked.${e.reason}` as StringKey;
    const worded = t(key);
    // An unknown reason would come back as the key itself; fall back to the server's own wording.
    if (worded !== key && worded) return worded;
  }
  return e.message;
}
