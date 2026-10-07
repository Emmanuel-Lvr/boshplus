import { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { cancelAnimation, Easing, FadeIn, FadeOut, useAnimatedStyle, useSharedValue, withRepeat, withSpring, withTiming, ZoomIn } from 'react-native-reanimated';

import { Icon } from '@/components/ui/Icon';
import type { VoiceState } from '@/hooks/use-voice-input';
import { useT } from '@/i18n';
import { colors } from '@/theme';

const SIZE = 40;

/** Writes a shared value from an event handler (the hooks lint rule does not allow `.value =` on it inline). */
function setValue<T>(shared: { value: T }, next: T) {
  shared.value = next;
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
 * The microphone in the tutor's input bar (while recording, the bar shows the RecordingBar instead).
 * - idle: a tinted button that dips when pressed and springs back; tapping it starts a recording.
 * - transcribing: a spinning ring around a ✕; tapping it stops waiting for the text.
 */
export function MicButton({ state, onPress, onCancel }: { state: VoiceState; onPress: () => void; onCancel: () => void }) {
  const t = useT();
  const transcribing = state === 'transcribing';
  const press = useSharedValue(1);
  const pressStyle = useAnimatedStyle(() => ({ transform: [{ scale: press.value }] }));

  return (
    <View style={{ width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' }}>
      {transcribing ? <Spinner /> : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={transcribing ? t('tutor.cancelTranscribing') : t('tutor.dictate')}
        accessibilityState={{ busy: transcribing }}
        onPress={transcribing ? onCancel : onPress}
        onPressIn={() => setValue(press, withTiming(0.88, { duration: 90 }))}
        onPressOut={() => setValue(press, withSpring(1, { damping: 7, stiffness: 320 }))}
        hitSlop={4}
      >
        <Animated.View
          style={[{ width: SIZE, height: SIZE, borderRadius: SIZE / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: transcribing ? 'transparent' : colors['surface-container'] }, pressStyle]}
        >
          {transcribing ? (
            <Animated.View key="t" entering={FadeIn.duration(150)} exiting={FadeOut.duration(100)}>
              <Icon name="close" size={18} color={colors.primary} />
            </Animated.View>
          ) : (
            <Animated.View key="i" entering={ZoomIn.springify().damping(12)} exiting={FadeOut.duration(100)}>
              <Icon name="mic" size={20} color={colors.primary} />
            </Animated.View>
          )}
        </Animated.View>
      </Pressable>
    </View>
  );
}
