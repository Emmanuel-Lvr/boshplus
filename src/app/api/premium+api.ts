import { authConfigFromEnv, userIdOf } from '@/server/auth';
import { entitlementOf } from '@/server/entitlement';
import { guard } from '@/server/guard';
import { DbError, dbConfigFromEnv } from '@/server/supabase';

/**
 * Does the signed-in student have BoshPlus Premium?
 *
 *   GET  ->  { premium: boolean, source: 'manual' | 'payment' | 'invite' | null, expiresAt: string | null }
 *
 * Answered from our database for the student whose Clerk token this is (`Authorization: Bearer <token>`); the app cannot say
 * "I am premium", it can only ask. Premium is granted by the owner for now (supabase/migrations/0004_entitlements.sql).
 */

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

export async function GET(request: Request) {
  if (!authConfigFromEnv() || !dbConfigFromEnv()) {
    return json({ error: 'not_configured', message: 'Accounts are not set up on the server yet.' }, 503);
  }
  const userId = await userIdOf(request);
  if (!userId) return json({ error: 'unauthorized', message: 'Please sign in again.' }, 401);
  const blocked = await guard(request, 'forum');
  if (blocked) return blocked;
  try {
    return json(await entitlementOf(userId));
  } catch (error) {
    if (error instanceof DbError) return json({ error: error.code, message: error.message }, error.status);
    console.error('[premium] unexpected', error instanceof Error ? error.message : error);
    return json({ error: 'server', message: 'Something went wrong. Please try again.' }, 500);
  }
}
