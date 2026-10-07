import { Pressable, View } from 'react-native';
import Animated, { FadeOut, ZoomIn } from 'react-native-reanimated';

import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { colors } from '@/theme';

/** A small pill above the input bar that takes the student back to the newest message, shown while they are scrolled away from it. */
export function JumpToLatest({ visible, onPress }: { visible: boolean; onPress: () => void }) {
  const t = useT();
  return (
    <View pointerEvents="box-none" style={{ alignItems: 'flex-end', paddingRight: 16 }}>
      {visible ? (
        <Animated.View entering={ZoomIn.springify().damping(14)} exiting={FadeOut.duration(120)}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('tutor.jumpToLatest')}
            onPress={() => {
              haptic.tap();
              onPress();
            }}
            className="h-8 flex-row items-center gap-0.5 rounded-full bg-surface-container-lowest pl-2 pr-3"
            style={{ boxShadow: `0 2px 0 0 ${colors['outline-variant']}, 0 4px 10px rgba(24,60,230,0.12)` }}
          >
            <Icon name="arrow_downward" size={15} color={colors.primary} />
            <Text variant="label-sm" weight="800" className="text-primary">
              {t('tutor.jumpToLatest')}
            </Text>
          </Pressable>
        </Animated.View>
      ) : null}
    </View>
  );
}
