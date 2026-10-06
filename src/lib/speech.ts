import { setAudioModeAsync } from 'expo-audio';
import * as Speech from 'expo-speech';

import { plainForSpeech } from './speech-text';
import type { Language } from '@/store/settings';

/**
 * Reads an answer aloud. The audio session is set first: after the microphone has been used the phone can still be
 * in a recording mode, and without "plays in silent mode" the voice is muted whenever the ringer switch is off.
 */
export async function speak(text: string, language: Language, onEnd: () => void): Promise<void> {
  try {
    await Speech.stop();
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
  } catch {
    // Carry on: the voice may still work with the current session.
  }
  Speech.speak(plainForSpeech(text), { language: language === 'fr' ? 'fr-FR' : 'en-GB', onDone: onEnd, onStopped: onEnd, onError: onEnd });
}

export const stopSpeaking = () => {
  void Speech.stop();
};
