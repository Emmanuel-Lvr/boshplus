import { authConfigFromEnv, userIdOf } from '@/server/auth';
import { guard } from '@/server/guard';
import { cheerInvite, claimInviteWeek, invitesOf, lookupInvite, parseInviteChange, redeemInvite } from '@/server/invites';
import { DbError, dbConfigFromEnv } from '@/server/supabase';

/**
 * "Invite a friend" (see src/server/invites.ts).
 *
 *   GET ?code=ADA-7K2M   -> { name, avatar } | { problem: 'unknown' }     whose gift it is; needs no account (it is asked during sign-up)
 *   GET                  -> InviteState                                    the signed-in student's code, friends, gift and weeks
 *   POST { action: 'redeem', code }     -> InviteState | { problem }      take a friend's gift (one per account and per phone)
 *   POST { action: 'cheer', id, kind }  -> InviteState                    one of three ready-made cheers, once a day
 *   POST { action: 'claim', id }        -> { xp, state }                  the XP for five days together, once
 *
 * Nobody can be given Premium from here: the database does that by itself when the friend's first lesson reaches the account.
 */

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

function failure(error: unknown): Response {
  if (error instanceof DbError) return json({ error: error.code, message: error.message }, error.status);
  console.error('[invite] unexpected', error instanceof Error ? error.message : error);
  return json({ error: 'server', message: 'Something went wrong. Please try again.' }, 500);
}

const notConfigured = () => json({ error: 'not_configured', message: 'Invitations are not set up on the server yet.' }, 503);

export async function GET(request: Request) {
  if (!authConfigFromEnv() || !dbConfigFromEnv()) return notConfigured();
  const code = new URL(request.url).searchParams.get('code');
  try {
    if (code !== null) {
      // Few tries: a code is short, and this answers with somebody's first name.
      const blocked = await guard(request, 'inviteLookup');
      if (blocked) return blocked;
      return json((await lookupInvite(code.slice(0, 40))) ?? { problem: 'unknown' });
    }
    const userId = await userIdOf(request);
    if (!userId) return json({ error: 'unauthorized', message: 'Please sign in again.' }, 401);
    const blocked = await guard(request, 'invite');
    return blocked ?? json(await invitesOf(userId));
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request: Request) {
  if (!authConfigFromEnv() || !dbConfigFromEnv()) return notConfigured();
  const userId = await userIdOf(request);
  if (!userId) return json({ error: 'unauthorized', message: 'Please sign in again.' }, 401);
  const change = parseInviteChange(await request.json().catch(() => null));
  if (!change) return json({ error: 'bad_request', message: 'Invalid request.' }, 400);
  const blocked = await guard(request, change.action === 'redeem' ? 'inviteLookup' : 'invite');
  if (blocked) return blocked;
  try {
    if (change.action === 'redeem') {
      // One gift per phone: the app's random install id (it says nothing about the student).
      const device = request.headers.get('x-bosh-client');
      if (!device || !/^[A-Za-z0-9-]{16,64}$/.test(device)) return json({ error: 'bad_request', message: 'Invalid request.' }, 400);
      const answer = await redeemInvite(userId, change.code, device);
      return json('problem' in answer ? answer : await invitesOf(userId));
    }
    if (change.action === 'cheer') {
      if (!(await cheerInvite(userId, change.id, change.kind))) return json({ error: 'not_found', message: 'That friend is not here any more.' }, 404);
      return json(await invitesOf(userId));
    }
    return json({ xp: await claimInviteWeek(userId, change.id), state: await invitesOf(userId) });
  } catch (error) {
    return failure(error);
  }
}
