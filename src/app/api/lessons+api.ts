import { isAcademicPath } from '@/academic/types';
import { guard } from '@/server/guard';
import { publishedIndex, publishedLesson, type LessonRow } from '@/server/lessons/publish';
import { lessonRows } from '@/server/lessons/rows';
import { dbConfigFromEnv } from '@/server/supabase';

/**
 * The lessons the owner approved, for students' phones. No sign-in: the lessons are openly licensed teaching material.
 *
 *   GET ?path=GCE_AL&lang=en[&specialty=hnd-...] -> { lessons, courses }   the live lessons of one level, and of the
 *        student's HND/BTS programme (small: titles, units, sizes)
 *   GET ?id=gen-al-bio-food-tests -> { entry, lesson } one lesson in full, for reading and saving offline (404 when withdrawn)
 *
 * The approved lessons are read from the database at most once every 5 minutes per server.
 */

const TTL_MS = 5 * 60 * 1000;
let cache: { at: number; rows: LessonRow[] } | null = null;

/** For tests. */
export function resetLessonsCache(): void {
  cache = null;
}

async function approvedRows(): Promise<LessonRow[]> {
  if (cache && Date.now() - cache.at < TTL_MS) return cache.rows;
  // Every approved lesson, a page at a time: never only the newest 200.
  const rows = await lessonRows('approved', dbConfigFromEnv());
  cache = { at: Date.now(), rows };
  return cache.rows;
}

const json = (body: unknown, status = 200, maxAge = 0) =>
  Response.json(body, { status, headers: { 'cache-control': maxAge ? `public, max-age=${maxAge}` : 'no-store' } });

export async function GET(request: Request) {
  const blocked = await guard(request, 'edu');
  if (blocked) return blocked;
  if (!dbConfigFromEnv()) return json({ lessons: [], courses: [] });

  const url = new URL(request.url);
  const id = url.searchParams.get('id');
  try {
    if (id) {
      if (!/^gen-[a-z0-9-]{3,140}$/.test(id)) return json({ error: 'bad_request', message: 'Unknown lesson.' }, 400);
      const found = publishedLesson(await approvedRows(), id);
      return found ? json(found, 200, 300) : json({ error: 'not_found', message: 'This lesson is not available any more.' }, 404);
    }
    const path = url.searchParams.get('path');
    if (!isAcademicPath(path)) return json({ error: 'bad_request', message: 'path is required.' }, 400);
    const lang = url.searchParams.get('lang') === 'fr' ? 'fr' : 'en';
    const specialty = url.searchParams.get('specialty');
    return json(publishedIndex(await approvedRows(), path, lang, specialty && /^[a-z0-9-]{3,100}$/.test(specialty) ? specialty : undefined), 200, 300);
  } catch {
    return json({ error: 'server', message: 'The lessons could not be loaded. Please try again.' }, 503);
  }
}
