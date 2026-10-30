import { Image } from 'expo-image';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { haptic } from '@/lib/haptics';
import { playSound } from '@/lib/sounds';
import { images } from '@/assets';
import { FlowHeader } from '@/components/layout/FlowHeader';
import { Screen } from '@/components/layout/Screen';
import { ListenButton } from '@/components/game/ListenButton';
import { Block } from '@/components/lesson/LessonBlocks';
import { VideoCard } from '@/components/lesson/VideoCard';
import { videosFor } from '@/content/videos';
import { Icon } from '@/components/ui/Icon';
import { PopIn, Reveal } from '@/components/ui/motion';
import { SegmentedProgress } from '@/components/ui/SegmentedProgress';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { findLesson } from '@/content';
import { lessonHelpPrompt } from '@/data/tutor-handoff';
import { useListen } from '@/hooks/use-listen';
import { useT } from '@/i18n';
import { lessonForSpeech } from '@/lib/speech-text';
import { openTutorWith } from '@/lib/tutor-handoff';
import { useSettingsStore } from '@/store/settings';
import { useAcademicPath } from '@/store/academic';
import { useUserStore } from '@/store/user';
import { colors, glass, shadowSm } from '@/theme';
import { useStudyTimer } from '@/lib/useStudyTimer';

type Completion = 'idle' | 'completing' | 'done';

export default function LessonScreen() {
  // Time spent here counts towards the student's study time.
  useStudyTimer();
  const router = useRouter();
  const t = useT();
  const language = useSettingsStore((st) => st.language);
  const { id } = useLocalSearchParams<{ id?: string }>();
  const path = useAcademicPath();
  // A lesson id from another academic path is simply not found.
  const ref = findLesson(path, id);
  // Reads the lesson aloud with the student's chosen voice, and stops by itself when the screen is left.
  const listen = useListen('lesson');
  const [completion, setCompletion] = useState<Completion>('idle');
  const completeLesson = useUserStore((s) => s.completeLesson);
  // Read once on entry: a lesson pays out the first time only.
  const [alreadyDone] = useState(() => useUserStore.getState().lessonsDone.includes(id ?? ''));
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  // Opened without a valid lesson (for example a stale link): go to the path.
  if (!ref) return <Redirect href="/(tabs)/learn" />;
  const { lesson, unit, numberInUnit } = ref;
  const inUnit = unit.lessons.length;
  // The lessons before this one, plus this one once it is finished: a lesson just opened is not shown as done.
  const doneInUnit = numberInUnit - 1 + (completion === 'idle' ? 0 : 1);

  const onComplete = () => {
    if (completion !== 'idle') return;
    // The lesson is done: the voice stops rather than talking on over the reward.
    listen.stop();
    completeLesson(lesson.id, lesson.xp, path);
    haptic.success();
    playSound('complete');
    setCompletion('completing');
    timers.current.push(
      setTimeout(() => {
        setCompletion('done');
        timers.current.push(setTimeout(() => router.replace({ pathname: '/quiz', params: { lesson: lesson.id } }), 900));
      }, 600),
    );
  };

  return (
    <Screen
      tabBar={false}
      headerPadding={8}
      header={<FlowHeader title="Lesson View" />}
      belowHeader={
        <View className="gap-space-xs px-margin py-space-sm" style={{ backgroundColor: glass(0.95), boxShadow: shadowSm }}>
          <View className="flex-row items-center justify-between gap-space-sm">
            <View className="flex-1 gap-1 px-1">
              <View className="flex-row items-center justify-between">
                <Text variant="label-sm" weight="700">
                  Lesson {numberInUnit} of {inUnit}
                </Text>
                <Text variant="label-sm" weight="800" className="text-outline">
                  {Math.round((doneInUnit / inUnit) * 100)}% of unit
                </Text>
              </View>
              <SegmentedProgress total={inUnit} filled={doneInUnit} />
            </View>
            <View className="flex-row items-center gap-space-xs">
              <ListenButton state={listen.state} size={40} onPress={() => listen.toggle(lessonForSpeech(lesson))} />
            </View>
          </View>
        </View>
      }
      footerBlur
      footerBackground={glass(0.8)}
      footerShadow="0 -4px 16px rgba(0,0,0,0.06)"
      footer={
        <View className="w-full max-w-xl gap-2 self-center px-margin py-3">
          {completion === 'done' ? (
            <PopIn>
              <View className="h-[52px] flex-row items-center justify-center gap-space-xs rounded-xl" style={{ backgroundColor: colors['secondary-container'] }}>
                <Icon name="celebration" size={22} color={colors['on-secondary-container']} />
                <Text variant="label-lg" className="text-on-secondary-container">
                  {alreadyDone ? 'Lesson complete! Moving to Quiz...' : `+${lesson.xp} XP Earned! Moving to Quiz...`}
                </Text>
              </View>
            </PopIn>
          ) : completion === 'completing' ? (
            <View className="h-[52px] flex-row items-center justify-center gap-space-xs rounded-xl bg-primary">
              <ActivityIndicator color={colors['on-primary']} />
              <Text variant="label-lg" className="text-on-primary">
                Completing...
              </Text>
            </View>
          ) : (
            <TactileButton
              label={alreadyDone ? 'Practise This Lesson Again' : `Complete Lesson & Earn +${lesson.xp} XP`}
              tone="pill"
              size="lg"
              radius={12}
              edgeColor={colors['on-primary-fixed-variant']}
              trailingIcon="arrow_forward"
              labelWeight="800"
              onPress={onComplete}
            />
          )}
        </View>
      }
    >
      <View className="w-full max-w-xl gap-space-lg self-center px-margin pt-space-md">
        <View className="flex-row items-center gap-space-sm">
          <View className="min-w-0 flex-1 gap-space-xs">
            <View className="self-start rounded-full bg-surface-container-highest px-2.5 py-1">
              <Text variant="label-sm" className="uppercase tracking-wider text-primary">
                {ref.course.subject} · {unit.title}
              </Text>
            </View>
            <Text variant="headline-lg-mobile">{lesson.title}</Text>
            <View className="flex-row items-center gap-space-md">
              <View className="flex-row items-center gap-1">
                <Icon name="schedule" size={16} color={colors.outline} />
                <Text variant="label-md" className="text-outline">
                  {lesson.minutes} min read
                </Text>
              </View>
              <View className="flex-row items-center gap-1">
                <Icon name="bolt" size={16} color={colors.secondary} />
                <Text variant="label-md" weight="700" className="text-secondary">
                  {alreadyDone ? 'XP already earned' : `+${lesson.xp} XP upon completion`}
                </Text>
              </View>
            </View>
          </View>
          <Image source={images.reading} contentFit="contain" style={{ width: 72, height: 82 }} accessibilityLabel="Ollie reading" />
        </View>

        {videosFor(lesson.id).map((video) => (
          <VideoCard key={video.id} video={video} />
        ))}

        {lesson.blocks.map((block, i) => (
          <Reveal key={i} index={i} step={70}>
            <Block block={block} />
          </Reveal>
        ))}

        <View className="flex-row items-start gap-space-sm rounded-xl bg-surface-container-lowest p-space-md" style={{ boxShadow: shadowSm }}>
          <View className="h-8 w-8 items-center justify-center rounded-full bg-tertiary-container">
            <Icon name="smart_toy" size={18} color={colors['on-tertiary-container']} />
          </View>
          <View className="flex-1 gap-0.5">
            <Text variant="label-md" className="text-tertiary">
              BoshPlus AI Tutor
            </Text>
            <Text variant="body-sm" className="text-on-surface-variant">
              Stuck on a step? Ask Professor Ollie to walk through another example with you.
            </Text>
            <Pressable onPress={() => openTutorWith(lessonHelpPrompt(lesson.title, ref.course.subject, language))} accessibilityRole="link" className="mt-1">
              <Text variant="label-md" className="text-primary">
                {t('lesson.another')}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Screen>
  );
}
