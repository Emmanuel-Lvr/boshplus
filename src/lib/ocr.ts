import { postJson } from './api';
import { TutorError } from './tutor';

export type ScanMode = 'single' | 'multi' | 'notes';

export interface Recognised {
  text: string;
  topic: string;
}

/** Sends a photo (base64) to our server, which reads it with AI. Wording of errors is safe to show the student. */
export async function recogniseImage(base64: string, mimeType: string, mode: ScanMode): Promise<Recognised> {
  let response: Response;
  try {
    response = await postJson('/api/ocr', { image: base64, mimeType, mode });
  } catch {
    throw new TutorError('offline', "I can't reach my books. Check your internet connection and try again.");
  }
  let data: { text?: string; topic?: string; error?: string; message?: string } = {};
  try {
    data = await response.json();
  } catch {
    // Not JSON: handled below as a server error.
  }
  if (response.ok && typeof data.text === 'string') return { text: data.text, topic: data.topic ?? '' };
  throw new TutorError('server', data.message ?? 'Something went wrong. Please try again.');
}
