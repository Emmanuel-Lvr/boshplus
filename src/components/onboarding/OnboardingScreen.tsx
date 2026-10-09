import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { images } from '@/assets';
import { Screen } from '@/components/layout/Screen';
import { Icon } from '@/components/ui/Icon';
import { useCountUp } from '@/components/ui/motion';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { JOURNEY_ROUTE, journeyPercent, type JourneyStep } from '@/data/onboarding';
import { useDraftPath, useOnboardingStore, useSetupXp } from '@/store/onboarding';
import { colors } from '@/theme';

export interface OnboardingScreenProps {
  step: JourneyStep;
  children: ReactNode;
  onContinue: () => void;
  canContinue?: boolean;
  continueLabel?: string;
}

/**
 * Shell shared by the personalisation screens: back, running setup XP, Skip, a percent-based
 * progress bar ("steps differ per path, so no fixed dots") and a sticky Continue bar.
 */
export function OnboardingScreen({ step, children, onContinue, canContinue = true, continueLabel = 'Continue' }: OnboardingScreenProps) {
  const router = useRouter();
  const xp = useCountUp(useSetupXp(), 500);
  const family = useOnboardingStore((s) => s.family);
  const level = useOnboardingStore((s) => s.level);
  const status = useOnboardingStore((s) => s.status);
  const draftPath = useDraftPath();
  const percent = journeyPercent(step, { family, level, status });

  return (
    <Screen
      tabBar={false}
      headerPadding={8}
      header={
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={() => router.back()}
            className="min-h-[44px] min-w-[44px] items-center justify-center rounded-full"
          >
            <Icon name="arrow_back" size={24} color={colors['on-surface']} />
          </Pressable>
          <View className="flex-row items-center gap-space-sm">
            <Image source={images.mascotAvatar} contentFit="contain" style={{ height: 28, width: 28 }} accessibilityLabel="Professor Ollie" />
            <View className="flex-row items-center gap-1.5 rounded-full bg-secondary-container/20 px-2.5 py-1">
              <Icon name="bolt" size={16} color={colors.secondary} />
              <Text variant="stats-counter" className="text-on-secondary-container" style={{ fontSize: 13, lineHeight: 18 }}>
                +{xp} XP
              </Text>
            </View>
          </View>
          {/* Skipping is only possible once the academic path is decided: everything after it is optional. */}
          {draftPath && step !== 'path' && step !== 'level' ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Skip the rest of personalisation"
              onPress={() => router.push(JOURNEY_ROUTE.subjects as never)}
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
      }
      belowHeader={
        <View className="flex-row items-center gap-space-sm px-margin pb-space-sm">
          <View className="flex-1">
            <ProgressBar value={percent} height={8} trackColor={colors['surface-container']} />
          </View>
          <Text variant="label-sm" weight="800" className="text-outline">
            BUILD YOUR JOURNEY
          </Text>
        </View>
      }
      footer={
        <View className="w-full max-w-md self-center px-margin py-space-sm">
          <TactileButton label={continueLabel} trailingIcon="arrow_forward" disabled={!canContinue} onPress={onContinue} labelWeight="800" radius={12} />
        </View>
      }
      bottomPad={24}
    >
      <View className="w-full max-w-md self-center px-margin pt-space-md">{children}</View>
    </Screen>
  );
}
