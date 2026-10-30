import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { shadowMd, shadowSm } from '@/theme';

export interface SurfaceProps {
  children: ReactNode;
  /** Soft elevation level from the Stitch screens (`shadow-sm` / `shadow-md`). */
  elevation?: 'none' | 'sm' | 'md';
  /** Tailwind classes; defaults give the white `rounded-xl p-space-md` content card. */
  className?: string;
  style?: StyleProp<ViewStyle>;
}

const SHADOW = { none: undefined, sm: shadowSm, md: shadowMd } as const;

/** White content card with a soft shadow (as opposed to `Card`, which has the tactile lip). */
export function Surface({ children, elevation = 'md', className = 'bg-surface-container-lowest rounded-xl p-space-md', style }: SurfaceProps) {
  return (
    <View className={className} style={[{ boxShadow: SHADOW[elevation] }, style]}>
      {children}
    </View>
  );
}
