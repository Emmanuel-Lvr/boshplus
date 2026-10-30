import { guard, json } from '@/lib/server/http';
import { storage } from '@/lib/server/storage';
import { signupSchema } from '@/lib/validate';

export async function POST(req: Request) {
  const g = await guard(req, { bucket: 'newsletter', limit: 5, windowMs: 60_000, schema: signupSchema });
  if ('response' in g) return g.response;
  const { email, company } = g.data;
  if (company) return json({ ok: true });
  try {
    await storage().addSignup('newsletter', email);
  } catch (e) {
    console.error('[newsletter]', e instanceof Error ? e.message : e);
    return json({ error: 'failed' }, 500);
  }
  return json({ ok: true });
}
