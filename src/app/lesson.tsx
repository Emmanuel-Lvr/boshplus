import { Image } from 'expo-image';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { haptic } from '@/lib/haptics';
import { playSound } from '@/lib/sounds';
import { images } from '@/assets';
import { FlowHeader } from '@/components/layout/FlowHeader';
import { Screen } from '@/components/layout/Screen';
import { Block } from '@/components/lesson/LessonBlocks';
import { Icon } from '@/components/ui/Icon';
import { PopIn, Reveal } from '@/components/ui/motion';
import { SegmentedProgress } from '@/components/ui/SegmentedProgress';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { findLesson } from '@/content';
import { lessonHelpPrompt } from '@/data/tutor-handoff';
import { useT } from '@/i18n';
import { openTutorWith } from '@/lib/tutor-handoff';
import { useSettingsStore } from '@/store/settings';
import { useAcademicPath } from '@/store/academic';
import { useUserStore } from '@/store/user';
import { colors, glass, shadowSm } from '@/theme';

type Completion = 'idle' | 'completing' | 'done';

export default function LessonScreen() {
  const router = useRouter();
  const t = useT();
  const language = useSettingsStore((st) => st.language);
  const { id } = useLocalSearchParams<{ id?: string }>();
  const path = useAcademicPath();
  // A lesson id from another academic path is simply not found.
  const ref = findLesson(path, id);
  const [audioOn, setAudioOn] = useState(false);
  const [bookmarked, setBookmarked] = useState(false);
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

  const onComplete = () => {
    if (completion !== 'idle') return;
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
            <Pressable accessibilityRole="button" accessibilityLabel="Exit lesson" onPress={() => router.back()} className="h-12 w-12 items-center justify-center rounded-full bg-surface-container">
              <Icon name="close" size={24} color={colors['on-surface']} />
            </Pressable>
            <View className="flex-1 gap-1 px-1">
              <View className="flex-row items-center justify-between">
                <Text variant="label-sm" weight="700">
                  Lesson {numberInUnit} of {inUnit}
                </Text>
                <Text variant="label-sm" weight="800" className="text-outline">
                  {Math.round((numberInUnit / inUnit) * 100)}%
                </Text>
              </View>
              <SegmentedProgress total={inUnit} filled={numberInUnit} />
            </View>
            <View className="flex-row items-center gap-space-xs">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Audio read-aloud"
                onPress={() => {
                  haptic.select();
                  setAudioOn((v) => !v);
                }}
                className="h-10 w-10 items-center justify-center rounded-full"
                style={{ backgroundColor: audioOn ? colors.primary : colors['surface-container'] }}
              >
                <Icon name={audioOn ? 'pause_circle' : 'volume_up'} size={20} color={audioOn ? colors['on-primary'] : colors.primary} />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Bookmark lesson"
                onPress={() => {
                  haptic.tap();
                  setBookmarked((v) => !v);
                }}
                className="h-10 w-10 items-center justify-center rounded-full"
                style={{ backgroundColor: bookmarked ? colors['tertiary-fixed'] : colors['surface-container'] }}
              >
                <Icon name="bookmark" size={20} color={bookmarked ? colors.tertiary : colors['on-surface-variant']} />
              </Pressable>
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
