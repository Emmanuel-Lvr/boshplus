import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { ChoiceCard } from '@/components/onboarding/ChoiceCard';
import { OnboardingScreen } from '@/components/onboarding/OnboardingScreen';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { learningPaths, nextJourneyRoute } from '@/data/onboarding';
import { useOnboardingStore } from '@/store/onboarding';
import { colors } from '@/theme';

export default function LearningPathScreen() {
  const router = useRouter();
  const path = useOnboardingStore((s) => s.path);
  const setPath = useOnboardingStore((s) => s.setPath);
  const earn = useOnboardingStore((s) => s.earn);

  const choose = (id: (typeof learningPaths)[number]['id']) => {
    setPath(id);
    earn('path');
  };

  return (
    <OnboardingScreen
      step="path"
      canContinue={path !== null}
      onContinue={() => router.push(nextJourneyRoute('path', { path, level: null, status: null }) as never)}
    >
      <View className="mb-space-md gap-1.5">
        <Text variant="headline-md" className="tracking-tight">
          What&apos;s your learning path?
        </Text>
        <Text variant="body-md" className="text-on-surface-variant">
          Choose the one that fits you best. You can change this later in your profile settings.
        </Text>
      </View>

      <View accessibilityRole="radiogroup" className="gap-3">
        {learningPaths.map((p) => (
          <ChoiceCard key={p.id} selected={path === p.id} onPress={() => choose(p.id)} icon={p.icon} title={p.title} tag={p.tag} description={p.blurb} xp="float">
            {p.chips ? (
              <View className="mt-3 flex-row flex-wrap items-center gap-2 pt-1">
                {p.chips.map((c) => (
                  <View key={c.label} className="flex-row items-center gap-1 rounded-lg bg-surface-container px-2 py-0.5">
                    <Icon name={c.icon} size={13} color={colors.primary} />
                    <Text variant="label-sm" className="text-on-surface-variant">
                      {c.label}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}
          </ChoiceCard>
        ))}
      </View>

      <View className="mt-5 flex-row items-center gap-3 rounded-xl bg-tertiary-fixed/40 p-3.5">
        <View className="h-9 w-9 items-center justify-center rounded-full bg-tertiary" style={{ boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}>
          <Icon name="smart_toy" size={20} color={colors['on-tertiary']} />
        </View>
        <View className="min-w-0 flex-1">
          <Text variant="label-md" weight="700" className="text-on-tertiary-fixed">
            Personalized for you
          </Text>
          <Text variant="body-sm" className="mt-0.5 text-on-tertiary-fixed-variant">
            We&apos;ll optimize your daily practice goals to match national exam dates.
          </Text>
        </View>
      </View>
    </OnboardingScreen>
  );
}
