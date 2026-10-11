import { isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';
import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/**
 * Whether this phone can draw Apple's Liquid Glass: iOS 26 or later, an app built with the iOS 26 SDK that has not
 * opted out through `UIDesignRequiresCompatibility`, and an OS build that actually has the API (some iOS 26 betas
 * do not). Wrapped so an old development build without the native module falls back instead of crashing. (The
 * module caches its own answers, so asking again is free.)
 */
export function liquidGlassSupported(): boolean {
  try {
    return isLiquidGlassAvailable() && isGlassEffectAPIAvailable();
  } catch {
    return false;
  }
}

/** True when native Liquid Glass can be used right now: supported, and Reduce Transparency is off (it is live, so toggling it takes effect at once). */
export function useNativeGlass(): boolean {
  const canUse = liquidGlassSupported();
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (!canUse) return;
    let alive = true;
    AccessibilityInfo.isReduceTransparencyEnabled().then(
      (on) => alive && setReduced(on),
      () => {},
    );
    const sub = AccessibilityInfo.addEventListener('reduceTransparencyChanged', setReduced);
    return () => {
      alive = false;
      sub.remove();
    };
  }, [canUse]);
  return canUse && !reduced;
}
