// Expo Router 57 bundles its own react-navigation layer; this is a type-only import.
import type { BottomTabBarProps } from 'expo-router/build/react-navigation/bottom-tabs';
import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { colors } from '@/theme';

/** Route name → Stitch label + Material Symbols icon. */
const TABS: Record<string, { label: string; icon: string }> = {
  index: { label: 'Home', icon: 'home' },
  learn: { label: 'Learn', icon: 'auto_stories' },
  practice: { label: 'Practice', icon: 'quiz' },
  community: { label: 'Community', icon: 'forum' },
  profile: { label: 'Profile', icon: 'account_circle' },
};

export function TabBar({ state, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();

  return (
    <BlurView
      intensity={40}
      tint="light"
      style={{
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        paddingBottom: insets.bottom,
        backgroundColor: 'rgba(252,248,255,0.8)',
        boxShadow: '0 1px 8px rgba(0,0,0,0.04)',
      }}
    >
      <View className="h-16 flex-row items-center justify-around px-space-xs">
        {state.routes.map((route, index) => {
          const tab = TABS[route.name];
          if (!tab) return null;
          const focused = state.index === index;
          const tint = focused ? colors['primary-container'] : colors['on-surface-variant'];
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={tab.label}
              onPress={() => {
                Haptics.selectionAsync();
                const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (!focused && !event.defaultPrevented) navigation.navigate(route.name);
              }}
              className="min-h-[44px] min-w-[44px] items-center justify-center px-space-xs"
            >
              <Icon name={tab.icon} size={24} color={tint} />
              <Text variant="label-sm" weight={focused ? '800' : '700'} className="mt-0.5" style={{ color: tint }}>
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </BlurView>
  );
}
