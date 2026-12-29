import { authConfigFromEnv, userIdOf } from '@/server/auth';
import { guard } from '@/server/guard';
import { bookMock, cancelMock, claimMock, isPaperId, mockHome, mockPack, mockResult, MockRefusal, nameMock, openMock, parseMockChange, parsePath, saveMock, waitMock } from '@/server/mock';
import { DbError, dbConfigFromEnv } from '@/server/supabase';

/**
 * Mock Exam Day (see src/server/mock.ts). Every call needs `Authorization: Bearer <Clerk session token>`.
 *
 *   GET ?path=GCE_AL           -> { day: MockDay | null }     the next day of the course, with this student's seat and papers
 *   GET ?pack=<paper>          -> { nonce, data }             the questions, locked until the start hour
 *   GET ?result=<paper>        -> MockResult                  after the results hour only
 *   POST { action: 'book', event, papers, showName } | { action: 'cancel', event } | { action: 'name', event, showName } -> { ok }
 *   POST { action: 'wait', paper }                            -> { waiting }
 *   POST { action: 'open', paper, late }                      -> { key, sit, answers }
 *   POST { action: 'save', paper, answers, finishedAt }       -> MockSit
 *   POST { action: 'claim', paper, token }                    -> { first }                   the envelope's XP, once per account
 *
 * A rule that says no answers 409 with its code: early, doors_closed, no_seat, too_late, not_yet, none, not_found.
 */

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
const bad = () => json({ error: 'bad_request', message: 'Invalid request.' }, 400);

async function caller(request: Request): Promise<string | Response> {
  if (!authConfigFromEnv() || !dbConfigFromEnv()) return json({ error: 'not_configured', message: 'Mock Exam Day is not set up on the server yet.' }, 503);
  const userId = await userIdOf(request);
  if (!userId) return json({ error: 'unauthorized', message: 'Please sign in again.' }, 401);
  return (await guard(request, 'mock')) ?? userId;
}

function failure(error: unknown): Response {
  if (error instanceof MockRefusal) return error.code === 'bad_request' ? bad() : json({ error: error.code, message: 'Not possible right now.', ...(error.resultsAt ? { resultsAt: error.resultsAt } : {}) }, 409);
  if (error instanceof DbError) return json({ error: error.code, message: error.message }, error.status);
  console.error('[mock] unexpected', error instanceof Error ? error.message : error);
  return json({ error: 'server', message: 'Something went wrong. Please try again.' }, 500);
}

export async function GET(request: Request) {
  const userId = await caller(request);
  if (typeof userId !== 'string') return userId;
  const params = new URL(request.url).searchParams;
  const pack = params.get('pack');
  const result = params.get('result');
  try {
    if (pack !== null) return isPaperId(pack) ? json(await mockPack(userId, pack)) : bad();
    if (result !== null) return isPaperId(result) ? json(await mockResult(userId, result)) : bad();
    const path = parsePath(params.get('path'));
    return path ? json({ day: await mockHome(userId, path) }) : bad();
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request: Request) {
  const userId = await caller(request);
  if (typeof userId !== 'string') return userId;
  const change = parseMockChange(await request.json().catch(() => null));
  if (!change) return bad();
  try {
    switch (change.action) {
      case 'book':
        return json(await bookMock(userId, change));
      case 'cancel':
        return json(await cancelMock(userId, change.event));
      case 'name':
        return json(await nameMock(userId, change.event, change.showName));
      case 'wait':
        return json({ waiting: await waitMock(userId, change.paper) });
      case 'open':
        return json(await openMock(userId, change.paper, change.late));
      case 'save':
        return json(await saveMock(userId, change));
      case 'claim':
        return json({ first: await claimMock(userId, change.paper, change.token) });
    }
  } catch (error) {
    return failure(error);
  }
}
