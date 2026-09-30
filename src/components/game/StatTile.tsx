import { View } from 'react-native';

import { Card } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';

export interface StatTileProps {
  icon: string;
  iconColor: string;
  value: string;
  label: string;
}

/** Compact streak / rank / XP tile from the Home status row. */
export function StatTile({ icon, iconColor, value, label }: StatTileProps) {
  return (
    <Card lipSize={3} radius={12} className="flex-1 flex-row items-center gap-1.5 px-3 py-2">
      <Icon name={icon} size={20} color={iconColor} />
      <View className="min-w-0 flex-1">
        {/* Stitch renders the value at the full 20px stats-counter size; shrink-to-fit avoids the "12-d…" truncation. */}
        <Text variant="stats-counter" weight="800" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
          {value}
        </Text>
        <Text
          variant="label-sm"
          weight="700"
          numberOfLines={1}
          className="uppercase text-on-surface-variant"
          style={{ fontSize: 10, lineHeight: 12, letterSpacing: 0.6 }}
        >
          {label}
        </Text>
      </View>
    </Card>
  );
}
