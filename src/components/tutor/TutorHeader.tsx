import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { images } from '@/assets';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { useT } from '@/i18n';
import { colors } from '@/theme';

const AVATAR = 40;
/** The "online" dot: a plain green that reads on both the light and the dark header. */
const ONLINE = '#22c55e';

function ActionButton({ icon, label, onPress }: { icon: string; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} className="min-h-[44px] min-w-[44px] items-center justify-center rounded-full">
      <Icon name={icon} size={24} color={colors['on-surface']} />
    </Pressable>
  );
}

/**
 * The top bar of the AI tutor: back, Professor Ollie's avatar with a small "online" dot, his name, and a second line that
 * says what he is working on (the student's level and subject) or "typing…" while he is answering. History and New chat
 * sit on the right when there is something to open or start over from. Render inside `<Screen header={…} headerPadding={8}>`.
 */
export function TutorHeader({
  subtitle,
  typing,
  status,
  hasHistory,
  canStartNew,
  onHistory,
  onNewChat,
}: {
  subtitle: string;
  /** Professor Ollie is writing an answer. */
  typing: boolean;
  /** What he is doing while typing ("Reading your question…"); "typing…" when not given. */
  status?: string;
  hasHistory: boolean;
  canStartNew: boolean;
  onHistory: () => void;
  onNewChat: () => void;
}) {
  const router = useRouter();
  const t = useT();

  return (
    <>
      <View className="min-w-0 flex-1 flex-row items-center gap-1">
        <Pressable accessibilityRole="button" accessibilityLabel={t('tutor.back')} onPress={() => router.back()} className="min-h-[44px] min-w-[44px] items-center justify-center rounded-full">
          <Icon name="arrow_back" size={24} color={colors['on-surface']} />
        </Pressable>

        <View style={{ width: AVATAR, height: AVATAR }}>
          <View className="overflow-hidden rounded-full bg-surface-container-high" style={{ width: AVATAR, height: AVATAR, borderWidth: 2, borderColor: colors['primary-fixed'] }}>
            <Image source={images.tutorAvatar} contentFit="cover" style={{ width: '100%', height: '100%' }} />
          </View>
          <View style={{ position: 'absolute', right: -1, bottom: -1, width: 13, height: 13, borderRadius: 7, backgroundColor: ONLINE, borderWidth: 2, borderColor: colors.surface }} />
        </View>

        <View className="min-w-0 flex-1 pl-1.5">
          <Text variant="label-lg" weight="800" numberOfLines={1}>
            {t('tutor.name')}
          </Text>
          {/* Changes to "typing…" and back, announced politely to screen readers. */}
          <Animated.View key={typing ? `typing-${status ?? ''}` : 'subtitle'} entering={FadeIn.duration(180)}>
            <Text variant="label-sm" weight={typing ? '800' : '600'} numberOfLines={1} accessibilityLiveRegion="polite" style={{ color: typing ? colors.primary : colors['on-surface-variant'] }}>
              {typing ? (status ?? t('tutor.typing')) : subtitle}
            </Text>
          </Animated.View>
        </View>
      </View>

      <View className="flex-row items-center">
        {hasHistory ? <ActionButton icon="history" label={t('tutor.historyOpen')} onPress={onHistory} /> : null}
        {canStartNew ? <ActionButton icon="add_comment" label={t('tutor.newChat')} onPress={onNewChat} /> : null}
      </View>
    </>
  );
}
