import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { Easing, FadeInUp, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

import { PressScale } from '@/components/ui/motion';
import { Text } from '@/components/ui/Text';

export type GradeButtonMode = 'idle' | 'chosen' | 'faded';

export interface GradeButtonProps {
  label: string;
  /** The gap this answer gives the card ("3 days"), small, under the label. */
  sub: string;
  bg: string;
  /** The coloured lip under the button. */
  edge: string;
  fg: string;
  /** Place in the row: buttons rise in one after another, left to right. */
  index?: number;
  /** `chosen` swells (this is the answer just given), `faded` steps back while it does. */
  mode?: GradeButtonMode;
  accessibilityLabel: string;
  onPress: () => void;
}

/**
 * One answer button of a revision card. It rises in with its neighbours in turn, gives under the finger, and when it is the one
 * chosen it swells while the others fade, so the answer is acknowledged before the next card slides in. All of it stands still when
 * the phone is set to reduce motion.
 */
export function GradeButton({ label, sub, bg, edge, fg, index = 0, mode = 'idle', accessibilityLabel, onPress }: GradeButtonProps) {
  const calm = useReducedMotion();
  const scale = useSharedValue(1);
  const opacity = useSharedValue(1);

  useEffect(() => {
    const swell = mode === 'chosen' ? 1.07 : 1;
    const fade = mode === 'faded' ? 0.32 : 1;
    if (calm) {
      scale.value = 1;
      opacity.value = fade;
      return;
    }
    scale.value = withSpring(swell, { damping: 11, stiffness: 260 });
    opacity.value = withTiming(fade, { duration: 150, easing: Easing.out(Easing.quad) });
  }, [mode, calm, scale, opacity]);

  const anim = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }], opacity: opacity.value }));

  return (
    <Animated.View entering={calm ? undefined : FadeInUp.delay(index * 60).duration(320).easing(Easing.out(Easing.cubic))} style={{ flex: 1 }}>
      <Animated.View style={anim}>
        <PressScale accessibilityRole="button" accessibilityLabel={accessibilityLabel} disabled={mode !== 'idle'} onPress={onPress} scaleTo={0.94}>
          <View className="items-center rounded-xl py-3" style={{ backgroundColor: bg, boxShadow: `0 3px 0 0 ${edge}` }}>
            <Text variant="label-lg" weight="900" style={{ color: fg }}>
              {label}
            </Text>
            <Text variant="label-sm" weight="700" style={{ color: fg, opacity: 0.8 }}>
              {sub}
            </Text>
          </View>
        </PressScale>
      </Animated.View>
    </Animated.View>
  );
}
