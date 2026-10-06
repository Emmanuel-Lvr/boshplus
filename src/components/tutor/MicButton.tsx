import { useEffect } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSpring,
  withTiming,
  ZoomIn,
} from 'react-native-reanimated';

import { Icon } from '@/components/ui/Icon';
import type { VoiceState } from '@/hooks/use-voice-input';
import { colors } from '@/theme';

const SIZE = 40;
const POLL_MS = 90;

/** One expanding ring behind the button. Starts after `delay` so the rings follow each other like ripples. */
function Ripple({ delay, active, reduce }: { delay: number; active: boolean; reduce: boolean }) {
  const t = useSharedValue(0);
  useEffect(() => {
    cancelAnimation(t);
    t.value = 0;
    if (active && !reduce) t.value = withDelay(delay, withRepeat(withTiming(1, { duration: 1500, easing: Easing.out(Easing.quad) }), -1));
  }, [active, reduce, delay, t]);
  const style = useAnimatedStyle(() => ({ opacity: 0.4 * (1 - t.value) * (t.value > 0 ? 1 : 0), transform: [{ scale: 1 + t.value * 0.9 }] }));
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', width: SIZE, height: SIZE, borderRadius: SIZE / 2, backgroundColor: colors.error }, style]} />;
}

/** A thin arc turning around the button while the recording is being turned into text. */
function Spinner() {
  const r = useSharedValue(0);
  useEffect(() => {
    r.value = withRepeat(withTiming(1, { duration: 900, easing: Easing.linear }), -1);
    return () => cancelAnimation(r);
  }, [r]);
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${r.value * 360}deg` }] }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[{ position: 'absolute', width: SIZE + 4, height: SIZE + 4, borderRadius: (SIZE + 4) / 2, borderWidth: 3, borderColor: 'transparent', borderTopColor: colors.primary, borderRightColor: colors['primary-fixed-dim'] }, style]}
    />
  );
}

/**
 * The microphone in the tutor's input bar.
 * - idle: dips when pressed and springs back.
 * - recording: red, with ripples spreading out and the button swelling a little with the student's voice.
 * - transcribing: a spinning ring while the recording is turned into text.
 */
export function MicButton({ state, onPress, getLevel }: { state: VoiceState; onPress: () => void; getLevel: () => number | undefined }) {
  const reduce = useReducedMotion();
  const recording = state === 'recording';
  const transcribing = state === 'transcribing';
  const press = useSharedValue(1);
  const level = useSharedValue(0);
  const fill = useSharedValue(0);

  useEffect(() => {
    fill.value = withTiming(recording ? 1 : 0, { duration: 220 });
  }, [recording, fill]);

  // The voice level, a few times a second, only while recording.
  useEffect(() => {
    if (!recording) {
      level.value = withTiming(0, { duration: 200 });
      return;
    }
    let tick = 0;
    const id = setInterval(() => {
      tick += 1;
      const real = getLevel();
      // Some devices give no metering: a soft wobble keeps the button alive instead of frozen.
      const next = real ?? 0.25 + 0.2 * Math.sin(tick / 2.2);
      level.value = withTiming(next, { duration: POLL_MS * 1.4 });
    }, POLL_MS);
    return () => clearInterval(id);
  }, [recording, getLevel, level]);

  const buttonStyle = useAnimatedStyle(() => ({
    backgroundColor: fill.value > 0.5 ? colors.error : 'transparent',
    transform: [{ scale: press.value * (1 + (reduce ? 0 : 0.16 * level.value)) }],
  }));

  return (
    <View style={{ width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' }}>
      <Ripple delay={0} active={recording} reduce={reduce} />
      <Ripple delay={750} active={recording} reduce={reduce} />
      {transcribing ? <Spinner /> : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={recording ? 'Stop recording' : 'Dictate voice note'}
        accessibilityState={{ busy: transcribing }}
        disabled={transcribing}
        onPress={onPress}
        onPressIn={() => {
          press.value = withTiming(0.88, { duration: 90 });
        }}
        onPressOut={() => {
          press.value = withSpring(1, { damping: 7, stiffness: 320 });
        }}
        hitSlop={4}
      >
        <Animated.View style={[{ width: SIZE, height: SIZE, borderRadius: SIZE / 2, alignItems: 'center', justifyContent: 'center' }, buttonStyle]}>
          {transcribing ? (
            <Animated.View key="t" entering={FadeIn.duration(150)} exiting={FadeOut.duration(100)}>
              <ActivityIndicator size="small" color={colors.primary} />
            </Animated.View>
          ) : recording ? (
            <Animated.View key="r" entering={ZoomIn.springify().damping(12)} exiting={FadeOut.duration(100)}>
              <Icon name="stop" size={20} color={colors['on-error']} />
            </Animated.View>
          ) : (
            <Animated.View key="i" entering={ZoomIn.springify().damping(12)} exiting={FadeOut.duration(100)}>
              <Icon name="mic" size={20} color={colors['on-surface-variant']} />
            </Animated.View>
          )}
        </Animated.View>
      </Pressable>
    </View>
  );
}
