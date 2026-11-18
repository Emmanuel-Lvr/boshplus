import { audioSessionChanged, play, preload, type PlayOptions } from '@/sound/engine';
import { SOUND_EVENTS, type SoundEvent } from '@/sound/events';
import { PRELOAD, type CueName } from '@/sound/registry';

/**
 * The app's sound effects, like `haptic` for touch. Everything goes through the engine in src/sound (settings, silent
 * switch, cooldowns, no pile-ups, background); this file is the short name screens import.
 *
 * - `playSound('correct')` plays a sound by name (src/sound/registry.ts lists them).
 * - `playEvent('sheet.open')` plays whatever sound that moment has (src/sound/events.ts), which is the better choice for
 *   anything new: the sound can then be changed for the whole app in one place.
 *
 * The learning sounds (answers, results, streak, Ollie, microphone) are the app's own, made by scripts/sounds/generate.py.
 * The interface, alert and reward sounds are the CC0 "soft" pack from UI SFX. See docs/sound-effects.md.
 */
export type SoundName = CueName;
export type { SoundEvent };

/**
 * Plays a sound effect, unless the student turned it off. Never throws: a missing sound must not break a screen.
 *
 * `keepSession` plays the sound without touching the audio session. It is for the moment the microphone is starting:
 * changing the session then (even to say "quiet on silent") collides with the recorder getting ready and the
 * recording fails to start. The price is that this one blip follows the recording session, which iOS plays on silent.
 */
export function playSound(name: SoundName, options: PlayOptions = {}): void {
  play(name, options);
}

/** Plays the sound for something that happened in the app (see src/sound/events.ts). */
export function playEvent(event: SoundEvent, options: PlayOptions = {}): void {
  play(SOUND_EVENTS[event], options);
}

/** Makes the players for the sounds heard most, so the first tap is as quick as the rest. The others load on first use. */
export function warmSounds(): void {
  preload(PRELOAD);
}

/** Reading aloud and the microphone call this after they change the audio session (see src/sound/engine.ts). */
export { audioSessionChanged };
