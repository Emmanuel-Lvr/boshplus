import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Pressable, View } from 'react-native';

import { images } from '@/assets';
import { ConfettiRain } from '@/components/game/ConfettiRain';
import { PopIn } from '@/components/ui/motion';
import { Text } from '@/components/ui/Text';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { playSound } from '@/lib/sounds';
import { formatDuration } from '@/lib/study-time';
import { colors } from '@/theme';

/** How long it stays by itself: a small, quick moment, not a stop sign. */
const STAYS_MS = 4500;
/** A tap meant for the screen underneath should not close it before it is seen. */
const LOCK_MS = 600;

/**
 * A short Ollie celebration for study time: the week's goal reached, or a new best day. Opened by Home (see
 * src/lib/useGoalCelebration.ts) once per week / per height, over the screen, and closed by a tap or after a few seconds.
 */
export default function GoalCelebrationScreen() {
  const router = useRouter();
  const t = useT();
  const { kind, minutes: minutesParam, goal: goalParam } = useLocalSearchParams<{ kind?: string; minutes?: string; goal?: string }>();
  const minutes = Math.round(Number(minutesParam));
  const goal = Math.round(Number(goalParam));
  const valid = (kind === 'goal' || kind === 'record') && Number.isFinite(minutes) && minutes > 0 && minutes <= 16 * 60 * 7;
  const [locked, setLocked] = useState(true);

  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const title = kind === 'record' ? t('celebrate.recordTitle') : t('celebrate.goalTitle');
  const body = kind === 'record' ? t('celebrate.recordBody', { time: formatDuration(minutes) }) : t('celebrate.goalBody', { time: formatDuration(minutes), goal: formatDuration(Number.isFinite(goal) ? goal : minutes) });

  useEffect(() => {
    if (!valid) {
      close();
      return;
    }
    haptic.success();
    playSound('levelUp');
    AccessibilityInfo.announceForAccessibility(`${title} ${body}`);
    const timers = [setTimeout(() => setLocked(false), LOCK_MS), setTimeout(close, STAYS_MS)];
    return () => timers.forEach(clearTimeout);
    // Once, on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!valid) return null;

  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t('celebrate.close')} onPress={() => !locked && close()} style={{ flex: 1, backgroundColor: 'rgba(20,20,43,0.55)', justifyContent: 'center', padding: 24 }}>
      <ConfettiRain count={28} bursts={1} />
      <PopIn style={{ alignItems: 'center' }}>
        <View className="w-full max-w-sm items-center rounded-3xl bg-surface-container-lowest px-6 pb-6 pt-4" style={{ boxShadow: '0 12px 32px rgba(0,0,0,0.28)' }}>
          <Image source={images.celebrate} contentFit="contain" style={{ width: 170, height: 170 }} accessibilityIgnoresInvertColors />
          <Text accessibilityRole="header" variant="headline-md" weight="900" className="mt-1 text-center" style={{ color: colors.primary }}>
            {title}
          </Text>
          <Text variant="body-md" className="mt-1 text-center text-on-surface-variant">
            {body}
          </Text>
          <Text variant="label-md" weight="800" className="mt-4 text-primary">
            {t('celebrate.close')}
          </Text>
        </View>
      </PopIn>
    </Pressable>
  );
}
