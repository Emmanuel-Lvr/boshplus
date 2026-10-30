import { readPhoto, type ScanMode } from '@/server/ocr';
import { guard } from '@/server/guard';
import { hasKey, TutorServerError } from '@/server/tutor-providers';

/**
 * POST /api/ocr  { image: <base64>, mimeType, mode }  ->  { text, topic }
 *
 * Server only: the Gemini key never reaches the app. Photos are resized by the app before upload, so the size
 * limit is modest. Limits live in src/server/guard.ts.
 */

const MAX_BASE64_CHARS = 9_000_000; // about 6.5 MB of image
const TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']);
const MODES = new Set<ScanMode>(['single', 'multi', 'notes']);


const json = (body: unknown, status = 200) => Response.json(body, { status });

export async function POST(request: Request) {
  if (!hasKey('gemini')) {
    console.warn('[ocr] no GEMINI_API_KEY configured');
    return json({ error: 'not_configured', message: 'Photo scanning needs the Gemini key on the server. Type your question for now.' }, 503);
  }
  const blocked = await guard(request, 'ocr');
  if (blocked) return blocked;

  let body: { image?: unknown; mimeType?: unknown; mode?: unknown };
  try {
    body = await request.json();
  } catch {
    return json({ error: 'bad_request', message: 'Invalid request.' }, 400);
  }
  const mode: ScanMode = MODES.has(body.mode as ScanMode) ? (body.mode as ScanMode) : 'single';
  if (typeof body.image !== 'string' || !body.image || body.image.length > MAX_BASE64_CHARS || typeof body.mimeType !== 'string' || !TYPES.has(body.mimeType)) {
    return json({ error: 'bad_request', message: 'That photo could not be used.' }, 400);
  }

  try {
    return json(await readPhoto(body.image, body.mimeType, mode));
  } catch (error) {
    if (error instanceof TutorServerError) return json({ error: error.code, message: error.message }, error.status);
    return json({ error: 'server', message: 'Something went wrong. Please try again.' }, 500);
  }
}
