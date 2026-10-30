import { BlurView } from 'expo-blur';
import { Platform, useColorScheme } from 'react-native';

import type { GlassSurfaceProps } from './types';

const LOOK = {
  light: {
    body: 'rgba(255,255,255,0.72)',
    solid: 'rgba(255,255,255,0.96)',
    border: 'rgba(255,255,255,0.85)',
    shadow: '0 12px 32px rgba(20,20,43,0.16), 0 2px 8px rgba(20,20,43,0.06)',
  },
  dark: {
    body: 'rgba(30,30,44,0.72)',
    solid: 'rgba(30,30,44,0.97)',
    border: 'rgba(255,255,255,0.14)',
    shadow: '0 12px 32px rgba(0,0,0,0.45), 0 2px 8px rgba(0,0,0,0.3)',
  },
} as const;

/**
 * The surface used wherever Apple's Liquid Glass is not available: iOS before 26, Android, the web, and iOS 26 while
 * Reduce Transparency is on. On iOS it is a real blur; on Android `BlurView` draws a translucent layer (a live blur
 * there needs a `BlurTargetView` around the whole screen, which is not worth its cost for a few small controls), so
 * the body colour carries the look. With `solid`, it is almost opaque, for people who asked for less transparency.
 */
export function FallbackSurface({
  radius = 24,
  fallbackColor,
  fallbackStyle,
  elevated = false,
  solid = false,
  style,
  children,
  ...rest
}: GlassSurfaceProps & { solid?: boolean }) {
  const dark = useColorScheme() === 'dark';
  const look = dark ? LOOK.dark : LOOK.light;
  // `tint` and `interactive` only mean something to native glass.
  const { tint: _tint, interactive: _interactive, variant: _variant, ...view } = rest;
  return (
    <BlurView
      {...view}
      intensity={solid ? 0 : 55}
      tint={dark ? 'dark' : 'light'}
      style={[
        {
          borderRadius: radius,
          overflow: 'hidden',
          backgroundColor: fallbackColor ?? (solid || Platform.OS === 'android' ? look.solid : look.body),
          borderWidth: 1,
          borderColor: look.border,
          boxShadow: elevated ? look.shadow : undefined,
        },
        fallbackStyle,
        style,
      ]}
    >
      {children}
    </BlurView>
  );
}
