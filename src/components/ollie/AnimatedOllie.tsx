import { Image } from 'expo-image';
import { useReducedMotion } from 'react-native-reanimated';

import { ollieAnimations } from '@/assets';

export type OllieMove = keyof typeof ollieAnimations;

/** Width ÷ height of each animation: the original GIFs are square; the smoothed WebP are cropped to the owl. */
const ASPECT: Record<OllieMove, number> = {
  explaining: 0.913,
  reading: 0.851,
  answering: 1,
  listening: 1,
  wave: 1,
};

const LABEL: Record<OllieMove, string> = {
  explaining: 'Professor Ollie explaining',
  reading: 'Professor Ollie reading',
  answering: 'Professor Ollie preparing an answer',
  listening: 'Professor Ollie listening',
  wave: 'Professor Ollie waving hello',
};

/**
 * Professor Ollie, moving: one of his short looping animations, sized by height. When the phone asks for less motion,
 * or `play` is false, he holds still on the first frame, so the pose is the same either way.
 */
export function AnimatedOllie({ move, height, play = true, accessibilityLabel }: { move: OllieMove; height: number; play?: boolean; accessibilityLabel?: string }) {
  const calm = useReducedMotion();
  const animate = play && !calm;
  return (
    <Image
      // A new key when it starts or stops playing, so a paused animation restarts from its first frame.
      key={animate ? 'on' : 'off'}
      source={ollieAnimations[move]}
      autoplay={animate}
      contentFit="contain"
      style={{ width: Math.round(height * ASPECT[move]), height }}
      accessibilityLabel={accessibilityLabel ?? LABEL[move]}
      accessibilityIgnoresInvertColors
    />
  );
}
