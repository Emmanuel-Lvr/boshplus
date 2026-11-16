import { authConfigFromEnv, userIdOf } from '@/server/auth';
import { EduError } from '@/server/edu/core';
import { providerOf, reports, setEnabled } from '@/server/edu/registry';
import { runOp } from '@/server/edu/run';
import { guard } from '@/server/guard';
import { isAdmin } from '@/server/moderation';

/**
 * API Management, for the owner only (the people listed in the server's ADMIN_USER_IDS; everyone else gets 403).
 *
 *   GET                               -> { providers, persisted, cached }   every source: status, switch, counts, what it needs
 *   POST { action: 'set', id, enabled } -> { ok: true }                       switch a source on or off
 *   POST { action: 'test', id }         -> { ok, ms, message }                ask the source one small real question, uncached
 *
 * Keys are never sent: only the NAME of each environment variable and whether it is set.
 */

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

async function admin(request: Request): Promise<{ userId: string } | { response: Response }> {
  if (!authConfigFromEnv()) return { response: json({ error: 'not_configured', message: 'Accounts are not set up on the server yet.' }, 503) };
  const userId = await userIdOf(request);
  if (!userId) return { response: json({ error: 'unauthorized', message: 'Please sign in again.' }, 401) };
  if (!isAdmin(userId)) return { response: json({ error: 'forbidden', message: 'Only the owner can do that.' }, 403) };
  const blocked = await guard(request, 'edu');
  return blocked ? { response: blocked } : { userId };
}

export async function GET(request: Request) {
  const who = await admin(request);
  if ('response' in who) return who.response;
  return json(await reports());
}

export async function POST(request: Request) {
  const who = await admin(request);
  if ('response' in who) return who.response;
  let body: Record<string, unknown> = {};
  try {
    const parsed = await request.json();
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) body = parsed as Record<string, unknown>;
  } catch {
    // handled below: an empty body has no valid action
  }
  const provider = typeof body.id === 'string' ? providerOf(body.id) : undefined;
  if (!provider) return json({ error: 'bad_request', message: 'Invalid request.' }, 400);

  if (body.action === 'set' && typeof body.enabled === 'boolean' && provider.category !== 'LIBRARY') {
    try {
      await setEnabled(provider.id, body.enabled, who.userId);
      return json({ ok: true });
    } catch {
      return json({ error: 'server', message: 'The switch could not be saved. Has migration 0025 been run?' }, 500);
    }
  }

  if (body.action === 'test' && provider.test) {
    const started = Date.now();
    try {
      await runOp(`${provider.id}.${provider.test.op}`, new URLSearchParams(provider.test.query), { fresh: true });
      return json({ ok: true, ms: Date.now() - started, message: 'It answered.' });
    } catch (error) {
      const message = error instanceof EduError ? error.message : 'It did not answer.';
      return json({ ok: false, ms: Date.now() - started, message, code: error instanceof EduError ? error.code : 'server' });
    }
  }
  return json({ error: 'bad_request', message: 'Invalid request.' }, 400);
}
