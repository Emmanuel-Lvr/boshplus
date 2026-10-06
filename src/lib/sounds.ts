import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';

import { useSettingsStore } from '@/store/settings';

/**
 * The app's sound vocabulary, like `haptic` for touch. Keep it small so the sounds stay meaningful:
 * - `select`    a tiny tick when an answer is chosen
 * - `correct`   a right answer
 * - `wrong`     a wrong answer (soft on purpose)
 * - `complete`  a lesson, quiz or practice session finished
 * - `levelUp`   the student reached a new level
 *
 * The files are made by scripts/sounds/generate.py (nothing here is a licensed sample).
 */
const SOURCES = {
  select: require('../../assets/sounds/select.wav'),
  correct: require('../../assets/sounds/correct.wav'),
  wrong: require('../../assets/sounds/wrong.wav'),
  complete: require('../../assets/sounds/complete.wav'),
  levelUp: require('../../assets/sounds/levelUp.wav'),
} as const;

export type SoundName = keyof typeof SOURCES;

const players: Partial<Record<SoundName, AudioPlayer>> = {};

function playerFor(name: SoundName): AudioPlayer {
  // Kept for the life of the app (they are tiny) so a sound starts at once the second time too.
  return (players[name] ??= createAudioPlayer(SOURCES[name], { keepAudioSessionActive: true }));
}

/** Loads every sound so the first one of the session does not lag behind the tap that caused it. */
export function warmSounds(): void {
  try {
    (Object.keys(SOURCES) as SoundName[]).forEach(playerFor);
  } catch {
    // Played on demand instead.
  }
}

/** Plays a sound effect, unless the student turned them off in Profile. Never throws: a missing sound must not break a screen. */
export function playSound(name: SoundName): void {
  if (!useSettingsStore.getState().soundEffects) return;
  void (async () => {
    try {
      // Reading aloud and recording leave "plays in silent mode" on; sound effects stay quiet when the phone is on silent.
      await setAudioModeAsync({ playsInSilentMode: false });
      const player = playerFor(name);
      await player.seekTo(0);
      player.play();
    } catch {
      // No audio output, or the player was released: carry on silently.
    }
  })();
}
