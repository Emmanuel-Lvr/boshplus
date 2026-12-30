import { Image } from 'expo-image';
import { View } from 'react-native';
import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg';

import { images } from '@/assets';
import type { Cheer } from '@/rooms/constants';
import { isDark } from '@/theme';

/**
 * The Study Room's colours and small drawings (canvas "BoshPlus Study Room redesign"). To swap in a new picture, change
 * `ROOM_ART` or `CHEER_PICTURES` and nothing else.
 */
export function roomColours() {
  return isDark()
    ? { wall: '#2f2866', floor: '#231d4d', skirt: '#3d3580', rug: '#2c2560', frame: '#4a4190', sill: '#574da3', sillLip: '#231d4d', card: '#1f1f33', ink: '#e8e6ff', dashed: '#ffffff', dashedFill: 'rgba(255,255,255,0.06)' }
    : { wall: '#d9ceff', floor: '#b9a6f2', skirt: '#efe9ff', rug: '#a48ceb', frame: '#fffaf0', sill: '#ffffff', sillLip: '#c4b3f5', card: '#ffffff', ink: '#191930', dashed: '#4a2bd1', dashedFill: 'rgba(255,255,255,0.35)' };
}

export const ROOM_ART = {
  /** Sitting on the window sill while the room works, his feet over the edge (`drop` is how far they hang). */
  reading: { source: require('../../../assets/images/room/ollie-sill.webp') as number, width: 70, height: 104, left: 24, drop: 18 },
  /** Standing on the sill in a break. */
  stretching: { source: require('../../../assets/images/room/ollie-stretch.webp') as number, width: 71, height: 94, left: 22, drop: 2 },
  /** The room is closed. */
  resting: { source: images.sleepy, width: 94, height: 88, left: 16, drop: 3 },
} as const;

/** One book for each round, in this order. */
export const BOOKS = [
  { colour: '#3d5afe', height: 42 },
  { colour: '#FF8F1F', height: 36 },
  { colour: '#22C55E', height: 45 },
  { colour: '#FF4D6D', height: 39 },
  { colour: '#7C4DFF', height: 43 },
  { colour: '#06b6d4', height: 37 },
] as const;

const CHEER_PICTURES: Record<Cheer, number> = {
  clap: require('../../../assets/images/room/cheer-well-done.webp'),
  strong: require('../../../assets/images/room/cheer-keep-going.webp'),
  fire: require('../../../assets/images/ui/ui-streak.webp'),
  coffee: require('../../../assets/images/icons/icon-coffee.webp'),
  star: require('../../../assets/images/ui/ui-star.webp'),
};
export function CheerPicture({ kind, size }: { kind: Cheer; size: number }) {
  return <Image source={CHEER_PICTURES[kind]} contentFit="contain" style={{ width: size, height: size }} accessible={false} />;
}

/* The things on a desk take `k`, the desk's size, and are drawn at it: a scaled view inside the scaled room comes out blurred on iOS. */

export const Lamp = ({ k }: { k: number }) => (
  <Svg width={46 * k} height={70 * k} viewBox="0 0 46 70" style={{ position: 'absolute', left: 104 * k, top: 20 * k }}>
    <Path d="M30 66 L38 36 L22 14" fill="none" stroke="#5a2fd6" strokeWidth={4.5} strokeLinecap="round" strokeLinejoin="round" />
    <Circle cx={38} cy={36} r={4} fill="#7c4dff" />
    <Rect x={18} y={62} width={25} height={7} rx={3.5} fill="#5a2fd6" />
    <Path d="M27 6 L31 18 L8 30 C2 22 8 8 27 6Z" fill="#7c4dff" />
    <Path d="M31 18 L8 30 C14 34 30 27 31 18Z" fill="#4a24b8" />
  </Svg>
);

export const LampCone = ({ k }: { k: number }) => (
  <Svg width={150 * k} height={80 * k} viewBox="0 0 150 80">
    <Path d="M113 34 L134 25 L122 75 L46 75Z" fill="#FFE08A" opacity={0.5} />
    <Ellipse cx={124} cy={31} rx={10} ry={4.5} transform="rotate(-26 124 31)" fill="#FFF6D0" />
  </Svg>
);

export const OpenBook = ({ k }: { k: number }) => (
  <Svg width={38 * k} height={11 * k} viewBox="0 0 38 11" style={{ position: 'absolute', left: 52 * k, top: 80 * k }}>
    <Path d="M19 4C14 0 6 0 1 2v8c5-2 13-2 18 1 5-3 13-3 18-1V2C32 0 24 0 19 4Z" fill="#fff" stroke="#cfc6f5" strokeWidth={1.2} />
  </Svg>
);

export const Cup = ({ k }: { k: number }) => (
  <Svg width={26 * k} height={30 * k} viewBox="0 0 26 30">
    <Path d="M8 9c-3-3 2-4 0-8M14 9c-3-3 2-4 0-8" fill="none" stroke="#fff" strokeWidth={2} strokeLinecap="round" />
    <Path d="M19 15h3a3 3 0 0 1 0 8h-3" fill="none" stroke="#FF8F1F" strokeWidth={2.6} />
    <Path d="M2 12h17v12a5 5 0 0 1-5 5H7a5 5 0 0 1-5-5Z" fill="#FF8F1F" />
  </Svg>
);

/** Pages between two coloured covers, standing on the sill. */
export const Book = ({ index, width = 13 }: { index: number; width?: number }) => {
  const b = BOOKS[index % BOOKS.length];
  return (
    <View style={{ width, height: b.height, borderRadius: 4, backgroundColor: b.colour }}>
      <View style={{ position: 'absolute', left: 0, right: 0, top: 7, height: 4, backgroundColor: 'rgba(255,255,255,0.75)' }} />
    </View>
  );
};
