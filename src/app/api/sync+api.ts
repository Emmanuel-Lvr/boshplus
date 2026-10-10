import { authConfigFromEnv, userIdOf } from '@/server/auth';
import { guard } from '@/server/guard';
import { DbError, dbConfigFromEnv } from '@/server/supabase';
import { eraseDoc, eraseUser, isDocKey, listDocs, OPTIONAL_DOC_KEYS, parsePut, saveDoc } from '@/server/sync';

/**
 * Cloud sync of a signed-in student's data (see src/server/sync.ts and src/sync).
 *
 *   GET     -> { docs: { <key>: { version, data, updated_at } } }          everything stored for this student
 *   POST    { key, baseVersion, data }
 *             -> 200 { version }                                           saved
 *             -> 409 { error: 'conflict', version, data }                  someone saved first: merge with `data`, try again
 *             -> 501 { error: 'unsupported' }                              a newer kind of document this database cannot hold yet
 *   DELETE  -> { documents, accountDeleted }                               forget the student completely
 *   DELETE ?key=chats -> { documents }                                     forget just one document (for example the chat backup)
 *
 * Every call needs `Authorization: Bearer <Clerk session token>`. The student is whoever that token proves, never
 * anything named in the request, so one student cannot read or change another's data.
 */

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

/** Who is calling, or the response to send instead: accounts not set up (503), no valid token (401), too many calls (429). */
async function caller(request: Request): Promise<{ userId: string } | { response: Response }> {
  if (!authConfigFromEnv() || !dbConfigFromEnv()) {
    return { response: json({ error: 'not_configured', message: 'Accounts are not set up on the server yet.' }, 503) };
  }
  const userId = await userIdOf(request);
  if (!userId) return { response: json({ error: 'unauthorized', message: 'Please sign in again.' }, 401) };
  const blocked = await guard(request, 'sync');
  return blocked ? { response: blocked } : { userId };
}

function failure(error: unknown): Response {
  if (error instanceof DbError) return json({ error: error.code, message: error.message }, error.status);
  console.error('[sync] unexpected', error instanceof Error ? error.message : error);
  return json({ error: 'server', message: 'Something went wrong. Please try again.' }, 500);
}

export async function GET(request: Request) {
  const who = await caller(request);
  if ('response' in who) return who.response;
  try {
    return json({ docs: await listDocs(who.userId) });
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request: Request) {
  const who = await caller(request);
  if ('response' in who) return who.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'bad_request', message: 'Invalid request.' }, 400);
  }
  const parsed = parsePut(body);
  if ('error' in parsed) return json({ error: 'bad_request', message: parsed.error }, 400);

  try {
    const result = await saveDoc(who.userId, parsed);
    return result.ok ? json({ version: result.version }) : json({ error: 'conflict', version: result.version, data: result.data }, 409);
  } catch (error) {
    // A newer kind of document, and a database that has not had its migration yet: say so plainly, so the app leaves it for later.
    if (error instanceof DbError && error.code === 'rejected' && OPTIONAL_DOC_KEYS.includes(parsed.key)) {
      console.warn(`[sync] the database refused a "${parsed.key}" document (has the latest file in supabase/migrations been run?)`);
      return json({ error: 'unsupported', message: 'This is not available on the server yet.' }, 501);
    }
    return failure(error);
  }
}

export async function DELETE(request: Request) {
  const who = await caller(request);
  if ('response' in who) return who.response;
  const key = new URL(request.url).searchParams.get('key');
  if (key !== null && !isDocKey(key)) return json({ error: 'bad_request', message: 'Unknown document.' }, 400);
  try {
    // With a key, only that document goes; without one, the whole account.
    return json(key ? { documents: await eraseDoc(who.userId, key) } : await eraseUser(who.userId));
  } catch (error) {
    return failure(error);
  }
}
