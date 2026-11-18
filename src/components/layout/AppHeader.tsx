import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Pressable, useWindowDimensions, View } from 'react-native';

import { NotificationBell } from '@/components/layout/NotificationBell';
import { StudentAvatar } from '@/components/profile/StudentAvatar';
import { Icon } from '@/components/ui/Icon';
import { GameIcon } from '@/components/ui/GameIcon';
import { Text } from '@/components/ui/Text';
import { images } from '@/assets';
import { useUserStore } from '@/store/user';
import { colors } from '@/theme';

export interface AppHeaderProps {
  streak: number;
  level: number;
  /** When given, the round button at the right becomes a Settings gear (Profile) instead of the student's picture. */
  onOpenSettings?: () => void;
  /** Home already gives these stats prominent space in its first card, so its header can stay focused on navigation. */
  showStats?: boolean;
  /** Adds the notifications bell (an inbox with a count of what has not been opened). */
  showBell?: boolean;
  /** The magnifying glass that opens Search (lessons, topics and videos). */
  showSearch?: boolean;
}

/** Brand + stat pills shown in the top bar of the main tab screens, with the student's picture at the right. */
export function AppHeader({ streak, level, onOpenSettings, showStats = true, showBell = false, showSearch = true }: AppHeaderProps) {
  const router = useRouter();
  const avatar = useUserStore((s) => s.avatar);
  // The brand, two stat pills, Search and the picture need about 390 pt: on a narrower phone, or with a large font setting, the
  // pills go (the screens that show them carry the same numbers in their content).
  const { width, fontScale } = useWindowDimensions();
  const roomForStats = width >= 390 && fontScale <= 1.15;
  return (
    <>
      <View className="flex-row items-center gap-space-xs">
        <Image source={images.logo} contentFit="contain" style={{ height: 32, width: 32 }} accessibilityLabel="BoshPlus logo" />
        <Text variant="headline-sm" className="tracking-tight text-primary">
          BoshPlus
        </Text>
      </View>
      <View className="flex-row items-center gap-space-sm">
        {showStats && roomForStats ? (
          <>
            <View accessible accessibilityLabel={`${streak}-day streak`} className="flex-row items-center gap-space-xs rounded-full bg-surface-container px-space-xs py-0.5">
              <GameIcon name="local_fire_department" size={18} />
              <Text variant="stats-counter" className="text-sm text-secondary">
                {streak}
              </Text>
            </View>
            <View accessible accessibilityLabel={`Level ${level}`} className="flex-row items-center gap-space-xs rounded-full bg-surface-container px-space-xs py-0.5">
              <Icon name="military_tech" size={18} color={colors['secondary-container']} />
              <Text variant="label-md" className="text-on-surface">
                Lv {level}
              </Text>
            </View>
          </>
        ) : null}
        {showSearch ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Search" onPress={() => router.push('/search' as never)} hitSlop={8} className="h-9 w-9 items-center justify-center rounded-full bg-surface-container">
            <Icon name="search" size={20} color={colors['on-surface']} />
          </Pressable>
        ) : null}
        {showBell ? <NotificationBell /> : null}
        {onOpenSettings ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Settings" onPress={onOpenSettings} hitSlop={8} className="h-10 w-10 items-center justify-center rounded-full bg-primary">
            <Icon name="settings" size={18} color={colors['on-primary']} />
          </Pressable>
        ) : (
          // The student's own picture; it opens their profile.
          <Pressable accessibilityRole="button" accessibilityLabel="Your profile" onPress={() => router.navigate('/(tabs)/profile')} hitSlop={6} className="h-10 w-10 items-center justify-center">
            <StudentAvatar id={avatar} size={36} />
          </Pressable>
        )}
      </View>
    </>
  );
}
