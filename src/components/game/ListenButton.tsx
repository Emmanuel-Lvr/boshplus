import { ActivityIndicator, Pressable } from 'react-native';

import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { useT } from '@/i18n';
import type { SpeakState } from '@/lib/speech';
import { colors } from '@/theme';

/**
 * The control for reading something aloud. At rest it is a quiet speaker; while the voice is being made or is speaking it becomes a
 * solid, labelled "Stop" button, so stopping is never a guess. Tapping it in either state does the one obvious thing.
 */
export function ListenButton({ state, onPress, size = 44, quiet = false }: { state: SpeakState; onPress: () => void; size?: number; quiet?: boolean }) {
  const t = useT();
  const active = state !== 'idle';
  const fg = active ? colors['on-primary'] : colors['on-surface-variant'];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={active ? t('tutor.stopListening') : t('tutor.listen')}
      accessibilityState={{ selected: active, busy: state === 'loading' }}
      hitSlop={4}
      onPress={onPress}
      className="flex-row items-center justify-center rounded-full"
      style={{
        height: size,
        minWidth: size,
        paddingHorizontal: active ? 14 : 0,
        gap: 6,
        backgroundColor: active ? colors.primary : quiet ? 'transparent' : colors['surface-container'],
      }}
    >
      {state === 'loading' ? <ActivityIndicator size="small" color={fg} /> : <Icon name={active ? 'stop' : 'volume_up'} size={size > 40 ? 22 : 20} color={quiet && !active ? colors.outline : fg} />}
      {active ? (
        <Text variant="label-md" weight="800" style={{ color: fg }}>
          {t('tutor.stopListening')}
        </Text>
      ) : null}
    </Pressable>
  );
}
