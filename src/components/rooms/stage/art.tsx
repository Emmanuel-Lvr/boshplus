import { Image } from 'expo-image';
import Svg, { Circle, Path } from 'react-native-svg';

import type { Reaction } from '@/rooms/quiz/rules';

/** The pictures of Quiz Battles: the reactions, the medal of the student who climbed the most, and Ollie as the show's host. */
const REACTION_ART: Record<Reaction, number> = {
  clap: require('../../../../assets/images/room/cheer-well-done.webp'),
  fire: require('../../../../assets/images/ui/ui-streak.webp'),
  wow: require('../../../../assets/images/battles/react-wow.webp'),
  laugh: require('../../../../assets/images/battles/react-laugh.webp'),
  heart: require('../../../../assets/images/battles/react-heart.webp'),
  think: require('../../../../assets/images/battles/react-think.webp'),
};
export const OLLIE_HOST: number = require('../../../../assets/images/battles/ollie-host.webp');
export const OLLIE_FLAG: number = require('../../../../assets/images/battles/ollie-flag.webp');
const CLIMB_MEDAL: number = require('../../../../assets/images/battles/award-most-improved.webp');

/** A picture that says nothing by itself: the words beside it do. */
export const Pic = ({ source, w, h = w }: { source: number; w: number; h?: number }) => (
  <Image source={source} contentFit="contain" contentPosition="bottom" style={{ width: w, height: h }} accessible={false} accessibilityIgnoresInvertColors />
);

export const ReactionPicture = ({ kind, size }: { kind: Reaction; size: number }) => <Pic source={REACTION_ART[kind]} w={size} />;
export const ClimbMedal = ({ size }: { size: number }) => <Pic source={CLIMB_MEDAL} w={size} />;

export function Coin({ size }: { size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Circle cx={12} cy={12} r={11} fill="#d9a313" />
      <Circle cx={12} cy={11.5} r={9.5} fill="#FFC93C" />
      <Path d="M12 6l1.700 3.500 3.800.5-2.800 2.600.7 3.800L12 14.600l-3.400 1.800.7-3.800L6.500 10l3.800-.5z" fill="#a97b05" />
    </Svg>
  );
}
