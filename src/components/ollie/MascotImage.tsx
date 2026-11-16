import { Image, type ImageProps } from 'expo-image';
import { useReducedMotion } from 'react-native-reanimated';

import { movingTwin } from '@/assets';

/**
 * A mascot picture that moves: given one of Ollie's still pictures (`images.thinking`, `images.offline`, …) that has an
 * animated version, it shows that animation. When the phone asks for less motion it holds the animation's first frame,
 * so Ollie looks the same either way (as `AnimatedOllie` does). Any other picture is shown as it is.
 */
export function MascotImage({ source, ...rest }: ImageProps) {
  const calm = useReducedMotion();
  const moving = movingTwin.get(source);
  if (!moving) return <Image source={source} {...rest} />;
  // A new key when it starts or stops playing, so a paused animation restarts from its first frame.
  return <Image key={calm ? 'still' : 'moving'} source={moving} autoplay={!calm} {...rest} />;
}
