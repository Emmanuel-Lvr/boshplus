import { getSubject, isAcademicPath, type AcademicPath } from '@/academic';
import { levelFor } from '@/lib/progress';
import { rpc, type DbConfig } from './supabase';

/**
 * The student forum, server side: checks what the app sends, then calls the database functions (supabase/migrations/0002).
 * The safety rules for the text live in community-safety.ts; who is asking is decided in the route, from the session token.
 */

export const TITLE_MIN = 5;
export const TITLE_MAX = 140;
export const POST_BODY_MAX = 2000;
export const REPLY_MAX = 1500;
export const SEARCH_MAX = 80;
export const PAGE_SIZE = 20;

export const REPORT_REASONS = ['unsafe', 'personal_info', 'spam', 'wrong', 'other'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

export type TargetKind = 'post' | 'reply';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isId = (value: unknown): value is string => typeof value === 'string' && UUID.test(value);
const isKind = (value: unknown): value is TargetKind => value === 'post' || value === 'reply';

/* ------------------------------------------------------------------ cleaning what the app sends */

/** Text as a student typed it, made safe to store: no control or invisible characters, tidy spacing, at most `max` characters. */
export function cleanText(value: unknown, max: number): string {
  if (typeof value !== 'string') return '';
  return value
    .normalize('NFC')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200F\u2028\u2029\u202A-\u202E\u2060\uFEFF]/g, '')
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, max)
    .trim();
}

/** The first name shown on posts: one word, letters/digits/hyphens/apostrophes, short. */
export function cleanName(value: unknown): string {
  const first = cleanText(value, 60).split(/\s+/)[0] ?? '';
  const name = first.replace(/[^\p{L}\p{N}'’-]/gu, '').slice(0, 24);
  return name || 'Student';
}

/** 'general' and 'papers' exist on every path; any other topic must be a subject of the student's own path. */
export function topicAllowed(path: AcademicPath, topic: string): boolean {
  if (topic === 'general' || topic === 'papers') return true;
  return getSubject(topic)?.academicPath === path;
}

/* ------------------------------------------------------------------ requests */

export interface NewPost {
  path: AcademicPath;
  topic: string;
  title: string;
  body: string;
  name: string;
}

export function parseNewPost(input: unknown): NewPost | { error: string } {
  const b = (input ?? {}) as Record<string, unknown>;
  if (!isAcademicPath(b.path)) return { error: 'Choose your course first.' };
  const topic = typeof b.topic === 'string' ? b.topic : '';
  if (!topicAllowed(b.path, topic)) return { error: 'Pick a topic from the list.' };
  const title = cleanText(b.title, TITLE_MAX).replace(/\s*\n\s*/g, ' ');
  if (title.length < TITLE_MIN) return { error: `Give your question a title of at least ${TITLE_MIN} characters.` };
  const body = cleanText(b.body, POST_BODY_MAX);
  return { path: b.path, topic, title, body, name: cleanName(b.name) };
}

export interface NewReply {
  post: string;
  body: string;
  name: string;
}

export function parseNewReply(input: unknown): NewReply | { error: string } {
  const b = (input ?? {}) as Record<string, unknown>;
  if (!isId(b.post)) return { error: 'Open the discussion again and retry.' };
  const body = cleanText(b.body, REPLY_MAX);
  if (!body) return { error: 'Write your reply first.' };
  return { post: b.post, body, name: cleanName(b.name) };
}

export interface Target {
  kind: TargetKind;
  id: string;
}

export function parseTarget(input: unknown): Target | { error: string } {
  const b = (input ?? {}) as Record<string, unknown>;
  if (!isKind(b.kind) || !isId(b.id)) return { error: 'That could not be found.' };
  return { kind: b.kind, id: b.id };
}

export interface ListQuery {
  path: AcademicPath;
  topic: string | null;
  q: string | null;
  before: string | null;
}

export function parseListQuery(params: URLSearchParams): ListQuery | { error: string } {
  const path = params.get('path');
  if (!isAcademicPath(path)) return { error: 'Choose your course first.' };
  const topic = params.get('topic');
  if (topic && topic !== 'all' && !/^[a-z0-9-]{1,60}$/.test(topic)) return { error: 'Unknown topic.' };
  const before = params.get('before');
  if (before && Number.isNaN(Date.parse(before))) return { error: 'Invalid page.' };
  return { path, topic: topic && topic !== 'all' ? topic : null, q: cleanText(params.get('q'), SEARCH_MAX) || null, before: before ? new Date(before).toISOString() : null };
}

/* ------------------------------------------------------------------ the database */

export interface ForumPostJson {
  id: string;
  authorName: string;
  authorLevel: number;
  /** The avatar id the author chose in the app, or null (and missing before migration 0030). The app shows only ids it knows. */
  authorAvatar?: string | null;
  topic: string;
  title: string;
  body: string;
  likes: number;
  replies: number;
  solved: boolean;
  solvedReplyId: string | null;
  createdAt: string;
  liked: boolean;
  mine: boolean;
}

export interface ForumReplyJson {
  id: string;
  authorName: string;
  authorLevel: number;
  authorAvatar?: string | null;
  body: string;
  likes: number;
  createdAt: string;
  liked: boolean;
  mine: boolean;
  byAsker: boolean;
}

/** What the database functions answer when a request cannot be done for an expected reason. */
export type Refusal = { ok: false; error: 'not_found' | 'forbidden' | 'own_content' };

/** The level shown on a student's posts: worked out here from their synced XP, never taken from the app. */
export async function authorLevel(userId: string, config?: DbConfig | null): Promise<number> {
  const xp = await rpc<number | string | null>('forum_author_xp', { p_user: userId }, config);
  const n = Number(xp);
  return levelFor(Number.isFinite(n) ? Math.min(Math.max(n, 0), 10_000_000) : 0);
}

export const listPosts = (userId: string, q: ListQuery, config?: DbConfig | null) =>
  rpc<{ posts: ForumPostJson[]; next: string | null }>(
    'forum_list',
    { p_user: userId, p_path: q.path, p_topic: q.topic, p_q: q.q, p_before: q.before, p_limit: PAGE_SIZE },
    config,
  );

export const getPost = (userId: string, post: string, config?: DbConfig | null) =>
  rpc<{ ok: true; post: ForumPostJson; replies: ForumReplyJson[] } | Refusal>('forum_get', { p_user: userId, p_post: post }, config);

export const createPost = (userId: string, level: number, p: NewPost, config?: DbConfig | null) =>
  rpc<{ ok: true; post: ForumPostJson }>(
    'forum_create_post',
    { p_user: userId, p_name: p.name, p_level: level, p_path: p.path, p_topic: p.topic, p_title: p.title, p_body: p.body },
    config,
  );

export const createReply = (userId: string, level: number, r: NewReply, config?: DbConfig | null) =>
  rpc<{ ok: true; reply: ForumReplyJson } | Refusal>('forum_create_reply', { p_user: userId, p_name: r.name, p_level: level, p_post: r.post, p_body: r.body }, config);

export const toggleLike = (userId: string, t: Target, config?: DbConfig | null) =>
  rpc<{ ok: true; liked: boolean; likes: number } | Refusal>('forum_toggle_like', { p_user: userId, p_kind: t.kind, p_id: t.id }, config);

export const markSolved = (userId: string, post: string, reply: string | null, config?: DbConfig | null) =>
  rpc<{ ok: true; solvedReplyId: string | null } | Refusal>('forum_mark_solved', { p_user: userId, p_post: post, p_reply: reply }, config);

export const reportContent = (userId: string, t: Target, reason: ReportReason, config?: DbConfig | null) =>
  rpc<{ ok: true; hidden: boolean } | Refusal>('forum_report', { p_user: userId, p_kind: t.kind, p_id: t.id, p_reason: reason }, config);

export const deleteContent = (userId: string, t: Target, config?: DbConfig | null) =>
  rpc<{ ok: true } | Refusal>('forum_delete', { p_user: userId, p_kind: t.kind, p_id: t.id }, config);

export interface ActivityItem {
  id: string;
  title: string;
  /** How many replies other students have written on this question. */
  replies: number;
  latestAt: string;
}

/** The student's own questions that other students have replied to. The app compares the counts with what the student has already seen. */
export async function myActivity(userId: string, config?: DbConfig | null): Promise<ActivityItem[]> {
  const raw = await rpc<unknown>('forum_my_activity', { p_user: userId, p_limit: 30 }, config);
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((r: any): ActivityItem[] =>
    isId(r?.id) && typeof r.title === 'string' && Number.isFinite(r.replies) && r.replies > 0
      ? [{ id: r.id, title: r.title.slice(0, 140), replies: Math.floor(r.replies), latestAt: typeof r.latestAt === 'string' ? r.latestAt : '' }]
      : [],
  );
}

export interface MyQuestion {
  id: string;
  title: string;
  topic: string;
  /** Replies from other students. */
  replies: number;
  solved: boolean;
  createdAt: string;
  /** The newest of those replies, or null. */
  latestAt: string | null;
}

/** All of the student's own questions for "Your questions" (migration 0030), newest activity first. */
export async function myQuestions(userId: string, config?: DbConfig | null): Promise<MyQuestion[]> {
  const raw = await rpc<unknown>('forum_my_questions', { p_user: userId, p_limit: 50 }, config);
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((r: any): MyQuestion[] =>
    isId(r?.id) && typeof r.title === 'string'
      ? [
          {
            id: r.id,
            title: r.title.slice(0, 140),
            topic: typeof r.topic === 'string' ? r.topic.slice(0, 40) : 'general',
            replies: Number.isFinite(r.replies) && r.replies > 0 ? Math.floor(r.replies) : 0,
            solved: r.solved === true,
            createdAt: typeof r.createdAt === 'string' ? r.createdAt : '',
            latestAt: typeof r.latestAt === 'string' ? r.latestAt : null,
          },
        ]
      : [],
  );
}

/** Account deletion: everything the student wrote, liked or reported in the forum. Returns how many posts and replies were removed. */
export const eraseForum = (userId: string, config?: DbConfig | null) => rpc<number>('forum_delete_user', { p_user: userId }, config);
