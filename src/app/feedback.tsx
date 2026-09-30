import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Polygon, Rect } from 'react-native-svg';
import { useEffect } from 'react';

import { images } from '@/assets';
import { Screen } from '@/components/layout/Screen';
import { Icon } from '@/components/ui/Icon';
import { Glow, Pulse } from '@/components/ui/motion';
import { Surface } from '@/components/ui/Surface';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { levelUp, offline, streakCelebration } from '@/data/feedback';
import { colors, shadowMd, shadowSm } from '@/theme';

const SHADOW_XL = '0 20px 25px -5px rgba(0,0,0,0.1), 0 8px 10px -6px rgba(0,0,0,0.1)';

function Confetti() {
  return (
    <Svg pointerEvents="none" width="100%" height={144} viewBox="0 0 360 140" style={{ position: 'absolute', top: 8, left: 0, right: 0, opacity: 0.85 }}>
      <Circle cx={45} cy={30} r={4} fill="#FFC93C" />
      <Rect x={78} y={22} width={6} height={6} rx={2} fill="#3D5AFE" transform="rotate(25 78 22)" />
      <Circle cx={115} cy={52} r={3.5} fill="#7C4DFF" />
      <Rect x={290} y={28} width={7} height={7} rx={2} fill="#FF4D6D" transform="rotate(40 290 28)" />
      <Circle cx={320} cy={58} r={4} fill="#FFC93C" />
      <Circle cx={270} cy={80} r={3} fill="#22C55E" />
      <Polygon points="50,75 54,83 62,84 56,90 58,98 50,93 42,98 44,90 38,84 46,83" fill="#FFC93C" opacity={0.8} />
      <Polygon points="310,95 313,101 319,102 314,106 316,112 310,109 304,112 306,106 301,102 307,101" fill="#7C4DFF" opacity={0.8} />
    </Svg>
  );
}

function Spin({ children, seconds }: { children: React.ReactNode; seconds: number }) {
  const r = useSharedValue(0);
  useEffect(() => {
    r.value = withRepeat(withTiming(360, { duration: seconds * 1000, easing: Easing.linear }), -1);
  }, [r, seconds]);
  const anim = useAnimatedStyle(() => ({ transform: [{ rotate: `${r.value}deg` }] }));
  return <Animated.View style={anim}>{children}</Animated.View>;
}

function LevelUpCard({ onContinue }: { onContinue: () => void }) {
  return (
    <View className="items-center overflow-hidden rounded-xl bg-surface-container-lowest p-space-md" style={{ boxShadow: SHADOW_XL }}>
      <LinearGradient
        colors={['rgba(187,195,255,0.4)', 'rgba(239,236,255,0.2)', 'transparent']}
        pointerEvents="none"
        style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 140 }}
      />
      <Confetti />

      <View className="mb-3 rounded-full bg-primary px-3 py-1" style={{ boxShadow: shadowSm }}>
        <Text variant="label-sm" className="uppercase tracking-wider text-on-primary">
          {levelUp.tag}
        </Text>
      </View>

      <View className="my-1 h-28 w-28 items-center justify-center">
        <Pulse style={{ position: 'absolute' }}>
          <Glow color="rgba(255,223,154,0.6)" size={96} />
        </Pulse>
        <View className="h-24 w-24 items-center justify-center rounded-full bg-surface-container p-2" style={{ boxShadow: shadowMd }}>
          <Image source={images.feedbackBadge} contentFit="contain" style={{ width: '100%', height: '100%' }} />
        </View>
        <View className="absolute -top-1 right-2 h-7 w-7 items-center justify-center rounded-full bg-secondary-container" style={{ boxShadow: shadowMd }}>
          <Icon name="military_tech" size={16} color={colors['on-secondary-container']} />
        </View>
      </View>

      <View className="mb-4 mt-2 items-center">
        <Text variant="headline-lg-mobile" className="text-center">
          {levelUp.title}
        </Text>
        <Text variant="body-md" className="mt-1 max-w-xs text-center text-on-surface-variant">
          {levelUp.before}
          <Text variant="body-md" weight="700" className="text-primary">
            {levelUp.xp}
          </Text>
          {levelUp.after}
        </Text>
      </View>

      <View className="mb-space-md w-full gap-2 rounded-xl bg-surface-container-low p-space-sm" style={{ boxShadow: shadowSm }}>
        <Text variant="label-sm" weight="800" className="uppercase tracking-wider text-outline">
          Spoils of Victory
        </Text>
        <View className="flex-row items-center gap-space-sm rounded-lg bg-surface-container-lowest p-2" style={{ boxShadow: shadowSm }}>
          <View className="h-9 w-9 items-center justify-center rounded-lg bg-primary-fixed">
            <Icon name="menu_book" size={20} color={colors.primary} />
          </View>
          <View className="min-w-0 flex-1">
            <Text variant="label-md" numberOfLines={1}>
              {levelUp.reward.title}
            </Text>
            <Text variant="body-sm" numberOfLines={1} className="text-on-surface-variant">
              {levelUp.reward.subtitle}
            </Text>
          </View>
          <Icon name="verified" size={20} color={colors.tertiary} />
        </View>
        <View className="flex-row items-center justify-between rounded-lg bg-surface-container-lowest p-2" style={{ boxShadow: shadowSm }}>
          <View className="flex-row items-center gap-2">
            <View className="h-9 w-9 items-center justify-center rounded-lg bg-secondary-fixed">
              <Icon name="diamond" size={20} color={colors.secondary} />
            </View>
            <Text variant="label-md">+50 Bonus Quest Gems</Text>
          </View>
          <View className="rounded-full bg-secondary-container px-2 py-0.5">
            <Text variant="label-sm" weight="900" className="text-on-secondary-container">
              +50
            </Text>
          </View>
        </View>
      </View>

      <View className="w-full gap-space-sm">
        <TactileButton label="Claim Rewards & Continue (+50 XP)" tone="tertiary" radius={12} labelWeight="700" trailingIcon="arrow_forward" onPress={onContinue} />
        <TactileButton
          label="Share with Class & Study Group"
          tone="soft"
          size="md"
          height={44}
          edgeSize={3}
          edgeColor={colors['surface-dim']}
          leadingIcon="share"
          labelWeight="700"
        />
      </View>
    </View>
  );
}

function StreakCard() {
  return (
    <View className="overflow-hidden rounded-xl p-space-md" style={{ boxShadow: shadowMd }}>
      <LinearGradient
        colors={[colors['surface-container-lowest'], colors['surface-container-low']]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
      />
      <Glow color="rgba(255,223,154,0.4)" size={96} style={{ position: 'absolute', top: -24, right: -24 }} />

      <View className="mb-3 flex-row items-center justify-between">
        <View className="flex-row items-center gap-2">
          <View className="h-10 w-10 items-center justify-center rounded-xl bg-secondary-container" style={{ boxShadow: shadowSm }}>
            <Icon name="local_fire_department" size={24} color={colors['on-secondary-container']} />
          </View>
          <View>
            <Text variant="headline-sm">{streakCelebration.title}</Text>
            <Text variant="label-sm" weight="800" className="uppercase text-secondary">
              {streakCelebration.subtitle}
            </Text>
          </View>
        </View>
        <View className="flex-row items-center gap-1 rounded-full bg-secondary-fixed px-2.5 py-1">
          <Text variant="stats-counter" className="text-on-secondary-fixed">
            14
          </Text>
          <Icon name="whatshot" size={16} color={colors['on-secondary-fixed']} />
        </View>
      </View>

      <View className="mb-3 gap-2 rounded-lg bg-surface-container-lowest p-3" style={{ boxShadow: shadowSm }}>
        <View className="flex-row items-start gap-3">
          <View className="h-12 w-12 items-center justify-center rounded-full bg-surface-container-high">
            <Image source={images.mascot} contentFit="contain" style={{ width: 40, height: 40 }} />
          </View>
          <View className="min-w-0 flex-1">
            <Text variant="body-md">
              You are in the{' '}
              <Text variant="body-md" weight="700" className="text-secondary">
                top 5%
              </Text>{' '}
              of most consistent students in Cameroon this week!
            </Text>
            <Text variant="body-sm" className="mt-0.5 text-on-surface-variant">
              {streakCelebration.detail}
            </Text>
          </View>
        </View>
        <View className="mt-1 gap-1.5">
          <View className="flex-row items-center justify-between">
            <Text variant="label-sm" className="text-outline">
              Milestone 7d
            </Text>
            <Text variant="label-sm" weight="700" className="text-secondary">
              14 Days (Achieved)
            </Text>
            <Text variant="label-sm" className="text-outline">
              Next: 21d
            </Text>
          </View>
          <View className="h-3 overflow-hidden rounded-full bg-surface-container-high p-0.5">
            <View className="h-full w-full rounded-full bg-secondary-fixed-dim" />
          </View>
        </View>
      </View>

      <View className="mb-space-md flex-row items-center justify-between rounded-lg bg-surface-container p-2.5" style={{ boxShadow: shadowSm }}>
        <View className="flex-row items-center gap-2">
          <Icon name="shield" size={20} color={colors.primary} />
          <Text variant="label-md">Streak Shield Active</Text>
        </View>
        <View className="rounded-full bg-primary-fixed px-2 py-0.5">
          <Text variant="label-sm" weight="700" className="text-on-primary-fixed">
            1 Shield Banked 🛡️
          </Text>
        </View>
      </View>

      <TactileButton
        label="Keep Fire Burning"
        size="md"
        radius={12}
        bgColor={colors['secondary-fixed-dim']}
        fgColor={colors['on-secondary-fixed']}
        edgeColor={colors['on-secondary-container']}
        trailingIcon="local_fire_department"
      />
    </View>
  );
}

function OfflineCard() {
  return (
    <Surface className="gap-3 overflow-hidden rounded-xl bg-surface-container-lowest p-space-md">
      <View className="flex-row items-start justify-between">
        <View className="flex-row items-center gap-space-sm">
          <View className="h-10 w-10 items-center justify-center rounded-xl bg-surface-container-high" style={{ boxShadow: shadowSm }}>
            <Icon name="cloud_sync" size={22} color={colors.primary} />
          </View>
          <View>
            <View className="flex-row items-center gap-1.5">
              <View className="h-2.5 w-2.5 rounded-full bg-secondary-fixed-dim" />
              <Text variant="headline-sm">{offline.title}</Text>
            </View>
            <Text variant="body-sm" className="text-on-surface-variant">
              {offline.subtitle}
            </Text>
          </View>
        </View>
        <View className="h-8 w-8 items-center justify-center rounded-full bg-surface-container">
          <Icon name="wifi_off" size={18} color={colors.primary} />
        </View>
      </View>

      <View className="flex-row gap-space-sm">
        {offline.stats.map((s) => (
          <View key={s.label} className="flex-1 rounded-lg bg-surface-container-low p-2.5">
            <Text variant="label-sm" weight="800" className="uppercase text-outline">
              {s.label}
            </Text>
            <Text variant="headline-sm" className="mt-0.5">
              {s.value}
            </Text>
            <Text variant="body-sm" className="text-on-surface-variant">
              {s.note}
            </Text>
          </View>
        ))}
      </View>

      <View className="flex-row items-center gap-2.5 rounded-lg bg-surface-container p-3" style={{ boxShadow: shadowSm }}>
        <Spin seconds={4}>
          <Icon name="sync" size={20} color={colors.primary} />
        </Spin>
        <Text variant="body-sm" className="flex-1 text-on-surface-variant">
          {offline.syncNote}
        </Text>
      </View>

      <View className="flex-row items-center gap-space-sm pt-1">
        <TactileButton label="Manage Offline Vault" tone="pill" size="md" height={44} edgeSize={3} edgeColor={colors['on-primary-fixed-variant']} leadingIcon="download_done" labelWeight="700" flex />
        <TactileButton label="Test Ping" tone="soft" size="md" height={44} edgeSize={3} edgeColor={colors['surface-dim']} fgColor={colors['on-surface-variant']} labelWeight="700" fullWidth={false} />
      </View>
    </Surface>
  );
}

export default function FeedbackScreen() {
  const router = useRouter();

  return (
    <Screen
      tabBar={false}
      headerPadding={16}
      bottomPad={24}
      header={
        <>
          <View className="flex-row items-center gap-space-sm">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close"
              onPress={() => router.replace('/(tabs)')}
              className="h-11 w-11 items-center justify-center rounded-full"
            >
              <Icon name="close" size={24} color={colors['on-surface-variant']} />
            </Pressable>
            <Image source={images.mascot} contentFit="contain" style={{ height: 32, width: 32 }} />
            <Text variant="headline-sm" className="ml-space-xs tracking-tight">
              BoshPlus
            </Text>
          </View>
          <View className="h-8 w-8 items-center justify-center rounded-full bg-primary">
            <Icon name="person" size={18} color={colors['on-primary']} />
          </View>
        </>
      }
    >
      <View className="mt-2 gap-space-lg px-margin pt-4">
        <LevelUpCard onContinue={() => router.replace('/(tabs)')} />
        <StreakCard />
        <OfflineCard />
      </View>
    </Screen>
  );
}
