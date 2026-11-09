import { clientIp, json } from '@/lib/server/http';
import { getPayment, isDepositId, pawaPayConfig, settlePayment } from '@/lib/server/pawapay';
import { limit } from '@/lib/server/rate-limit';
import { supabaseConfig } from '@/lib/server/supabase';

/**
 * Where a mobile money donation stands: { status: "pending" | "completed" | "failed" }. Nothing else is shown (no amount,
 * no number), and only for donations; asking also brings the payment up to date from pawaPay.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const rl = await limit(`donate-momo-status:${clientIp(req)}`, 40, 60_000);
  if (!rl.ok) return json({ error: 'rate_limited' }, 429, { 'Retry-After': String(rl.retryAfter) });
  if (!isDepositId(id)) return json({ error: 'not_found' }, 404);

  const pawa = pawaPayConfig();
  const db = supabaseConfig();
  if (!pawa || !db) return json({ error: 'coming_soon' }, 503);
  try {
    const row = await getPayment(db, id);
    if (!row || row.purpose !== 'donation') return json({ error: 'not_found' }, 404);
    const outcome = await settlePayment(db, pawa, row);
    return json({ status: outcome.status }, 200, { 'Cache-Control': 'no-store' });
  } catch (e) {
    console.error('[donate-momo-status]', e instanceof Error ? e.message : e);
    return json({ status: 'pending' }, 200, { 'Cache-Control': 'no-store' });
  }
}
