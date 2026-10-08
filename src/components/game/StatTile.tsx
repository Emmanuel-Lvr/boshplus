import { View } from 'react-native';

import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';

export interface StatTileProps {
  icon: string;
  iconColor: string;
  /** The tile's tint as an `r,g,b` triple: it colours the background, the outline and the bottom edge. */
  tint: string;
  value: string;
  label: string;
  /** Colour of the small line under the value. */
  labelColor: string;
}

/** One of the three tinted stat cards under Ollie's greeting: streak, rank and XP. */
export function StatTile({ icon, iconColor, tint, value, label, labelColor }: StatTileProps) {
  return (
    <View
      accessible
      accessibilityLabel={`${value}. ${label}`}
      className="flex-1 items-center gap-1 px-1.5 py-3.5"
      style={{ borderRadius: 18, backgroundColor: `rgba(${tint},0.10)`, borderWidth: 2, borderColor: `rgba(${tint},0.28)`, boxShadow: `0 3px 0 0 rgba(${tint},0.28)` }}
    >
      <Icon name={icon} size={28} color={iconColor} />
      {/* Shrink-to-fit keeps a long rank title or a big XP total on one line. */}
      <Text variant="stats-counter" weight="800" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ fontSize: 19, lineHeight: 24 }}>
        {value}
      </Text>
      <Text variant="label-sm" weight="800" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} className="uppercase" style={{ color: labelColor, letterSpacing: 0.5 }}>
        {label}
      </Text>
    </View>
  );
}
