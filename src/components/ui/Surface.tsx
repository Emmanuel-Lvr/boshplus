import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { kp } from '@/components/kit/palette';

export interface SurfaceProps {
  children: ReactNode;
  /** Soft elevation level from the Stitch screens (`shadow-sm` / `shadow-md`). */
  elevation?: 'none' | 'sm' | 'md';
  /** Tailwind classes; defaults give the white `rounded-xl p-space-md` content card. */
  className?: string;
  style?: StyleProp<ViewStyle>;
}


/** White content card with a soft shadow (as opposed to `Card`, which has the tactile lip). */
export function Surface({ children, elevation = 'md', className = 'p-space-md', style }: SurfaceProps) {
  const p = kp();
  const lip = elevation === 'none' ? undefined : `0 4px 0 0 ${p.line}`;
  return (
    <View className={className.replace(/\b(bg-surface-container-lowest|rounded-xl|rounded-2xl|rounded-3xl|rounded-\[\d+px\])\b/g, '')} style={[{ borderRadius: 22, borderWidth: 1.5, borderColor: p.line, ...(/\bbg-(?!surface-container-lowest\b)/.test(className) ? null : { backgroundColor: p.card }), marginBottom: lip ? 4 : 0, boxShadow: lip }, style]}>
      {children}
    </View>
  );
}
