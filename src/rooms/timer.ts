/**
 * The room's timer. It is not a countdown that someone keeps writing: a room holds when it was started and the lengths of a
 * focus block, a break and how many rounds, and every phone works out where in the cycle it is. Two phones given the same
 * numbers and the same "now" always agree.
 */

export interface TimerSettings {
  focusSec: number;
  breakSec: number;
  rounds: number;
}

export type Phase = 'waiting' | 'focus' | 'break' | 'done';

export interface TimerState {
  phase: Phase;
  /** Seconds left in this phase (0 when waiting or done). */
  remainingSec: number;
  /** Seconds this phase lasts in all. */
  lengthSec: number;
  /** Which focus round it is, 1-based (the last one, when done). */
  round: number;
  /** Focus blocks completely finished so far. */
  blocksDone: number;
}

/** From the start of the first focus block to the end of the last: the last round has no break after it. */
export const totalSec = (s: TimerSettings): number => s.rounds * s.focusSec + (s.rounds - 1) * s.breakSec;

/** Where the room is at `nowMs`, given when the owner started it (ms, or null while it waits). */
export function timerAt(settings: TimerSettings, startedMs: number | null, nowMs: number): TimerState {
  if (startedMs === null) return { phase: 'waiting', remainingSec: 0, lengthSec: 0, round: 1, blocksDone: 0 };
  const elapsed = Math.max(0, (nowMs - startedMs) / 1000);
  if (elapsed >= totalSec(settings)) return { phase: 'done', remainingSec: 0, lengthSec: 0, round: settings.rounds, blocksDone: settings.rounds };
  const cycle = settings.focusSec + settings.breakSec;
  const index = Math.floor(elapsed / cycle);
  const within = elapsed - index * cycle;
  if (within < settings.focusSec) {
    return { phase: 'focus', remainingSec: Math.ceil(settings.focusSec - within), lengthSec: settings.focusSec, round: index + 1, blocksDone: index };
  }
  return { phase: 'break', remainingSec: Math.ceil(cycle - within), lengthSec: settings.breakSec, round: index + 1, blocksDone: index + 1 };
}

/** The moment (ms) focus block `index` (0-based) began. */
export const blockStartMs = (settings: TimerSettings, startedMs: number, index: number): number => startedMs + index * (settings.focusSec + settings.breakSec) * 1000;

/** `mm:ss`, or `h:mm:ss` from an hour. */
export function clock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s % 60)}` : `${pad(m)}:${pad(s % 60)}`;
}

/**
 * The phone's clock is not the server's. The offset (server minus phone) is measured when an answer arrives, using the
 * moment the request was sent and the moment the answer came back (the answer is taken to be stamped half way), and then
 * added to the phone's clock so the countdown agrees with everyone else's whatever their clocks say.
 */
export function clockOffset(serverNowMs: number, sentAtMs: number, receivedAtMs: number): number {
  return serverNowMs - (sentAtMs + receivedAtMs) / 2;
}
