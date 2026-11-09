import { getPayment, isDepositId, pawaPayConfigFromEnv, settlePayment } from '@/server/pawapay';
import { dbConfigFromEnv } from '@/server/supabase';

/**
 * pawaPay's deposit callback (set its URL in the pawaPay dashboard). The body is only used for the deposit id: the result
 * is always asked of pawaPay itself before anything is given, so a forged callback can at most make us check sooner.
 * pawaPay retries until it gets a 200, and may send the same callback twice; both are fine.
 */
export async function POST(request: Request) {
  const pawa = pawaPayConfigFromEnv();
  const db = dbConfigFromEnv();
  if (!pawa || !db) return Response.json({ error: 'not_configured' }, { status: 503 });

  let depositId: unknown;
  try {
    depositId = ((await request.json()) as any)?.depositId;
  } catch {
    return Response.json({ error: 'bad_request' }, { status: 400 });
  }
  // Not one of ours: accept it so pawaPay stops retrying, but do nothing.
  if (!isDepositId(depositId)) return Response.json({ received: true });
  try {
    const row = await getPayment(depositId, db);
    if (row) await settlePayment(row, pawa, db);
    return Response.json({ received: true });
  } catch (error) {
    console.error('[pawapay-callback]', error instanceof Error ? error.message : error);
    return Response.json({ error: 'server' }, { status: 500 }); // pawaPay tries again
  }
}
