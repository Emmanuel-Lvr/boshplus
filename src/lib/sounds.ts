import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';

import { useSettingsStore } from '@/store/settings';

/**
 * The app's sound vocabulary, like `haptic` for touch. Keep it small so the sounds stay meaningful:
 * - `select`    a tiny tick when an answer is chosen
 * - `correct`   a right answer
 * - `wrong`     a wrong answer (soft on purpose)
 * - `complete`  a lesson, quiz or practice session finished
 * - `levelUp`   the student reached a new level
 * - `reply`     Professor Ollie's answer has arrived
 * - `micOn` / `micOff`  the microphone starts / stops (short and dry, so they do not ring into the recording)
 * - `streak`    the day's streak was kept or extended
 * - `combo`     a run of right answers in a quiz (3, 5, 10 … in a row), in place of `correct`
 * - `perfect`   a quiz or paper finished with every answer right
 * - `tryAgain`  a quiz or paper finished under half marks (kind, never a buzzer)
 *
 * The files are made by scripts/sounds/generate.py (nothing here is a licensed sample).
 */
const SOURCES = {
  select: require('../../assets/sounds/select.wav'),
  correct: require('../../assets/sounds/correct.wav'),
  wrong: require('../../assets/sounds/wrong.wav'),
  complete: require('../../assets/sounds/complete.wav'),
  levelUp: require('../../assets/sounds/levelUp.wav'),
  reply: require('../../assets/sounds/reply.wav'),
  micOn: require('../../assets/sounds/micOn.wav'),
  micOff: require('../../assets/sounds/micOff.wav'),
  streak: require('../../assets/sounds/streak.wav'),
  combo: require('../../assets/sounds/combo.wav'),
  perfect: require('../../assets/sounds/perfect.wav'),
  tryAgain: require('../../assets/sounds/tryAgain.wav'),
} as const;

export type SoundName = keyof typeof SOURCES;

const players: Partial<Record<SoundName, AudioPlayer>> = {};

function playerFor(name: SoundName): AudioPlayer {
  // Kept for the life of the app (they are tiny) so a sound starts at once the second time too.
  return (players[name] ??= createAudioPlayer(SOURCES[name], { keepAudioSessionActive: true }));
}

/** Loads every sound so the first one of the session does not lag behind the tap that caused it. */
export function warmSounds(): void {
  // Nothing to warm for a student who turned sounds off (they load on demand if turned back on).
  if (!useSettingsStore.getState().soundEffects) return;
  try {
    (Object.keys(SOURCES) as SoundName[]).forEach(playerFor);
  } catch {
    // Played on demand instead.
  }
}

/**
 * Plays a sound effect, unless the student turned them off in Profile. Never throws: a missing sound must not break a screen.
 *
 * `keepSession` plays the sound without touching the audio session. It is for the moment the microphone is starting:
 * changing the session then (even to say "quiet on silent") collides with the recorder getting ready and the
 * recording fails to start. The price is that this one blip follows the recording session, which iOS plays on silent.
 */
export function playSound(name: SoundName, options: { keepSession?: boolean } = {}): void {
  if (!useSettingsStore.getState().soundEffects) return;
  void (async () => {
    try {
      // Reading aloud and recording leave "plays in silent mode" on; sound effects stay quiet when the phone is on silent.
      if (!options.keepSession) await setAudioModeAsync({ playsInSilentMode: false });
      const player = playerFor(name);
      await player.seekTo(0);
      player.play();
    } catch {
      // No audio output, or the player was released: carry on silently.
    }
  })();
}
