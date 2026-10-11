import type { ReactNode } from 'react';
import type { StyleProp, ViewProps, ViewStyle } from 'react-native';

export interface GlassSurfaceProps extends Omit<ViewProps, 'children'> {
  children?: ReactNode;
  /** Corner radius. A pill is half its height. */
  radius?: number;
  /** `regular` keeps text readable (the default); `clear` is for surfaces over photos or art with no text on them. */
  variant?: 'regular' | 'clear';
  /** A brand tint laid over native glass. */
  tint?: string;
  /** The body colour of the fallback surface, for when the default white/dark translucent layer is not right. */
  fallbackColor?: string;
  /** Extra style for the fallback only (a border or a hard "tactile" edge), so a control keeps its old look where there is no glass. */
  fallbackStyle?: StyleProp<ViewStyle>;
  /** Native glass reacts to touch: it presses in and shimmers. Ignored by the fallback. */
  interactive?: boolean;
  /** Draws a drop shadow under the surface. Native glass floats on its own, so this only affects the fallback. */
  elevated?: boolean;
}
