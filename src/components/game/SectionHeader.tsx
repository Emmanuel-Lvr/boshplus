import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { colors } from '@/theme';

export interface SectionHeaderProps {
  title: string;
  /** A Material Symbols name drawn before the title. */
  icon?: string;
  /** Small badge rendered beside the title (e.g. "Weak Areas"). */
  badge?: ReactNode;
  actionLabel?: string;
  onActionPress?: () => void;
}

export function SectionHeader({ title, icon, badge, actionLabel, onActionPress }: SectionHeaderProps) {
  return (
    <View className="flex-row items-center justify-between">
      <View className="flex-row items-center gap-1.5">
        {icon ? <Icon name={icon} size={22} color={colors.primary} /> : null}
        <Text variant="headline-sm">{title}</Text>
        {badge}
      </View>
      {actionLabel ? (
        <Pressable onPress={onActionPress} hitSlop={8} accessibilityRole="link">
          <Text variant="label-md" weight="700" className="text-primary">
            {actionLabel}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}
