import { View } from 'react-native';

import { Icon } from './Icon';
import { Text, type TextProps } from './Text';

export interface PillProps {
  label: string;
  /** Tailwind classes for the container, e.g. `bg-secondary-container rounded-full px-2.5 py-1`. */
  className?: string;
  /** Tailwind text-colour class, e.g. `text-on-secondary-container`. */
  textClassName?: string;
  /** Hex colour for the icon (icons are not styled through Tailwind). */
  iconColor?: string;
  icon?: string;
  iconSize?: number;
  variant?: TextProps['variant'];
  weight?: TextProps['weight'];
  uppercase?: boolean;
  textStyle?: TextProps['style'];
}

/** Small rounded label with an optional leading icon — used for XP chips, subject tags, status badges. */
export function Pill({
  label,
  className = '',
  textClassName = '',
  icon,
  iconColor,
  iconSize = 14,
  variant = 'label-sm',
  weight,
  uppercase,
  textStyle,
}: PillProps) {
  return (
    // One line and never wider than its container: with a large font setting a long tag ends in "…" instead of spilling out of its card.
    <View className={`max-w-full flex-row items-center self-start ${className}`}>
      {icon ? <Icon name={icon} size={iconSize} color={iconColor} /> : null}
      <Text variant={variant} weight={weight} numberOfLines={1} className={`shrink ${uppercase ? 'uppercase' : ''} ${textClassName}`} style={textStyle}>
        {icon ? ` ${label}` : label}
      </Text>
    </View>
  );
}
