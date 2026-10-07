import { Pressable, View } from 'react-native';
import Animated, { FadeInUp } from 'react-native-reanimated';

import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { haptic } from '@/lib/haptics';
import { colors, liftOnDark } from '@/theme';

export interface Starter {
  icon: string;
  color: string;
  label: string;
  prompt: string;
}

/** Four simple ways to begin, shown while the chat is empty. Tapping one asks straight away. */
export function StarterGrid({ starters, onPick }: { starters: Starter[]; onPick: (prompt: string) => void }) {
  return (
    <View className="flex-row flex-wrap gap-2.5">
      {starters.map((s, i) => (
        <Animated.View key={s.label} entering={FadeInUp.delay(280 + i * 60).springify().damping(16)} style={{ width: '48.5%' }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={s.label}
            onPress={() => {
              haptic.tap();
              onPick(s.prompt);
            }}
          >
            {({ pressed }) => (
              <View
                className="flex-row items-center gap-2.5 rounded-2xl bg-surface-container-lowest px-3 py-3"
                style={{ minHeight: 60, transform: [{ translateY: pressed ? 3 : 0 }], boxShadow: pressed ? undefined : `0 3px 0 0 ${colors['outline-variant']}` }}
              >
                <View className="h-9 w-9 items-center justify-center rounded-xl" style={{ backgroundColor: `${s.color}1f` }}>
                  <Icon name={s.icon} size={20} color={liftOnDark(s.color)} />
                </View>
                <Text variant="label-lg" weight="800" className="min-w-0 flex-1" style={{ lineHeight: 19 }}>
                  {s.label}
                </Text>
              </View>
            )}
          </Pressable>
        </Animated.View>
      ))}
    </View>
  );
}
