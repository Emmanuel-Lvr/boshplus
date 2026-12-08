import { EduError } from '@/server/edu/core';
import { runOp } from '@/server/edu/run';
import { guard } from '@/server/guard';

/**
 * The free knowledge sources (Wikipedia, Open Library, OpenAlex, GBIF and the rest), all behind one door:
 *
 *   GET /api/edu?op=<source>.<operation>&...   ->  { data, source: { name, url, licence } }
 *                                                  or { error, message } with a matching status
 *
 * The app never calls a source itself: the server does, so requests are limited, cached, validated and cleaned in one place,
 * and any key stays on the server. Every answer says where it came from, so screens can credit it.
 */

const json = (body: unknown, status = 200, cache = 'no-store') => Response.json(body, { status, headers: { 'cache-control': cache } });

export async function GET(request: Request) {
  const blocked = await guard(request, 'edu');
  if (blocked) return blocked;
  const query = new URL(request.url).searchParams;
  try {
    const result = await runOp(query.get('op') ?? '', query);
    return json(result, 200, 'private, max-age=60');
  } catch (error) {
    if (error instanceof EduError) return json({ error: error.code, message: error.message }, error.status);
    console.error('[edu] unexpected', error instanceof Error ? error.message : error);
    return json({ error: 'server', message: 'Something went wrong. Please try again.' }, 500);
  }
}
