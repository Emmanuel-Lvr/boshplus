import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useEffect, type ReactNode } from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';

import { StudentAvatar } from '@/components/profile/StudentAvatar';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { Icon } from '@/components/ui/Icon';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Text } from '@/components/ui/Text';
import { useT, type StringKey } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { useUnreadCount } from '@/notifications/unread';
import { rankArt } from '@/ranks';
import { useUserStore } from '@/store/user';

import { FillIcon } from './FillIcon';
import { HOME, hp } from './palette';

/** "Good morning," / "Good afternoon," / "Good evening," by the phone's clock. */
export function greetingKey(now = new Date()): StringKey {
  const h = now.getHours();
  return h < 12 ? 'hx.greet.morning' : h < 17 ? 'hx.greet.afternoon' : 'hx.greet.evening';
}

/** A press that sinks by its lip, like the design's tactile chips. */
function Tactile({ children, lip, style, onPress, label, hint }: { children: ReactNode; lip: number; style: StyleProp<ViewStyle>; onPress: () => void; label: string; hint?: string }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityHint={hint} onPressIn={() => haptic.tap()} onPress={onPress} hitSlop={4}>
      {({ pressed }) => <View style={[style, pressed ? { transform: [{ translateY: lip }], boxShadow: 'none' } : null]}>{children}</View>}
    </Pressable>
  );
}

/** The flame in the streak chip, wiggling now and then. */
function WigglingFlame({ lit }: { lit: boolean }) {
  const calm = useReducedMotion();
  const r = useSharedValue(0);
  useEffect(() => {
    if (calm) return;
    r.value = withRepeat(withSequence(withTiming(-8, { duration: 160, easing: Easing.inOut(Easing.quad) }), withTiming(8, { duration: 220 }), withTiming(0, { duration: 160 }), withTiming(0, { duration: 2400 })), -1);
  }, [calm, r]);
  const anim = useAnimatedStyle(() => ({ transform: [{ rotate: `${r.value}deg` }] }));
  return <Animated.View style={anim}>{lit ? <FillIcon name="local_fire_department" size={24} color={HOME.orange} /> : <Icon name="local_fire_department" size={24} color={HOME.orange} />}</Animated.View>;
}

/** Home's own top row: the student's picture, the greeting and their name, the streak, and the bell. */
export function HomeHeader({ name, streak, safeToday }: { name: string; streak: number; safeToday: boolean }) {
  const router = useRouter();
  const t = useT();
  const p = hp();
  const avatar = useUserStore((s) => s.avatar);
  const unread = useUnreadCount();
  const chip: ViewStyle = safeToday
    ? { backgroundColor: p.flameBg, borderColor: p.flameLine, boxShadow: `0 3px 0 0 ${p.flameLine}` }
    : { backgroundColor: p.card, borderColor: p.line, boxShadow: `0 3px 0 0 ${p.line}` };
  return (
    <View style={{ height: 52, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={t('hx.profile')} onPress={() => router.navigate('/(tabs)/profile')} hitSlop={4}>
        <View style={{ width: 44, height: 44, borderRadius: 999, borderWidth: 2, borderColor: HOME.blue, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
          <StudentAvatar id={avatar} size={40} />
        </View>
      </Pressable>
      <View style={{ minWidth: 0, flex: 1 }}>
        <Text variant="label-md" weight="700" numberOfLines={1} style={{ fontSize: 13, lineHeight: 16, color: p.sub }}>
          {t(greetingKey())}
        </Text>
        <Text variant="headline-md" weight="900" numberOfLines={1} accessibilityRole="header" style={{ fontSize: 22, lineHeight: 28, color: p.text }}>
          {name}
        </Text>
      </View>
      <Tactile
        lip={3}
        label={safeToday ? t('hx.streakSafe', { n: streak }) : t('hx.streak', { n: streak })}
        onPress={() => router.push('/study-time' as never)}
        style={[{ height: 44, paddingLeft: 10, paddingRight: 14, borderRadius: 999, borderWidth: 1.5, flexDirection: 'row', alignItems: 'center', gap: 4 }, chip]}
      >
        <WigglingFlame lit={safeToday} />
        <Text variant="label-lg" weight="900" style={{ fontSize: 17, lineHeight: 22, color: p.text }}>
          {String(streak)}
        </Text>
      </Tactile>
      <Tactile
        lip={3}
        label={unread > 0 ? t('notifications.bellUnread', { n: unread }) : t('notifications.bell')}
        onPress={() => router.push('/notifications')}
        style={{ width: 44, height: 44, borderRadius: 999, borderWidth: 1.5, borderColor: p.line, backgroundColor: p.card, boxShadow: `0 3px 0 0 ${p.line}`, alignItems: 'center', justifyContent: 'center' }}
      >
        <Icon name="notifications" size={22} color={p.text} />
        {unread > 0 ? (
          <View pointerEvents="none" style={{ position: 'absolute', top: -3, right: -3, minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: 999, backgroundColor: HOME.badge, borderWidth: 2, borderColor: p.bg, alignItems: 'center', justifyContent: 'center' }}>
            <Text variant="label-sm" weight="900" style={{ fontSize: 10, lineHeight: 12, color: '#ffffff', letterSpacing: 0 }}>
              {unread > 99 ? '99+' : String(unread)}
            </Text>
          </View>
        ) : null}
      </Tactile>
    </View>
  );
}

/** The level (with what is left to the next one) and, with an exam date, the days to the exam. */
export function LevelExamChips({ level, xp, xpForNextLevel, examDays, examShort }: { level: number; xp: number; xpForNextLevel: number; examDays: number | null; examShort: string }) {
  const router = useRouter();
  const t = useT();
  const p = hp();
  const left = Math.max(0, xpForNextLevel - xp);
  const pct = xpForNextLevel > 0 ? Math.round((xp / xpForNextLevel) * 100) : 0;
  const card: ViewStyle = { height: 52, borderRadius: 16, backgroundColor: p.card, borderWidth: 1.5, borderColor: p.line, boxShadow: `0 3px 0 0 ${p.line}`, flexDirection: 'row', alignItems: 'center', gap: 8 };
  return (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Tactile lip={3} label={t('hx.levelA11y', { n: level, xp: left, next: level + 1 })} onPress={() => router.navigate('/(tabs)/profile')} style={[card, { paddingLeft: 8, paddingRight: 12 }]}>
          <Image source={rankArt(level)} contentFit="contain" style={{ width: 36, height: 36 }} accessibilityIgnoresInvertColors />
          <View style={{ minWidth: 0, flex: 1, gap: 5 }}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 6 }}>
              <Text variant="label-lg" weight="900" numberOfLines={1} style={{ fontSize: 14, lineHeight: 18, color: p.text }}>
                {t('hx.level', { n: level })}
              </Text>
              <Text variant="label-sm" weight="800" numberOfLines={1} className="shrink" style={{ fontSize: 11, lineHeight: 14, color: p.sub, textTransform: 'none', letterSpacing: 0 }}>
                {t('hx.xpToGo', { n: left })}
              </Text>
            </View>
            <ProgressBar value={pct} height={6} trackColor={p.blueTint} color={HOME.blue} gradient={[HOME.blue, '#5c53fe', HOME.purple]} />
          </View>
        </Tactile>
      </View>
      {examDays !== null ? (
        <Tactile lip={3} label={t('hx.examA11y', { n: examDays, short: examShort })} onPress={() => router.push('/study-plan' as never)} style={[card, { paddingLeft: 10, paddingRight: 12 }]}>
          <ArtIcon name="exam-countdown" size={52} style={{ marginVertical: -8, marginLeft: -6 }} />
          <View>
            <Text variant="label-lg" weight="900" style={{ fontSize: 14, lineHeight: 18, color: p.text }}>
              {examDays === 1 ? t('hx.examDay') : t('hx.examDays', { n: examDays })}
            </Text>
            <Text variant="label-sm" weight="800" style={{ fontSize: 11, lineHeight: 14, letterSpacing: 0.44, color: p.sub, textTransform: 'uppercase' }}>
              {t('hx.examTo', { short: examShort })}
            </Text>
          </View>
        </Tactile>
      ) : null}
    </View>
  );
}
