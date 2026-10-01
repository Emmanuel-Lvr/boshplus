import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';

import { images } from '@/assets';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { useUserStore } from '@/store/user';
import { colors } from '@/theme';

export interface FlowHeaderProps {
  title: string;
}

/**
 * Top bar used on full-screen flows (quiz, lesson, tutor…): back button, mascot, title,
 * streak pill and avatar. Render inside `<Screen header={…} headerPadding={8}>`.
 */
export function FlowHeader({ title }: FlowHeaderProps) {
  const router = useRouter();
  const streak = useUserStore((s) => s.streak);

  return (
    <>
      <View className="flex-row items-center gap-space-xs">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Go back"
          onPress={() => router.back()}
          className="min-h-[44px] min-w-[44px] items-center justify-center rounded-full"
        >
          <Icon name="arrow_back" size={24} color={colors['on-surface']} />
        </Pressable>
        <Image source={images.mascotAvatar} contentFit="contain" style={{ height: 28, width: 28 }} />
        <Text variant="headline-sm" numberOfLines={1} style={{ maxWidth: 160 }}>
          {title}
        </Text>
      </View>
      <View className="flex-row items-center gap-space-xs">
        <View className="flex-row items-center gap-space-xs rounded-full bg-surface-container px-space-xs py-0.5">
          <Icon name="local_fire_department" size={18} color={colors.secondary} />
          <Text variant="stats-counter" className="text-sm text-secondary">
            {streak}
          </Text>
        </View>
        <View className="h-8 w-8 items-center justify-center rounded-full bg-primary">
          <Icon name="person" size={18} color={colors['on-primary']} />
        </View>
      </View>
    </>
  );
}
