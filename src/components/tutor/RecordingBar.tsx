import { Pressable } from 'react-native';
import Animated, { FadeIn, FadeOut, ZoomIn } from 'react-native-reanimated';

import { Icon } from '@/components/ui/Icon';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { colors } from '@/theme';
import { Waveform } from './Waveform';

function RoundButton({ icon, label, onPress, primary }: { icon: string; label: string; onPress: () => void; primary?: boolean }) {
  return (
    <Animated.View entering={ZoomIn.springify().damping(12)}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        hitSlop={4}
        onPress={() => {
          haptic.tap();
          onPress();
        }}
        className="h-10 w-10 items-center justify-center rounded-full"
        style={{ backgroundColor: primary ? colors['primary-container'] : colors['surface-container-high'], boxShadow: primary ? `0 3px 0 0 ${colors.primary}` : undefined }}
      >
        <Icon name={icon} size={20} color={primary ? colors['on-primary'] : colors['on-surface-variant']} />
      </Pressable>
    </Animated.View>
  );
}

/**
 * The input bar while a voice note is being recorded: ✕ throws the recording away, the middle shows the time and the
 * level of the student's voice, and ✓ finishes and turns it into text.
 */
export function RecordingBar({ getLevel, onCancel, onDone }: { getLevel: () => number | undefined; onCancel: () => void; onDone: () => void }) {
  const t = useT();
  return (
    <Animated.View entering={FadeIn.duration(150)} exiting={FadeOut.duration(100)} className="min-w-0 flex-1 flex-row items-center gap-1">
      <RoundButton icon="close" label={t('tutor.discardRecording')} onPress={onCancel} />
      <Waveform getLevel={getLevel} />
      <RoundButton icon="check" label={t('tutor.finishRecording')} onPress={onDone} primary />
    </Animated.View>
  );
}
