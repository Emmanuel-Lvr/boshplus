import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import * as Speech from 'expo-speech';

import { httpsHost } from './links';

/**
 * Says a dictionary word aloud: the source's own recording when it has one, otherwise the phone's voice.
 * One sound at a time; starting another stops the first.
 */

let current: AudioPlayer | null = null;

export function stopPronouncing(): void {
  void Speech.stop();
  const player = current;
  current = null;
  if (!player) return;
  try {
    player.remove();
  } catch {
    // Already released.
  }
}

export function pronounce(word: string, lang: 'en' | 'fr', audioUrl: string | null): void {
  stopPronouncing();
  if (audioUrl && httpsHost(audioUrl)) {
    try {
      const player = createAudioPlayer({ uri: audioUrl });
      current = player;
      const sub = player.addListener('playbackStatusUpdate', (status) => {
        if (!status.didJustFinish) return;
        sub.remove();
        if (current === player) stopPronouncing();
      });
      player.play();
      return;
    } catch {
      current = null;
      // Fall through to the phone's voice.
    }
  }
  Speech.speak(word, { language: lang === 'fr' ? 'fr-FR' : 'en-GB', rate: 0.9 });
}
