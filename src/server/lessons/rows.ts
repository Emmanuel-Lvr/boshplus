import { DbError, dbConfigFromEnv, rpc as dbRpc, type DbConfig } from '@/server/supabase';

import type { LessonRow } from './publish';

/** Lessons per page (the most kb_lessons_page returns at once). */
export const LESSON_PAGE = 200;
/** A guard against a loop that never ends: 50 pages is 10,000 lessons of one status. */
export const MAX_LESSON_PAGES = 50;

type Rpc = <T>(name: string, args: Record<string, unknown>, config?: DbConfig | null, timeoutMs?: number) => Promise<T>;

/**
 * Every lesson of one status, newest first, read a page at a time (kb_lessons_page, migration 0029), so none is cut off however
 * many there are. Before migration 0029 has been run the database has no kb_lessons_page: then the older kb_lessons_list
 * answers instead (its newest 200), so nothing breaks while the migration waits.
 */
export async function lessonRows(status: 'approved' | 'draft', config: DbConfig | null = dbConfigFromEnv(), call: Rpc = dbRpc): Promise<LessonRow[]> {
  const out: LessonRow[] = [];
  let before: number | null = null;
  for (let page = 0; page < MAX_LESSON_PAGES; page++) {
    let rows: LessonRow[];
    try {
      rows = await call<LessonRow[]>('kb_lessons_page', { p_status: status, p_before_id: before, p_limit: LESSON_PAGE }, config, 8000);
    } catch (error) {
      // The function is missing (migration 0029 not run yet): the database turns the call away rather than failing.
      if (page === 0 && error instanceof DbError && error.code === 'rejected') {
        const legacy = await call<LessonRow[]>('kb_lessons_list', { p_status: status, p_limit: LESSON_PAGE }, config, 8000);
        return Array.isArray(legacy) ? legacy : [];
      }
      throw error;
    }
    if (!Array.isArray(rows) || rows.length === 0) break;
    out.push(...rows);
    const smallest = rows.reduce((min, r) => (Number.isFinite(r.id) && r.id < min ? r.id : min), Number.POSITIVE_INFINITY);
    // A short page is the last one; a page without usable ids cannot lead anywhere.
    if (rows.length < LESSON_PAGE || !Number.isFinite(smallest) || (before !== null && smallest >= before)) break;
    before = smallest;
  }
  return out;
}
