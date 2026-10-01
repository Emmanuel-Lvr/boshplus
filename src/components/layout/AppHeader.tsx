import { Image } from 'expo-image';
import { View } from 'react-native';

import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { images } from '@/assets';
import { colors } from '@/theme';

export interface AppHeaderProps {
  streak: number;
  level: number;
}

/** Brand + stat pills shown in the top bar of the main tab screens. */
export function AppHeader({ streak, level }: AppHeaderProps) {
  return (
    <>
      <View className="flex-row items-center gap-space-xs">
        <Image source={images.mascotAvatar} contentFit="contain" style={{ height: 28, width: 28 }} accessibilityLabel="BoshPlus mascot" />
        <Text variant="headline-sm" className="tracking-tight text-primary">
          BoshPlus
        </Text>
      </View>
      <View className="flex-row items-center gap-space-sm">
        <View className="flex-row items-center gap-space-xs rounded-full bg-surface-container px-space-xs py-0.5">
          <Icon name="local_fire_department" size={18} color={colors.secondary} />
          <Text variant="stats-counter" className="text-sm text-secondary">
            {streak}
          </Text>
        </View>
        <View className="flex-row items-center gap-space-xs rounded-full bg-surface-container px-space-xs py-0.5">
          <Icon name="military_tech" size={18} color={colors['secondary-container']} />
          <Text variant="label-md" className="text-on-surface">
            Lv {level}
          </Text>
        </View>
        <View className="h-8 w-8 items-center justify-center rounded-full bg-primary">
          <Icon name="person" size={18} color={colors['on-primary']} />
        </View>
      </View>
    </>
  );
}
