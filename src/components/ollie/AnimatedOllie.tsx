import { Image } from 'expo-image';
import { useReducedMotion } from 'react-native-reanimated';

import { ollieAnimations } from '@/assets';

export type OllieMove = keyof typeof ollieAnimations;

/** Width ÷ height of each animation. All are cropped to the same height band, so Ollie is the same size in every one. */
const ASPECT: Record<OllieMove, number> = {
  explaining: 0.815,
  reading: 0.674,
  answering: 0.761,
  listening: 0.719,
  wave: 0.711,
  locked: 0.609,
  offline: 0.819,
  thinking: 0.672,
  trophy: 0.632,
  premium: 0.665,
  hint: 0.601,
  done: 0.723,
  books: 0.634,
  arrive: 0.952,
  peek: 0.819,
};

const LABEL: Record<OllieMove, string> = {
  explaining: 'Professor Ollie explaining',
  reading: 'Professor Ollie reading',
  answering: 'Professor Ollie preparing an answer',
  listening: 'Professor Ollie listening',
  wave: 'Professor Ollie waving hello',
  locked: 'Professor Ollie holding a padlock',
  offline: 'Professor Ollie with no connection',
  thinking: 'Professor Ollie thinking',
  trophy: 'Professor Ollie holding a trophy',
  premium: 'Professor Ollie wearing a crown',
  hint: 'Professor Ollie with an idea',
  done: 'Professor Ollie giving a thumbs up',
  books: 'Professor Ollie carrying his books',
  arrive: 'Professor Ollie flying in',
  peek: 'Professor Ollie peeking in',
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
