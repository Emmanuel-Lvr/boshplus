import { Pressable, View } from 'react-native';
import Animated, { FadeInUp } from 'react-native-reanimated';

import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { colors, liftOnDark } from '@/theme';

export interface Starter {
  icon: string;
  color: string;
  label: string;
  prompt: string;
}

/** Four big, tappable ways to begin, shown while the chat is empty. Tapping one asks straight away. */
export function StarterGrid({ starters, onPick }: { starters: Starter[]; onPick: (prompt: string) => void }) {
  const t = useT();
  return (
    <View className="gap-2">
      <Text variant="label-sm" weight="800" className="uppercase tracking-wider text-on-surface-variant">
        {t('tutor.starters')}
      </Text>
      <View className="flex-row flex-wrap gap-2.5">
        {starters.map((s, i) => (
          <Animated.View key={s.label} entering={FadeInUp.delay(420 + i * 70).springify().damping(16)} style={{ width: '48.5%' }}>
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
                  className="justify-between rounded-2xl bg-surface-container-lowest p-3.5"
                  style={{ height: 104, transform: [{ translateY: pressed ? 3 : 0 }], boxShadow: pressed ? undefined : `0 3px 0 0 ${colors['outline-variant']}` }}
                >
                  <View className="h-9 w-9 items-center justify-center rounded-xl" style={{ backgroundColor: `${s.color}1f` }}>
                    <Icon name={s.icon} size={20} color={liftOnDark(s.color)} />
                  </View>
                  <Text variant="label-lg" weight="800" style={{ lineHeight: 20 }}>
                    {s.label}
                  </Text>
                </View>
              )}
            </Pressable>
          </Animated.View>
        ))}
      </View>
    </View>
  );
}
