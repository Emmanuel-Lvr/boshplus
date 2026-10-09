import { BlurView } from 'expo-blur';
import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { images } from '@/assets';
import { Icon } from '@/components/ui/Icon';
import { Pulse } from '@/components/ui/motion';
import { Text } from '@/components/ui/Text';
import { pathInfo, sanitizeSubjects } from '@/academic';
import { SubjectCard } from '@/components/onboarding/SubjectCard';
import { describeSubjectContent } from '@/content/availability';
import { ACCOUNT_ROUTE, journeySteps, subjectsForDraft } from '@/data/onboarding';
import { getOnboardingDraft, useDraftPath, useOnboardingStore } from '@/store/onboarding';
import { blurTint, brand, glass } from '@/theme';

export default function SubjectsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const family = useOnboardingStore((s) => s.family);
  const level = useOnboardingStore((s) => s.level);
  const status = useOnboardingStore((s) => s.status);
  const specialization = useOnboardingStore((s) => s.specialization);
  const path = useDraftPath();
  // Only the subjects of the academic path chosen earlier are offered. Nothing is preselected.
  const available = subjectsForDraft(getOnboardingDraft());
  const [selected, setSelected] = useState<string[]>(() => sanitizeSubjects(path ?? 'GCE_OL', getOnboardingDraft().subjects, specialization ?? undefined));
  const steps = journeySteps({ family, level, status });
  // The account screen follows, so it counts as the last step.
  const STEPS = steps.length + 1;
  const CURRENT_STEP = steps.indexOf('subjects') + 1;

  const toggle = (id: string) => {
    Haptics.selectionAsync();
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  };
  const finish = () => {
    useOnboardingStore.getState().setSubjects(path ? sanitizeSubjects(path, selected, specialization ?? undefined) : []);
    router.push(ACCOUNT_ROUTE as never);
  };

  return (
    <View className="flex-1 bg-surface" style={{ paddingTop: insets.top }}>
      <View className="px-5 pb-2 pt-2">
        <View className="h-12 flex-row items-center justify-between">
          <Pressable accessibilityRole="button" accessibilityLabel="Go back to previous step" onPress={() => router.back()} className="-ml-2 h-12 w-12 items-center justify-center rounded-full">
            <Icon name="chevron_left" size={28} color={brand.ink} />
          </Pressable>
          <View className="flex-row items-center gap-2">
            <Image source={images.logo} contentFit="contain" style={{ width: 26, height: 26 }} />
            <Text variant="label-md" weight="800" className="uppercase tracking-wider text-brand-ink" style={{ fontSize: 13 }}>
              Step {CURRENT_STEP} of {STEPS}
            </Text>
          </View>
          <Pressable accessibilityRole="button" onPress={finish} className="px-2 py-1">
            <Text variant="body-md" weight="700" className="text-brand-ink2" style={{ fontSize: 14 }}>
              Skip
            </Text>
          </Pressable>
        </View>
        <View accessibilityRole="progressbar" accessibilityValue={{ min: 1, max: STEPS, now: CURRENT_STEP }} className="mt-1 flex-row gap-1.5">
          {Array.from({ length: STEPS }, (_, i) => (
            <View key={i} className="h-1.5 flex-1 rounded-full" style={{ backgroundColor: i < CURRENT_STEP ? brand.primary : brand.border }} />
          ))}
        </View>
      </View>

      <ScrollView className="flex-1" contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: 168 }} showsVerticalScrollIndicator={false}>
        <View className="mb-5">
          <Text variant="headline-lg-mobile" weight="900" className="tracking-tight text-brand-ink" style={{ fontSize: 26, lineHeight: 32 }}>
            Choose your subjects
          </Text>
          <Text variant="body-md" weight="500" className="mt-1.5 text-brand-ink2" style={{ lineHeight: 21 }}>
            Select at least 1 subject to personalize your daily quests and mock tests. Only your own exam&apos;s subjects are listed.
          </Text>
        </View>
        <View className="gap-3">
          {available.map((s, n) => (
            <SubjectCard key={s.id} index={n} subject={s} blurb={describeSubjectContent(s)} tag={path ? pathInfo(path).short : undefined} selected={selected.includes(s.id)} onToggle={() => toggle(s.id)} />
          ))}
        </View>
      </ScrollView>

      {/* BlurView does not process className, so its layout is inline. */}
      <BlurView
        intensity={40}
        tint={blurTint()}
        style={{
          position: 'absolute',
          bottom: 0,
          left: 0,
          right: 0,
          paddingHorizontal: 20,
          paddingTop: 12,
          backgroundColor: glass(0.85),
          borderTopWidth: 1,
          borderTopColor: brand.border,
          paddingBottom: Math.max(insets.bottom, 16) + 8,
        }}
      >
        <View className="mb-3 flex-row items-center justify-between px-1">
          <View className="flex-row items-center gap-1.5">
            <Pulse>
              <View className="h-2 w-2 rounded-full" style={{ backgroundColor: brand.primary }} />
            </Pulse>
            <Text variant="body-md" weight="800" className="text-brand-ink" style={{ fontSize: 14 }}>
              {selected.length} {selected.length === 1 ? 'subject' : 'subjects'} selected
            </Text>
          </View>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Continue with selected subjects" disabled={selected.length === 0} onPress={finish}>
          {({ pressed }) => (
            <View
              className="h-14 flex-row items-center justify-center gap-2 rounded-2xl"
              style={{
                backgroundColor: selected.length === 0 ? brand.border : brand.primary,
                transform: [{ translateY: pressed ? 4 : 0 }],
                boxShadow: pressed ? undefined : `0 4px 0 ${selected.length === 0 ? '#CBD0E2' : brand.primaryDark}`,
              }}
            >
              <Text variant="label-lg" weight="800" className="tracking-wide" style={{ fontSize: 17, color: selected.length === 0 ? '#A0A3BD' : '#ffffff' }}>
                Continue
              </Text>
              <Icon name="arrow_forward" size={20} color={selected.length === 0 ? '#A0A3BD' : '#ffffff'} />
            </View>
          )}
        </Pressable>
      </BlurView>
    </View>
  );
}
