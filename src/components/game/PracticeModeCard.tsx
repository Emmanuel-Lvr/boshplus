import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { Card } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { colors } from '@/theme';

export interface PracticeModeCardProps {
  icon: string;
  tileBg: string;
  tileFg: string;
  /** Colour of the 2px bottom edge on the icon tile. */
  tileEdge: string;
  title: string;
  /** Emoji shown after the title (copy, not chrome). */
  emoji?: string;
  badge: ReactNode;
  description: string;
  footer?: ReactNode;
  onPress?: () => void;
}

/** One row in "Practice Modes": icon tile, title + badge, blurb and an optional footer. */
export function PracticeModeCard({ icon, tileBg, tileFg, tileEdge, title, emoji, badge, description, footer, onPress }: PracticeModeCardProps) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress}>
      {({ pressed }) => (
        <Card lip={colors['outline-variant']} radius={12} className="p-space-md" style={{ transform: [{ translateY: pressed ? 4 : 0 }], boxShadow: pressed ? '0 0 0 0 transparent' : `0 4px 0 0 ${colors['outline-variant']}` }}>
          <View className="flex-row items-start gap-3.5">
            <View className="h-12 w-12 items-center justify-center rounded-xl" style={{ backgroundColor: tileBg, boxShadow: `0 2px 0 0 ${tileEdge}` }}>
              <Icon name={icon} size={26} color={tileFg} />
            </View>
            <View className="min-w-0 flex-1">
              <View className="flex-row items-center justify-between gap-2">
                <View className="min-w-0 flex-1 flex-row items-center gap-1">
                  <Text variant="headline-sm" numberOfLines={1} className="shrink">
                    {title}
                  </Text>
                  {emoji ? <Text style={{ fontSize: 16 }}>{emoji}</Text> : null}
                </View>
                {badge}
              </View>
              <Text variant="body-sm" className="mt-0.5 text-on-surface-variant">
                {description}
              </Text>
              {footer}
            </View>
          </View>
        </Card>
      )}
    </Pressable>
  );
}

/** Small rounded label used as the trailing badge on a mode card. */
export function ModeBadge({ label, bg, fg, bold }: { label: string; bg: string; fg: string; bold?: boolean }) {
  return (
    <View className="rounded-full px-2 py-0.5" style={{ backgroundColor: bg, boxShadow: bold ? '0 1px 2px rgba(0,0,0,0.05)' : undefined }}>
      <Text variant="label-sm" weight={bold ? '900' : undefined} style={{ color: fg }}>
        {label}
      </Text>
    </View>
  );
}
