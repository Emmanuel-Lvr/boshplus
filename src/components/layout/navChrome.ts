import { makeMutable, withTiming } from 'react-native-reanimated';

/**
 * 1 while the user is scrolling down a tab screen, 0 otherwise. `Screen` writes it, the floating
 * navigation reads it on the UI thread to shrink slightly. A shared value, so scrolling never
 * re-renders any React component.
 */
export const navCompact = makeMutable(0);

let target = 0;

/**
 * Shrinks (true) or restores (false) the floating navigation. Scrolling calls this on every frame, so it only starts an
 * animation when the target changes: restarting it each frame costs a JS-to-UI hop per frame and keeps it from settling.
 */
export function setNavCompact(compact: boolean) {
  const next = compact ? 1 : 0;
  if (next === target) return;
  target = next;
  navCompact.value = withTiming(next, { duration: 220 });
}
