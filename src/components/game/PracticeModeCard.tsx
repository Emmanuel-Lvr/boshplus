import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { haptic } from '@/lib/haptics';
import { Icon } from '@/components/ui/Icon';
import { Reveal } from '@/components/ui/motion';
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
  /** Place in the grid: cards appear one after another. */
  index?: number;
}

/** One box in the "Practice Modes" grid: icon tile and badge on top, title and blurb, a ruled footer. */
export function PracticeModeCard({ icon, tileBg, tileFg, tileEdge, title, emoji, badge, description, footer, onPress, index = 0 }: PracticeModeCardProps) {
  return (
    <Reveal index={index} style={{ width: '48.5%' }}>
    <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress} onPressIn={() => onPress && haptic.tap()}>
      {({ pressed }) => (
        <View
          className="justify-between rounded-xl bg-surface-container-lowest p-3"
          style={{
            minHeight: 170,
            borderWidth: 1,
            borderColor: `${colors['outline-variant']}4D`,
            transform: [{ translateY: pressed ? 4 : 0 }],
            boxShadow: pressed ? '0 0 0 0 transparent' : `0 4px 0 0 ${colors['outline-variant']}`,
          }}
        >
          <View>
            <View className="mb-2.5 flex-row items-center justify-between gap-1">
              <View className="h-10 w-10 items-center justify-center rounded-lg" style={{ backgroundColor: tileBg, boxShadow: `0 2px 0 0 ${tileEdge}` }}>
                <Icon name={icon} size={22} color={tileFg} />
              </View>
              {badge}
            </View>
            <View className="flex-row items-center gap-1">
              <Text variant="headline-sm" numberOfLines={1} className="shrink" style={{ fontSize: 16, lineHeight: 20 }}>
                {title}
              </Text>
              {emoji ? <Text style={{ fontSize: 14 }}>{emoji}</Text> : null}
            </View>
            <Text variant="body-sm" numberOfLines={2} className="mt-1 text-on-surface-variant" style={{ fontSize: 12, lineHeight: 16 }}>
              {description}
            </Text>
          </View>
          {footer ? (
            <View className="mt-2 pt-2.5" style={{ borderTopWidth: 1, borderTopColor: `${colors['outline-variant']}33` }}>
              {footer}
            </View>
          ) : null}
        </View>
      )}
    </Pressable>
    </Reveal>
  );
}

/** Small rounded label used as the badge on a mode card. */
export function ModeBadge({ label, bg, fg, bold }: { label: string; bg: string; fg: string; bold?: boolean }) {
  return (
    <View className="rounded-full px-2 py-0.5" style={{ backgroundColor: bg, boxShadow: bold ? '0 1px 2px rgba(0,0,0,0.05)' : undefined }}>
      <Text variant="label-sm" weight={bold ? '900' : '800'} style={{ color: fg, fontSize: 11 }} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

/** Icon + short label used in a card footer. */
export function FooterStat({ icon, color, label, strong }: { icon: string; color: string; label: string; strong?: boolean }) {
  return (
    <View className="flex-row items-center gap-1">
      <Icon name={icon} size={14} color={color} />
      <Text variant="label-sm" weight={strong ? '800' : undefined} className={strong ? '' : 'text-on-surface-variant'} style={strong ? { color } : undefined} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}
