import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { playEvent } from '@/lib/sounds';
import { colors } from '@/theme';

/** Top bar of a page opened from another one (Settings, the Privacy Policy): a back arrow and the page's title. */
export function BackHeader({ title }: { title: string }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ paddingTop: insets.top }}>
      <View className="h-16 flex-row items-center gap-space-sm px-margin" style={{ boxShadow: '0 1px 8px rgba(0,0,0,0.04)' }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => {
            playEvent('nav.back');
            if (router.canGoBack()) router.back();
            else router.replace('/');
          }} className="h-11 w-11 items-center justify-center rounded-xl">
          <Icon name="arrow_back" size={24} color={colors['on-surface-variant']} />
        </Pressable>
        <Text variant="headline-sm" accessibilityRole="header" numberOfLines={1} className="flex-1">
          {title}
        </Text>
      </View>
    </View>
  );
}
