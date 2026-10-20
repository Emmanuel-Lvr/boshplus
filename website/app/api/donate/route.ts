import { site, support } from '@/content';
import { guard, json } from '@/lib/server/http';
import { donationsReady, stripe } from '@/lib/server/payments';
import { donateSchema } from '@/lib/validate';

/**
 * Creates a hosted Stripe Checkout session for a donation and returns its URL. Card details are only ever
 * entered on Stripe's page. The amount is validated here (whole units, content.ts min/max), never trusted
 * from the client as cents.
 */
export async function POST(req: Request) {
  const g = await guard(req, { bucket: 'donate', limit: 10, windowMs: 10 * 60_000, schema: donateSchema });
  if ('response' in g) return g.response;
  const { amount, frequency, wall, name, company } = g.data;
  if (company) return json({ error: 'invalid' }, 400);

  const client = stripe();
  if (!client || !donationsReady()) return json({ error: 'coming_soon' }, 503);

  const origin = process.env.NEXT_PUBLIC_SITE_URL ?? new URL(req.url).origin ?? site.url;
  const wallName = wall && name ? name.slice(0, 40) : '';
  try {
    const session = await client.checkout.sessions.create({
      mode: frequency === 'monthly' ? 'subscription' : 'payment',
      ...(frequency === 'once' ? { submit_type: 'donate' as const } : {}),
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: support.currency,
            unit_amount: amount * 100,
            product_data: { name: frequency === 'monthly' ? 'Monthly support for BoshPlus' : 'Support BoshPlus' },
            ...(frequency === 'monthly' ? { recurring: { interval: 'month' as const } } : {}),
          },
        },
      ],
      metadata: { frequency, wall: wall ? 'true' : 'false', wall_name: wallName },
      success_url: `${origin}/support/thanks?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/support?cancelled=1`,
    });
    if (!session.url) return json({ error: 'failed' }, 502);
    return json({ url: session.url });
  } catch (e) {
    console.error('[donate]', e instanceof Error ? e.message : e);
    return json({ error: 'failed' }, 502);
  }
}
