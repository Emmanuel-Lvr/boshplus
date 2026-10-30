import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { images } from '@/assets';
import { Screen } from '@/components/layout/Screen';
import { Icon } from '@/components/ui/Icon';
import { useCountUp } from '@/components/ui/motion';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { JOURNEY_ROUTE, journeyPercent, type JourneyScreen } from '@/data/onboarding';
import { useDraftPath, useOnboardingStore, useSetupXp } from '@/store/onboarding';
import { colors } from '@/theme';

export interface OnboardingScreenProps {
  step: JourneyScreen;
  children: ReactNode;
  onContinue: () => void;
  canContinue?: boolean;
  continueLabel?: string;
  /** What Skip does on this step (default: jump to the subjects step). */
  onSkip?: () => void;
  /** A line shown just above the Continue button (the subjects step counts what is picked). */
  footerNote?: ReactNode;
}

/**
 * The journey header's row: back, Ollie with the running setup XP, and Skip. Used by every journey screen, account
 * creation included, so the whole flow reads as one. Having it on screen also records the step to resume at.
 */
export function OnboardingHeader({ step, onSkip }: { step: JourneyScreen; onSkip?: () => void }) {
  const router = useRouter();
  const xp = useCountUp(useSetupXp(), 500);
  const draftPath = useDraftPath();
  const setAt = useOnboardingStore((s) => s.setAt);
  // Braces matter: the saved store's setter returns a promise, which must not be taken for a clean-up function.
  useFocusEffect(
    useCallback(() => {
      setAt(step);
    }, [setAt, step]),
  );
  // Skipping is only possible once the academic path is decided: everything after it is optional. Account creation is not.
  const canSkip = draftPath && step !== 'path' && step !== 'level' && step !== 'account';

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Go back"
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/(auth)/journey'))}
        className="min-h-[44px] min-w-[44px] items-center justify-center rounded-full"
      >
        <Icon name="arrow_back" size={24} color={colors['on-surface']} />
      </Pressable>
      <View className="flex-row items-center gap-space-sm">
        {/* Ollie in a round, ringed badge (as in the flow and tutor headers) rather than a square picture whose pale corners show on the dark theme. */}
        <View
          accessible
          accessibilityLabel="Professor Ollie"
          className="overflow-hidden rounded-full bg-surface-container-high"
          style={{ width: 34, height: 34, borderWidth: 2, borderColor: colors['primary-fixed'] }}
        >
          <Image source={images.mascotAvatar} contentFit="cover" style={{ width: '100%', height: '100%' }} />
        </View>
        <View accessibilityLabel={`${xp} setup XP earned`} className="flex-row items-center gap-1.5 rounded-full bg-secondary-container/20 px-2.5 py-1">
          <Icon name="bolt" size={16} color={colors.secondary} />
          <Text variant="stats-counter" className="text-secondary" style={{ fontSize: 13, lineHeight: 18 }}>
            {xp} XP
          </Text>
        </View>
      </View>
      {canSkip ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Skip the rest of personalisation"
          onPress={onSkip ?? (() => router.push(JOURNEY_ROUTE.subjects as never))}
          className="min-h-[44px] min-w-[44px] items-center justify-center"
        >
          <Text variant="label-md" className="text-on-surface-variant">
            Skip
          </Text>
        </Pressable>
      ) : (
        <View className="min-h-[44px] min-w-[44px]" />
      )}
    </>
  );
}

/** The strip under the journey header: a percent-based progress bar ("steps differ per path, so no fixed dots"). */
export function OnboardingProgress({ step }: { step: JourneyScreen }) {
  const family = useOnboardingStore((s) => s.family);
  const level = useOnboardingStore((s) => s.level);
  const status = useOnboardingStore((s) => s.status);
  const percent = journeyPercent(step, { family, level, status });
  return (
    <View className="flex-row items-center gap-space-sm px-margin pb-space-sm">
      <View className="flex-1">
        <ProgressBar value={percent} height={8} trackColor={colors['surface-container']} />
      </View>
      <Text variant="label-sm" weight="800" className="text-outline">
        BUILD YOUR JOURNEY
      </Text>
    </View>
  );
}

/** Shell shared by the personalisation screens: the journey header and progress, the content, and a sticky Continue bar. */
export function OnboardingScreen({ step, children, onContinue, canContinue = true, continueLabel = 'Continue', onSkip, footerNote }: OnboardingScreenProps) {
  return (
    <Screen
      tabBar={false}
      headerPadding={8}
      header={<OnboardingHeader step={step} onSkip={onSkip} />}
      belowHeader={<OnboardingProgress step={step} />}
      footer={
        <View className="w-full max-w-md self-center px-margin py-space-sm">
          {footerNote}
          <TactileButton label={continueLabel} trailingIcon="arrow_forward" disabled={!canContinue} onPress={onContinue} labelWeight="800" radius={12} />
        </View>
      }
      bottomPad={24}
    >
      <View className="w-full max-w-md self-center px-margin pt-space-md">{children}</View>
    </Screen>
  );
}
