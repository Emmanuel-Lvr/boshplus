import { useSettingsStore } from '@/store/settings';

/**
 * The on/off switch for the new Exam Centre on the Papers tab, so it can reach students in stages while the old Papers tab keeps
 * working:
 * - `off`: nobody sees it.
 * - `beta`: a student turns it on for themselves in Settings > Study & tutor (the owner first, then a few testers).
 * - `on`: every student gets it, and the Settings switch goes away.
 *
 * Chosen per build with EXPO_PUBLIC_EXAM_CENTRE (eas.json or .env.local). Without it, a development build is `beta` so the owner
 * can try it in Expo Go, and a store build is `off`.
 */
export type ExamCentreRollout = 'off' | 'beta' | 'on';

export function parseRollout(value: string | undefined, dev: boolean): ExamCentreRollout {
  const v = value?.trim().toLowerCase();
  if (v === 'off' || v === 'beta' || v === 'on') return v;
  return dev ? 'beta' : 'off';
}

export const EXAM_CENTRE_ROLLOUT: ExamCentreRollout = parseRollout(process.env.EXPO_PUBLIC_EXAM_CENTRE, typeof __DEV__ !== 'undefined' && __DEV__);

/** Whether this student sees the Exam Centre, for a given rollout and their own beta choice. */
export const examCentreOn = (rollout: ExamCentreRollout, optedIn: boolean) => rollout === 'on' || (rollout === 'beta' && optedIn);

export function useExamCentre(): boolean {
  const optedIn = useSettingsStore((s) => s.examCentreBeta);
  return examCentreOn(EXAM_CENTRE_ROLLOUT, optedIn);
}
