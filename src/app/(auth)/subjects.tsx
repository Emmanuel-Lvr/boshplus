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
import { onboardingSubjects, type OnboardingSubject } from '@/data/onboarding';
import { useSessionStore } from '@/store/session';
import { brand } from '@/theme';

const STEPS = 5;
const CURRENT_STEP = 3;

function SubjectCard({ subject, selected, onToggle }: { subject: OnboardingSubject; selected: boolean; onToggle: () => void }) {
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: selected }} accessibilityLabel={subject.title} onPress={onToggle}>
      {({ pressed }) => (
        <View
          className="flex-row items-center justify-between rounded-2xl p-3.5"
          style={{
            backgroundColor: selected ? subject.tint : `${subject.tint}66`,
            borderWidth: selected ? 3 : 2,
            borderColor: selected ? subject.color : brand.border,
            transform: [{ translateY: pressed ? 2 : 0 }],
            boxShadow: pressed ? undefined : `0 3px 0 ${selected ? subject.edge : brand.border}`,
          }}
        >
          <View className="flex-1 flex-row items-center gap-3.5">
            <View
              className="h-12 w-12 items-center justify-center rounded-xl"
              style={
                selected
                  ? { backgroundColor: subject.color, boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }
                  : { backgroundColor: subject.tint, borderWidth: 1, borderColor: `${subject.color}33`, boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }
              }
            >
              {subject.glyph ? (
                <Text variant="body-md" weight="900" style={{ fontFamily: 'Menlo', fontSize: subject.glyphSize, color: selected ? '#fff' : subject.color, letterSpacing: -1 }}>
                  {subject.glyph}
                </Text>
              ) : (
                <Icon name={subject.icon!} size={24} color={selected ? '#ffffff' : subject.iconColor} />
              )}
            </View>
            <View className="flex-1">
              <View className="flex-row items-center gap-1.5">
                <Text variant="body-lg" weight="800" className="text-brand-ink" style={{ fontSize: 17, lineHeight: 22 }}>
                  {subject.title}
                </Text>
                {selected && subject.tag ? (
                  <View className="rounded px-1.5 py-0.5" style={{ backgroundColor: subject.color }}>
                    <Text variant="label-sm" weight="900" className="uppercase text-white" style={{ fontSize: 10, letterSpacing: 0 }}>
                      {subject.tag}
                    </Text>
                  </View>
                ) : null}
              </View>
              <Text variant="body-sm" weight="600" className="mt-0.5 text-brand-ink2" style={{ fontSize: 13 }}>
                {subject.blurb}
              </Text>
            </View>
          </View>
          {selected ? (
            <View className="h-6 w-6 items-center justify-center rounded-full" style={{ backgroundColor: subject.color }}>
              <Icon name="check" size={16} color="#ffffff" />
            </View>
          ) : (
            <View className="h-6 w-6 rounded-full bg-white" style={{ borderWidth: 2, borderColor: brand.border }} />
          )}
        </View>
      )}
    </Pressable>
  );
}

export default function SubjectsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const signIn = useSessionStore((s) => s.signIn);
  const [selected, setSelected] = useState<string[]>(['math', 'cs']);

  const toggle = (id: string) => {
    Haptics.selectionAsync();
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  };
  const finish = () => {
    signIn();
    router.replace('/(tabs)');
  };

  return (
    <View className="flex-1 bg-white" style={{ paddingTop: insets.top }}>
      <View className="px-5 pb-2 pt-2">
        <View className="h-12 flex-row items-center justify-between">
          <Pressable accessibilityRole="button" accessibilityLabel="Go back to previous step" onPress={() => router.back()} className="-ml-2 h-12 w-12 items-center justify-center rounded-full">
            <Icon name="chevron_left" size={28} color={brand.ink} />
          </Pressable>
          <View className="flex-row items-center gap-2">
            <Image source={images.mascotAvatar} contentFit="cover" style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 1, borderColor: `${brand.primary}33` }} />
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
            Select at least 1 subject to personalize your daily quests and mock tests.
          </Text>
        </View>
        <View className="gap-3">
          {onboardingSubjects.map((s) => (
            <SubjectCard key={s.id} subject={s} selected={selected.includes(s.id)} onToggle={() => toggle(s.id)} />
          ))}
        </View>
      </ScrollView>

      {/* BlurView does not process className, so its layout is inline. */}
      <BlurView
        intensity={40}
        tint="light"
        style={{
          position: 'absolute',
          bottom: 0,
          left: 0,
          right: 0,
          paddingHorizontal: 20,
          paddingTop: 12,
          backgroundColor: 'rgba(255,255,255,0.85)',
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
          <View className="flex-row items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1" style={{ borderWidth: 1, borderColor: 'rgba(255,201,60,0.8)', boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}>
            <Text style={{ fontSize: 12 }}>⚡</Text>
            <Text variant="label-sm" weight="800" style={{ fontSize: 12, letterSpacing: 0, color: '#78350f' }}>
              +50 XP bonus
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
