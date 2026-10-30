import { guard, json } from '@/lib/server/http';
import { storage } from '@/lib/server/storage';
import { signupSchema } from '@/lib/validate';

/** Join the launch waitlist (kind "waitlist") or "tell me when donations open" (kind "donations"). */
export async function POST(req: Request) {
  const g = await guard(req, { bucket: 'waitlist', limit: 5, windowMs: 60_000, schema: signupSchema });
  if ('response' in g) return g.response;
  const { email, kind, company } = g.data;
  if (company) return json({ ok: true }); // honeypot: pretend it worked
  if (kind === 'newsletter') return json({ error: 'invalid' }, 400);
  try {
    await storage().addSignup(kind, email);
  } catch (e) {
    console.error('[waitlist]', e instanceof Error ? e.message : e);
    return json({ error: 'failed' }, 500);
  }
  return json({ ok: true });
}
