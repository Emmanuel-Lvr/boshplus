import * as Haptics from 'expo-haptics';

/** Never let a missing haptic engine (web, some Android devices, a simulator) break a tap. */
const safe = (fn: () => Promise<void>) => {
  fn().catch(() => {});
};

/**
 * The app's haptic vocabulary. Keep it small so the feel stays consistent:
 * - `select`  a choice changes (chips, filters, tabs, toggles)
 * - `tap`     a light press on a card or control
 * - `success` something went right (correct answer, lesson done, reward)
 * - `warning` a caution or a locked / destructive action
 * - `error`   something went wrong (wrong answer)
 */
export const haptic = {
  select: () => safe(() => Haptics.selectionAsync()),
  tap: () => safe(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  success: () => safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  warning: () => safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)),
  error: () => safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)),
};
