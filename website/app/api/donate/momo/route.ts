import { guard, json } from '@/lib/server/http';
import { cameroonMsisdn, createPayment, markPayment, momoReady, pawaPayConfig, PROVIDERS, startDeposit } from '@/lib/server/pawapay';
import { supabaseConfig } from '@/lib/server/supabase';
import { donateMomoSchema } from '@/lib/validate';

/**
 * Starts a mobile money donation (MTN MoMo or Orange Money, through pawaPay). The visitor then approves it on their
 * phone, and the page asks /api/donate/momo/<depositId> until it is done. The amount is checked here (content/en.ts
 * support.momo min/max), and again in the database against what pawaPay reports.
 */
export async function POST(req: Request) {
  const g = await guard(req, { bucket: 'donate-momo', limit: 5, windowMs: 10 * 60_000, schema: donateMomoSchema });
  if ('response' in g) return g.response;
  const { amount, phone, provider, company } = g.data;
  if (company) return json({ error: 'invalid' }, 400);

  const pawa = pawaPayConfig();
  const db = supabaseConfig();
  if (!momoReady() || !pawa || !db) return json({ error: 'coming_soon' }, 503);

  const msisdn = cameroonMsisdn(phone);
  if (!msisdn) return json({ error: 'bad_phone' }, 400);

  const depositId = crypto.randomUUID();
  try {
    // Saved first, so money can never arrive without a row to match it against.
    await createPayment(db, depositId, amount, PROVIDERS[provider]);
    const started = await startDeposit(pawa, { depositId, amount, msisdn, provider: PROVIDERS[provider] });
    if (started.kind === 'rejected') {
      await markPayment(db, depositId, 'failed', started.reason);
      return json({ error: 'rejected', reason: started.reason }, 400);
    }
    if (started.kind === 'accepted') await markPayment(db, depositId, 'accepted');
    return json({ depositId, status: 'pending' });
  } catch (e) {
    console.error('[donate-momo]', e instanceof Error ? e.message : e);
    return json({ error: 'failed' }, 502);
  }
}
