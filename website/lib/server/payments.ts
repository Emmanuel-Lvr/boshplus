import 'server-only';

import Stripe from 'stripe';

import { en } from '@/content';

const { support } = en;

let client: Stripe | null = null;

/** Stripe client, or null while STRIPE_SECRET_KEY isn't set (donations then show "opening soon"). */
export function stripe(): Stripe | null {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return null;
  client ??= new Stripe(key);
  return client;
}

/** Donations are live only when the key exists AND the public flag says so. */
export function donationsReady() {
  return Boolean(process.env.STRIPE_SECRET_KEY) && support.live;
}
