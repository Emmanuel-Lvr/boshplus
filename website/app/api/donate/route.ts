import { en, getDict } from '@/content';
import { localize } from '@/lib/i18n';
import { guard, json } from '@/lib/server/http';
import { donationsReady, stripe } from '@/lib/server/payments';
import { donateSchema } from '@/lib/validate';

/**
 * Creates a hosted Stripe Checkout session for a donation and returns its URL. Card details are only ever
 * entered on Stripe's page. The amount is validated here (whole units, content/en.ts min/max), never trusted
 * from the client as cents.
 */
export async function POST(req: Request) {
  const g = await guard(req, { bucket: 'donate', limit: 10, windowMs: 10 * 60_000, schema: donateSchema });
  if ('response' in g) return g.response;
  const { amount, frequency, wall, name, lang, company } = g.data;
  const { site, support } = en;
  const words = getDict(lang).support.card;
  if (company) return json({ error: 'invalid' }, 400);

  const client = stripe();
  if (!client || !donationsReady()) return json({ error: 'coming_soon' }, 503);

  // No trailing slash, so the success and cancel URLs below never get a double one.
  const origin = (process.env.NEXT_PUBLIC_SITE_URL || new URL(req.url).origin || site.url).replace(/\/+$/, '');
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
            product_data: { name: frequency === 'monthly' ? `${words.cta} (${words.frequency.monthly.toLowerCase()})` : words.cta },
            ...(frequency === 'monthly' ? { recurring: { interval: 'month' as const } } : {}),
          },
        },
      ],
      // Stripe's own page in the visitor's language.
      locale: lang === 'fr' ? 'fr' : 'auto',
      metadata: { frequency, wall: wall ? 'true' : 'false', wall_name: wallName },
      success_url: `${origin}${localize(lang, '/support/thanks')}?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}${localize(lang, '/support')}?cancelled=1`,
    });
    if (!session.url) return json({ error: 'failed' }, 502);
    return json({ url: session.url });
  } catch (e) {
    console.error('[donate]', e instanceof Error ? e.message : e);
    return json({ error: 'failed' }, 502);
  }
}
