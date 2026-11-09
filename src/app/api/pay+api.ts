import { authConfigFromEnv, userIdOf } from '@/server/auth';
import { entitlementOf } from '@/server/entitlement';
import { guard } from '@/server/guard';
import {
  cameroonMsisdn,
  getPayment,
  isDepositId,
  isProviderChoice,
  pawaPayConfigFromEnv,
  premiumOffer,
  PROVIDERS,
  settlePayment,
  startDeposit,
} from '@/server/pawapay';
import { DbError, dbConfigFromEnv, rpc } from '@/server/supabase';

/**
 * Paying for Premium with mobile money (pawaPay: MTN Mobile Money, Orange Money).
 *
 *   GET              ->  { available, amount, currency, days }       what Premium costs, or available: false
 *   POST {phone, provider: "mtn" | "orange"}
 *                    ->  { depositId, status: "pending" }           the student now approves it on their phone
 *   GET ?id=<depositId>
 *                    ->  { status: "pending" | "completed" | "failed", reason?, premium? }
 *
 * The price comes from the server's environment, never from the app. Premium is switched on only after pawaPay itself
 * says the deposit COMPLETED for that amount (see src/server/pawapay.ts and supabase/migrations/0023_pawapay.sql).
 */

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

function fail(error: unknown) {
  if (error instanceof DbError) return json({ error: error.code, message: error.message }, error.status);
  console.error('[pay] unexpected', error instanceof Error ? error.message : error);
  return json({ error: 'server', message: 'Something went wrong. Please try again.' }, 500);
}

/** Everything a payment needs; null when one part is not set up on the server. */
function setup() {
  const pawa = pawaPayConfigFromEnv();
  const db = dbConfigFromEnv();
  const offer = premiumOffer();
  if (!pawa || !db || !offer || !authConfigFromEnv()) return null;
  return { pawa, db, offer };
}

export async function GET(request: Request) {
  const userId = await userIdOf(request);
  if (!userId) return json({ error: 'unauthorized', message: 'Please sign in again.' }, 401);
  const blocked = await guard(request, 'pay');
  if (blocked) return blocked;
  const s = setup();
  const id = new URL(request.url).searchParams.get('id');

  if (!id) {
    return json(s ? { available: true, amount: s.offer.amount, currency: s.offer.currency, days: s.offer.days } : { available: false });
  }
  if (!s) return json({ error: 'not_configured', message: 'Payments are not set up on the server yet.' }, 503);
  if (!isDepositId(id)) return json({ error: 'bad_request', message: 'Unknown payment.' }, 400);
  try {
    const row = await getPayment(id, s.db);
    // Someone else's payment, or none: the same answer, so ids cannot be probed.
    if (!row || row.purpose !== 'premium' || row.userId !== userId) return json({ error: 'not_found', message: 'Unknown payment.' }, 404);
    const outcome = await settlePayment(row, s.pawa, s.db);
    if (outcome.status !== 'completed') return json(outcome);
    return json({ status: 'completed', premium: await entitlementOf(userId, s.db) });
  } catch (error) {
    return fail(error);
  }
}

export async function POST(request: Request) {
  const userId = await userIdOf(request);
  if (!userId) return json({ error: 'unauthorized', message: 'Please sign in again.' }, 401);
  const blocked = await guard(request, 'pay');
  if (blocked) return blocked;
  const s = setup();
  if (!s) return json({ error: 'not_configured', message: 'Payments are not set up on the server yet.' }, 503);

  let body: any;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'bad_request', message: 'Please try again.' }, 400);
  }
  const msisdn = cameroonMsisdn(body?.phone);
  if (!msisdn) return json({ error: 'bad_phone', message: 'Enter a Cameroon mobile number, like 6 77 12 34 56.' }, 400);
  const choice: unknown = body?.provider;
  if (!isProviderChoice(choice)) return json({ error: 'bad_request', message: 'Choose MTN or Orange.' }, 400);
  const provider = PROVIDERS[choice];

  const depositId = crypto.randomUUID();
  try {
    // Saved before pawaPay is asked, so a payment can never be taken without a row to settle it against.
    const created = await rpc<{ ok?: boolean; error?: string }>(
      'pay_create',
      { p_deposit_id: depositId, p_purpose: 'premium', p_user: userId, p_days: s.offer.days, p_amount: s.offer.amount, p_currency: s.offer.currency, p_provider: provider },
      s.db,
    );
    if (created?.error === 'slow_down') return json({ error: 'slow_down', message: 'Too many payments started. Please wait a little.' }, 429);

    const started = await startDeposit(s.pawa, { depositId, amount: s.offer.amount, currency: s.offer.currency, msisdn, provider, message: 'BoshPlus Premium' });
    if (started.kind === 'rejected') {
      await rpc('pay_mark', { p_deposit_id: depositId, p_status: 'failed', p_failure: started.reason }, s.db);
      return json({ error: 'rejected', reason: started.reason, message: 'The payment could not be started.' }, 400);
    }
    if (started.kind === 'accepted') await rpc('pay_mark', { p_deposit_id: depositId, p_status: 'accepted' }, s.db);
    // "unknown" stays open: the status check decides.
    return json({ depositId, status: 'pending' });
  } catch (error) {
    return fail(error);
  }
}
