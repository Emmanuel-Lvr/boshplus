import { Image } from 'expo-image';
import { useEffect, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';

import { images } from '@/assets';
import { AnimatedOllie } from '@/components/ollie/AnimatedOllie';
import { PeekabooOllie } from '@/components/ollie/PeekabooOllie';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import type { Hero, HeroPose, NextStep } from '@/data/home';
import { useT, type StringKey } from '@/i18n';
import { haptic } from '@/lib/haptics';

import { FillIcon } from './FillIcon';
import { Bob, Confetti, GrowBar, Pop, Shine, Twinkles } from './HomeFx';
import { Fly, useArrived } from './Moments';
import { HOME, hp } from './palette';

/** A win keeps the trophy Ollie; every other mood opens with the same welcome: he peeks in, flies in with his books, then waves. */
const POSE_LABELS: Record<HeroPose, StringKey> = {
  reading: 'hero.pose.reading',
  sleepy: 'hero.pose.sleepy',
  mascot: 'hero.pose.mascot',
  streak: 'hero.pose.streak',
  trophy: 'hero.pose.trophy',
};

const card = () => ({ borderRadius: 22, backgroundColor: hp().hero, boxShadow: `0 4px 0 0 ${hp().heroEdge}`, padding: 18, overflow: 'hidden' as const });

/** The yellow button with the reward in its words, and a shine that sweeps across it now and then. */
function RewardButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPressIn={() => haptic.tap()} onPress={onPress} style={{ marginBottom: 4 }}>
      {({ pressed }) => (
        <View style={{ height: 52, borderRadius: 16, backgroundColor: HOME.yellow, overflow: 'hidden', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, boxShadow: pressed ? 'none' : `0 4px 0 0 ${HOME.yellowEdge}`, transform: [{ translateY: pressed ? 4 : 0 }] }}>
          <Shine />
          <Text variant="label-lg" weight="900" numberOfLines={1} style={{ fontSize: 16, lineHeight: 20, letterSpacing: 0.32, color: HOME.ink }}>
            {label}
          </Text>
          <Icon name="arrow_forward" size={22} color={HOME.ink} />
        </View>
      )}
    </Pressable>
  );
}

export interface UpNextCardProps {
  /** What Ollie says about the student's day, and the pose he takes. */
  hero: Hero;
  step: NextStep;
  onPress: () => void;
}

/**
 * The top of Home: the one next step, as a navy card. The card says what to do and how long it takes, Ollie (on the right)
 * says why in one line, and one yellow button starts it, with the reward in it when pressing it pays a fixed amount.
 */
export function UpNextCard({ hero, step, onPress }: UpNextCardProps) {
  const t = useT();
  const label = step.reward && /^\+\d+ XP$/.test(step.reward) ? `${step.cta} (${step.reward})` : step.cta;
  return (
    <View style={[card(), { gap: 14 }]}>
      <Twinkles />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ minWidth: 0, flex: 1, gap: 6 }}>
          <Text variant="label-sm" weight="800" numberOfLines={2} style={{ fontSize: 11, lineHeight: 14, letterSpacing: 0.88, color: HOME.heroTag, textTransform: 'uppercase' }}>
            {`${t('home.upNext')} · ${step.tag}`}
          </Text>
          <Text variant="headline-md" weight="900" style={{ fontSize: 22, lineHeight: 28, color: '#ffffff' }}>
            {step.title}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 12, rowGap: 2 }}>
            {/* A plan step's progress already says "0 / 15 min today", so its length is not said twice. */}
            {step.minutes !== null && !(step.progressLabel && step.progress !== null && step.progressLabel.includes(`/ ${step.minutes} min`)) ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Icon name="schedule" size={16} color={HOME.heroMeta} />
                <Text variant="label-md" weight="700" style={{ fontSize: 13, lineHeight: 16, color: HOME.heroMeta }}>{`${step.minutes} min`}</Text>
              </View>
            ) : null}
            {step.progressLabel && step.progress !== null ? (
              <Text variant="label-md" weight="700" style={{ fontSize: 13, lineHeight: 16, color: HOME.heroMeta }}>
                {step.progressLabel}
              </Text>
            ) : null}
          </View>
          <Text variant="body-sm" weight="600" style={{ fontSize: 14, lineHeight: 20, color: HOME.heroMeta }}>
            {hero.message}
          </Text>
        </View>
        {/* A fixed width and height, so neither the words nor the card's height move while Ollie's moves change size. */}
        <View style={{ width: 108, height: 118, marginRight: -8, alignItems: 'flex-end', justifyContent: 'flex-end' }}>
          {hero.pose === 'trophy' ? (
            <AnimatedOllie move="trophy" height={118} accessibilityLabel={t(POSE_LABELS[hero.pose])} />
          ) : (
            <PeekabooOllie height={118} accessibilityLabel={t(POSE_LABELS[hero.pose])} tapLabel={t('hero.ollieTap')} />
          )}
        </View>
      </View>

      {step.progress !== null ? (
        <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(step.progress) }}>
          <GrowBar value={step.progress} height={10} track="rgba(255,255,255,0.22)" color={HOME.gold} />
        </View>
      ) : null}

      <RewardButton label={label} onPress={onPress} />
    </View>
  );
}

/** A small pill of what the day added up to, on the navy card. */
function StatPill({ icon, label, filled }: { icon: string; label: string; filled?: boolean }) {
  return (
    <View style={{ height: 32, borderRadius: 999, paddingHorizontal: 10, backgroundColor: 'rgba(255,255,255,0.12)', flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      {filled ? <FillIcon name="bolt" size={16} color={HOME.yellow} /> : <Icon name={icon} size={16} color={HOME.heroTag} />}
      <Text variant="label-md" weight="800" numberOfLines={1} style={{ fontSize: 13, lineHeight: 16, color: '#ffffff' }}>
        {label}
      </Text>
    </View>
  );
}

const CONFETTI = [
  { color: HOME.yellow, w: 8, h: 8, style: { right: 124, top: 20 }, d: 0.3, dd: 0.8 },
  { color: HOME.mint, w: 7, h: 11, style: { right: 18, top: 16 }, d: 0.4, dd: 1.2 },
  { color: HOME.rose, w: 6, h: 10, style: { right: 136, top: 78 }, d: 0.5, dd: 0.4 },
  { color: HOME.heroTag, w: 8, h: 8, round: true, style: { right: 12, top: 96 }, d: 0.6, dd: 1.6 },
  { color: HOME.orange, w: 6, h: 6, round: true, style: { right: 70, top: 10 }, d: 0.7, dd: 2 },
];

/** Confetti that rains down the card once it has turned over: where each piece starts (% across), drifts and spins. */
const RAIN = [
  { x: 8, dx: -10, spin: 300, color: HOME.yellow, w: 8, h: 14, d: 0 },
  { x: 21, dx: 14, spin: -260, color: HOME.mint, w: 7, h: 12, d: 120 },
  { x: 33, dx: -18, spin: 220, color: HOME.rose, w: 8, h: 8, d: 300 },
  { x: 46, dx: 8, spin: 340, color: HOME.heroTag, w: 8, h: 14, d: 50 },
  { x: 58, dx: -12, spin: -300, color: HOME.yellow, w: 7, h: 12, d: 220 },
  { x: 70, dx: 16, spin: 280, color: HOME.mint, w: 8, h: 8, d: 360 },
  { x: 82, dx: -6, spin: -240, color: HOME.rose, w: 8, h: 14, d: 160 },
  { x: 93, dx: 10, spin: 200, color: HOME.yellow, w: 7, h: 12, d: 420 },
];

/** Trophy Ollie springs up from below with a squash when the card has turned over. */
function SpringUp({ at, children }: { at: number | null | undefined; children: ReactNode }) {
  const calm = useReducedMotion();
  const playing = at !== null && at !== undefined && !calm;
  const v = useSharedValue(playing ? 0 : 1);
  useEffect(() => {
    if (!playing) return;
    v.value = 0;
    v.value = withDelay(at, withSequence(withTiming(1.14, { duration: 300, easing: Easing.out(Easing.quad) }), withTiming(0.95, { duration: 140 }), withTiming(1, { duration: 160 })));
  }, [playing, at, v]);
  const anim = useAnimatedStyle(() => ({ opacity: Math.min(1, v.value * 1.5), transform: [{ translateY: 50 * (1 - Math.min(1, v.value)) }, { scaleX: v.value }, { scaleY: 2 - Math.max(1, v.value) }] }));
  return <Animated.View style={anim}>{children}</Animated.View>;
}

/**
 * The same navy card once every quest of the day is done: a win to enjoy, what the day added up to, and a quiet way to keep
 * going (no yellow button: there is nothing the student has to do). `celebrate` (ms from now): the moment the card has
 * turned over, when confetti rains, trophy Ollie springs up and the stats pop in one by one.
 */
export function DayDoneCard({ name, streak, xpToday, minutes, lessons, more, onMore, celebrate }: { name: string; streak: number; xpToday: number; minutes: number; lessons: number; more: string; onMore: () => void; celebrate?: number | null }) {
  const t = useT();
  const calm = useReducedMotion();
  const party = celebrate !== null && celebrate !== undefined && !calm;
  const pill = (i: number, node: ReactNode) => (party ? <Pop delay={celebrate + 300 + i * 120}>{node}</Pop> : node);
  return (
    <View style={[card(), { gap: 12 }]}>
      {CONFETTI.map((c, i) => (
        <Confetti key={i} color={c.color} width={c.w} height={c.h} round={c.round} style={c.style} delay={c.d * 1000} driftDelay={c.dd * 1000} />
      ))}
      {party ? (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}>
          {RAIN.map((c, i) => (
            <View key={i} style={{ position: 'absolute', left: `${c.x}%`, top: 0, width: 0, height: 0 }}>
              <Fly at={celebrate + c.d} dx={c.dx} dy={300} spin={c.spin} duration={1500}>
                <View style={{ width: c.w, height: c.h, borderRadius: c.w === c.h ? 999 : 3, backgroundColor: c.color }} />
              </Fly>
            </View>
          ))}
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ minWidth: 0, flex: 1, gap: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <FillIcon name="check_circle" size={14} color="#6ee7b7" />
            <Text variant="label-sm" weight="800" numberOfLines={1} style={{ fontSize: 11, lineHeight: 14, letterSpacing: 0.88, color: HOME.heroTag, textTransform: 'uppercase' }}>
              {t('hx.done.tag', { n: Math.max(1, streak) })}
            </Text>
          </View>
          <Text variant="headline-md" weight="900" style={{ fontSize: 22, lineHeight: 28, color: '#ffffff' }}>
            {t('hx.done.title', { name })}
          </Text>
          <Text variant="body-sm" weight="600" style={{ fontSize: 14, lineHeight: 20, color: HOME.heroMeta }}>
            {t('hx.done.message')}
          </Text>
        </View>
        <View style={{ width: 104, marginRight: -6, alignItems: 'flex-end', justifyContent: 'flex-end' }}>
          <SpringUp at={party ? celebrate : null}>
            <Bob>
              <Image source={images.trophy} contentFit="contain" style={{ width: 104, height: 104 }} accessibilityLabel={t('hero.pose.trophy')} />
            </Bob>
          </SpringUp>
        </View>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {pill(0, <StatPill icon="bolt" filled label={`+${xpToday} XP`} />)}
        {pill(1, <StatPill icon="schedule" label={`${minutes} min`} />)}
        {pill(2, <StatPill icon="menu_book" label={lessons === 1 ? t('hx.done.lesson') : t('hx.done.lessons', { n: lessons })} />)}
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={more} onPressIn={() => haptic.tap()} onPress={onMore}>
        {({ pressed }) => (
          <View style={{ height: 48, borderRadius: 16, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.38)', backgroundColor: pressed ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.12)', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
            <Text variant="label-lg" weight="900" numberOfLines={1} style={{ fontSize: 16, lineHeight: 20, color: '#ffffff' }}>
              {more}
            </Text>
            <Icon name="arrow_forward" size={22} color="#ffffff" />
          </View>
        )}
      </Pressable>
    </View>
  );
}

/**
 * The moment the day is done: the Up next card (`front`) lifts, turns over like a playing card and lands with a squash,
 * showing the Day done card (`back`) underneath. `at` is when it starts (ms from now). Under Reduce Motion only `back` shows.
 */
export function DayFlip({ at, front, back }: { at: number; front: ReactNode; back: ReactNode }) {
  const calm = useReducedMotion();
  const over = useArrived(at + 1300);
  const r = useSharedValue(0);
  const lift = useSharedValue(0);
  useEffect(() => {
    if (calm) return;
    r.value = 0;
    lift.value = 0;
    r.value = withDelay(at + 220, withSequence(withTiming(196, { duration: 520, easing: Easing.inOut(Easing.cubic) }), withTiming(174, { duration: 140 }), withTiming(180, { duration: 140 })));
    lift.value = withDelay(at, withSequence(withTiming(1, { duration: 220, easing: Easing.out(Easing.quad) }), withTiming(1, { duration: 520 }), withTiming(-0.35, { duration: 140 }), withTiming(0, { duration: 200 })));
  }, [at, calm, r, lift]);
  const wrap = useAnimatedStyle(() => ({ transform: [{ translateY: -14 * Math.max(0, lift.value) }, { scaleX: 1 + 0.03 * lift.value }, { scaleY: 1 + 0.03 * Math.abs(lift.value) * (lift.value < 0 ? -1.3 : 1) }] }));
  const frontFace = useAnimatedStyle(() => ({ transform: [{ perspective: 1100 }, { rotateY: `${r.value}deg` }] }));
  const backFace = useAnimatedStyle(() => ({ transform: [{ perspective: 1100 }, { rotateY: `${r.value + 180}deg` }] }));
  const showFront = !calm && !over;
  return (
    <Animated.View style={showFront ? wrap : null}>
      <Animated.View style={[{ backfaceVisibility: 'hidden' }, showFront ? backFace : null]}>{back}</Animated.View>
      {showFront ? (
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backfaceVisibility: 'hidden', borderRadius: 22, overflow: 'hidden', backgroundColor: hp().hero }, frontFace]}>
          {front}
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}
