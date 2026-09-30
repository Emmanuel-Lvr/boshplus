import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { Text } from '@/components/ui/Text';

export interface SectionHeaderProps {
  title: string;
  /** Small badge rendered beside the title (e.g. "Weak Areas"). */
  badge?: ReactNode;
  actionLabel?: string;
  onActionPress?: () => void;
}

export function SectionHeader({ title, badge, actionLabel, onActionPress }: SectionHeaderProps) {
  return (
    <View className="flex-row items-center justify-between">
      <View className="flex-row items-center gap-1.5">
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
