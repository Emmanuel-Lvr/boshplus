import { File } from 'expo-file-system';

import { TutorError } from './tutor';

/** Sends a recorded voice note (a local file) to our server for transcription and returns the text ('' when nothing was said). */
export async function transcribeVoiceNote(uri: string): Promise<string> {
  const file = new File(uri);
  let audio: string;
  try {
    audio = await file.base64();
  } catch {
    throw new TutorError('server', 'I could not read that recording. Please try again.');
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
    response = await fetch('/api/transcribe', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ audio, mimeType: 'audio/mp4' }),
    });
  } catch {
    throw new TutorError('offline', "I can't reach my books. Check your internet connection and try again.");
  }
  let data: { text?: string; error?: string; message?: string } = {};
  try {
    data = await response.json();
  } catch {
    // Not JSON: handled below as a server error.
  }
  if (response.ok && typeof data.text === 'string') return data.text;
  throw new TutorError('server', data.message ?? 'Something went wrong. Please try again.');
}
