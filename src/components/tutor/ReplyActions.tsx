import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { useT } from '@/i18n';
import { track } from '@/lib/analytics';
import { haptic } from '@/lib/haptics';
import { speak, stopSpeaking } from '@/lib/speech';
import { useSettingsStore } from '@/store/settings';
import { colors } from '@/theme';

/** Under each of Professor Ollie's replies: read it aloud, and say whether it helped (kept on the phone). */
export function ReplyActions({ text, rating, onRate }: { text: string; rating?: 'up' | 'down'; onRate: (rating: 'up' | 'down' | undefined) => void }) {
  const t = useT();
  const language = useSettingsStore((s) => s.language);
  const [speaking, setSpeaking] = useState(false);

  // Leaving the screen mid-sentence stops the voice.
  useEffect(() => () => stopSpeaking(), []);

  const toggleListen = () => {
    if (speaking) {
      stopSpeaking();
      return;
    }
    setSpeaking(true);
    track('tutor_listen');
    speak(text, language, () => setSpeaking(false));
  };

  const rate = (value: 'up' | 'down') => {
    haptic.select();
    const next = rating === value ? undefined : value;
    onRate(next);
    if (next) track('tutor_rating', { rating: next });
  };

  return (
    <View className="flex-row items-center gap-1.5">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={speaking ? t('tutor.stopListening') : t('tutor.listen')}
        onPress={toggleListen}
        className="flex-row items-center gap-1 rounded-full px-2.5 py-1"
        style={{ backgroundColor: speaking ? colors['primary-fixed'] : colors['surface-container'] }}
      >
        <Icon name={speaking ? 'stop' : 'volume_up'} size={15} color={speaking ? colors.primary : colors['on-surface-variant']} />
        <Text variant="label-sm" style={{ color: speaking ? colors.primary : colors['on-surface'] }}>
          {speaking ? t('tutor.stopListening') : t('tutor.listen')}
        </Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected: rating === 'up' }}
        accessibilityLabel={t('tutor.helpful')}
        onPress={() => rate('up')}
        className="flex-row items-center gap-1 rounded-full px-2.5 py-1"
        style={{ backgroundColor: rating === 'up' ? colors['primary-fixed'] : colors['surface-container'] }}
      >
        <Text style={{ fontSize: 12 }}>👍</Text>
        <Text variant="label-sm" style={{ color: rating === 'up' ? colors.primary : colors['on-surface'] }}>
          {t('tutor.helpful')}
        </Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected: rating === 'down' }}
        accessibilityLabel={t('tutor.confusing')}
        onPress={() => rate('down')}
        className="flex-row items-center gap-1 rounded-full px-2.5 py-1"
        style={{ backgroundColor: rating === 'down' ? colors['error-container'] : colors['surface-container'] }}
      >
        <Text style={{ fontSize: 12 }}>👎</Text>
        <Text variant="label-sm">{t('tutor.confusing')}</Text>
      </Pressable>
    </View>
  );
}
