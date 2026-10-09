import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { images } from '@/assets';
import { ChoiceCard } from '@/components/onboarding/ChoiceCard';
import { OnboardingScreen } from '@/components/onboarding/OnboardingScreen';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { levelStatuses, nextJourneyRoute } from '@/data/onboarding';
import { useOnboardingStore } from '@/store/onboarding';
import { colors } from '@/theme';

export default function LevelStatusScreen() {
  const router = useRouter();
  const status = useOnboardingStore((s) => s.status);
  const setStatus = useOnboardingStore((s) => s.setStatus);
  const earn = useOnboardingStore((s) => s.earn);

  return (
    <OnboardingScreen
      step="status"
      canContinue={status !== null}
      onContinue={() => router.push(nextJourneyRoute('status', { family: 'gce', level: 'a', status }) as never)}
    >
      <View className="mb-space-md flex-row items-center gap-space-sm rounded-xl bg-surface-container-low p-space-sm">
        <View className="relative h-12 w-12 items-center justify-center rounded-full bg-primary-fixed">
          <Image source={images.mascotAvatar} contentFit="contain" style={{ width: 36, height: 36 }} />
          <View className="absolute -right-1 -top-1 h-4 w-4 items-center justify-center rounded-full bg-secondary">
            <Icon name="auto_awesome" size={10} color={colors['on-secondary']} />
          </View>
        </View>
        <View className="min-w-0 flex-1">
          <Text variant="label-md" weight="800" numberOfLines={1}>
            Hey there! 👋
          </Text>
          <Text variant="body-sm" numberOfLines={1} className="text-on-surface-variant">
            Let&apos;s dial in your personalized track
          </Text>
        </View>
      </View>

      <View className="mb-space-lg gap-1">
        <Text variant="headline-md" className="tracking-tight">
          Where are you right now?
        </Text>
        <Text variant="body-md" className="text-on-surface-variant">
          We adapt your study plan whether you have months or weeks left.
        </Text>
      </View>

      <View accessibilityRole="radiogroup" className="mb-space-lg gap-3.5">
        {levelStatuses.map((s, n) => (
          <ChoiceCard
            key={s.id}
            index={n}
            selected={status === s.id}
            onPress={() => {
              setStatus(s.id);
              earn('status');
            }}
            icon={s.icon}
            title={s.title}
            description={s.blurb}
            tile={{ bg: s.tile, color: s.iconColor }}
            xp="inline"
          />
        ))}
      </View>

      <View className="flex-row items-start gap-space-sm rounded-xl bg-surface-container-high/60 p-3.5">
        <Icon name="lightbulb" size={22} color={colors.secondary} />
        <Text variant="body-sm" weight="600" className="flex-1 leading-relaxed">
          <Text variant="body-sm" weight="800">
            No pressure:{' '}
          </Text>
          Ollie customizes your revision velocity and daily targets accordingly.
        </Text>
      </View>
    </OnboardingScreen>
  );
}
