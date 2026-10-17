/**
 * When the student last touched the screen. The root layout reports every touch here; the study timer only counts time while
 * the student has touched the phone recently, so a lesson left open on a table is not counted as studying.
 */

/** Without a touch for this long, the student is taken to be away. (Reading a long answer or listening to one read aloud is allowed.) */
export const IDLE_MS = 3 * 60_000;

let last = Date.now();

/** Called on every touch (cheap: it only stores the time). */
export const markTouch = (now: number = Date.now()): void => {
  last = now;
};

export const lastTouchAt = (): number => last;

/** True while the last touch is recent enough. */
export const isRecentlyActive = (now: number = Date.now(), lastTouch: number = last, idleMs: number = IDLE_MS): boolean => now - lastTouch <= idleMs;
