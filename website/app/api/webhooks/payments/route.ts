import type Stripe from 'stripe';

import { json } from '@/lib/server/http';
import { stripe } from '@/lib/server/payments';
import { storage } from '@/lib/server/storage';

/**
 * Stripe webhook. Nothing is recorded unless the signature checks out against STRIPE_WEBHOOK_SECRET.
 * Point Stripe at https://<your-domain>/api/webhooks/payments and send `checkout.session.completed` and `invoice.paid`
 * (the second records each monthly renewal; the first month is already recorded by the checkout session).
 */
export async function POST(req: Request) {
  const client = stripe();
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!client || !secret) return json({ error: 'not_configured' }, 503);

  const signature = req.headers.get('stripe-signature');
  if (!signature) return json({ error: 'missing_signature' }, 400);

  const raw = await req.text();
  let event: Stripe.Event;
  try {
    event = client.webhooks.constructEvent(raw, signature, secret);
  } catch {
    return json({ error: 'bad_signature' }, 400);
  }

  if (event.type === 'checkout.session.completed') {
    const s = event.data.object;
    if (s.payment_status === 'paid' || s.mode === 'subscription') {
      try {
        await storage().recordDonation({
          providerId: s.id,
          amount: s.amount_total ?? 0,
          currency: s.currency ?? 'usd',
          frequency: s.mode === 'subscription' ? 'monthly' : 'once',
          // Only stored when the donor ticked the supporters-wall box.
          wallName: s.metadata?.wall === 'true' && s.metadata.wall_name ? s.metadata.wall_name : null,
        });
      } catch (e) {
        console.error('[webhook]', e instanceof Error ? e.message : e);
        return json({ error: 'storage_failed' }, 500); // Stripe retries
      }
    }
  }
  // A monthly donation renewing. Only renewals ('subscription_cycle'): the first invoice is the checkout above. The invoice
  // id is unique, so Stripe resending the event records it once.
  if (event.type === 'invoice.paid') {
    const inv = event.data.object;
    if (inv.billing_reason === 'subscription_cycle' && inv.id && inv.amount_paid > 0) {
      try {
        await storage().recordDonation({
          providerId: inv.id,
          amount: inv.amount_paid,
          currency: inv.currency ?? 'usd',
          frequency: 'monthly',
          wallName: null,
        });
      } catch (e) {
        console.error('[webhook]', e instanceof Error ? e.message : e);
        return json({ error: 'storage_failed' }, 500); // Stripe retries
      }
    }
  }

  return json({ received: true });
}
