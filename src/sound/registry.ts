/**
 * Every sound BoshPlus can play, in one list: the file, which settings switch it belongs to, how loud it plays, how soon it
 * may repeat, and whether it is important enough to hush the small interface sounds for a moment.
 *
 * Two sources, both free to ship:
 * - `assets/sounds/*.wav`: the app's own learning sounds, synthesised by scripts/sounds/generate.py (no samples at all).
 * - `assets/sounds/soft/*.mp3`: the "soft" pack of UI SFX (the uisfx package, v0.4.0, used by Clipwing's Real SFX), audio
 *   dedicated to the public domain under CC0 1.0 (assets/sounds/soft/LICENSE-AUDIO.txt). Files keep their original names.
 *   Soft ("rounded felt, warm and reassuring") was picked to match the app's own calm, rounded study sounds.
 *
 * See docs/sound-effects.md for which moment plays which sound.
 */

/** Which switch in Settings › Voice & sounds controls a sound. All of them also need Sound effects (the master switch) on. */
export type SoundGroup =
  /** Taps, toggles, tabs, sheets, back: the small interface sounds ("Interface sounds"). */
  | 'ui'
  /** Answers, results, rewards, errors: what the student did and how it went (always on with the master switch). */
  | 'feedback'
  /** Something arrived while the app is open: an alert, a reply, a cheer ("Alert sounds"). */
  | 'alert';

export interface Cue {
  source: number;
  group: SoundGroup;
  /** 0 to 1, before the student's volume setting. Interface sounds are kept well under the feedback ones. */
  volume: number;
  /** The same cue does not play again within this many milliseconds (a double tap, a list of toggles flicked fast). */
  cooldownMs: number;
  /** A moment the student should hear clearly: interface sounds stay quiet briefly after it. */
  important?: boolean;
}

const UI = { group: 'ui', volume: 0.45, cooldownMs: 90 } as const;
const FEEDBACK = { group: 'feedback', volume: 1, cooldownMs: 150, important: true } as const;
const REWARD = { group: 'feedback', volume: 0.9, cooldownMs: 400, important: true } as const;
const ALERT = { group: 'alert', volume: 0.7, cooldownMs: 1500 } as const;

export const CUES = {
  // ---- The app's own learning sounds (unchanged). ----
  select: { source: require('../../assets/sounds/select.wav'), ...UI, volume: 1, cooldownMs: 60 },
  correct: { source: require('../../assets/sounds/correct.wav'), ...FEEDBACK },
  wrong: { source: require('../../assets/sounds/wrong.wav'), ...FEEDBACK },
  complete: { source: require('../../assets/sounds/complete.wav'), ...FEEDBACK },
  levelUp: { source: require('../../assets/sounds/levelUp.wav'), ...FEEDBACK },
  reply: { source: require('../../assets/sounds/reply.wav'), ...FEEDBACK, important: false },
  micOn: { source: require('../../assets/sounds/micOn.wav'), ...FEEDBACK, important: false, cooldownMs: 0 },
  micOff: { source: require('../../assets/sounds/micOff.wav'), ...FEEDBACK, important: false, cooldownMs: 0 },
  streak: { source: require('../../assets/sounds/streak.wav'), ...FEEDBACK },
  combo: { source: require('../../assets/sounds/combo.wav'), ...FEEDBACK },
  perfect: { source: require('../../assets/sounds/perfect.wav'), ...FEEDBACK },
  tryAgain: { source: require('../../assets/sounds/tryAgain.wav'), ...FEEDBACK },

  // ---- A. Interactions ----
  /** A tab in the bottom bar. */
  tap: { source: require('../../assets/sounds/soft/press.mp3'), ...UI, volume: 0.4 },
  /** A chip or a segment chosen. */
  pick: { source: require('../../assets/sounds/soft/select.mp3'), ...UI, volume: 0.35 },
  /** A chip turned off again. */
  unpick: { source: require('../../assets/sounds/soft/deselect.mp3'), ...UI, volume: 0.35 },
  toggleOn: { source: require('../../assets/sounds/soft/toggle-on.mp3'), ...UI },
  toggleOff: { source: require('../../assets/sounds/soft/toggle-off.mp3'), ...UI },
  copy: { source: require('../../assets/sounds/soft/copy.mp3'), ...UI },
  /** A question sent to Ollie, a post or reply sent. */
  send: { source: require('../../assets/sounds/soft/send.mp3'), ...UI, volume: 0.55 },

  // ---- B. Navigation ----
  open: { source: require('../../assets/sounds/soft/open.mp3'), ...UI, volume: 0.4, cooldownMs: 250 },
  close: { source: require('../../assets/sounds/soft/close.mp3'), ...UI, volume: 0.4, cooldownMs: 250 },
  back: { source: require('../../assets/sounds/soft/back.mp3'), ...UI, volume: 0.5, cooldownMs: 250 },

  // ---- C. Success ----
  success: { source: require('../../assets/sounds/soft/success.mp3'), ...FEEDBACK, volume: 0.8 },
  /** A task or plan item ticked. */
  check: { source: require('../../assets/sounds/soft/check.mp3'), ...UI, volume: 0.55 },

  // ---- D. Errors and warnings ----
  error: { source: require('../../assets/sounds/soft/error.mp3'), ...FEEDBACK, volume: 0.7, cooldownMs: 1200 },
  warning: { source: require('../../assets/sounds/soft/warning.mp3'), ...FEEDBACK, volume: 0.7, cooldownMs: 800, important: false },
  /** Something locked was tapped (a Premium lesson, a unit not open yet). */
  blocked: { source: require('../../assets/sounds/soft/blocked.mp3'), ...FEEDBACK, volume: 0.6, cooldownMs: 600, important: false },
  delete: { source: require('../../assets/sounds/soft/delete.mp3'), ...FEEDBACK, volume: 0.6, important: false },

  // ---- E. Notifications ----
  notification: { source: require('../../assets/sounds/soft/notification.mp3'), ...ALERT },
  /** Someone else's message arrived (a cheer in a study room, a reply in the forum). */
  receive: { source: require('../../assets/sounds/soft/receive.mp3'), ...ALERT, volume: 0.8, cooldownMs: 1200 },

  // ---- F. Gamification and rewards ----
  badge: { source: require('../../assets/sounds/soft/badge.mp3'), ...REWARD },
  achievement: { source: require('../../assets/sounds/soft/achievement.mp3'), ...REWARD },
  reward: { source: require('../../assets/sounds/soft/reward.mp3'), ...REWARD },
  bonus: { source: require('../../assets/sounds/soft/bonus.mp3'), ...REWARD },

  // ---- G. Timers and sessions ----
  start: { source: require('../../assets/sounds/soft/start.mp3'), ...UI, volume: 0.6, cooldownMs: 500 },
  stop: { source: require('../../assets/sounds/soft/stop.mp3'), ...UI, volume: 0.6, cooldownMs: 500 },
  /** A focus block or a break is over. */
  checkpoint: { source: require('../../assets/sounds/soft/checkpoint.mp3'), ...FEEDBACK, volume: 0.8, important: false },
} satisfies Record<string, Cue>;

export type CueName = keyof typeof CUES;
export const CUE_NAMES = Object.keys(CUES) as CueName[];

/** Played often from the first screen, so they are made as soon as the app has settled. */
export const PRELOAD: readonly CueName[] = ['select', 'tap', 'pick', 'toggleOn', 'toggleOff', 'back', 'open', 'close', 'correct', 'wrong'];
