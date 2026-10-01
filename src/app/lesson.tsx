import * as Clipboard from 'expo-clipboard';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { FlowHeader } from '@/components/layout/FlowHeader';
import { Screen } from '@/components/layout/Screen';
import { CodeBlock, MONO_FONT } from '@/components/ui/CodeBlock';
import { Icon } from '@/components/ui/Icon';
import { SegmentedProgress } from '@/components/ui/SegmentedProgress';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { lesson, lessonCode, lessonCodeText } from '@/data/lesson';
import { useUserStore } from '@/store/user';
import { colors, shadowSm } from '@/theme';

type Completion = 'idle' | 'completing' | 'done';

/** Chip used inside the class diagram. */
function Member({ label, bg = colors['surface-container'], fg, bold }: { label: string; bg?: string; fg?: string; bold?: boolean }) {
  return (
    <View className="rounded px-2 py-0.5" style={{ backgroundColor: bg }}>
      <Text variant="body-sm" weight={bold ? '700' : undefined} style={fg ? { color: fg } : undefined}>
        {label}
      </Text>
    </View>
  );
}

function ClassDiagram() {
  const { parent, child } = lesson.diagram;
  return (
    <View className="w-full items-center">
      <View className="w-full max-w-xs gap-1 rounded-lg bg-surface-container-lowest p-3" style={{ boxShadow: shadowSm }}>
        <View className="flex-row items-center justify-between">
          <View className="flex-row items-center gap-1">
            <Icon name="domain" size={16} color={colors.primary} />
            <Text variant="label-md" className="text-primary">
              Parent: {parent.name}
            </Text>
          </View>
          <Text variant="label-sm" className="text-outline">
            Superclass
          </Text>
        </View>
        <View className="mt-1 flex-row flex-wrap gap-1">
          {parent.members.map((m) => (
            <Member key={m} label={m} />
          ))}
        </View>
      </View>

      <View className="my-1.5 items-center">
        <View className="h-4 w-0.5 bg-primary-container" />
        <View className="h-6 w-6 items-center justify-center rounded-full bg-primary-container">
          <Icon name="arrow_downward" size={16} color={colors['on-primary']} />
        </View>
        <View className="h-4 w-0.5 bg-primary-container" />
      </View>

      <View className="w-full max-w-xs gap-1 rounded-lg bg-surface-container-lowest p-3" style={{ boxShadow: shadowSm }}>
        <View className="flex-row items-center justify-between">
          <View className="flex-row items-center gap-1">
            <Icon name="directions_car" size={16} color={colors.tertiary} />
            <Text variant="label-md" className="text-tertiary">
              Child: {child.name}
            </Text>
          </View>
          <Text variant="label-sm" className="text-outline">
            Subclass
          </Text>
        </View>
        <View className="mt-1 flex-row flex-wrap gap-1">
          {child.members.map((m) => (
            <Member key={m} label={m} bg={colors['surface-container-high']} />
          ))}
          <Member label={child.own} bg={colors['tertiary-fixed']} fg={colors['on-tertiary-fixed']} bold />
        </View>
        <Text variant="label-sm" weight="500" className="mt-1 italic text-outline">
          {child.inherits}
        </Text>
      </View>
    </View>
  );
}

function ComprehensionCheck() {
  const [picked, setPicked] = useState<number | null>(null);
  const { check } = lesson;
  const answered = picked !== null;
  const pickedCorrect = answered && check.options[picked].correct;

  return (
    <View className="gap-space-md rounded-xl bg-surface-container-low p-space-md" style={{ boxShadow: shadowSm }}>
      <View className="flex-row items-center gap-space-xs">
        <View className="h-6 w-6 items-center justify-center rounded-full bg-primary-container">
          <Icon name="bolt" size={16} color={colors['on-primary']} />
        </View>
        <Text variant="headline-sm">Quick Comprehension Check</Text>
      </View>
      <Text variant="body-md">{check.prompt}</Text>

      <View className="gap-space-sm">
        {check.options.map((opt, i) => {
          const isPicked = picked === i;
          const edge = !answered ? colors['outline-variant'] : isPicked ? (opt.correct ? '#183ce6' : colors.error) : undefined;
          const bg = isPicked ? (opt.correct ? colors['surface-container-high'] : colors['error-container']) : colors['surface-container-lowest'];
          return (
            <Pressable key={opt.letter} disabled={answered} onPress={() => setPicked(i)} accessibilityRole="button" accessibilityLabel={`Answer ${opt.letter}: ${opt.code}`}>
              {({ pressed }) => (
                <View
                  className="flex-row items-center justify-between rounded-xl p-space-md"
                  style={{
                    backgroundColor: bg,
                    transform: [{ translateY: pressed ? 4 : 0 }],
                    boxShadow: edge && !pressed ? `0 4px 0 0 ${edge}` : undefined,
                  }}
                >
                  <View className="flex-row items-center gap-space-sm">
                    <View className="h-8 w-8 items-center justify-center rounded-lg bg-surface-container">
                      <Text variant="label-md">{opt.letter}</Text>
                    </View>
                    <Text variant="body-md" weight="700" style={{ fontFamily: MONO_FONT }}>
                      {opt.code}
                    </Text>
                  </View>
                  {isPicked ? <Icon name={opt.correct ? 'check_circle' : 'cancel'} size={24} color={opt.correct ? colors.primary : colors.error} /> : null}
                </View>
              )}
            </Pressable>
          );
        })}
      </View>

      {answered ? (
        <View
          className="flex-row items-center gap-space-xs rounded-lg p-space-sm"
          style={{ backgroundColor: pickedCorrect ? colors['surface-container-high'] : colors['error-container'] }}
        >
          <Icon name={pickedCorrect ? 'verified' : 'error'} size={18} color={pickedCorrect ? colors.primary : colors.error} />
          <Text
            variant="body-sm"
            className="flex-1"
            style={{ color: pickedCorrect ? colors['on-surface'] : colors['on-error-container'] }}
          >
            {pickedCorrect ? check.correctFeedback : check.wrongFeedback}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

export default function LessonScreen() {
  const router = useRouter();
  const [audioOn, setAudioOn] = useState(false);
  const [bookmarked, setBookmarked] = useState(true);
  const [copied, setCopied] = useState(false);
  const [completion, setCompletion] = useState<Completion>('idle');
  const completeLesson = useUserStore((s) => s.completeLesson);
  // Read once on entry: the lesson pays out the first time only.
  const [alreadyDone] = useState(() => useUserStore.getState().lessonsDone.includes(lesson.id));
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const onCopy = async () => {
    await Clipboard.setStringAsync(lessonCodeText);
    setCopied(true);
    timers.current.push(setTimeout(() => setCopied(false), 1500));
  };

  const onComplete = () => {
    if (completion !== 'idle') return;
    completeLesson(lesson.id, lesson.xp);
    setCompletion('completing');
    timers.current.push(
      setTimeout(() => {
        setCompletion('done');
        timers.current.push(setTimeout(() => router.replace('/quiz'), 900));
      }, 600),
    );
  };

  return (
    <Screen
      tabBar={false}
      headerPadding={8}
      header={<FlowHeader title="Lesson View" />}
      belowHeader={
        <View className="gap-space-xs px-margin py-space-sm" style={{ backgroundColor: 'rgba(252,248,255,0.95)', boxShadow: shadowSm }}>
          <View className="flex-row items-center justify-between gap-space-sm">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Exit lesson"
              onPress={() => router.back()}
              className="h-12 w-12 items-center justify-center rounded-full bg-surface-container"
            >
              <Icon name="close" size={24} color={colors['on-surface']} />
            </Pressable>
            <View className="flex-1 gap-1 px-1">
              <View className="flex-row items-center justify-between">
                <Text variant="label-sm" weight="700">
                  Lesson {lesson.number} of {lesson.total}
                </Text>
                <Text variant="label-sm" weight="800" className="text-outline">
                  {lesson.percent}%
                </Text>
              </View>
              <SegmentedProgress total={lesson.total} filled={lesson.number} />
            </View>
            <View className="flex-row items-center gap-space-xs">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Audio read-aloud"
                onPress={() => setAudioOn((v) => !v)}
                className="h-10 w-10 items-center justify-center rounded-full"
                style={{ backgroundColor: audioOn ? colors.primary : colors['surface-container'] }}
              >
                <Icon name={audioOn ? 'pause_circle' : 'volume_up'} size={20} color={audioOn ? colors['on-primary'] : colors.primary} />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Bookmark lesson"
                onPress={() => setBookmarked((v) => !v)}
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
      footerBackground="rgba(252,248,255,0.8)"
      footerShadow="0 -4px 16px rgba(0,0,0,0.06)"
      footer={
        <View className="w-full max-w-xl gap-2 self-center px-margin py-3">
          <View className="flex-row items-center justify-center gap-1.5">
            <Icon name="check_circle" size={15} color={colors.primary} />
            <Text variant="label-sm" weight="700" className="text-outline">
              Downloaded for offline study
            </Text>
          </View>
          {completion === 'done' ? (
            <View
              className="h-[52px] flex-row items-center justify-center gap-space-xs rounded-xl"
              style={{ backgroundColor: colors['secondary-container'] }}
            >
              <Icon name="celebration" size={22} color={colors['on-secondary-container']} />
              <Text variant="label-lg" className="text-on-secondary-container">
                {alreadyDone ? 'Lesson complete! Moving to Quiz...' : `+${lesson.xp} XP Earned! Moving to Quiz...`}
              </Text>
            </View>
          ) : completion === 'completing' ? (
            <View className="h-[52px] flex-row items-center justify-center gap-space-xs rounded-xl bg-primary">
              <ActivityIndicator color={colors['on-primary']} />
              <Text variant="label-lg" className="text-on-primary">
                Completing...
              </Text>
            </View>
          ) : (
            <TactileButton
              label={alreadyDone ? 'Complete Lesson Again' : `Complete Lesson & Earn +${lesson.xp} XP`}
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
        <View className="gap-space-xs">
          <View className="self-start rounded-full bg-surface-container-highest px-2.5 py-1">
            <Text variant="label-sm" className="uppercase tracking-wider text-primary">
              {lesson.subjectLabel}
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

        <View className="gap-space-sm rounded-xl bg-surface-container-lowest p-space-md" style={{ boxShadow: shadowSm }}>
          <Text variant="body-md" style={{ lineHeight: 24 }}>
            {lesson.intro[0]}
          </Text>
          <Text variant="body-md" className="text-on-surface-variant" style={{ lineHeight: 24 }}>
            {lesson.definitionPrefix}
            <Text variant="body-md" weight="700" className="text-on-surface">
              {lesson.definitionTerm}
            </Text>
            {lesson.definitionSuffix}
          </Text>
        </View>

        <View className="gap-space-md rounded-xl bg-surface-container-low p-space-md" style={{ boxShadow: shadowSm }}>
          <View className="flex-row items-center justify-between">
            <View className="flex-row items-center gap-1.5">
              <Icon name="account_tree" size={20} color={colors.primary} />
              <Text variant="label-lg">Class Hierarchy Blueprint</Text>
            </View>
            <View className="rounded-full bg-surface-container-high px-2 py-0.5">
              <Text variant="label-sm" className="text-on-surface-variant">
                Diagram
              </Text>
            </View>
          </View>
          <ClassDiagram />
        </View>

        <View className="flex-row items-start gap-space-sm rounded-xl bg-surface-container-high p-space-md" style={{ boxShadow: shadowSm }}>
          <View className="h-8 w-8 items-center justify-center rounded-full bg-secondary-container">
            <Icon name="lightbulb" size={20} color={colors['on-secondary-container']} />
          </View>
          <View className="flex-1 gap-1">
            <Text variant="label-lg">Key Takeaway</Text>
            <Text variant="body-md" style={{ lineHeight: 24 }}>
              {lesson.takeawayPrefix}
              <Text variant="body-md" weight="700" className="text-primary">
                {lesson.takeawayEmphasis}
              </Text>
              {lesson.takeawaySuffix}
            </Text>
          </View>
        </View>

        <View className="gap-space-xs">
          <View className="flex-row items-center justify-between px-1">
            <View className="flex-row items-center gap-1.5">
              <Icon name="terminal" size={18} color={colors.primary} />
              <Text variant="label-md">Python Implementation</Text>
            </View>
            <Pressable onPress={onCopy} accessibilityRole="button" accessibilityLabel="Copy code" className="flex-row items-center gap-1">
              <Icon name={copied ? 'done' : 'content_copy'} size={16} color={colors.primary} />
              <Text variant="label-sm" className="text-primary">
                {copied ? 'Copied!' : 'Copy'}
              </Text>
            </Pressable>
          </View>
          <CodeBlock lines={lessonCode} />
        </View>

        <ComprehensionCheck />

        <View className="flex-row items-start gap-space-sm rounded-xl bg-surface-container-lowest p-space-md" style={{ boxShadow: shadowSm }}>
          <View className="h-8 w-8 items-center justify-center rounded-full bg-tertiary-container">
            <Icon name="smart_toy" size={18} color={colors['on-tertiary-container']} />
          </View>
          <View className="flex-1 gap-0.5">
            <View className="flex-row items-center gap-2">
              <Text variant="label-md" className="text-tertiary">
                BoshPlus AI Tutor
              </Text>
              <View className="rounded bg-surface-container px-1.5">
                <Text variant="label-sm" weight="500" className="text-outline">
                  Instant
                </Text>
              </View>
            </View>
            <Text variant="body-sm" className="text-on-surface-variant">
              {lesson.tutorBlurb}
            </Text>
            <Pressable onPress={() => router.push('/tutor')} accessibilityRole="link" className="mt-1">
              <Text variant="label-md" className="text-primary">
                Explain with another example →
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Screen>
  );
}
