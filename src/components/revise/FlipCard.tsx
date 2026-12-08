import { Image } from 'expo-image';
import { useEffect, useState, type ReactNode } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { Easing, Keyframe, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { images } from '@/assets';
import { K, KPill, T, kp } from '@/components/kit';
import { GameIcon } from '@/components/ui/GameIcon';
import type { Grade } from '@/srs/schedule';

/**
 * The revision card as a real card on a deck (canvas "Flashcards redesign"):
 * - it deals in off the deck and floats gently while it is read;
 * - it turns over in 3D to show its answer, after a small shake on a wrong pick;
 * - its edge glows green after a right answer;
 * - the grade sends it flying its own way: Easy up, Good right, Hard left, Again back down into the deck;
 * - once turned over it can also be swiped to grade it the same way (the grade buttons stay).
 *
 * With Reduce Motion on, the card simply appears, cross-fades to its back and fades out. Shared values are set through
 * `setValue`, so the React Compiler does not treat them as props being changed.
 */

function setValue<T>(shared: { value: T }, next: T) {
  'worklet';
  shared.value = next;
}

/** How far a swipe has to go (or how fast) to count as a grade. */
const SWIPE_DISTANCE = 110;
const SWIPE_SPEED = 900;

/** A grade a swipe can give, and how its stamp looks while the card is dragged that way. */
export interface SwipeStamp {
  label: string;
  art: number;
  color: string;
}

/** Where each grade sends the card, and how it lands there. */
const LEAVE: Record<Grade, { x: number; y: number; r: number; s: number }> = {
  again: { x: 0, y: 150, r: 0, s: 0.82 },
  hard: { x: -480, y: 60, r: -20, s: 1 },
  good: { x: 480, y: 60, r: 20, s: 1 },
  easy: { x: 0, y: -800, r: -8, s: 0.92 },
};

/** How long the card takes to fly off (the screen waits this long before the next card). */
export const LEAVE_MS = 480;

/** How long the card takes to turn over. The reward (confetti, +XP, Ollie) waits until it has landed. */
const FLIP_MS = 620;
const AFTER_FLIP = FLIP_MS + 60;

const MIN_HEIGHT = 380;

/** The card rising off the deck with a tilt and settling with a little overshoot. Undefined where Keyframe is missing (tests). */
const DEAL =
  typeof Keyframe === 'function'
    ? new Keyframe({
        0: { opacity: 0, transform: [{ translateX: 40 }, { translateY: 90 }, { rotate: '7deg' }, { scale: 0.9 }] },
        100: { opacity: 1, transform: [{ translateX: 0 }, { translateY: 0 }, { rotate: '0deg' }, { scale: 1 }], easing: Easing.out(Easing.back(1.4)) },
      }).duration(620)
    : undefined;

export function FlipCard({
  front,
  back,
  flipped,
  calm,
  shake,
  glow,
  leaving,
  behind,
  overlay,
  swipe,
  accessibilityLabel,
}: {
  front: ReactNode;
  back: ReactNode;
  /** Showing the back. */
  flipped: boolean;
  /** Reduce Motion is on. */
  calm: boolean;
  /** A wrong pick: the card shakes once. */
  shake: boolean;
  /** A right answer: the edge glows green. */
  glow: boolean;
  /** The grade just given: the card flies off that way. */
  leaving: Grade | null;
  /** How many cards wait under this one (0 to 2). */
  behind: number;
  /** Drawn over the card and moving with it (confetti, +XP, Ollie). */
  overlay?: ReactNode;
  /** Swipe to grade once the card is turned over: only these grades, each with its stamp. */
  swipe?: { stamps: Partial<Record<Grade, SwipeStamp>>; onSwipe: (grade: Grade) => void };
  accessibilityLabel: string;
}) {
  const p = kp();
  // Both faces are as tall as the taller one, so the card keeps one size while it turns.
  const [frontH, setFrontH] = useState(0);
  const [backH, setBackH] = useState(0);
  const height = Math.max(MIN_HEIGHT, frontH, backH);
  const measure = (set: (h: number) => void) => (e: LayoutChangeEvent) => set(Math.ceil(e.nativeEvent.layout.height));

  /* ---- flip */
  const turn = useSharedValue(0);
  useEffect(() => {
    if (calm) setValue(turn, withTiming(flipped ? 180 : 0, { duration: 200 }));
    // No overshoot: a card swinging past flat tilts its edge towards the viewer, in front of Ollie and the confetti.
    else setValue(turn, flipped ? withTiming(180, { duration: FLIP_MS, easing: Easing.out(Easing.cubic) }) : withTiming(0, { duration: 0 }));
  }, [flipped, calm, turn]);
  const frontStyle = useAnimatedStyle(() =>
    calm
      ? { opacity: 1 - Math.min(1, turn.value / 180) }
      : { opacity: turn.value < 90 ? 1 : 0, transform: [{ perspective: 1200 }, { rotateY: `${turn.value}deg` }] },
  );
  const backStyle = useAnimatedStyle(() =>
    calm
      ? { opacity: Math.min(1, turn.value / 180) }
      : // Once it has landed the back is drawn flat, so nothing on top of it can end up behind it.
        { opacity: turn.value >= 90 ? 1 : 0, transform: turn.value >= 180 ? [] : [{ perspective: 1200 }, { rotateY: `${turn.value - 180}deg` }] },
  );

  /* ---- idle float and the shake */
  const float = useSharedValue(0);
  const sway = useSharedValue(0);
  useEffect(() => {
    if (calm || flipped) setValue(float, withTiming(0, { duration: 250 }));
    else setValue(float, withDelay(700, withRepeat(withTiming(1, { duration: 2500, easing: Easing.inOut(Easing.quad) }), -1, true)));
  }, [calm, flipped, float]);
  useEffect(() => {
    if (!shake || calm) return;
    setValue(
      sway,
      withSequence(withTiming(-10, { duration: 60 }), withTiming(9, { duration: 70 }), withTiming(-6, { duration: 70 }), withTiming(4, { duration: 70 }), withTiming(0, { duration: 80 })),
    );
  }, [shake, calm, sway]);
  const floatStyle = useAnimatedStyle(() => ({ transform: [{ translateX: sway.value }, { translateY: -5 * float.value }, { rotate: `${-0.5 * float.value}deg` }] }));

  /* ---- leaving */
  const out = useSharedValue(0);
  useEffect(() => {
    if (leaving) setValue(out, withTiming(1, { duration: calm ? 150 : LEAVE_MS, easing: Easing.in(Easing.cubic) }));
  }, [leaving, calm, out]);
  const target = LEAVE[leaving ?? 'good'];

  /* ---- swipe to grade */
  const dx = useSharedValue(0);
  const dy = useSharedValue(0);
  const allowed = (Object.keys(swipe?.stamps ?? {}) as Grade[]).filter((g) => swipe?.stamps[g]);
  const canSwipe = !!swipe && flipped && !leaving && allowed.length > 0;
  const give = (grade: Grade) => swipe?.onSwipe(grade);
  const pan = Gesture.Pan()
    .enabled(canSwipe)
    .activeOffsetX([-14, 14])
    .activeOffsetY([-14, 14])
    .onUpdate((e) => {
      setValue(dx, e.translationX);
      setValue(dy, e.translationY);
    })
    .onEnd((e) => {
      const across = Math.abs(e.translationX) > Math.abs(e.translationY);
      const distance = across ? e.translationX : e.translationY;
      const speed = across ? e.velocityX : e.velocityY;
      const grade: Grade = across ? (distance > 0 ? 'good' : 'hard') : distance > 0 ? 'again' : 'easy';
      if ((Math.abs(distance) > SWIPE_DISTANCE || Math.abs(speed) > SWIPE_SPEED) && allowed.includes(grade)) {
        scheduleOnRN(give, grade);
      } else {
        setValue(dx, withSpring(0, { damping: 16, stiffness: 180 }));
        setValue(dy, withSpring(0, { damping: 16, stiffness: 180 }));
      }
    });
  // A card let go mid-swipe (the grade buttons used instead) settles back.
  useEffect(() => {
    if (!canSwipe && !leaving) {
      setValue(dx, withSpring(0));
      setValue(dy, withSpring(0));
    }
  }, [canSwipe, leaving, dx, dy]);

  const leaveStyle = useAnimatedStyle(() =>
    calm
      ? { opacity: 1 - out.value, transform: [{ translateX: dx.value }, { translateY: dy.value }] }
      : {
          opacity: 1 - out.value * out.value,
          transform: [
            { translateX: dx.value + target.x * out.value },
            { translateY: dy.value + target.y * out.value },
            { rotate: `${dx.value / 18 + target.r * out.value}deg` },
            { scale: 1 + (target.s - 1) * out.value },
          ],
        },
  );

  /* ---- the green glow after a right answer */
  const shine = useSharedValue(0);
  useEffect(() => {
    if (!glow || calm) return;
    setValue(shine, withDelay(AFTER_FLIP, withRepeat(withSequence(withTiming(1, { duration: 450 }), withTiming(0, { duration: 450 })), 2, false)));
  }, [glow, calm, shine]);
  const glowStyle = useAnimatedStyle(() => ({ opacity: shine.value }));

  const face = {
    position: 'absolute' as const,
    top: 0,
    left: 0,
    right: 0,
    minHeight: height,
    padding: 16,
    gap: 14,
    borderRadius: 22,
    borderWidth: 1.5,
    backgroundColor: p.card,
    backfaceVisibility: 'hidden' as const,
  };

  return (
    <GestureHandlerRootView style={{ height: height + 30 }}>
      {/* The cards waiting underneath. They slide forward as this one leaves. */}
      {[2, 1].map((n) => (n <= behind ? <BehindCard key={n} place={n} height={height} advancing={!!leaving} calm={calm} /> : null))}

      <GestureDetector gesture={pan}>
      <Animated.View style={[{ position: 'absolute', top: 0, left: 0, right: 0, height: height + 6 }, leaveStyle]}>
        <Animated.View entering={calm ? undefined : DEAL} style={{ flex: 1 }}>
          <Animated.View accessibilityLabel={accessibilityLabel} style={[{ flex: 1 }, floatStyle]}>
            {glow ? <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: -7, left: -7, right: -7, height: height + 14, borderRadius: 29, borderWidth: 7, borderColor: 'rgba(34,197,94,0.25)' }, glowStyle]} /> : null}
            <Animated.View pointerEvents={flipped ? 'none' : 'auto'} accessibilityElementsHidden={flipped} importantForAccessibility={flipped ? 'no-hide-descendants' : 'auto'} onLayout={measure(setFrontH)} style={[face, { borderColor: p.line, boxShadow: `0 6px 0 0 ${p.line}` }, frontStyle]}>
              {front}
            </Animated.View>
            <Animated.View
              pointerEvents={flipped ? 'auto' : 'none'}
              accessibilityElementsHidden={!flipped}
              importantForAccessibility={flipped ? 'auto' : 'no-hide-descendants'}
              onLayout={measure(setBackH)}
              style={[face, { borderColor: glow ? K.mint : p.line, boxShadow: `0 6px 0 0 ${glow ? '#16A34A' : p.line}` }, backStyle]}
            >
              {back}
            </Animated.View>
            {overlay}
            {canSwipe || leaving
              ? allowed.map((g) => <Stamp key={g} grade={g} stamp={swipe!.stamps[g]!} dx={dx} dy={dy} />)
              : null}
          </Animated.View>
        </Animated.View>
      </Animated.View>
      </GestureDetector>
    </GestureHandlerRootView>
  );
}

/** The grade a swipe is heading for, fading in on the card as it is dragged that way. */
function Stamp({ grade, stamp, dx, dy }: { grade: Grade; stamp: SwipeStamp; dx: { value: number }; dy: { value: number } }) {
  const style = useAnimatedStyle(() => {
    const across = Math.abs(dx.value) > Math.abs(dy.value);
    const toward = grade === 'good' ? (across ? dx.value : 0) : grade === 'hard' ? (across ? -dx.value : 0) : grade === 'again' ? (across ? 0 : dy.value) : across ? 0 : -dy.value;
    const shown = Math.max(0, Math.min(1, (toward - 20) / (SWIPE_DISTANCE - 20)));
    return { opacity: shown, transform: [{ scale: 0.8 + 0.2 * shown }, { rotate: grade === 'good' ? '-8deg' : grade === 'hard' ? '8deg' : '0deg' }] };
  });
  return (
    <Animated.View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[{ position: 'absolute', top: 20, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6, paddingLeft: 6, paddingRight: 14, borderRadius: 999, borderWidth: 3, borderColor: stamp.color, backgroundColor: '#FFFFFF' }, style]}
    >
      <Image source={stamp.art} contentFit="contain" style={{ width: 32, height: 32 }} />
      <T k="h3" color={stamp.color}>
        {stamp.label}
      </T>
    </Animated.View>
  );
}

/** A card waiting under the top one: lower and a little smaller the further down it is. */
function BehindCard({ place, height, advancing, calm }: { place: number; height: number; advancing: boolean; calm: boolean }) {
  const p = kp();
  const at = useSharedValue(place);
  useEffect(() => {
    setValue(at, advancing && !calm ? withTiming(place - 1, { duration: LEAVE_MS, easing: Easing.out(Easing.cubic) }) : withTiming(place, { duration: 0 }));
  }, [advancing, calm, place, at]);
  const style = useAnimatedStyle(() => ({ opacity: 1 - at.value * 0.25, transform: [{ translateY: at.value * 13 }, { scale: 1 - at.value * 0.045 }] }));
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: 0, left: 0, right: 0, height, borderRadius: 22, borderWidth: 1.5, borderColor: p.line, backgroundColor: p.card, boxShadow: `0 6px 0 0 ${p.line}` }, style]} />;
}

/* ------------------------------------------------------------------ the reward after a right answer */

const COLOURS = [K.gold, K.blue, K.mint, K.rose, K.violet, K.orange];
const PIECES = Array.from({ length: 18 }, (_, i) => {
  const a = (i / 18) * Math.PI * 2;
  const r = 110 + (i % 3) * 40;
  return { dx: Math.round(Math.cos(a) * r), dy: Math.round(Math.sin(a) * r * 0.8 - 40), rot: (i % 2 ? 1 : -1) * (180 + i * 20), colour: COLOURS[i % COLOURS.length], w: i % 3 === 0 ? 8 : 10, h: i % 3 === 0 ? 14 : 10, round: i % 4 === 0, delay: AFTER_FLIP + (i % 4) * 30 };
});

/** Confetti bursting out of the card. Decorative: nothing is announced. */
export function Confetti() {
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ position: 'absolute', left: '50%', top: 110, width: 0, height: 0 }}>
      {PIECES.map((piece, i) => (
        <Piece key={i} {...piece} />
      ))}
    </View>
  );
}

function Piece({ dx, dy, rot, colour, w, h, round, delay }: (typeof PIECES)[number]) {
  const t = useSharedValue(0);
  useEffect(() => {
    setValue(t, withDelay(delay, withTiming(1, { duration: 1100, easing: Easing.out(Easing.cubic) })));
  }, [t, delay]);
  const style = useAnimatedStyle(() => ({
    opacity: t.value === 0 ? 0 : t.value < 0.8 ? 1 : 1 - (t.value - 0.8) / 0.2,
    transform: [{ translateX: dx * t.value }, { translateY: dy * t.value }, { rotate: `${rot * t.value}deg` }, { scale: 0.5 + 0.5 * t.value }],
  }));
  return <Animated.View style={[{ position: 'absolute', width: w, height: h, borderRadius: round ? 99 : 3, backgroundColor: colour }, style]} />;
}

const RISE =
  typeof Keyframe === 'function'
    ? new Keyframe({
        0: { opacity: 0, transform: [{ translateY: 16 }, { scale: 0.8 }] },
        25: { opacity: 1, transform: [{ translateY: 0 }, { scale: 1.08 }] },
        70: { opacity: 1, transform: [{ translateY: -20 }, { scale: 1 }] },
        100: { opacity: 0, transform: [{ translateY: -46 }, { scale: 1 }] },
      })
        .duration(1600)
        .delay(AFTER_FLIP)
    : undefined;

/** "+3 XP" floating up from the top corner of the card, then fading. */
export function XpFloat({ xp, calm }: { xp: number; calm: boolean }) {
  return (
    <Animated.View entering={calm ? undefined : RISE} pointerEvents="none" style={{ position: 'absolute', right: 14, top: 14, opacity: calm ? 0 : undefined }}>
      <KPill xp lg icon="bolt" label={`+${xp} XP`} />
    </Animated.View>
  );
}

const POP =
  typeof Keyframe === 'function'
    ? new Keyframe({
        0: { opacity: 0, transform: [{ translateY: 40 }, { scale: 0.4 }, { rotate: '-8deg' }] },
        60: { opacity: 1, transform: [{ translateY: -6 }, { scale: 1.08 }, { rotate: '3deg' }] },
        100: { opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }, { rotate: '0deg' }] },
      })
        .duration(550)
        .delay(AFTER_FLIP)
    : undefined;

/** Ollie popping up at the corner of the card: cheering after a right answer, wincing kindly after a wrong one. */
export function OlliePop({ right, calm }: { right: boolean; calm: boolean }) {
  return (
    <Animated.View entering={calm ? undefined : POP} pointerEvents="none" style={{ position: 'absolute', right: -10, bottom: -34 }}>
      <Image source={right ? images.celebrate : images.oops} contentFit="contain" style={{ width: 96, height: 106 }} accessibilityLabel={right ? 'Ollie cheering' : 'Ollie wincing kindly'} />
    </Animated.View>
  );
}

/** The verdict on the back of a question card: the tick or cross picture and Correct! / Not quite. */
export function Verdict({ right, title }: { right: boolean; title: string }) {
  return (
    <View style={{ alignItems: 'center', gap: 6, paddingTop: 4 }}>
      <GameIcon name={right ? 'check_circle' : 'cancel'} size={64} />
      <T k="h2" center accessibilityRole="header" color={right ? kp().mintInk : kp().roseInk}>
        {title}
      </T>
    </View>
  );
}
