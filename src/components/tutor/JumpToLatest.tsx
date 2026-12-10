import { Pressable, View } from 'react-native';
import Animated, { FadeOut, ZoomIn } from 'react-native-reanimated';

import { Icon } from '@/components/ui/Icon';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';

import { quiet } from './quiet';

/**
 * A small round arrow above the input bar that takes the student back to the newest message, shown while they are scrolled
 * away from it.
 */
export function JumpToLatest({ visible, onPress }: { visible: boolean; onPress: () => void }) {
  const t = useT();
  return (
    <View pointerEvents="box-none" style={{ alignItems: 'center' }}>
      {visible ? (
        <Animated.View entering={ZoomIn.springify().damping(14)} exiting={FadeOut.duration(120)}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('tutor.jumpToLatest')}
            onPress={() => {
              haptic.tap();
              onPress();
            }}
            style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: quiet().line, backgroundColor: quiet().page, boxShadow: '0 2px 8px rgba(0,0,0,0.08)' }}
          >
            <Icon name="arrow_downward" size={18} color={quiet().text} />
          </Pressable>
        </Animated.View>
      ) : null}
    </View>
  );
}
