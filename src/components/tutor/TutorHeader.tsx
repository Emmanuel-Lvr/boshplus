import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { images } from '@/assets';
import { IconBtn, Ms, T } from '@/components/kit';
import { useT } from '@/i18n';

import { quiet } from './quiet';
import { SubjectPic } from './SubjectMark';

const AVATAR = 36;

/** What Ollie is doing, as the header shows it: his pose (the second line says it in words). */
export type TutorMood = 'idle' | 'listening' | 'thinking' | 'building' | 'reading' | 'oops';
const POSE: Record<TutorMood, number> = {
  idle: images.tutorAvatar,
  listening: images.voice,
  thinking: images.thinking,
  building: images.tutor,
  reading: images.reading,
  oops: images.oops,
};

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
  mood = 'idle',
  subjectId,
}: {
  /** The chat's subject, for its picture in the home's pill. */
  subjectId?: string;
  /** His pose. */
  mood?: TutorMood;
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
            <View style={{ width: AVATAR, height: AVATAR, borderRadius: 999, overflow: 'hidden', backgroundColor: quiet().bubble }}>
              <Image source={POSE[mood]} contentFit="cover" contentPosition="top" transition={180} style={{ width: '100%', height: '100%' }} accessibilityIgnoresInvertColors />
            </View>
          </View>
        ) : null}

        <Pressable accessibilityRole={onSubtitlePress ? 'button' : undefined} accessibilityLabel={onSubtitlePress ? subtitleLabel : undefined} disabled={!onSubtitlePress} onPress={onSubtitlePress} className={`min-h-[44px] min-w-0 flex-1 justify-center ${showAvatar ? 'pl-1.5' : 'pl-1'}`}>
          <T w="800" size={16} numberOfLines={1}>
            {t('tutor.name')}
          </T>
          {/* Changes to "typing…" and back, announced politely to screen readers. */}
          <Animated.View key={typing ? `typing-${status ?? ''}` : 'subtitle'} entering={FadeIn.duration(180)}>
            {/* On the empty home (no avatar) the line is a soft pill with the subject's picture. */}
            <View
              className="flex-row items-center gap-1"
              style={showAvatar ? undefined : { alignSelf: 'flex-start', marginTop: 2, paddingLeft: 4, paddingRight: 6, paddingVertical: 2, borderRadius: 999, backgroundColor: quiet().accentSoft }}
            >
              {showAvatar ? null : <SubjectPic subjectId={subjectId} size={18} />}
              <T k="sm" w="700" numberOfLines={1} accessibilityLiveRegion="polite" color={quiet().accentInk} style={{ flexShrink: 1 }}>
                {typing ? (status ?? t('tutor.typing')) : subtitle}
              </T>
              {onSubtitlePress && !typing ? <Ms name="expand_more" size={16} color={quiet().accentInk} /> : null}
            </View>
          </Animated.View>
        </Pressable>
      </View>

      <View className="flex-row items-center">
        {hasHistory ? <ActionButton icon="history" label={t('tutor.historyOpen')} onPress={onHistory} /> : null}
        {canStartNew ? <ActionButton icon="edit_square" label={t('tutor.newChat')} onPress={onNewChat} /> : null}
      </View>
    </>
  );
}
