import { AppState, type AppStateStatus } from 'react-native';
import type { AudioPlayer } from 'expo-audio';

import { useSettingsStore } from '@/store/settings';

import { CUES, type Cue, type CueName, type SoundGroup } from './registry';

/**
 * The app's one sound engine. Every sound in BoshPlus goes through `play()` here, so the rules live in one place:
 *
 * - **Settings.** Nothing plays with Sound effects off (the master switch). Interface sounds (taps, tabs, sheets) also need
 *   "Interface sounds" on, and alert sounds need "Alert sounds" on. Every sound is scaled by the volume setting.
 * - **Silent switch.** Effects never play when the iPhone is on silent (the session is set to respect it before they play).
 * - **Low latency.** Each cue has one player, made the first time it is needed (or ahead of time by `preload`), and is
 *   rewound and replayed rather than made again.
 * - **No pile-ups.** A cue cannot repeat within its cooldown, at most `MAX_AT_ONCE` sounds start within a short window, and
 *   for a moment after an important sound (a right answer, a reward) the small interface sounds stay quiet so they never
 *   talk over it.
 * - **Background.** Nothing starts while the app is in the background, and anything playing is paused when it goes there.
 * - **Never breaks the app.** A missing audio system (web, a simulator, a broken headset) only means no sound.
 */

/** How many sounds may start within `BURST_MS` of each other. */
const MAX_AT_ONCE = 3;
const BURST_MS = 250;
/** After a feedback or reward sound, interface sounds wait this long, so the important one is heard clearly. */
const IMPORTANT_HOLD_MS = 700;

export interface PlayOptions {
  /** Leave the audio session as it is (the microphone's start blip: the session is already set up for recording). */
  keepSession?: boolean;
  /** Play even if the same cue played a moment ago (a preview the student asked for). */
  force?: boolean;
}

const players: Partial<Record<CueName, AudioPlayer>> = {};
const lastPlayed: Partial<Record<CueName, number>> = {};
let recentStarts: number[] = [];
let importantUntil = 0;
/** True once the session is set up for effects; false after speech or the microphone set it up their own way. */
let sessionReady = false;
let appActive = AppState?.currentState === 'active' || AppState?.currentState == null;
let appStateSub: { remove: () => void } | null = null;
let now = () => Date.now();

type AudioModule = typeof import('expo-audio');
let audio: AudioModule | null | undefined;

/**
 * expo-audio, loaded the first time a sound is needed rather than when the app's buttons load: every screen imports the
 * engine through the kit, and a phone or test without the audio module must still open them. Null when it cannot load.
 */
function audioModule(): AudioModule | null {
  if (audio === undefined) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      audio = require('expo-audio') as AudioModule;
    } catch {
      audio = null;
    }
  }
  return audio;
}

function watchAppState() {
  if (appStateSub) return;
  try {
    appStateSub = AppState.addEventListener('change', (state: AppStateStatus) => {
      appActive = state === 'active';
      if (!appActive) {
        for (const player of Object.values(players)) {
          try {
            player?.pause();
          } catch {
            // Already stopped.
          }
        }
      }
    });
  } catch {
    // No AppState (a test): treat the app as always open.
  }
}

/** The cue's player, made once. Throws when there is no audio module (callers catch it). */
function playerFor(name: CueName): AudioPlayer {
  watchAppState();
  const existing = players[name];
  if (existing) return existing;
  const module = audioModule();
  if (!module) throw new Error('No audio module');
  return (players[name] = module.createAudioPlayer(CUES[name].source, { keepAudioSessionActive: true }));
}

/** Whether a sound of this group may play with the current settings. */
export function groupEnabled(group: SoundGroup): boolean {
  const s = useSettingsStore.getState();
  if (!s.soundEffects) return false;
  if (group === 'ui') return s.uiSounds !== false;
  if (group === 'alert') return s.alertSounds !== false;
  return true;
}

/** The volume a cue plays at: its own level (each file is balanced against the others) times the student's setting. */
export function volumeFor(name: CueName): number {
  const setting = useSettingsStore.getState().soundVolume;
  const master = typeof setting === 'number' && Number.isFinite(setting) ? Math.min(1, Math.max(0, setting)) : 1;
  return Math.round(CUES[name].volume * master * 100) / 100;
}

/**
 * Whether `name` should start now. Pure bookkeeping (no audio), so the rules can be tested: settings, background,
 * the cue's cooldown, the burst limit and the hold after an important sound. Records the start when it says yes.
 */
export function shouldPlay(name: CueName, force = false): boolean {
  const cue: Cue | undefined = CUES[name];
  if (!cue || !groupEnabled(cue.group)) return false;
  if (!appActive) return false;
  if (volumeFor(name) <= 0) return false;
  const t = now();
  if (!force) {
    if (cue.group === 'ui' && t < importantUntil) return false;
    const last = lastPlayed[name];
    if (last !== undefined && t - last < cue.cooldownMs) return false;
    recentStarts = recentStarts.filter((s) => t - s < BURST_MS);
    if (recentStarts.length >= MAX_AT_ONCE) return false;
  }
  lastPlayed[name] = t;
  recentStarts.push(t);
  if (cue.important) importantUntil = t + IMPORTANT_HOLD_MS;
  return true;
}

/** Plays a cue (see the rules at the top). Returns at once; the sound starts as soon as the audio system is ready. */
export function play(name: CueName, options: PlayOptions = {}): void {
  if (!shouldPlay(name, options.force)) return;
  void (async () => {
    try {
      if (options.keepSession) {
        // Speech or the microphone own the session now: set it up again before the next ordinary effect.
        sessionReady = false;
      } else if (!sessionReady) {
        // Ambient: effects mix with other audio and stay quiet when the phone is on silent.
        const module = audioModule();
        if (!module) return;
        await module.setAudioModeAsync({ playsInSilentMode: false });
        sessionReady = true;
      }
      const player = playerFor(name);
      player.volume = volumeFor(name);
      await player.seekTo(0);
      player.play();
    } catch {
      // No audio output (web, a simulator, a broken headset): carry on silently.
      sessionReady = false;
    }
  })();
}

/** Speech and the microphone call this after they change the audio session, so the next effect sets it back up first. */
export function audioSessionChanged(): void {
  sessionReady = false;
}

/**
 * Makes the players for these cues ahead of time (decoding happens off the main thread), so the first tap is as quick as
 * the rest. Skipped when the cues could not play anyway. Safe to call more than once.
 */
export function preload(names: readonly CueName[]): void {
  for (const name of names) {
    if (!CUES[name] || !groupEnabled(CUES[name].group)) continue;
    try {
      playerFor(name);
    } catch {
      // No audio system: the cue is simply made later, or never.
    }
  }
}

/** Stops and frees every player (the student turned sounds off, or a test is done). They are made again when needed. */
export function releaseAll(): void {
  for (const key of Object.keys(players) as CueName[]) {
    try {
      players[key]?.remove();
    } catch {
      // Already released.
    }
    delete players[key];
  }
  sessionReady = false;
}

/** For tests: a fake clock, and a clean slate. */
export const __test = {
  setClock(fn: () => number) {
    now = fn;
  },
  setActive(active: boolean) {
    appActive = active;
  },
  reset() {
    releaseAll();
    for (const key of Object.keys(lastPlayed) as CueName[]) delete lastPlayed[key];
    recentStarts = [];
    importantUntil = 0;
    appActive = true;
    now = () => Date.now();
  },
};
