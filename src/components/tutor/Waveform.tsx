import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, type SharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';

import { Text } from '@/components/ui/Text';
import { useT } from '@/i18n';

import { quiet } from './quiet';

const BARS = 26;
const MIN = 4;
const MAX = 30;
const POLL_MS = 90;

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

function Bar({ levels, index, reduce }: { levels: SharedValue<number[]>; index: number; reduce: boolean }) {
  const style = useAnimatedStyle(() => ({ height: reduce ? 8 : withTiming(MIN + (MAX - MIN) * (levels.value[index] ?? 0), { duration: POLL_MS }) }));
  return <Animated.View style={[{ width: 3.5, borderRadius: 2, backgroundColor: quiet().accent }, style]} />;
}

/** A small red dot that breathes, so it is clear the microphone is on. */
function RecordingDot({ reduce }: { reduce: boolean }) {
  const opacity = useSharedValue(1);
  useEffect(() => {
    if (reduce) return;
    opacity.value = withRepeat(withSequence(withTiming(0.3, { duration: 650 }), withTiming(1, { duration: 650 })), -1);
    return () => cancelAnimation(opacity);
  }, [reduce, opacity]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return <Animated.View style={[{ width: 8, height: 8, borderRadius: 4, backgroundColor: quiet().accent }, style]} />;
}

/**
 * The middle of the recording bar: a red dot, the time recorded, and a row of bars that scrolls to the left as new
 * levels arrive (newest on the right).
 */
export function Waveform({ getLevel }: { getLevel: () => number | undefined }) {
  const t = useT();
  const reduce = useReducedMotion();
  const levels = useSharedValue<number[]>(Array(BARS).fill(0));
  const history = useRef<number[]>(Array(BARS).fill(0));
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    let tick = 0;
    const id = setInterval(() => {
      tick += 1;
      const raw = getLevel();
      const level = raw ?? Math.max(0, 0.3 + 0.25 * Math.sin(tick / 2.4) + 0.15 * Math.sin(tick / 0.9));
      history.current = [...history.current.slice(1), level];
      levels.value = history.current;
    }, POLL_MS);
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => {
      clearInterval(id);
      clearInterval(timer);
    };
  }, [getLevel, levels]);

  return (
    <View className="min-w-0 flex-1 flex-row items-center gap-2 px-1" style={{ height: 40 }} accessibilityLiveRegion="polite" accessibilityLabel={t('tutor.listening')}>
      <RecordingDot reduce={reduce} />
      <Text variant="label-md" weight="800" style={{ color: quiet().accentInk, minWidth: 34, fontVariant: ['tabular-nums'] }}>
        {clock(seconds)}
      </Text>
      <View className="min-w-0 flex-1 flex-row items-center justify-between" style={{ height: MAX }}>
        {Array.from({ length: BARS }, (_, i) => (
          <Bar key={i} levels={levels} index={i} reduce={reduce} />
        ))}
      </View>
    </View>
  );
}
