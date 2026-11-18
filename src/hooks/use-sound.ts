import { useEffect, useRef } from 'react';

import { playEvent, playSound, type SoundEvent, type SoundName } from '@/lib/sounds';
import { useSettingsStore } from '@/store/settings';

/** The sound functions, and whether sound effects are on (for a screen that shows a speaker icon, say). */
export function useSound() {
  const enabled = useSettingsStore((s) => s.soundEffects);
  return { enabled, play: playSound, event: playEvent };
}

/**
 * A sheet or modal's sound: `open` when it appears, `close` when it goes. Nothing on the first render while hidden, and a
 * re-render with the same `visible` plays nothing, so it is safe in any sheet. Pass `openEvent` for a sheet whose opening
 * means something else (the locked-lesson sheet plays the "locked" sound).
 */
export function useSheetSound(visible: boolean, openEvent: SoundEvent = 'sheet.open') {
  const was = useRef(visible);
  useEffect(() => {
    if (was.current === visible) return;
    was.current = visible;
    playEvent(visible ? openEvent : 'sheet.close');
  }, [visible, openEvent]);
}

/** Plays a sound once, the first time `when` is true (a reward that appears after loading), never again on re-renders. */
export function useSoundOnce(name: SoundName, when = true) {
  const done = useRef(false);
  useEffect(() => {
    if (!when || done.current) return;
    done.current = true;
    playSound(name);
  }, [name, when]);
}
