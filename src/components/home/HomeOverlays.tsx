import { Image } from 'expo-image';
import { useEffect, useRef } from 'react';
import { StyleSheet, View, type HostInstance } from 'react-native';
import Animated, { Easing, useAnimatedProps, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';

import { Text } from '@/components/ui/Text';
import { levelTitle } from '@/data/home';
import { useT, type StringKey } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { rankArt } from '@/ranks';

import { Pop } from './HomeFx';
import { Fly, Roll, anchorBox, measureView, useMomentTimer, useStage } from './Moments';
import { HOME, hp } from './palette';

/**
 * Home's two full-screen moments (canvas "BoshPlus Home animations", boards C and E). Both float over Home without catching
 * touches and take themselves away when done. Home only shows them when Reduce Motion is off.
 */

/** When, in ms after the level-up moment starts, the badge lands in the Level chip (the chip flips its picture then). */
export const LEVEL_LANDS = 2650;
/** When, in ms after the exam moment starts, the chip on Home rolls down to the new count. */
export const EXAM_ROLLS = 1800;

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** Sun rays: twelve soft gold wedges, turning slowly. */
function Rays({ size }: { size: number }) {
  const c = size / 2;
  const wedges = Array.from({ length: 12 }, (_, i) => {
    const a = (i * 30 * Math.PI) / 180;
    const b = ((i * 30 + 11) * Math.PI) / 180;
    return `M ${c} ${c} L ${c + c * Math.cos(a)} ${c + c * Math.sin(a)} L ${c + c * Math.cos(b)} ${c + c * Math.sin(b)} Z`;
  });
  return (
    <Svg width={size} height={size}>
      {wedges.map((d, i) => (
        <Path key={i} d={d} fill="rgba(255,201,60,0.5)" />
      ))}
    </Svg>
  );
}

/**
 * Level up: a ring round the rank badge fills with XP and bursts, the badge spins two and a half turns and lands on the new
 * rank with sun rays turning behind it, the level rolls on and a ribbon pops; then the whole badge shrinks and flies into the
 * Level chip on Home. `at` is when it starts (ms from now).
 */
export function LevelUpMoment({ at, from, to, onDone }: { at: number; from: number; to: number; onDone: () => void }) {
  const t = useT();
  const p = hp();
  const stage = useStage();
  const group = useRef<HostInstance>(null);
  const newRank = levelTitle(from).title !== levelTitle(to).title;
  const rankName = t(`rank.${levelTitle(to).title}` as StringKey);

  const shown = useSharedValue(0);
  const ring = useSharedValue(0);
  const burst = useSharedValue(0);
  const spin = useSharedValue(0);
  const rays = useSharedValue(0);
  const turn = useSharedValue(0);
  const fly = useSharedValue(0);
  const target = useSharedValue({ dx: 0, dy: -260, scale: 0.3 });

  useEffect(() => {
    shown.value = withDelay(at, withSequence(withTiming(1, { duration: 260, easing: Easing.out(Easing.back(1.6)) }), withTiming(1, { duration: LEVEL_LANDS - 260 }), withTiming(0, { duration: 200 })));
    ring.value = withDelay(at + 300, withTiming(1, { duration: 1000, easing: Easing.inOut(Easing.cubic) }));
    burst.value = withDelay(at + 1300, withTiming(1, { duration: 500, easing: Easing.out(Easing.cubic) }));
    spin.value = withDelay(at + 1300, withTiming(900, { duration: 700, easing: Easing.out(Easing.cubic) }));
    rays.value = withDelay(at + 1350, withSequence(withTiming(1, { duration: 400 }), withTiming(1, { duration: 500 }), withTiming(0, { duration: 400 })));
    turn.value = withDelay(at + 1300, withRepeat(withTiming(360, { duration: 6000, easing: Easing.linear }), -1));
    fly.value = withDelay(at + 2250, withTiming(1, { duration: 400, easing: Easing.inOut(Easing.cubic) }));
  }, [at, shown, ring, burst, spin, rays, turn, fly]);

  // Just before it flies, find the Level chip so the badge lands right on its picture.
  useMomentTimer(at + 2200, async () => {
    const [chip, me] = await Promise.all([anchorBox(stage, 'level-art'), measureView(group.current)]);
    if (chip && me) {
      // The group shrinks about its own middle; the badge sits 75 pt from its top, so allow for that offset shrinking too.
      const scale = chip.w / 108;
      target.value = { dx: chip.x + chip.w / 2 - (me.x + me.w / 2), dy: chip.y + chip.h / 2 - (me.y + me.h / 2) - (75 - me.h / 2) * scale, scale };
    }
  });
  useMomentTimer(at + 1300, () => haptic.success());
  useMomentTimer(at + LEVEL_LANDS + 300, onDone);

  const c = 2 * Math.PI * 69;
  // The backdrop clears while the badge flies; the badge stays solid until it is almost in the chip.
  const scrim = useAnimatedStyle(() => ({ opacity: 0.9 * Math.min(1, shown.value) * (1 - fly.value) }));
  const groupStyle = useAnimatedStyle(() => {
    const f = fly.value;
    const tg = target.value;
    return {
      opacity: Math.min(1, shown.value * 2) * (f > 0.85 ? (1 - f) / 0.15 : 1),
      transform: [{ translateX: tg.dx * f }, { translateY: 30 * (1 - Math.min(1, shown.value)) + tg.dy * f }, { scale: (0.6 + 0.4 * Math.min(1, shown.value)) * (1 - f + f * tg.scale) }],
    };
  });
  const words = useAnimatedStyle(() => ({ opacity: 1 - fly.value * 3 }));
  const arc = useAnimatedProps(() => ({ strokeDashoffset: c * (1 - ring.value) }));
  const ringStyle = useAnimatedStyle(() => ({ opacity: 1 - burst.value, transform: [{ scale: 1 + 0.5 * burst.value }] }));
  const raysStyle = useAnimatedStyle(() => ({ opacity: rays.value, transform: [{ rotate: `${turn.value}deg` }, { scale: 0.5 + 0.5 * rays.value }] }));
  const pop = (v: number) => {
    'worklet';
    return 1 + 0.18 * Math.sin((Math.min(v, 720) / 720) * Math.PI);
  };
  const frontFace = useAnimatedStyle(() => ({ transform: [{ perspective: 500 }, { rotateY: `${spin.value}deg` }, { scale: pop(spin.value) }] }));
  const backFace = useAnimatedStyle(() => ({ transform: [{ perspective: 500 }, { rotateY: `${spin.value + 180}deg` }, { scale: pop(spin.value) }] }));
  const face = { position: 'absolute' as const, left: 0, top: 0, width: 108, height: 108, backfaceVisibility: 'hidden' as const };

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} accessibilityLiveRegion="polite" accessibilityLabel={newRank ? `${t('hx.level', { n: to })}. ${t('hx.moment.newRank', { rank: rankName })}` : `${t('hx.moment.levelUp')} ${t('hx.level', { n: to })}`}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: p.bg }, scrim]} />
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingBottom: 80 }}>
        <Animated.View ref={group} style={[{ width: 280, alignItems: 'center' }, groupStyle]}>
          <View style={{ width: 280, height: 280, alignItems: 'center', justifyContent: 'center', marginVertical: -65 }}>
            <Animated.View style={[{ position: 'absolute' }, raysStyle]}>
              <Rays size={280} />
            </Animated.View>
            <View style={{ position: 'absolute', width: 150, height: 150, borderRadius: 999, backgroundColor: p.card, boxShadow: `0 6px 0 0 ${p.line}` }} />
            <Animated.View style={[{ position: 'absolute', width: 150, height: 150 }, ringStyle]}>
              <Svg width={150} height={150} style={{ transform: [{ rotate: '-90deg' }] }}>
                <Circle cx={75} cy={75} r={69} stroke={p.track} strokeWidth={12} fill="none" />
                <AnimatedCircle cx={75} cy={75} r={69} stroke={HOME.blue} strokeWidth={12} strokeLinecap="round" fill="none" strokeDasharray={`${c} ${c}`} animatedProps={arc} />
              </Svg>
            </Animated.View>
            <View style={{ width: 108, height: 108 }}>
              <Animated.View style={[face, frontFace]}>
                <Image source={rankArt(from)} contentFit="contain" style={{ width: 108, height: 108 }} accessibilityIgnoresInvertColors />
              </Animated.View>
              <Animated.View style={[face, backFace]}>
                <Image source={rankArt(to)} contentFit="contain" style={{ width: 108, height: 108 }} accessibilityIgnoresInvertColors />
              </Animated.View>
            </View>
          </View>
          <Animated.View style={[{ alignItems: 'center', gap: 8, marginTop: 4 }, words]}>
            <Roll
              from={t('hx.level', { n: from })}
              to={t('hx.level', { n: to })}
              at={at + 1750}
              height={34}
              render={(v) => (
                <Text variant="headline-lg" weight="900" style={{ fontSize: 28, lineHeight: 34, color: p.text, textAlign: 'center' }}>
                  {v}
                </Text>
              )}
            />
            <Pop delay={at + 1950}>
              <View style={{ paddingVertical: 6, paddingHorizontal: 14, borderRadius: 999, backgroundColor: p.hero, boxShadow: `0 3px 0 0 ${p.heroEdge}` }}>
                <Text variant="label-md" weight="900" style={{ fontSize: 13, lineHeight: 18, letterSpacing: 0.4, color: '#ffffff', textTransform: 'uppercase' }}>
                  {newRank ? t('hx.moment.newRank', { rank: rankName }) : t('hx.moment.levelUp')}
                </Text>
              </View>
            </Pop>
          </Animated.View>
        </Animated.View>
      </View>
    </View>
  );
}

const CRUMBS = [
  { dx: -70, dy: -30, w: 8, h: 6 },
  { dx: -36, dy: -46, w: 6, h: 6 },
  { dx: 30, dy: -50, w: 7, h: 5 },
  { dx: 72, dy: -26, w: 6, h: 6 },
  { dx: 4, dy: -60, w: 5, h: 5 },
];

/** One page of the tear-off calendar: the big number and what it counts. */
function CalendarPage({ n, short }: { n: number; short: string }) {
  const t = useT();
  const p = hp();
  return (
    <>
      <Text variant="display-hero" weight="900" style={{ fontSize: 96, lineHeight: 104, color: p.primary, letterSpacing: 0 }}>
        {String(n)}
      </Text>
      <Text variant="label-md" weight="800" style={{ fontSize: 12, lineHeight: 16, letterSpacing: 0.8, color: p.sub, textTransform: 'uppercase' }}>
        {n === 1 ? t('hx.moment.dayTo', { short }) : t('hx.moment.daysTo', { short })}
      </Text>
    </>
  );
}

/**
 * The exam countdown, once a day: yesterday's page of a tear-off calendar is tugged twice, tears off along its dotted line and
 * tumbles away, the new number pops and "One day closer" shows; then the chip on Home rolls down to match (at `EXAM_ROLLS`).
 */
export function ExamTearMoment({ at, from, to, short, onDone }: { at: number; from: number; to: number; short: string; onDone: () => void }) {
  const t = useT();
  const p = hp();
  const shown = useSharedValue(0);
  const tug = useSharedValue(0);
  const fall = useSharedValue(0);
  const under = useSharedValue(0.96);

  useEffect(() => {
    shown.value = withDelay(at, withSequence(withTiming(1, { duration: 240, easing: Easing.out(Easing.back(1.4)) }), withTiming(1, { duration: 2060 }), withTiming(0, { duration: 350 })));
    tug.value = withDelay(
      at + 300,
      withSequence(withTiming(0.65, { duration: 180 }), withTiming(0.12, { duration: 160 }), withTiming(1, { duration: 200 }), withTiming(0.88, { duration: 160 })),
    );
    fall.value = withDelay(at + 1000, withTiming(1, { duration: 700, easing: Easing.in(Easing.quad) }));
    under.value = withDelay(at + 1050, withSequence(withTiming(1.05, { duration: 200, easing: Easing.out(Easing.quad) }), withTiming(1, { duration: 160 })));
  }, [at, shown, tug, fall, under]);
  useMomentTimer(at + 1000, () => haptic.tap());
  useMomentTimer(at + 2700, onDone);

  const scrim = useAnimatedStyle(() => ({ opacity: 0.9 * Math.min(1, shown.value) }));
  const cal = useAnimatedStyle(() => ({ opacity: Math.min(1, shown.value * 2), transform: [{ scale: 0.8 + 0.2 * Math.min(1, shown.value) }] }));
  const page = useAnimatedStyle(() => {
    const f = fall.value;
    return {
      opacity: f > 0.85 ? (1 - f) / 0.15 : 1,
      transform: [{ perspective: 700 }, { translateX: 70 * f }, { translateY: 420 * f }, { rotateX: `${-34 * tug.value - 36 * f}deg` }, { rotate: `${-5 * tug.value + 51 * f}deg` }],
    };
  });
  const underStyle = useAnimatedStyle(() => ({ transform: [{ scale: under.value }] }));
  const pageBox = { position: 'absolute' as const, left: 0, right: 0, top: 40, bottom: 0, borderBottomLeftRadius: 22, borderBottomRightRadius: 22, backgroundColor: p.card, boxShadow: `0 6px 0 0 ${p.line}`, alignItems: 'center' as const, justifyContent: 'center' as const, gap: 2 };
  const ringPin = { position: 'absolute' as const, top: -10, width: 14, height: 30, borderRadius: 999, borderWidth: 3, borderColor: p.heroEdge, backgroundColor: p.line };

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} accessibilityLiveRegion="polite" accessibilityLabel={`${t('hx.moment.closer')}. ${to === 1 ? t('hx.examDay') : t('hx.examDays', { n: to })} ${t('hx.examTo', { short })}`}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: p.bg }, scrim]} />
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingBottom: 80, gap: 22 }}>
        <Animated.View style={[{ width: 240, height: 250 }, cal]}>
          <Animated.View style={[pageBox, underStyle]}>
            <CalendarPage n={to} short={short} />
          </Animated.View>
          <Animated.View style={[pageBox, { borderTopWidth: 3, borderStyle: 'dotted', borderColor: p.field, transformOrigin: 'top' }, page]}>
            <CalendarPage n={from} short={short} />
          </Animated.View>
          <View style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 40, borderTopLeftRadius: 22, borderTopRightRadius: 22, backgroundColor: p.hero, boxShadow: `0 4px 0 0 ${p.heroEdge}` }} />
          <View style={[ringPin, { left: 58 }]} />
          <View style={[ringPin, { right: 58 }]} />
          <View style={{ position: 'absolute', left: 120, top: 44, width: 0, height: 0 }}>
            {CRUMBS.map((cr, i) => (
              <Fly key={i} at={at + 1000} dx={cr.dx} dy={cr.dy} spin={160} duration={600}>
                <View style={{ width: cr.w, height: cr.h, borderRadius: 2, backgroundColor: i % 2 ? p.line : p.field }} />
              </Fly>
            ))}
          </View>
        </Animated.View>
        <Pop delay={at + 1500}>
          <View style={{ height: 36, paddingHorizontal: 18, borderRadius: 999, backgroundColor: p.hero, boxShadow: `0 3px 0 0 ${p.heroEdge}`, alignItems: 'center', justifyContent: 'center' }}>
            <Text variant="label-lg" weight="900" style={{ fontSize: 14, lineHeight: 18, color: '#ffffff' }}>
              {t('hx.moment.closer')}
            </Text>
          </View>
        </Pop>
      </View>
    </View>
  );
}
