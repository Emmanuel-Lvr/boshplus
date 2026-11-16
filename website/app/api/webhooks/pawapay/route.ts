import { json } from '@/lib/server/http';
import { getPayment, isDepositId, pawaPayConfig, settlePayment } from '@/lib/server/pawapay';
import { supabaseConfig } from '@/lib/server/supabase';

/**
 * pawaPay's deposit callback: set https://<your-domain>/api/webhooks/pawapay as the deposits callback URL in the pawaPay
 * dashboard. One URL serves both the website's donations and the app's Premium payments (they share the payments table).
 *
 * Only the deposit id is read from the body. What happened is always asked of pawaPay itself before anything is given,
 * so a forged callback can at most make us check sooner. pawaPay retries until it gets a 200, and may send twice.
 */
export async function POST(req: Request) {
  const pawa = pawaPayConfig();
  const db = supabaseConfig();
  if (!pawa || !db) return json({ error: 'not_configured' }, 503);

  const text = await req.text();
  if (text.length > 16_384) return json({ error: 'too_large' }, 413);
  let depositId: unknown;
  try {
    depositId = (JSON.parse(text) as { depositId?: unknown })?.depositId;
  } catch {
    return json({ error: 'invalid_json' }, 400);
  }
  if (!isDepositId(depositId)) return json({ received: true });
  try {
    const row = await getPayment(db, depositId);
    if (row) await settlePayment(db, pawa, row);
    return json({ received: true });
  } catch (e) {
    console.error('[webhook-pawapay]', e instanceof Error ? e.message : e);
    return json({ error: 'server' }, 500); // pawaPay tries again
  }
}
