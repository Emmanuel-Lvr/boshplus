import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { AppState } from 'react-native';

import { isRecentlyActive, markTouch } from '@/lib/activity';
import { useStudyLog } from '@/store/studyLog';

/** True unless the app is known to be out of sight (a phone can report no state at all just after launch). */
const inFront = () => AppState.currentState !== 'background' && AppState.currentState !== 'inactive';

/** The clock is looked at this often: each look adds the time since the previous one when the student is here. */
const TICK_MS = 5_000;
/** How often the time counted so far is saved, so a closed app loses at most this much. */
const SAVE_EVERY_MS = 30_000;

/**
 * Counts the time a study screen is open, in front (screen focused, app not in the background) and used (the student touched
 * the screen within the last few minutes, see src/lib/activity.ts) into the study log.
 * Put it in the screens where the student is learning: lessons, quizzes, review, the tutor, study rooms.
 */
export function useStudyTimer(): void {
  useFocusEffect(
    useCallback(() => {
      // What the app last told us about being in front; the clock must not restart behind the student's back.
      let visible = inFront();
      let counted = 0;
      let lastLook = Date.now();
      let lastSave = Date.now();

      /** Adds the time since the last look if the student was here for it. */
      const look = () => {
        const now = Date.now();
        if (visible && isRecentlyActive(now)) counted += (now - lastLook) / 1000;
        lastLook = now;
      };
      const save = () => {
        look();
        const seconds = Math.floor(counted);
        if (seconds > 0) {
          counted -= seconds;
          useStudyLog.getState().addSeconds(seconds);
        }
        lastSave = Date.now();
      };

      const sub = AppState.addEventListener('change', (state) => {
        look();
        visible = state === 'active';
        // Coming back to the app is a touch of sorts: the student is here.
        if (visible) markTouch();
        if (!visible) save();
      });
      const timer = setInterval(() => {
        look();
        if (Date.now() - lastSave >= SAVE_EVERY_MS) save();
      }, TICK_MS);
      return () => {
        clearInterval(timer);
        sub.remove();
        save();
      };
    }, []),
  );
}
