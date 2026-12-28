import { Image } from 'expo-image';
import { useEffect } from 'react';
import Animated, { Easing, FadeInUp, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

import { KCard, Ms, T, kp } from '@/components/kit';

export type GradeButtonMode = 'idle' | 'chosen' | 'faded';

export interface GradeButtonProps {
  label: string;
  /** The gap this answer gives the card ("3 days"), small, under the label. */
  sub: string;
  /** The icon above the label. */
  icon: string;
  /** Its illustrated face (Again, Hard, Good, Easy), shown instead of `icon`. */
  art?: number;
  /** The colour of the card's edge, lip and icon. */
  color: string;
  /** Its pale background. */
  bg: string;
  /** Place in the row: buttons rise in one after another, left to right. */
  index?: number;
  /** `chosen` swells (this is the answer just given), `faded` steps back while it does. */
  mode?: GradeButtonMode;
  accessibilityLabel: string;
  onPress: () => void;
}

/**
 * One answer button of a revision card (canvas "BoshPlus Mistakes + Revision redesign"): a tinted tile with a coloured edge, a face, the label and when the card
 * comes back. It rises in with its neighbours in turn, and when it is the one chosen it swells while the others fade. All of it
 * stands still when the phone is set to reduce motion.
 */
export function GradeButton({ label, sub, icon, art, color, bg, index = 0, mode = 'idle', accessibilityLabel, onPress }: GradeButtonProps) {
  const calm = useReducedMotion();
  const p = kp();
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
        <KCard tight onPress={onPress} disabled={mode !== 'idle'} accessibilityLabel={accessibilityLabel} borderColor={color} lipColor={color} bg={bg} style={{ alignItems: 'center', gap: 2 }}>
          {art ? <Image source={art} contentFit="contain" style={{ width: 34, height: 34, marginVertical: -3 }} accessible={false} accessibilityIgnoresInvertColors /> : <Ms name={icon} color={color} />}
          <T w="900" lh={20} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
            {label}
          </T>
          <T k="sm" size={13} lh={17} w="700" color={p.sub} center numberOfLines={1}>
            {sub}
          </T>
        </KCard>
      </Animated.View>
    </Animated.View>
  );
}
