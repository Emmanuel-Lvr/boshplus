import { eraseForum } from './community';
import { eraseNotifications } from './notifications';
import { erasePush } from './push';
import { eraseExams } from './exams';
import { eraseFeedback } from './feedback';
import { eraseReports } from './reports';
import { eraseQuizRooms, eraseRooms } from './room';
import { eraseEntitlement } from './entitlement';
import { erasePayments } from './pawapay';
import { eraseHndPdfs } from './hnd';
import { eraseInvites } from './invites';
import { eraseMock } from './mock';
import { erasePaperDownloads } from './papers';
import { eraseScanRequests } from './smartscan';
import { DbError, rpc, type DbConfig } from './supabase';

/**
 * Cloud sync of a student's data: one JSON document per area (see supabase/migrations). The server treats each document
 * as opaque: the app decides what is inside and how two copies are merged (src/sync). The server's jobs are to know who
 * is asking, keep students apart, refuse stale saves, and keep documents a sensible size.
 */

export const DOC_KEYS = ['profile', 'progress', 'mistakes', 'chats', 'settings', 'revision', 'studylog'] as const;
export type DocKey = (typeof DOC_KEYS)[number];

export const isDocKey = (value: unknown): value is DocKey => typeof value === 'string' && (DOC_KEYS as readonly string[]).includes(value);

/** Matches the limit in the database. About 400 KB of JSON text. */
export const MAX_DOC_CHARS = 400_000;

export interface StoredDoc {
  version: number;
  data: Record<string, unknown>;
  updated_at: string;
}

export interface PutRequest {
  key: DocKey;
  /** The version this save is based on; 0 when nothing has been saved yet. */
  baseVersion: number;
  data: Record<string, unknown>;
}

export type PutResult = { ok: true; version: number } | { ok: false; version: number; data: Record<string, unknown> | null };

/** Checks a save request from the app. Returns the clean request, or why it was refused. */
export function parsePut(body: unknown): PutRequest | { error: string } {
  const b = body as { key?: unknown; baseVersion?: unknown; data?: unknown } | null;
  if (!b || typeof b !== 'object') return { error: 'Invalid request.' };
  if (!isDocKey(b.key)) return { error: 'Unknown document.' };
  if (!Number.isInteger(b.baseVersion) || (b.baseVersion as number) < 0 || (b.baseVersion as number) > 1_000_000_000) return { error: 'Invalid version.' };
  if (!b.data || typeof b.data !== 'object' || Array.isArray(b.data)) return { error: 'The document must be a JSON object.' };
  if (JSON.stringify(b.data).length > MAX_DOC_CHARS) return { error: 'That document is too large to save.' };
  return { key: b.key, baseVersion: b.baseVersion as number, data: b.data as Record<string, unknown> };
}

/** Every document stored for one student. */
export async function listDocs(userId: string, config?: DbConfig | null): Promise<Partial<Record<DocKey, StoredDoc>>> {
  return rpc<Partial<Record<DocKey, StoredDoc>>>('sync_get_all', { p_user: userId }, config);
}

/**
 * Documents added after the first release. A database that has not had their migration yet refuses them; for these the app is
 * told "not supported yet" (and carries on) instead of getting a server error.
 */
export const OPTIONAL_DOC_KEYS: readonly DocKey[] = ['revision', 'studylog'];

/** Saves a document if it was based on the version stored; otherwise says so and returns the stored one to merge with. */
export async function saveDoc(userId: string, request: PutRequest, config?: DbConfig | null): Promise<PutResult> {
  const result = await rpc<{ ok: boolean; version: number; data?: Record<string, unknown> | null }>(
    'sync_put',
    { p_user: userId, p_key: request.key, p_base: request.baseVersion, p_data: request.data },
    config,
  );
  return result.ok ? { ok: true, version: result.version } : { ok: false, version: result.version, data: result.data ?? null };
}

/** Forgets one document of one student. Returns how many were removed (0 or 1). */
export async function eraseDoc(userId: string, key: DocKey, config?: DbConfig | null): Promise<number> {
  return rpc<number>('sync_delete_doc', { p_user: userId, p_key: key }, config);
}

export interface EraseResult {
  /** How many documents were removed from the database. */
  documents: number;
  /** True when the login itself was removed from Clerk too (needs CLERK_SECRET_KEY on the server). */
  accountDeleted: boolean;
}

/**
 * Account deletion: forgets the student's data, then, when the server has the Clerk secret key, removes the login as well.
 * The data goes first, so even if Clerk cannot be reached nothing of the student's remains with us.
 */
export async function eraseUser(userId: string, config?: DbConfig | null, env: Record<string, string | undefined> = process.env): Promise<EraseResult> {
  const documents = await rpc<number>('sync_delete_user', { p_user: userId }, config);
  // What the student wrote in the forum leaves with them. A database that has not had the forum migration yet has nothing to remove.
  try {
    await eraseForum(userId, config);
  } catch (error) {
    if (!(error instanceof DbError) || error.code !== 'rejected') throw error;
    console.warn('[sync] forum content could not be removed (is supabase/migrations/0002_community.sql applied?)');
  }
  // Their notifications inbox goes too. (A database without 0009 has nothing to remove.)
  try {
    await eraseNotifications(userId, config);
  } catch (error) {
    if (!(error instanceof DbError) || error.code !== 'rejected') throw error;
    console.warn('[sync] notifications could not be removed (is supabase/migrations/0009_notifications.sql applied?)');
  }
  // Their phones and any alert waiting for them. (A database without 0011 has nothing to remove.)
  try {
    await erasePush(userId, config);
  } catch (error) {
    if (!(error instanceof DbError) || error.code !== 'rejected') throw error;
    console.warn('[sync] phone alerts could not be removed (is supabase/migrations/0011_push.sql applied?)');
  }
  // They leave their study room (it passes to someone else, or is removed when they were the only one).
  try {
    await eraseRooms(userId, config);
  } catch (error) {
    if (!(error instanceof DbError) || error.code !== 'rejected') throw error;
    console.warn('[sync] study room membership could not be removed (is supabase/migrations/0007_study_rooms.sql applied?)');
  }
  // Their quiz battles: rooms they host pass on, and their games, rewards, chat, blocks and reports are removed.
  try {
    await eraseQuizRooms(userId, config);
  } catch (error) {
    if (!(error instanceof DbError) || error.code !== 'rejected') throw error;
    console.warn('[sync] quiz rooms could not be removed (is supabase/migrations/0016_quiz_rooms.sql applied?)');
  }
  // Their exam papers, attempts and answers.
  try {
    await eraseExams(userId, config);
  } catch (error) {
    if (!(error instanceof DbError) || error.code !== 'rejected') throw error;
    console.warn('[sync] exam attempts could not be removed (is supabase/migrations/0017_exam_attempts.sql applied?)');
  }
  // Problems they reported with papers.
  try {
    await eraseReports(userId, config);
  } catch (error) {
    if (!(error instanceof DbError) || error.code !== 'rejected') throw error;
    console.warn('[sync] paper reports could not be removed (is supabase/migrations/0019_paper_reports.sql applied?)');
  }
  // Notes they sent from "Rate the app".
  try {
    await eraseFeedback(userId, config);
  } catch (error) {
    if (!(error instanceof DbError) || error.code !== 'rejected') throw error;
    console.warn('[sync] app feedback could not be removed (is supabase/migrations/0024_app_feedback.sql applied?)');
  }
  // The list of HND PDFs they asked for. (The PDFs themselves hold only public bank content.)
  try {
    await eraseHndPdfs(userId, config);
  } catch (error) {
    if (!(error instanceof DbError) || error.code !== 'rejected') throw error;
    console.warn('[sync] HND PDF requests could not be removed (is supabase/migrations/0008_hnd_bank.sql applied?)');
  }
  // The list of library papers they downloaded. (A database without 0014 has nothing to remove.)
  try {
    await erasePaperDownloads(userId, config);
  } catch (error) {
    if (!(error instanceof DbError) || error.code !== 'rejected') throw error;
    console.warn('[sync] past-paper download log could not be removed (is supabase/migrations/0014_past_papers.sql applied?)');
  }
  // The papers they asked SmartScan to read (the scans themselves hold only the papers' questions).
  try {
    await eraseScanRequests(userId, config);
  } catch (error) {
    if (!(error instanceof DbError) || error.code !== 'rejected') throw error;
    console.warn('[sync] SmartScan requests could not be removed (is supabase/migrations/0020_smartscan.sql applied?)');
  }
  // Their invite code and the invitations they are part of (a friend keeps the days they were given).
  try {
    await eraseInvites(userId, config);
  } catch (error) {
    if (!(error instanceof DbError) || error.code !== 'rejected') throw error;
    console.warn('[sync] invitations could not be removed (is supabase/migrations/0031_invites.sql applied?)');
  }
  // Their Mock Exam Day seat, papers and answers.
  try {
    await eraseMock(userId, config);
  } catch (error) {
    if (!(error instanceof DbError) || error.code !== 'rejected') throw error;
    console.warn('[sync] mock exam papers could not be removed (is supabase/migrations/0032_mock_exam_day.sql applied?)');
  }
  // So does their Premium record. (Same tolerance: a database without that migration has nothing to remove.)
  try {
    await eraseEntitlement(userId, config);
  } catch (error) {
    if (!(error instanceof DbError) || error.code !== 'rejected') throw error;
    console.warn('[sync] Premium record could not be removed (is supabase/migrations/0004_entitlements.sql applied?)');
  }
  // And their mobile money payment records (no phone numbers are kept there).
  try {
    await erasePayments(userId, config);
  } catch (error) {
    if (!(error instanceof DbError) || error.code !== 'rejected') throw error;
    console.warn('[sync] payment records could not be removed (is supabase/migrations/0023_pawapay.sql applied?)');
  }
  const secret = env.CLERK_SECRET_KEY?.trim();
  if (!secret) return { documents, accountDeleted: false };
  try {
    const response = await fetch(`https://api.clerk.com/v1/users/${encodeURIComponent(userId)}`, {
      method: 'DELETE',
      headers: { authorization: `Bearer ${secret}` },
      signal: AbortSignal.timeout(8000),
    });
    // 404 means the login is already gone, which is what was asked for.
    return { documents, accountDeleted: response.ok || response.status === 404 };
  } catch {
    return { documents, accountDeleted: false };
  }
}
