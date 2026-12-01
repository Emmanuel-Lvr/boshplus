import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { images } from '@/assets';
import { Icon } from '@/components/ui/Icon';
import { Float, GrowBar, PopIn, Reveal } from '@/components/ui/motion';
import { useOnboardingStore } from '@/store/onboarding';
import { Text } from '@/components/ui/Text';
import { colors } from '@/theme';

/* The sign-in screens (canvas "BoshPlus sign-in redesign"): one shell for sign-up, log-in, the codes and the password
   reset. Sign-up is the last stop of the setup quest, so it shows the quest bar; the others a back button and a title. */

/** How far the setup quest is: filled parts of the card (0–3), the secret code, or signed in with one thing left. */
export type QuestStage = number | 'code' | 'almost';

/**
 * Shell for Log In / Create Account: the quest bar (`journey`) or a back button with the screen's name, then a
 * keyboard-friendly scroll area.
 */
export function AuthScreen({ label, journey = false, quest, children }: { label?: string; journey?: boolean; quest?: QuestStage; children: ReactNode }) {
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

const QUEST_LOOK = {
  start: { label: 'LAST STOP', color: colors.primary },
  complete: { label: 'CARD COMPLETE', color: '#16A34A' },
  code: { label: 'SECRET CODE', color: colors.tertiary },
  almost: { label: 'ALMOST DONE', color: '#16A34A' },
} as const;

/**
 * Create Account's bar: back, then "SETUP QUEST · LAST STOP" over three parts of the player card that fill green as
 * they are filled in (violet for the code). It also tells the onboarding store the student is on the account step.
 */
function QuestBar({ quest }: { quest: QuestStage }) {
  const router = useRouter();
  const setAt = useOnboardingStore((s) => s.setAt);
  useFocusEffect(
    useCallback(() => {
      setAt('account');
    }, [setAt]),
  );
  const done = quest === 'almost' || quest === 'code' ? 2 : Math.max(0, Math.min(3, quest));
  const look = quest === 'code' ? QUEST_LOOK.code : quest === 'almost' ? QUEST_LOOK.almost : done === 3 ? QUEST_LOOK.complete : QUEST_LOOK.start;
  const said = quest === 'almost' ? 'Setup quest, almost done' : quest === 'code' ? 'Setup quest, the secret code' : `Setup quest, ${done} of 3 parts of your card filled`;
  return (
    <View className="h-16 flex-row items-center gap-3 px-4">
      {/* Signed in already on the last screen: nothing to go back to, so the space stays empty. */}
      {quest === 'almost' ? <View className="w-11" /> : <RoundButton icon="arrow_back" label="Go back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/(auth)/journey'))} />}
      <View className="flex-1 gap-1.5" accessible accessibilityLabel={said}>
        <Text variant="label-sm" style={{ letterSpacing: 0.9, color: look.color }}>
          {`SETUP QUEST · ${look.label}`}
        </Text>
        <View className="flex-row gap-1">
          {[0, 1, 2].map((i) => (
            <View key={i} className="h-2 flex-1 overflow-hidden rounded-full bg-surface-container-high">
              {i < done ? (
                <GrowBar height={8} delay={100 + i * 150} style={{ backgroundColor: '#22C55E' }} />
              ) : quest === 'code' && i === 2 ? (
                <GrowBar height={8} delay={300} style={{ backgroundColor: '#7C4DFF' }} />
              ) : null}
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

/** Log In's bar: back, then the screen's name beside it. */
function TopBar({ label }: { label?: string }) {
  const router = useRouter();
  return (
    <View className="h-16 flex-row items-center gap-3 px-4">
      <RoundButton icon="arrow_back" label="Go back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/(auth)/journey'))} />
      <Text variant="headline-sm" weight="900" accessibilityRole="header">
        {label}
      </Text>
    </View>
  );
}

export const POSES = {
  wave: images.wave,
  mail: images.mail,
  celebrate: images.celebrate,
  oops: images.oops,
  locked: images.locked,
  search: images.search,
  chest: images.chest,
  done: images.done,
  offline: images.offline,
  thinking: images.thinking,
} as const;
export type Pose = keyof typeof POSES;
const POSE_LABELS: Record<Pose, string> = {
  wave: 'Professor Ollie waving',
  mail: 'Professor Ollie holding a letter',
  celebrate: 'Professor Ollie jumping for joy',
  oops: 'Professor Ollie with an oops face',
  locked: 'Professor Ollie guarding a lock',
  search: 'Professor Ollie searching with a magnifying glass',
  chest: 'Professor Ollie opening a treasure chest',
  done: 'Professor Ollie giving a thumbs up',
  offline: 'Professor Ollie with no signal',
  thinking: 'Professor Ollie thinking',
};

/**
 * Ollie and the screen's title. `side` (Log In, the password reset): Ollie on the left, a speech bubble and the title
 * beside him. `center` (the codes, the big moments): Ollie large above a centred title. `children` sit under the title.
 */
export function AuthHero({ title, subtitle, pose = 'wave', bubble, layout = 'center', size, children }: { title: string; subtitle?: string; pose?: Pose; bubble?: string; layout?: 'side' | 'center'; size?: number; children?: ReactNode }) {
  if (layout === 'side') {
    const art = size ?? 108;
    return (
      <View className="mb-4 flex-row items-center gap-1">
        <Float amplitude={4} tilt={0} duration={3000}>
          <Image source={POSES[pose]} contentFit="contain" style={{ width: art, height: art }} accessibilityLabel={POSE_LABELS[pose]} />
        </Float>
        <View className="min-w-0 flex-1 gap-1.5">
          {bubble ? (
            <PopIn delay={350} style={{ alignSelf: 'flex-start' }}>
              <Bubble text={bubble} />
            </PopIn>
          ) : null}
          <Text variant="headline-lg-mobile" weight="900" style={{ lineHeight: 32 }} accessibilityRole="header">
            {title}
          </Text>
          {subtitle ? (
            <Text variant="body-md" className="text-on-surface-variant">
              {subtitle}
            </Text>
          ) : null}
          {children}
        </View>
      </View>
    );
  }
  const art = size ?? (pose === 'celebrate' || pose === 'chest' || pose === 'done' || pose === 'offline' ? 170 : 140);
  return (
    <View className="mb-4 items-center">
      <View>
        <Float amplitude={6} tilt={0} duration={3000}>
          <Image source={POSES[pose]} contentFit="contain" style={{ width: art, height: art }} accessibilityLabel={POSE_LABELS[pose]} />
        </Float>
        {bubble ? (
          <PopIn delay={450} style={{ position: 'absolute', left: art * 0.72, top: 6 }}>
            <Bubble text={bubble} />
          </PopIn>
        ) : null}
      </View>
      <Text variant="headline-lg-mobile" weight="900" className="mt-1 text-center" style={pose === 'celebrate' ? { fontSize: 28, lineHeight: 34 } : { lineHeight: 32 }} accessibilityRole="header">
        {title}
      </Text>
      {subtitle ? (
        <Text variant="body-md" className="mt-0.5 text-center text-on-surface-variant">
          {subtitle}
        </Text>
      ) : null}
      {children ? <View className="mt-2 items-center">{children}</View> : null}
    </View>
  );
}

/** Ollie's speech bubble: white, its lower-left corner pointing at him. */
function Bubble({ text }: { text: string }) {
  return (
    <View className="rounded-2xl bg-surface-container-lowest px-3 py-1.5" style={{ borderBottomLeftRadius: 4, boxShadow: `0 3px 0 0 ${colors['surface-container-highest']}` }}>
      <Text variant="label-md" weight="800" numberOfLines={2}>
        {text}
      </Text>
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

/** "OR WITH EMAIL": a thin rule either side of a small capital label. */
export function OrDivider({ label = 'or' }: { label?: string }) {
  return (
    <View className="my-4 flex-row items-center gap-3">
      <View className="h-[1.5px] flex-1 bg-surface-container-highest" />
      <Text variant="label-sm" className="uppercase text-on-surface-variant" style={{ letterSpacing: 1 }}>
        {label}
      </Text>
      <View className="h-[1.5px] flex-1 bg-surface-container-highest" />
    </View>
  );
}

/** A white card with a picture and a short line (the "Why a code?" note, Ollie's tip, the streak waiting…). */
export function InfoCard({ picture, title, body, tone = 'plain' }: { picture: number; title?: string; body: string; tone?: 'plain' | 'soft' | 'gold' | 'flame' }) {
  const bg = tone === 'soft' ? colors['surface-container'] : tone === 'gold' ? 'rgba(255,201,60,0.18)' : tone === 'flame' ? 'rgba(255,143,31,0.12)' : colors['surface-container-lowest'];
  const ink = tone === 'gold' ? colors['on-secondary-container'] : tone === 'flame' ? '#8A4300' : colors['on-surface-variant'];
  return (
    <View className="flex-row items-center gap-3 rounded-2xl px-3.5 py-3" style={{ backgroundColor: bg, boxShadow: tone === 'plain' ? `0 3px 0 0 ${colors['surface-container-highest']}` : undefined }}>
      <Image source={picture} contentFit="contain" style={{ width: 38, height: 38 }} accessible={false} />
      <Text variant="body-sm" className="min-w-0 flex-1" style={{ color: ink, lineHeight: 18 }}>
        {title ? (
          <Text variant="body-sm" weight="900" style={{ color: tone === 'plain' || tone === 'soft' ? colors['on-surface'] : ink }}>
            {`${title} `}
          </Text>
        ) : null}
        {body}
      </Text>
    </View>
  );
}
