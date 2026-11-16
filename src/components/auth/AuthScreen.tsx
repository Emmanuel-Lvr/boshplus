import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { images } from '@/assets';
import { Icon } from '@/components/ui/Icon';
import { Float, GrowBar, PopIn, Reveal } from '@/components/ui/motion';
import { useOnboardingStore } from '@/store/onboarding';
import { Text } from '@/components/ui/Text';
import { colors } from '@/theme';

/**
 * Shell for Log In / Create Account: a round back button and the screen's title, then a keyboard-friendly scroll area.
 * With `journey` (Create Account) it shows the onboarding header and a full progress bar instead, as the last step of
 * that flow.
 */
export function AuthScreen({
  label,
  journey = false,
  quest,
  children,
}: {
  label?: string;
  journey?: boolean;
  /** With `journey`: how far the setup quest is (filled segments of 3), or 'almost' for the last screen. */
  quest?: number | 'almost';
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} className="flex-1 bg-surface" style={{ paddingTop: insets.top }}>
      {journey ? <QuestBar quest={quest ?? 0} /> : <TopBar label={label} />}
      <ScrollView className="flex-1" contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 16, paddingBottom: Math.max(insets.bottom, 16) + 16 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Reveal className="w-full max-w-md flex-1 self-center">{children}</Reveal>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/**
 * Create Account's bar: back, then "SETUP QUEST · 2 OF 3" over three segments that fill green. It also tells the
 * onboarding store the student is on the account step, as the onboarding header does on the earlier screens.
 */
function QuestBar({ quest }: { quest: number | 'almost' }) {
  const router = useRouter();
  const setAt = useOnboardingStore((s) => s.setAt);
  useFocusEffect(
    useCallback(() => {
      setAt('account');
    }, [setAt]),
  );
  const done = quest === 'almost' ? 2 : Math.max(0, Math.min(3, quest));
  return (
    <View className="h-16 flex-row items-center gap-3 px-4">
      {/* Signed in already on the last screen: nothing to go back to, so the space stays empty (as on the right). */}
      {quest === 'almost' ? <View className="w-11" /> : <RoundButton icon="arrow_back" label="Go back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/(auth)/journey'))} />}
      <View className="flex-1 gap-1.5" accessible accessibilityLabel={quest === 'almost' ? 'Setup quest, almost done' : `Setup quest, ${done} of 3 done`}>
        <View className="flex-row justify-between">
          <Text variant="label-sm" className="text-on-surface-variant" style={{ letterSpacing: 0.9 }}>
            SETUP QUEST
          </Text>
          <Text variant="label-sm" className={quest === 'almost' ? '' : 'text-primary'} style={quest === 'almost' ? { letterSpacing: 0.9, color: '#16A34A' } : { letterSpacing: 0.9 }}>
            {quest === 'almost' ? 'ALMOST DONE' : `${done} OF 3`}
          </Text>
        </View>
        <View className="flex-row gap-1">
          {[0, 1, 2].map((i) => (
            <View key={i} className="h-2.5 flex-1 overflow-hidden rounded-full bg-surface-container-high">
              {i < done ? <GrowBar height={10} delay={100 + i * 200} style={{ backgroundColor: '#22C55E' }} /> : quest === 'almost' && i === 2 ? <GrowBar height={10} delay={400} style={{ backgroundColor: '#22C55E', width: '60%' }} /> : null}
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

/** A round, pressable button with the card lip, for the top bar. */
export function RoundButton({ icon, label, onPress }: { icon: string; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={4}>
      {({ pressed }) => (
        <View
          className="h-11 w-11 items-center justify-center rounded-full bg-surface-container-lowest"
          style={{
            borderWidth: 1.5,
            borderColor: colors['surface-container-highest'],
            transform: [{ translateY: pressed ? 3 : 0 }],
            boxShadow: pressed ? '0 0 0 0 transparent' : `0 3px 0 0 ${colors['surface-container-highest']}`,
          }}
        >
          <Icon name={icon} size={22} color={colors['on-surface']} />
        </View>
      )}
    </Pressable>
  );
}

/** Log In's bar: back on the left, the screen's title in the middle. */
function TopBar({ label }: { label?: string }) {
  const router = useRouter();
  return (
    <View className="h-16 flex-row items-center justify-between px-4">
      <RoundButton icon="arrow_back" label="Go back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/(auth)/journey'))} />
      <Text variant="headline-sm" weight="800" accessibilityRole="header">
        {label}
      </Text>
      <View className="w-11" />
    </View>
  );
}

const POSES = { wave: images.wave, mail: images.mail, celebrate: images.celebrate } as const;
const POSE_LABELS = { wave: 'Professor Ollie waving', mail: 'Professor Ollie holding a letter', celebrate: 'Professor Ollie jumping for joy' } as const;
/** Ollie's size per pose, as on the canvas: waving on Log In, a letter on the code screens, jumping on "You're in". */
const SIZES = { wave: 100, mail: 124, celebrate: 150 } as const;
const STAR = 'M12 2l2.6 6.9L22 12l-7.4 3.1L12 22l-2.6-6.9L2 12l7.4-3.1z';
const STAGE = 300;

/**
 * Ollie on a lavender circle, two small stars, and an optional speech bubble, then the title and line; `children` sits
 * under them (a chip). Ollie floats gently (the one looping animation on these screens); the stars and the bubble pop in
 * once.
 */
export function AuthHero({ title, subtitle, pose = 'wave', bubble, children }: { title: string; subtitle?: string; pose?: keyof typeof POSES; bubble?: string; children?: ReactNode }) {
  const art = SIZES[pose];
  const circle = art + 12;
  const left = (STAGE - circle) / 2;
  return (
    <View className="mb-4 items-center">
      <View style={{ width: STAGE, height: circle + 4 }}>
        <View className="absolute rounded-full bg-surface-container" style={{ left, top: 8, width: circle, height: circle - 8 }} />
        <PopIn delay={300} style={{ position: 'absolute', left: left - 14, top: 14 }} pointerEvents="none">
          <Svg width={15} height={15} viewBox="0 0 24 24">
            <Path d={STAR} fill="#FFC93C" />
          </Svg>
        </PopIn>
        <PopIn delay={450} style={{ position: 'absolute', left: left + circle + 2, top: circle - 24 }} pointerEvents="none">
          <Svg width={11} height={11} viewBox="0 0 24 24">
            <Path d={STAR} fill="#7C4DFF" />
          </Svg>
        </PopIn>
        {pose === 'mail' ? (
          <>
            {/* Paper planes off Ollie's letter. */}
            <PopIn delay={350} style={{ position: 'absolute', left: STAGE / 2 + art * 0.34, top: circle * 0.36, transform: [{ rotate: '-20deg' }] }} pointerEvents="none">
              <Icon name="send" size={20} color={colors['primary-container']} />
            </PopIn>
            <PopIn delay={550} style={{ position: 'absolute', left: STAGE / 2 + art * 0.5, top: circle * 0.12, transform: [{ rotate: '-35deg' }] }} pointerEvents="none">
              <Icon name="send" size={15} color="#7C4DFF" />
            </PopIn>
          </>
        ) : null}
        <Float amplitude={6} tilt={0} duration={3000} style={{ position: 'absolute', left: (STAGE - art) / 2, top: 4 }}>
          <Image source={POSES[pose]} contentFit="contain" style={{ width: art, height: art }} accessibilityLabel={POSE_LABELS[pose]} />
        </Float>
        {bubble ? (
          <PopIn delay={500} style={{ position: 'absolute', left: STAGE / 2 + art * 0.42, top: 0 }}>
            <View
              className="rounded-2xl bg-surface-container-lowest px-2.5 py-1"
              style={{ borderBottomLeftRadius: 4, borderWidth: 1.5, borderColor: colors['surface-container-highest'], boxShadow: `0 3px 0 0 ${colors['surface-container-highest']}` }}
            >
              <Text variant="label-md" weight="800" numberOfLines={1}>
                {bubble}
              </Text>
            </View>
          </PopIn>
        ) : null}
      </View>
      <Text variant="headline-lg-mobile" weight="900" className="mt-1.5 text-center" style={pose === 'celebrate' ? { fontSize: 28, lineHeight: 34 } : { lineHeight: 32 }} accessibilityRole="header">
        {title}
      </Text>
      {subtitle ? (
        <Text variant="body-md" className="mt-0.5 text-center text-on-surface-variant">
          {subtitle}
        </Text>
      ) : null}
      {children ? <View className="mt-2">{children}</View> : null}
    </View>
  );
}

/** A small rounded tag under the hero: the streak waiting, or the XP for finishing. */
export function HeroChip({ icon, iconColor, label, tone = 'plain' }: { icon: string; iconColor: string; label: string; tone?: 'plain' | 'reward' }) {
  const reward = tone === 'reward';
  return (
    <View
      className={`flex-row items-center gap-1 rounded-full px-3 py-1 ${reward ? 'bg-secondary-container' : 'bg-surface-container-lowest'}`}
      style={reward ? { boxShadow: '0 2px 0 0 #c99a10' } : { borderWidth: 1.5, borderColor: colors['surface-container-highest'] }}
    >
      <Icon name={icon} size={14} color={iconColor} />
      <Text variant="label-sm" weight="900" className={reward ? 'text-on-secondary-container' : 'text-on-surface'} style={{ letterSpacing: 0.6 }}>
        {label}
      </Text>
    </View>
  );
}

export function OrDivider({ label = 'or' }: { label?: string }) {
  return (
    <View className="my-5 flex-row items-center gap-3">
      <View className="h-[1.5px] flex-1 bg-surface-container-highest" />
      <Text variant="label-sm" className="uppercase text-on-surface-variant" style={{ letterSpacing: 1 }}>
        {label}
      </Text>
      <View className="h-[1.5px] flex-1 bg-surface-container-highest" />
    </View>
  );
}
