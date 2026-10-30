import { isId } from './community';
import { rpc, type DbConfig } from './supabase';

/**
 * Moderation for the owner: the posts and replies that students reported or that were hidden after reports, and a way to
 * decide on each. Who the owner is comes from the server's own setting, never from the app:
 *
 *   ADMIN_USER_IDS   the Clerk user ids allowed in, separated by commas (Clerk dashboard > Users)
 */

export const adminIds = (env: Record<string, string | undefined> = process.env): string[] =>
  (env.ADMIN_USER_IDS ?? '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean);

export const isAdmin = (userId: string, env: Record<string, string | undefined> = process.env): boolean => adminIds(env).includes(userId);

export interface ReviewItem {
  kind: 'post' | 'reply';
  id: string;
  /** The question the item belongs to (its own id for a post). */
  postId: string;
  authorId: string;
  authorName: string;
  authorLevel: number;
  path: string;
  topic: string;
  /** The question's title, for a reply too. */
  title: string;
  body: string;
  status: 'visible' | 'hidden';
  createdAt: string;
  reports: number;
  /** How many reports gave each reason: { spam: 2, unsafe: 1 }. */
  reasons: Record<string, number>;
}

export type Decision = 'keep' | 'remove';
export const isDecision = (v: unknown): v is Decision => v === 'keep' || v === 'remove';

const text = (v: unknown, max: number): string => (typeof v === 'string' ? v.slice(0, max) : '');
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);

/** The database's list, made safe for the screen (unexpected shapes are dropped, not trusted). */
export function shapeReview(raw: unknown): ReviewItem[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((r: any): ReviewItem[] => {
    if ((r?.kind !== 'post' && r?.kind !== 'reply') || !isId(r.id) || !isId(r.postId)) return [];
    const reasons: Record<string, number> = {};
    if (r.reasons && typeof r.reasons === 'object') for (const [k, v] of Object.entries(r.reasons)) reasons[k.slice(0, 20)] = num(v);
    return [
      {
        kind: r.kind,
        id: r.id,
        postId: r.postId,
        authorId: text(r.authorId, 128),
        authorName: text(r.authorName, 40),
        authorLevel: num(r.authorLevel),
        path: text(r.path, 10),
        topic: text(r.topic, 60),
        title: text(r.title, 140),
        body: text(r.body, 2000),
        status: r.status === 'hidden' ? 'hidden' : 'visible',
        createdAt: text(r.createdAt, 40),
        reports: num(r.reports),
        reasons,
      },
    ];
  });
}

export const reviewQueue = async (config?: DbConfig | null): Promise<ReviewItem[]> => shapeReview(await rpc<unknown>('forum_review_list', { p_limit: 100 }, config));

export const decide = (kind: 'post' | 'reply', id: string, action: Decision, config?: DbConfig | null) =>
  rpc<{ ok: true } | { ok: false; error: 'not_found' | 'bad_request' }>('forum_review_decide', { p_kind: kind, p_id: id, p_action: action }, config);
