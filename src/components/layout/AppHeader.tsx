import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';

import { StudentAvatar } from '@/components/profile/StudentAvatar';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { images } from '@/assets';
import { useUserStore } from '@/store/user';
import { colors } from '@/theme';

export interface AppHeaderProps {
  streak: number;
  level: number;
  /** When given, the round button at the right becomes a Settings gear (Profile) instead of the student's picture. */
  onOpenSettings?: () => void;
}

/** Brand + stat pills shown in the top bar of the main tab screens, with the student's picture at the right. */
export function AppHeader({ streak, level, onOpenSettings }: AppHeaderProps) {
  const router = useRouter();
  const avatar = useUserStore((s) => s.avatar);
  return (
    <>
      <View className="flex-row items-center gap-space-xs">
        <Image source={images.logo} contentFit="contain" style={{ height: 32, width: 32 }} accessibilityLabel="BoshPlus logo" />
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
        {onOpenSettings ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Settings" onPress={onOpenSettings} hitSlop={8} className="h-8 w-8 items-center justify-center rounded-full bg-primary">
            <Icon name="settings" size={18} color={colors['on-primary']} />
          </Pressable>
        ) : (
          // The student's own picture; it opens their profile.
          <Pressable accessibilityRole="button" accessibilityLabel="Your profile" onPress={() => router.navigate('/(tabs)/profile')} hitSlop={8}>
            <StudentAvatar id={avatar} size={32} />
          </Pressable>
        )}
      </View>
    </>
  );
}
