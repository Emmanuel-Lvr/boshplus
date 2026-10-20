import 'server-only';

import type { z } from 'zod';

import { rateLimit } from './rate-limit';

/** The caller's IP as the host reports it (Vercel sets x-forwarded-for). */
export function clientIp(req: Request) {
  return req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || req.headers.get('x-real-ip') || 'unknown';
}

export const json = (body: unknown, status = 200, headers?: HeadersInit) => Response.json(body, { status, headers });

/** Rejects cross-site form posts: if the browser sent an Origin, it must be this site. */
export function sameOrigin(req: Request) {
  const origin = req.headers.get('origin');
  if (!origin) return true;
  try {
    return new URL(origin).host === new URL(req.url).host || new URL(origin).host === req.headers.get('host');
  } catch {
    return false;
  }
}

/**
 * The common start of every POST route: same-origin check, rate limit, small JSON body, schema validation.
 * Returns either the parsed data or the Response to send back.
 */
export async function guard<T extends z.ZodTypeAny>(
  req: Request,
  opts: { bucket: string; limit: number; windowMs: number; schema: T; maxBytes?: number },
): Promise<{ data: z.infer<T> } | { response: Response }> {
  if (!sameOrigin(req)) return { response: json({ error: 'forbidden' }, 403) };
  const rl = rateLimit(`${opts.bucket}:${clientIp(req)}`, opts.limit, opts.windowMs);
  if (!rl.ok) return { response: json({ error: 'rate_limited' }, 429, { 'Retry-After': String(rl.retryAfter) }) };
  const max = opts.maxBytes ?? 4096;
  if (Number(req.headers.get('content-length') ?? 0) > max) return { response: json({ error: 'too_large' }, 413) };
  let body: unknown;
  try {
    const text = await req.text();
    if (text.length > max) return { response: json({ error: 'too_large' }, 413) };
    body = JSON.parse(text);
  } catch {
    return { response: json({ error: 'invalid_json' }, 400) };
  }
  const parsed = opts.schema.safeParse(body);
  if (!parsed.success) return { response: json({ error: 'invalid', issues: parsed.error.issues.map((i) => i.path.join('.')) }, 400) };
  return { data: parsed.data };
}
