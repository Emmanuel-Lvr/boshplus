import { GlassView } from 'expo-glass-effect';

import { FallbackSurface } from './fallback';
import type { GlassSurfaceProps } from './types';
import { liquidGlassSupported, useNativeGlass } from './useNativeGlass';

/**
 * A surface that is Apple's real Liquid Glass (a `UIGlassEffect` view, through expo-glass-effect) on iOS 26 and later,
 * and the translucent blur fallback on older iOS or while Reduce Transparency is on. Use it for floating controls,
 * never behind lesson text, questions or long forms.
 */
export function GlassSurface({ radius = 24, variant = 'regular', tint, interactive = false, fallbackColor, fallbackStyle, elevated, style, children, ...rest }: GlassSurfaceProps) {
  const native = useNativeGlass();
  // Glass is supported but not in use only while Reduce Transparency is on: then the fallback is near-opaque.
  if (!native) {
    return (
      <FallbackSurface {...rest} radius={radius} fallbackColor={fallbackColor} fallbackStyle={fallbackStyle} elevated={elevated} solid={liquidGlassSupported()} style={style}>
        {children}
      </FallbackSurface>
    );
  }
  return (
    <GlassView {...rest} glassEffectStyle={variant} tintColor={tint} isInteractive={interactive} style={[{ borderRadius: radius, overflow: 'hidden' }, style]}>
      {children}
    </GlassView>
  );
}
