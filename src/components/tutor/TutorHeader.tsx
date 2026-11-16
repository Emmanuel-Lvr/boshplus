import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { images } from '@/assets';
import { IconBtn, Ms, T, kp } from '@/components/kit';
import { useT } from '@/i18n';

const AVATAR = 32;
/** The "online" dot: a plain green that reads on both the light and the dark header. */
const ONLINE = '#22c55e';

function ActionButton({ icon, label, onPress }: { icon: string; label: string; onPress: () => void }) {
  return <IconBtn icon={icon} label={label} onPress={onPress} />;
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
  showAvatar = true,
  onSubtitlePress,
  subtitleLabel,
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
  /** False on the empty home, where a big Ollie is drawn in the body instead (he is never on screen twice). */
  showAvatar?: boolean;
  /** When given, the name and the second line are one button (the subject and teaching style, opened to change them). */
  onSubtitlePress?: () => void;
  subtitleLabel?: string;
  onHistory: () => void;
  onNewChat: () => void;
}) {
  const router = useRouter();
  const t = useT();

  return (
    <>
      <View className="min-w-0 flex-1 flex-row items-center gap-1">
        <IconBtn icon="arrow_back" label={t('tutor.back')} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />

        {showAvatar ? (
        <View style={{ width: AVATAR, height: AVATAR }}>
            <View style={{ width: AVATAR, height: AVATAR, borderRadius: 999, overflow: 'hidden', backgroundColor: kp().violetBg }}>
              <Image source={images.tutorAvatar} contentFit="cover" style={{ width: '100%', height: '100%' }} />
            </View>
            <View style={{ position: 'absolute', right: -1, bottom: -1, width: 13, height: 13, borderRadius: 7, backgroundColor: ONLINE, borderWidth: 2, borderColor: kp().bg }} />
          </View>
        ) : null}

        <Pressable accessibilityRole={onSubtitlePress ? 'button' : undefined} accessibilityLabel={onSubtitlePress ? subtitleLabel : undefined} disabled={!onSubtitlePress} onPress={onSubtitlePress} className={`min-h-[44px] min-w-0 flex-1 justify-center ${showAvatar ? 'pl-1.5' : 'pl-1'}`}>
          <T k="lbl" numberOfLines={1}>
            {t('tutor.name')}
          </T>
          {/* Changes to "typing…" and back, announced politely to screen readers. */}
          <Animated.View key={typing ? `typing-${status ?? ''}` : 'subtitle'} entering={FadeIn.duration(180)}>
            <View className="flex-row items-center gap-0.5">
              <T k="tag" numberOfLines={1} accessibilityLiveRegion="polite" color={kp().violetInk} style={{ flexShrink: 1 }}>
                {typing ? (status ?? t('tutor.typing')) : subtitle}
              </T>
              {onSubtitlePress ? <Ms name="expand_more" size={18} color={kp().violetInk} /> : null}
            </View>
          </Animated.View>
        </Pressable>
      </View>

      <View className="flex-row items-center">
        {hasHistory ? <ActionButton icon="history" label={t('tutor.historyOpen')} onPress={onHistory} /> : null}
        {canStartNew ? <ActionButton icon="add_comment" label={t('tutor.newChat')} onPress={onNewChat} /> : null}
      </View>
    </>
  );
}
