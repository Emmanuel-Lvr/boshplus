import { LinearGradient } from 'expo-linear-gradient';
import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { Easing, Keyframe, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';

import { Btn, K, KPill, T, kp, type SegState } from '@/components/kit';
import { GameIcon } from '@/components/ui/GameIcon';

/**
 * The revision deck's progress bar and its "Deck cleared" moment (canvas "Flashcards redesign"). Both stand still with
 * Reduce Motion on.
 */

function setValue<T>(shared: { value: T }, next: T) {
  'worklet';
  shared.value = next;
}

/**
 * One segment per card: green remembered, red forgotten, gold for the card on top. The gold one glows softly and a light
 * glints across it every couple of seconds; a segment fills in from the left the moment its card is graded.
 */
export function ShimmerSegs({ items, calm, accessibilityLabel }: { items: SegState[]; calm: boolean; accessibilityLabel: string }) {
  const p = kp();
  return (
    <View accessible accessibilityLabel={accessibilityLabel} style={{ flexDirection: 'row', gap: 5, paddingVertical: 3 }}>
      {items.map((s, i) => (
        <View key={i} style={{ flex: 1, height: 10, borderRadius: 999, backgroundColor: p.track, boxShadow: s === 'now' ? '0 0 8px rgba(255,201,60,0.65)' : undefined }}>
          <View style={{ flex: 1, borderRadius: 999, overflow: 'hidden' }}>
            {s === 'off' ? null : <Fill key={s} colour={FILL[s]} grow={!calm && (s === 'ok' || s === 'no')} />}
            {s === 'now' && !calm ? <Glint /> : null}
          </View>
        </View>
      ))}
    </View>
  );
}

const FILL: Record<SegState, string> = { off: 'transparent', on: K.blue, ok: K.mint, no: K.rose, now: K.gold };

/** The segment's colour, growing in from the left when its card has just been graded. */
function Fill({ colour, grow }: { colour: string; grow: boolean }) {
  const w = useSharedValue(grow ? 0 : 1);
  useEffect(() => {
    if (grow) setValue(w, withTiming(1, { duration: 450, easing: Easing.out(Easing.cubic) }));
  }, [grow, w]);
  const style = useAnimatedStyle(() => ({ width: `${w.value * 100}%` }));
  return <Animated.View style={[{ position: 'absolute', top: 0, bottom: 0, left: 0, borderRadius: 999, backgroundColor: colour }, style]} />;
}

/** A soft band of light (bright in the middle, fading at both edges) that glints across, rests, and glints again. */
function Glint() {
  const x = useSharedValue(0);
  useEffect(() => {
    setValue(x, withRepeat(withSequence(withTiming(1, { duration: 1100, easing: Easing.inOut(Easing.cubic) }), withDelay(700, withTiming(0, { duration: 0 }))), -1, false));
  }, [x]);
  const style = useAnimatedStyle(() => ({ left: `${-70 + 170 * x.value}%` }));
  return (
    <Animated.View style={[{ position: 'absolute', top: 0, bottom: 0, width: '70%' }, style]}>
      <LinearGradient colors={['rgba(255,255,255,0)', 'rgba(255,255,255,0.85)', 'rgba(255,255,255,0)']} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={{ flex: 1 }} />
    </Animated.View>
  );
}

const fan = (x: number, rotate: number, delay: number) =>
  typeof Keyframe === 'function'
    ? new Keyframe({
        0: { opacity: 0, transform: [{ translateX: 0 }, { translateY: 60 }, { rotate: '0deg' }] },
        100: { opacity: 1, transform: [{ translateX: x }, { translateY: rotate === 0 ? -8 : 8 }, { rotate: `${rotate}deg` }], easing: Easing.out(Easing.back(1.3)) },
      })
        .duration(700)
        .delay(delay)
    : undefined;
const FAN_LEFT = fan(-70, -14, 0);
const FAN_RIGHT = fan(70, 14, 80);
const FAN_MIDDLE = fan(0, 0, 160);
const bounce = (delay: number) =>
  typeof Keyframe === 'function'
    ? new Keyframe({
        0: { opacity: 0, transform: [{ scale: 0.6 }] },
        60: { opacity: 1, transform: [{ scale: 1.12 }] },
        100: { opacity: 1, transform: [{ scale: 1 }] },
      })
        .duration(500)
        .delay(delay)
    : undefined;
const TITLE_IN = bounce(500);
const PILLS_IN = bounce(700);

/**
 * The end of the deck: three cards fan out, then the title, what was remembered and the XP bounce in. Continue goes on
 * to the session summary as before.
 */
export function DeckCleared({ title, line, xp, onContinue, continueLabel, calm }: { title: string; line: string; xp: number; onContinue: () => void; continueLabel: string; calm: boolean }) {
  const p = kp();
  const card = { position: 'absolute' as const, left: 40, top: 20, width: 120, height: 160, borderRadius: 20, borderWidth: 1.5 };
  return (
    <View style={{ flex: 1, alignItems: 'center', paddingHorizontal: 16, paddingTop: 24, gap: 10 }}>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: 200, height: 210 }}>
        <Animated.View entering={calm ? undefined : FAN_LEFT} style={[card, { backgroundColor: p.violetBg, borderColor: '#D6C9FF', boxShadow: '0 5px 0 0 #D6C9FF' }, calm ? { transform: [{ translateX: -70 }, { translateY: 8 }, { rotate: '-14deg' }] } : null]} />
        <Animated.View entering={calm ? undefined : FAN_RIGHT} style={[card, { backgroundColor: p.goldBg, borderColor: K.gold, boxShadow: `0 5px 0 0 ${K.goldEdge}` }, calm ? { transform: [{ translateX: 70 }, { translateY: 8 }, { rotate: '14deg' }] } : null]} />
        <Animated.View entering={calm ? undefined : FAN_MIDDLE} style={[card, { backgroundColor: p.card, borderColor: p.line, boxShadow: `0 5px 0 0 ${p.line}`, alignItems: 'center', justifyContent: 'center' }, calm ? { transform: [{ translateY: -8 }] } : null]}>
          <GameIcon name="check_circle" size={56} />
        </Animated.View>
      </View>
      <Animated.View entering={calm ? undefined : TITLE_IN}>
        <T k="h1" center accessibilityRole="header">
          {title}
        </T>
      </Animated.View>
      <T k="b" center color={p.sub}>
        {line}
      </T>
      {xp > 0 ? (
        <Animated.View entering={calm ? undefined : PILLS_IN} style={{ marginTop: 6 }}>
          <KPill xp lg icon="bolt" label={`+${xp} XP`} />
        </Animated.View>
      ) : null}
      <View style={{ flex: 1 }} />
      <View style={{ alignSelf: 'stretch', paddingBottom: 12 }}>
        <Btn label={continueLabel} trailingIcon="arrow_forward" onPress={onContinue} />
      </View>
    </View>
  );
}
