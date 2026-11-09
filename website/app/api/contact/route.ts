import { guard, json } from '@/lib/server/http';
import { notifyContact } from '@/lib/server/notify';
import { storage } from '@/lib/server/storage';
import { contactSchema } from '@/lib/validate';

export async function POST(req: Request) {
  const g = await guard(req, { bucket: 'contact', limit: 3, windowMs: 10 * 60_000, schema: contactSchema, maxBytes: 8192 });
  if ('response' in g) return g.response;
  const { name, email, message, company } = g.data;
  if (company) return json({ ok: true });
  try {
    await storage().addMessage({ name, email, message });
  } catch (e) {
    console.error('[contact]', e instanceof Error ? e.message : e);
    return json({ error: 'failed' }, 500);
  }
  // Saved first; the email to the team is a bonus and never fails the request.
  await notifyContact({ name, email, message });
  return json({ ok: true });
}
