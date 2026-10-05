import { makeMutable, withTiming } from 'react-native-reanimated';

/**
 * 1 while the user is scrolling down a tab screen, 0 otherwise. `Screen` writes it, the floating
 * navigation reads it on the UI thread to shrink slightly. A shared value, so scrolling never
 * re-renders any React component.
 */
export const navCompact = makeMutable(0);

/** Shrinks (true) or restores (false) the floating navigation. */
export function setNavCompact(compact: boolean) {
  navCompact.value = withTiming(compact ? 1 : 0, { duration: 220 });
}
