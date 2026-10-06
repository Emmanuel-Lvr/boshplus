import * as Speech from 'expo-speech';

import { plainForSpeech } from './speech-text';
import type { Language } from '@/store/settings';

export function speak(text: string, language: Language, onEnd: () => void): void {
  void Speech.stop();
  Speech.speak(plainForSpeech(text), { language: language === 'fr' ? 'fr-FR' : 'en-GB', onDone: onEnd, onStopped: onEnd, onError: onEnd });
}

export const stopSpeaking = () => {
  void Speech.stop();
};
