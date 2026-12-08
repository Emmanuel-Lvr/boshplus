import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { kp } from '@/components/kit/palette';

export interface CardProps {
  children: ReactNode;
  /** Colour of the solid 3–4px bottom "lip" (Stitch: `shadow-[0_4px_0_0_#e2dfff]`). */
  lip?: string;
  lipSize?: 3 | 4;
  radius?: number;
  /** Extra soft shadow layered on top of the lip (hero cards). */
  soft?: string;
  className?: string;
  style?: StyleProp<ViewStyle>;
}

export function Card({
  children,
  lip,
  lipSize = 4,
  radius = 22,
  soft,
  className = '',
  style,
}: CardProps) {
  const p = kp();
  const shadows = [`0 ${lipSize}px 0 0 ${lip ?? p.line}`, soft].filter(Boolean).join(', ');
  return (
    <View
      className={className}
      style={[{ borderRadius: radius, borderWidth: 1.5, borderColor: p.line, backgroundColor: p.card, marginBottom: lipSize, boxShadow: shadows }, style]}
    >
      {children}
    </View>
  );
}
