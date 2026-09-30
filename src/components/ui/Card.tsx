import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { colors } from '@/theme';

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
  lip = colors['surface-container-highest'],
  lipSize = 4,
  radius = 16,
  soft,
  className = '',
  style,
}: CardProps) {
  const shadows = [`0 ${lipSize}px 0 0 ${lip}`, soft].filter(Boolean).join(', ');
  return (
    <View
      className={`bg-surface-container-lowest ${className}`}
      style={[{ borderRadius: radius, boxShadow: shadows }, style]}
    >
      {children}
    </View>
  );
}
