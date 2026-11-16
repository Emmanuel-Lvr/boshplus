import { z } from 'zod';

import { en } from '@/content';
import { LANGS } from '@/lib/i18n';

const { support } = en;

import { EMAIL_PATTERN } from './email';

/**
 * The API routes' schemas (server only: Zod stays out of the browser bundle). The forms check emails with
 * lib/email.ts, which uses the same pattern, so both sides agree on what is valid.
 */

export const email = z.string().trim().toLowerCase().max(254).email({ pattern: EMAIL_PATTERN });

/** Honeypot: real people never see this field, so anything in it means a bot (routes then reply "ok" and drop it). */
const honeypot = z.string().max(200).optional();

export const signupKinds = ['waitlist', 'newsletter', 'donations'] as const;
export type SignupKind = (typeof signupKinds)[number];

export const signupSchema = z.object({
  email,
  kind: z.enum(signupKinds),
  company: honeypot,
});

export const contactSchema = z.object({
  name: z.string().trim().min(1).max(80),
  email,
  message: z.string().trim().min(10).max(2000),
  company: honeypot,
});

export const donateSchema = z.object({
  /** Whole currency units (dollars). */
  amount: z.number().int().min(support.min).max(support.max),
  frequency: z.enum(['once', 'monthly']),
  wall: z.boolean().default(false),
  name: z.string().trim().max(40).optional(),
  /** Which language's thank-you page to come back to. */
  lang: z.enum(LANGS).default('en'),
  company: honeypot,
});

export type DonateInput = z.infer<typeof donateSchema>;

const { momo } = support;

/** A mobile money donation (francs CFA, through pawaPay). */
export const donateMomoSchema = z.object({
  amount: z.number().int().min(momo.min).max(momo.max),
  phone: z.string().trim().min(6).max(30),
  provider: z.enum(['mtn', 'orange']),
  company: honeypot,
});
