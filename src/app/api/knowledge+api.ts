import { guard } from '@/server/guard';
import { draw } from '@/server/diagrams';
import { retrieve } from '@/server/knowledge/retrieve';
import { parseProfile, type TutorProfileInput } from '@/server/tutor-prompt';
import { dbConfigFromEnv, rpc } from '@/server/supabase';

/**
 * The knowledge service for the app (search, lessons, notes):
 *
 *   POST { action: 'search', profile, query, lang? }  ->  { subject, intent, passages, media, facts, storeReached }
 *     passages: [{ n, heading, text, citation: { kind, title, url, licence, attribution, lessonId? } }]
 *     The app's own lessons and the downloaded Wikipedia/Wikidata/Commons store, ranked together, near-duplicates removed,
 *     each with its credit line. Text is plain (no markup), so it can be shown as it is.
 *   POST { action: 'diagram', spec, lang? }  ->  { svg, hash }  or 422 { errors }
 *     Draws a rule-based diagram (graphs, geometry, circuits, flowcharts, trees, networks, ER, atoms); a description that
 *     fails its scientific checks is refused with the reasons. Drawn diagrams are kept, so each is drawn once.
 *
 * No AI call happens here, and nothing about the student is stored.
 */

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

export async function POST(request: Request) {
  const blocked = await guard(request, 'edu');
  if (blocked) return blocked;
  let body: { action?: unknown; profile?: TutorProfileInput; query?: unknown; lang?: unknown; spec?: unknown };
  try {
    body = await request.json();
  } catch {
    return json({ error: 'bad_request', message: 'Invalid request.' }, 400);
  }
  const lang = body.lang === 'fr' ? 'fr' : 'en';

  if (body.action === 'diagram') {
    const result = draw(body.spec);
    if (!result.ok) return json({ error: 'invalid_diagram', errors: result.errors }, 422);
    const config = dbConfigFromEnv();
    // Kept by hash (best effort): the next student asking for the same diagram gets the stored one.
    if (config) void rpc('kb_diagram_put', { p_diagram: { spec_hash: result.hash, kind: result.spec.kind, title: result.spec.title, lang, subjects: [], spec: result.spec, svg: result.svg } }, config, 3000).catch(() => undefined);
    return json({ svg: result.svg, hash: result.hash });
  }

  if (body.action === 'search') {
    const profile = parseProfile(body.profile);
    const query = typeof body.query === 'string' ? body.query.trim().slice(0, 300) : '';
    if (!profile || !query) return json({ error: 'bad_request', message: 'Missing academic profile or query.' }, 400);
    const found = await retrieve({ query, lang, path: profile.path, subjects: profile.subjects, caller: 'search' });
    return json({
      subject: found.subject,
      intent: found.intent,
      storeReached: found.storeReached,
      passages: found.passages.map((p) => ({ n: p.n, heading: p.heading, text: p.text.slice(0, 900), citation: p.citation })),
      media: found.media,
      facts: found.facts,
    });
  }

  return json({ error: 'bad_request', message: 'Unknown action.' }, 400);
}
