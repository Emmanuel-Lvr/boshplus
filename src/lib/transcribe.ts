import { File } from 'expo-file-system';

import { t } from '@/i18n';
import { serverSaid } from '@/tutor/words';

import { postJson } from './api';
import { TutorError } from './tutor';

/** Sends a recorded voice note (a local file) to our server for transcription and returns the text ('' when nothing was said). */
export async function transcribeVoiceNote(uri: string): Promise<string> {
  const file = new File(uri);
  let audio: string;
  try {
    audio = await file.base64();
  } catch {
    throw new TutorError('server', t('tc.er.voiceRead'));
  } finally {
    // The recording is only needed for this request.
    try {
      file.delete();
    } catch {
      // Already gone: nothing to clean up.
    }
  }

  let response: Response;
  try {
    // The server gives a voice note about 25 s at most (two models, see src/server/transcribe.ts); more means no connection.
    response = await postJson('/api/transcribe', { audio, mimeType: 'audio/mp4' }, { timeoutMs: 45_000 });
  } catch {
    throw new TutorError('offline', t('tc.er.offline'));
  }
  let data: { text?: string; error?: string; message?: string } = {};
  try {
    data = await response.json();
  } catch {
    // Not JSON: handled below as a server error.
  }
  if (response.ok && typeof data.text === 'string') return data.text;
  throw new TutorError('server', serverSaid(data.message));
}
