import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { ChoiceCard } from '@/components/onboarding/ChoiceCard';
import { OnboardingScreen } from '@/components/onboarding/OnboardingScreen';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { gceLevels, nextJourneyRoute } from '@/data/onboarding';
import { useOnboardingStore } from '@/store/onboarding';
import { colors } from '@/theme';

export default function GceLevelScreen() {
  const router = useRouter();
  const level = useOnboardingStore((s) => s.level);
  const setLevel = useOnboardingStore((s) => s.setLevel);
  const earn = useOnboardingStore((s) => s.earn);

  return (
    <OnboardingScreen
      step="level"
      canContinue={level !== null}
      onContinue={() => router.push(nextJourneyRoute('level', { family: 'gce', level, status: null }) as never)}
    >
      <View className="mb-space-md gap-1">
        <Text variant="headline-md">Which level are you on?</Text>
        <Text variant="body-md" className="text-on-surface-variant">
          We will tailor questions, mock exams, and Ollie&apos;s explanations to your syllabus.
        </Text>
      </View>

      <View accessibilityRole="radiogroup" className="gap-space-md">
        {gceLevels.map((l, n) => {
          const selected = level === l.id;
          return (
            <ChoiceCard
              key={l.id}
              index={n}
              selected={selected}
              onPress={() => {
                setLevel(l.id);
                earn('level');
              }}
              icon={l.icon}
              title={l.title}
              subtitle={l.subtitle}
              tile={{ bg: colors['primary-fixed'], color: colors.primary }}
              xp="inline"
            >
              <View className="my-space-sm h-px w-full" style={{ backgroundColor: selected ? colors['primary-fixed'] : colors['surface-container'] }} />
              <View className="gap-1.5 pl-1">
                {l.points.map((point) => (
                  <View key={point} className="flex-row items-center gap-2">
                    {selected ? <Icon name="verified" size={14} color={colors.primary} /> : <View className="h-1.5 w-1.5 rounded-full bg-outline" />}
                    <Text variant="body-sm" weight={selected ? '600' : '500'} className={selected ? 'flex-1 text-on-surface' : 'flex-1 text-on-surface-variant'}>
                      {point}
                    </Text>
                  </View>
                ))}
              </View>
              {selected && l.note ? (
                <View className="mt-space-sm flex-row items-center gap-space-sm rounded-lg bg-surface-container-lowest p-2" style={{ boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}>
                  <View className="h-6 w-6 items-center justify-center rounded-full bg-tertiary-container">
                    <Icon name="psychology" size={14} color={colors['on-tertiary']} />
                  </View>
                  <Text variant="body-sm" className="flex-1 text-on-surface-variant" style={{ fontSize: 12, lineHeight: 16 }}>
                    <Text variant="body-sm" weight="800" className="text-on-surface" style={{ fontSize: 12 }}>
                      Ollie&apos;s Note:{' '}
                    </Text>
                    {l.note}
                  </Text>
                </View>
              ) : null}
            </ChoiceCard>
          );
        })}
      </View>

      <View className="mt-space-lg flex-row items-center justify-center gap-1.5 px-space-sm">
        <Icon name="tune" size={18} color={colors.outline} />
        <Text variant="body-sm" className="flex-shrink text-center text-on-surface-variant">
          You can change or add levels anytime in your settings.
        </Text>
      </View>
    </OnboardingScreen>
  );
}
