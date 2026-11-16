import { useEffect, useRef, useState } from 'react';
import { Pressable } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import { haptic } from '@/lib/haptics';

import { AnimatedOllie, type OllieMove } from './AnimatedOllie';

/**
 * The Home card's Ollie, playing peek-a-boo: he peeks in from the edge, ducks back out of sight, peeks in again, flies in
 * with his books and waves. He keeps waving for a minute, then plays it all again. A tap on him gets a thumbs up and a little
 * hop, then he goes back to waving. With Reduce Motion on he stands still, waving, and a tap does nothing but the haptic.
 */

type Step = { move: OllieMove; ms: number; hidden?: boolean };

/** The order he plays in. `hidden` steps are the moment he has ducked out of view. */
export const PEEKABOO: readonly Step[] = [
  { move: 'peek', ms: 1300 },
  { move: 'peek', ms: 650, hidden: true },
  { move: 'peek', ms: 1300 },
  { move: 'arrive', ms: 1500 },
  { move: 'wave', ms: 60_000 },
];
/** How long the thumbs up lasts after a tap. */
export const TAP_MS = 1400;

/** How far he slides to the right to duck out of the card (it clips him). */
const DUCK = 130;

export function PeekabooOllie({ height, accessibilityLabel, tapLabel }: { height: number; accessibilityLabel: string; tapLabel: string }) {
  const calm = useReducedMotion();
  const last = PEEKABOO.length - 1;
  const [step, setStep] = useState(calm ? last : 0);
  // A new number each time a step starts, so the same move played twice in a row restarts from its first frame.
  const [round, setRound] = useState(0);
  const [cheering, setCheering] = useState(false);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const tapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (calm || cheering) return;
    const current = PEEKABOO[step];
    // Ducking out: he slides off to the right, quickly; any other step starts back in place.
    x.set(current.hidden ? withTiming(DUCK, { duration: 260, easing: Easing.in(Easing.quad) }) : withTiming(0, { duration: step === 0 ? 0 : 220, easing: Easing.out(Easing.quad) }));
    const timer = setTimeout(() => {
      setStep((n) => (n >= last ? 0 : n + 1));
      setRound((r) => r + 1);
    }, current.ms);
    return () => clearTimeout(timer);
  }, [calm, cheering, step, last, x]);

  useEffect(() => () => {
    if (tapTimer.current) clearTimeout(tapTimer.current);
  }, []);

  const onTap = () => {
    haptic.tap();
    if (calm || cheering) return;
    setCheering(true);
    x.set(withTiming(0, { duration: 150 }));
    y.set(withSequence(withTiming(-16, { duration: 180, easing: Easing.out(Easing.quad) }), withSpring(0, { damping: 7, stiffness: 180 })));
    tapTimer.current = setTimeout(() => {
      setCheering(false);
      setStep(last);
      setRound((r) => r + 1);
    }, TAP_MS);
  };

  const anim = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }, { translateY: y.get() }] }));
  const move: OllieMove = cheering ? 'done' : PEEKABOO[step].move;

  return (
    <Pressable onPress={onTap} accessibilityRole="button" accessibilityLabel={accessibilityLabel} accessibilityHint={tapLabel} hitSlop={8}>
      <Animated.View style={anim}>
        <AnimatedOllie key={`${round}-${cheering ? 'tap' : step}`} move={move} height={height} accessibilityLabel={accessibilityLabel} />
      </Animated.View>
    </Pressable>
  );
}
