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
import { useInvite } from '@/invite/store';
import { useUserStore } from '@/store/user';

import { FillIcon } from './FillIcon';
import { CoinFlip, Fly, RingBurst, Roll, useAnchor, useArrived, useBump, useMomentTimer } from './Moments';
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

/** How long the spark takes to fly from the quests to the streak flame. */
export const SPARK_MS = 700;

const EMBERS = [
  { dx: -14, dy: -58, size: 7, color: HOME.orange },
  { dx: 10, dy: -52, size: 5, color: HOME.yellow },
  { dx: -4, dy: -64, size: 6, color: HOME.rose },
  { dx: 18, dy: -46, size: 4, color: HOME.orange },
];

/** "Safe for today": slides out under the streak chip when today becomes safe, stays a moment, then goes. */
function SafeTag({ at }: { at: number }) {
  const t = useT();
  const p = hp();
  const v = useSharedValue(0);
  useEffect(() => {
    v.value = 0;
    v.value = withSequence(withTiming(0, { duration: at }), withTiming(1.06, { duration: 220, easing: Easing.out(Easing.quad) }), withTiming(1, { duration: 120 }), withTiming(1, { duration: 2200 }), withTiming(0, { duration: 260 }));
  }, [at, v]);
  const anim = useAnimatedStyle(() => ({ opacity: Math.min(1, v.value), transform: [{ translateY: -10 * (1 - Math.min(1, v.value)) }, { scale: 0.9 + 0.1 * v.value }] }));
  return (
    <Animated.View pointerEvents="none" accessibilityLiveRegion="polite" style={[{ position: 'absolute', top: 50, right: 0, height: 30, paddingLeft: 6, paddingRight: 12, borderRadius: 999, backgroundColor: p.hero, boxShadow: `0 3px 0 0 ${p.heroEdge}`, flexDirection: 'row', alignItems: 'center', gap: 6 }, anim]}>
      <FillIcon name="local_fire_department" size={18} color={HOME.orange} />
      <Text variant="label-md" weight="900" numberOfLines={1} style={{ fontSize: 13, lineHeight: 16, color: '#ffffff' }}>
        {t('hx.moment.safe')}
      </Text>
    </Animated.View>
  );
}

/**
 * Home's own top row: the student's picture, the greeting and their name, the streak, and the bell. With `ignite` (ms from
 * now) the streak chip waits unlit for the spark to land, then catches fire: the chip squashes, the flame pops alight with a
 * ring and embers, the number ticks on and "Safe for today" slides out.
 */
export function HomeHeader({ name, streak, safeToday, ignite }: { name: string; streak: number; safeToday: boolean; ignite?: number | null }) {
  const router = useRouter();
  const t = useT();
  const p = hp();
  const calm = useReducedMotion();
  const avatar = useUserStore((s) => s.avatar);
  // Five friends invited in one month.
  const gold = useInvite((s) => !!s.state?.gold);
  const unread = useUnreadCount();
  const flameAnchor = useAnchor('streak-flame');
  const impact = ignite === null || ignite === undefined ? null : ignite + SPARK_MS;
  const playing = impact !== null && !calm;
  const arrived = useArrived(impact);
  const lit = safeToday && arrived;
  const chipBump = useBump(impact, 1.16);
  const flamePop = useBump(impact, 1.45);
  useMomentTimer(impact, () => haptic.success());
  const chip: ViewStyle = lit
    ? { backgroundColor: p.flameBg, borderColor: p.flameLine, boxShadow: `0 3px 0 0 ${p.flameLine}` }
    : { backgroundColor: p.card, borderColor: p.line, boxShadow: `0 3px 0 0 ${p.line}` };
  return (
    <View style={{ height: 52, flexDirection: 'row', alignItems: 'center', gap: 10, zIndex: 5 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={t('hx.profile')} onPress={() => router.navigate('/(tabs)/profile')} hitSlop={4}>
        <View style={{ width: 44, height: 44, borderRadius: 999, borderWidth: gold ? 3 : 2, borderColor: gold ? '#FFC93C' : HOME.blue, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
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
      <View style={{ position: 'relative' }}>
        {playing ? <RingBurst at={impact} size={70} color={HOME.orange} /> : null}
        <Animated.View style={chipBump}>
          <Tactile
            lip={3}
            label={safeToday ? t('hx.streakSafe', { n: streak }) : t('hx.streak', { n: streak })}
            onPress={() => router.push('/study-time' as never)}
            style={[{ height: 44, paddingLeft: 10, paddingRight: 14, borderRadius: 999, borderWidth: 1.5, flexDirection: 'row', alignItems: 'center', gap: 4 }, chip]}
          >
            <View ref={flameAnchor}>
              <Animated.View style={flamePop}>
                <WigglingFlame lit={lit} />
              </Animated.View>
            </View>
            <Roll
              from={String(Math.max(0, streak - 1))}
              to={String(streak)}
              at={playing ? impact + 80 : null}
              height={22}
              render={(v) => (
                <Text variant="label-lg" weight="900" style={{ fontSize: 17, lineHeight: 22, color: p.text }}>
                  {v}
                </Text>
              )}
            />
          </Tactile>
        </Animated.View>
        {playing ? (
          <View pointerEvents="none" style={{ position: 'absolute', left: 22, top: 18, width: 0, height: 0 }}>
            {EMBERS.map((e, i) => (
              <Fly key={i} at={impact + 80 + i * 70} dx={e.dx} dy={e.dy} duration={700}>
                <View style={{ width: e.size, height: e.size, borderRadius: 999, backgroundColor: e.color }} />
              </Fly>
            ))}
          </View>
        ) : null}
        {playing ? <SafeTag at={impact + 300} /> : null}
      </View>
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

/**
 * The level (with what is left to the next one) and, with an exam date, the days to the exam. `levelMoment`: the level-up
 * badge lands here at `at` ms, so the rank picture flips over and the level rolls on. `examMoment`: the day count rolls down
 * at `at` ms, once the calendar page has torn off.
 */
export function LevelExamChips({
  level,
  xp,
  xpForNextLevel,
  examDays,
  examShort,
  levelMoment,
  examMoment,
}: {
  level: number;
  xp: number;
  xpForNextLevel: number;
  examDays: number | null;
  examShort: string;
  levelMoment?: { at: number; from: number } | null;
  examMoment?: { at: number; from: number } | null;
}) {
  const router = useRouter();
  const t = useT();
  const p = hp();
  const artAnchor = useAnchor('level-art');
  const levelBump = useBump(levelMoment?.at, 1.1);
  const examBump = useBump(examMoment?.at, 1.08);
  const examArtBump = useBump(examMoment?.at, 1.22);
  const daysLabel = (n: number) => (n === 1 ? t('hx.examDay') : t('hx.examDays', { n }));
  const left = Math.max(0, xpForNextLevel - xp);
  const pct = xpForNextLevel > 0 ? Math.round((xp / xpForNextLevel) * 100) : 0;
  const card: ViewStyle = { height: 52, borderRadius: 16, backgroundColor: p.card, borderWidth: 1.5, borderColor: p.line, boxShadow: `0 3px 0 0 ${p.line}`, flexDirection: 'row', alignItems: 'center', gap: 8 };
  return (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Animated.View style={levelBump}>
        <Tactile lip={3} label={t('hx.levelA11y', { n: level, xp: left, next: level + 1 })} onPress={() => router.navigate('/(tabs)/profile')} style={[card, { paddingLeft: 8, paddingRight: 12 }]}>
          <View ref={artAnchor}>
            <CoinFlip
              size={36}
              at={levelMoment?.at}
              front={<Image source={rankArt(levelMoment?.from ?? level)} contentFit="contain" style={{ width: 36, height: 36 }} accessibilityIgnoresInvertColors />}
              back={<Image source={rankArt(level)} contentFit="contain" style={{ width: 36, height: 36 }} accessibilityIgnoresInvertColors />}
            />
          </View>
          <View style={{ minWidth: 0, flex: 1, gap: 5 }}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 6 }}>
              <Roll
                from={t('hx.level', { n: levelMoment?.from ?? level })}
                to={t('hx.level', { n: level })}
                at={levelMoment?.at}
                height={18}
                render={(v) => (
                  <Text variant="label-lg" weight="900" numberOfLines={1} style={{ fontSize: 14, lineHeight: 18, color: p.text }}>
                    {v}
                  </Text>
                )}
              />
              <Text variant="label-sm" weight="800" numberOfLines={1} className="shrink" style={{ fontSize: 11, lineHeight: 14, color: p.sub, textTransform: 'none', letterSpacing: 0 }}>
                {t('hx.xpToGo', { n: left })}
              </Text>
            </View>
            <ProgressBar value={pct} height={6} trackColor={p.blueTint} color={HOME.blue} gradient={[HOME.blue, '#5c53fe', HOME.purple]} />
          </View>
        </Tactile>
        </Animated.View>
      </View>
      {examDays !== null ? (
        <Animated.View style={examBump}>
        <Tactile lip={3} label={t('hx.examA11y', { n: examDays, short: examShort })} onPress={() => router.push('/study-plan' as never)} style={[card, { paddingLeft: 10, paddingRight: 12 }]}>
          <Animated.View style={examArtBump}>
            <ArtIcon name="exam-countdown" size={52} style={{ marginVertical: -8, marginLeft: -6 }} />
          </Animated.View>
          <View>
            <Roll
              from={daysLabel(examMoment?.from ?? examDays)}
              to={daysLabel(examDays)}
              at={examMoment?.at}
              height={18}
              render={(v) => (
                <Text variant="label-lg" weight="900" style={{ fontSize: 14, lineHeight: 18, color: p.text }}>
                  {v}
                </Text>
              )}
            />
            <Text variant="label-sm" weight="800" style={{ fontSize: 11, lineHeight: 14, letterSpacing: 0.44, color: p.sub, textTransform: 'uppercase' }}>
              {t('hx.examTo', { short: examShort })}
            </Text>
          </View>
        </Tactile>
        </Animated.View>
      ) : null}
    </View>
  );
}
