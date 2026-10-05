import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';

import { images } from '@/assets';
import { OnboardingScreen } from '@/components/onboarding/OnboardingScreen';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { nextJourneyRoute, yearGroups } from '@/data/onboarding';
import { useOnboardingStore } from '@/store/onboarding';
import { colors } from '@/theme';

type YearOption = (typeof yearGroups)['hnd']['years'][number];

function YearChip({ option, selected, onPress }: { option: YearOption; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={option.label}
      onPress={() => {
        Haptics.selectionAsync();
        onPress();
      }}
      style={{ width: '48.5%' }}
    >
      {({ pressed }) => (
        <View
          className={`rounded-xl ${selected ? 'bg-primary-fixed/20' : 'bg-surface-container-lowest'} p-3.5`}
          style={{
            transform: [{ translateY: pressed ? 3 : 0 }],
            boxShadow: pressed ? '0 0 0 0 transparent' : `0 ${selected ? 4 : 3}px 0 0 ${selected ? colors.primary : colors['outline-variant']}`,
          }}
        >
          <View className="mb-1 flex-row items-center justify-between">
                <Text variant="headline-sm" className={selected ? 'text-primary' : 'text-on-surface'}>
                  {option.label}
                </Text>
                {selected ? <Icon name="check_circle" size={18} color={colors.primary} /> : null}
              </View>
              <Text variant="body-sm" weight={selected ? '700' : '500'} className={selected ? 'text-primary' : 'text-on-surface-variant'}>
                {option.sub}
              </Text>
        </View>
      )}
    </Pressable>
  );
}

export default function YearScreen() {
  const router = useRouter();
  const family = useOnboardingStore((s) => s.family);
  const year = useOnboardingStore((s) => s.year);
  const setYear = useOnboardingStore((s) => s.setYear);
  const earn = useOnboardingStore((s) => s.earn);

  // GCE has no year step, so this screen only ever shows the group of the chosen family.
  const group = family === 'bts' ? yearGroups.bts : yearGroups.hnd;

  return (
    <OnboardingScreen
      step="year"
      canContinue={year !== null}
      onContinue={() => router.push(nextJourneyRoute('year', { family, level: null, status: null }) as never)}
    >
      <View className="mb-space-sm flex-row items-center gap-space-sm">
        <View className="relative h-12 w-12 items-center justify-center overflow-hidden rounded-full bg-surface-container" style={{ boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}>
          <Image source={images.mascotAvatar} contentFit="contain" style={{ width: 38, height: 38 }} />
        </View>
        <View className="min-w-0 flex-1">
          <Text variant="label-sm" className="uppercase tracking-wider text-primary">
            Academic Baseline
          </Text>
          <Text variant="body-sm" numberOfLines={1} className="text-on-surface-variant">
            Calibrating Professor Ollie
          </Text>
        </View>
      </View>

      <View className="mb-space-md gap-1">
        <Text variant="headline-md" className="tracking-tight">
          Which year are you in?
        </Text>
        <Text variant="body-md" className="text-on-surface-variant">
          Helps Professor Ollie calibrate question difficulty and tailored exam pacing.
        </Text>
      </View>

      <View className="mb-space-lg">
        <View className="mb-space-xs flex-row items-center justify-between">
          <View className="flex-1 flex-row items-center gap-1.5">
            <View className="h-2 w-2 rounded-full" style={{ backgroundColor: group.dot }} />
            <Text variant="label-lg" numberOfLines={1} className="flex-shrink">
              {group.title}
            </Text>
          </View>
          <Text variant="label-sm" className="text-on-surface-variant">
            {group.hint}
          </Text>
        </View>
        <View accessibilityRole="radiogroup" className="flex-row flex-wrap gap-space-sm">
          {group.years.map((y) => (
            <YearChip
              key={y.id}
              option={y}
              selected={year === y.id}
              onPress={() => {
                setYear(y.id);
                earn('year');
              }}
            />
          ))}
        </View>
      </View>

      <View className="flex-row items-start gap-space-sm rounded-xl bg-surface-container p-space-sm">
        <View className="h-8 w-8 items-center justify-center rounded-lg bg-primary-container">
          <Icon name="psychology" size={18} color={colors['on-primary']} />
        </View>
        <View className="min-w-0 flex-1">
          <Text variant="label-md" weight="800">
            Dynamic Syllabus Mapping
          </Text>
          <Text variant="body-sm" className="text-on-surface-variant" style={{ lineHeight: 17 }}>
            Your question bank and timed mock exams will automatically match this syllabus year. You can change this at any time in settings.
          </Text>
        </View>
      </View>
    </OnboardingScreen>
  );
}
