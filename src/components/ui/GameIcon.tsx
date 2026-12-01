import { Image } from 'expo-image';
import type { StyleProp, ImageStyle } from 'react-native';

/**
 * The illustrated BoshPlus icons (assets/images/ui) for the small icons that carry meaning: XP, streak, stars, rewards,
 * hints, Ollie's AI, time, locks, right and wrong. Keyed by the Material Symbols name they replace, so a pill or chip
 * given `icon="bolt"` shows the XP picture with no change at its call site. Arrows, chevrons, close, plus and search stay
 * font icons: they must take the colour of the screen they are on.
 */
const PICTURES: Record<string, number> = {
  bolt: require('../../../assets/images/ui/ui-xp.webp'),
  local_fire_department: require('../../../assets/images/ui/ui-streak.webp'),
  star: require('../../../assets/images/ui/ui-star.webp'),
  trophy: require('../../../assets/images/ui/ui-trophy.webp'),
  emoji_events: require('../../../assets/images/ui/ui-trophy.webp'),
  crown: require('../../../assets/images/ui/ui-crown.webp'),
  lightbulb: require('../../../assets/images/ui/ui-hint.webp'),
  tips_and_updates: require('../../../assets/images/ui/ui-hint.webp'),
  auto_awesome: require('../../../assets/images/ui/ui-sparkles.webp'),
  flag: require('../../../assets/images/ui/ui-flag.webp'),
  schedule: require('../../../assets/images/ui/ui-clock.webp'),
  timer: require('../../../assets/images/ui/ui-timer.webp'),
  notifications: require('../../../assets/images/ui/ui-bell.webp'),
  lock: require('../../../assets/images/ui/ui-lock.webp'),
  check_circle: require('../../../assets/images/ui/ui-done.webp'),
  cancel: require('../../../assets/images/ui/ui-wrong.webp'),
  play_circle: require('../../../assets/images/ui/ui-play.webp'),
  volume_up: require('../../../assets/images/ui/ui-listen.webp'),
  do_not_disturb_on: require('../../../assets/images/ui/ui-blank.webp'),
  /** The streak freeze: a flame safe inside an ice cube. */
  ac_unit: require('../../../assets/images/ui/ui-freeze.webp'),
};

/** The picture for a Material Symbols name, or undefined when that icon stays a font icon. */
export const gamePicture = (name?: string): number | undefined => (name ? PICTURES[name] : undefined);

/**
 * Draws the picture at about the visual size of the font icon it replaces (`size` is the font icon's size: the picture keeps
 * a small margin around its drawing, so it is drawn a little larger). Decorative: the label next to it says what it means.
 */
export function GameIcon({ name, size = 24, style }: { name: string; size?: number; style?: StyleProp<ImageStyle> }) {
  const source = gamePicture(name);
  if (!source) return null;
  const px = Math.round(size * 1.2);
  return <Image source={source} contentFit="contain" style={[{ width: px, height: px, marginVertical: -(px - size) / 2 }, style]} accessible={false} accessibilityIgnoresInvertColors />;
}
