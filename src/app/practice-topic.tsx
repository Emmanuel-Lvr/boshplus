import { Image } from 'expo-image';
import { useNavigation, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, TextInput, View } from 'react-native';
import Animated, { FadeInDown, FadeInUp } from 'react-native-reanimated';

import { images } from '@/assets';
import { AnswerTile, type AnswerState } from '@/components/game/AnswerTile';
import { ScoreRing } from '@/components/game/ScoreRing';
import { FlowHeader } from '@/components/layout/FlowHeader';
import { Screen } from '@/components/layout/Screen';
import { Icon } from '@/components/ui/Icon';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import type { QuizQuestion } from '@/data/quiz';
import { explainMistakePrompt, practiceReviewPrompt } from '@/data/tutor-handoff';
import { useT } from '@/i18n';
import { track } from '@/lib/analytics';
import { ensureAiConsent } from '@/lib/consent';
import { haptic } from '@/lib/haptics';
import { playSound } from '@/lib/sounds';
import { fetchTopics, generateQuestions, type PracticeQuestion, type TopicGroup } from '@/lib/practice';
import { openTutorWith } from '@/lib/tutor-handoff';
import { TutorError } from '@/lib/tutor';
import { useAcademicProfile } from '@/store/academic';
import { useSettingsStore } from '@/store/settings';
import { practiceLeft, useTutorStore } from '@/store/tutor';
import { useUserStore } from '@/store/user';
import { colors, game, glass, shadowSm } from '@/theme';

const LETTERS = ['A', 'B', 'C', 'D'];
const SET_SIZE = 5;

type Phase = 'pick' | 'loading' | 'quiz' | 'done';
interface Chosen {
  subjectId: string;
  subjectName: string;
  title: string;
  hint?: string;
}

/** Same shape the rest of the app uses for questions, so the existing hand-offs to the tutor can describe it. */
const asQuiz = (q: PracticeQuestion, i: number): QuizQuestion => ({ id: `ai-${i}`, prompt: q.prompt, options: q.options, correct: q.correct, explanation: [{ text: q.explanation }], xp: 0 });

export default function TopicPracticeScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const t = useT();
  const language = useSettingsStore((s) => s.language);
  const profile = useAcademicProfile();
  const premium = useUserStore((s) => s.premium);
  const practice = useTutorStore((s) => s.practice);
  const left = practiceLeft(practice, premium);

  const [phase, setPhase] = useState<Phase>('pick');
  const [groups, setGroups] = useState<TopicGroup[] | null>(null);
  const [topicsError, setTopicsError] = useState<string | null>(null);
  const [groupId, setGroupId] = useState<string | null>(null);
  const [custom, setCustom] = useState('');
  const [chosen, setChosen] = useState<Chosen | null>(null);
  const [questions, setQuestions] = useState<PracticeQuestion[]>([]);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);
  const [results, setResults] = useState<{ picked: number }[]>([]);

  const loadTopics = () => {
    fetchTopics(profile)
      .then((g) => {
        setGroups(g);
        setGroupId((cur) => cur ?? g[0]?.id ?? null);
      })
      .catch((e) => setTopicsError(e instanceof TutorError ? e.message : 'Something went wrong. Please try again.'));
  };
  const retryTopics = () => {
    setTopicsError(null);
    setGroups(null);
    loadTopics();
  };
  useEffect(loadTopics, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Leaving in the middle of a set asks first, because the answers are not saved.
  useEffect(() => {
    return navigation.addListener('beforeRemove', (e) => {
      if (phase !== 'quiz') return;
      e.preventDefault();
      Alert.alert(t('practice.exit'), t('practice.exitBody'), [
        { text: t('practice.stay'), style: 'cancel' },
        { text: t('practice.leave'), style: 'destructive', onPress: () => navigation.dispatch(e.data.action) },
      ]);
    });
  }, [navigation, phase, t]);

  const group = useMemo(() => groups?.find((g) => g.id === groupId) ?? groups?.[0], [groups, groupId]);
  const isGce = profile.path === 'GCE_OL' || profile.path === 'GCE_AL';

  const start = async (c: Chosen) => {
    if (left <= 0) {
      Alert.alert(t('practice.limitTitle'), t('practice.limitBody'), [
        { text: t('tutor.notNow'), style: 'cancel' },
        { text: t('tutor.seePremium'), onPress: () => router.push('/premium') },
      ]);
      return;
    }
    if (!(await ensureAiConsent())) return;
    haptic.tap();
    setChosen(c);
    setPhase('loading');
    try {
      const set = await generateQuestions(profile, { subject: isGce ? c.subjectId : undefined, topic: c.title, hint: c.hint, language, count: SET_SIZE });
      useTutorStore.getState().consumePractice();
      track('practice_started', { path: profile.path, verified: set.filter((q) => q.verified).length });
      setQuestions(set);
      setIndex(0);
      setPicked(null);
      setChecked(false);
      setResults([]);
      setPhase('quiz');
    } catch (e) {
      Alert.alert(t('practice.title'), e instanceof TutorError ? e.message : 'Something went wrong. Please try again.');
      setPhase('pick');
    }
  };

  const q = questions[index];
  const isLast = index === questions.length - 1;
  const score = results.filter((r, i) => r.picked === questions[i]?.correct).length;
  const pct = questions.length ? Math.round((score / questions.length) * 100) : 0;

  const pick = (i: number) => {
    playSound('select');
    setPicked(i);
  };
  const check = () => {
    if (picked === null || checked) return;
    setChecked(true);
    if (picked === q.correct) haptic.success();
    else haptic.error();
    playSound(picked === q.correct ? 'correct' : 'wrong');
  };
  const next = () => {
    const nextResults = [...results, { picked: picked ?? -1 }];
    setResults(nextResults);
    if (isLast) {
      setPhase('done');
      track('practice_finished', { correct: nextResults.filter((r, i) => r.picked === questions[i]?.correct).length, total: questions.length });
      haptic.success();
      playSound('complete');
      return;
    }
    setIndex((i) => i + 1);
    setPicked(null);
    setChecked(false);
  };

  const tileState = (i: number): AnswerState => {
    if (!checked) return picked === i ? 'selected' : 'default';
    if (i === q.correct) return 'correct';
    return i === picked ? 'incorrect' : 'default';
  };

  const wrong = results.flatMap((r, i) => (r.picked !== questions[i]?.correct ? [{ question: asQuiz(questions[i], i), picked: r.picked >= 0 ? r.picked : undefined }] : []));

  const header = <FlowHeader title={t('practice.title')} />;

  /* ---------------------------------------------------------------- quiz */
  if (phase === 'quiz' && q) {
    const right = picked === q.correct;
    return (
      <Screen
        tabBar={false}
        headerPadding={8}
        header={header}
        belowHeader={
          <View className="gap-1.5 bg-surface-container-low px-space-md py-space-xs">
            <View className="flex-row items-center justify-between">
              <Text variant="label-md" weight="800" className="text-on-surface-variant" numberOfLines={1} style={{ flexShrink: 1 }}>
                {chosen?.title}
              </Text>
              <Text variant="label-md" weight="800" className="text-primary">
                {t('practice.question', { n: index + 1, total: questions.length })}
              </Text>
            </View>
            <ProgressBar value={((index + (checked ? 1 : 0)) / questions.length) * 100} height={8} />
          </View>
        }
        footerBackground={glass(0.92)}
        footerBlur
        footer={
          <View className="gap-2 px-space-md pb-space-sm pt-space-sm">
            {checked ? (
              <TactileButton label={isLast ? t('practice.finish') : t('practice.next')} radius={12} labelWeight="800" trailingIcon="arrow_forward" onPress={next} />
            ) : (
              <TactileButton label={t('practice.check')} radius={12} labelWeight="800" disabled={picked === null} onPress={check} />
            )}
          </View>
        }
      >
        <View className="gap-space-md px-space-md pt-space-md">
          <Animated.View key={index} entering={FadeInUp.duration(260)} className="gap-space-md">
            <Text variant="headline-sm" style={{ lineHeight: 28 }}>
              {q.prompt}
            </Text>
            <View className="gap-3">
              {q.options.map((o, i) => (
                <AnswerTile key={i} letter={LETTERS[i]} text={o} state={tileState(i)} disabled={checked} onPress={() => pick(i)} />
              ))}
            </View>
          </Animated.View>

          {checked ? (
            <Animated.View entering={FadeInDown.duration(260)} className="gap-2 rounded-2xl bg-surface-container-lowest p-space-md" style={{ boxShadow: shadowSm }}>
              <View className="flex-row items-center gap-2">
                <Icon name={right ? 'check_circle' : 'cancel'} size={22} color={right ? '#16A34A' : colors.error} />
                <Text variant="label-lg" weight="800" style={{ color: right ? '#16A34A' : colors.error }}>
                  {right ? t('practice.correct') : t('practice.wrong')}
                </Text>
              </View>
              {!right ? (
                <Text variant="body-md" weight="700">
                  {t('practice.rightIs', { answer: `${LETTERS[q.correct]}) ${q.options[q.correct]}` })}
                </Text>
              ) : null}
              <Text variant="body-md" className="text-on-surface-variant" style={{ lineHeight: 22 }}>
                {q.explanation}
              </Text>
              {!q.verified ? (
                <Text variant="label-sm" weight="700" className="text-error">
                  {t('practice.notChecked')}
                </Text>
              ) : null}
              <Pressable
                accessibilityRole="button"
                onPress={() => openTutorWith(explainMistakePrompt(asQuiz(q, index), picked ?? undefined, language))}
                className="mt-1 h-10 flex-row items-center justify-center gap-1.5 rounded-xl bg-tertiary-fixed"
              >
                <Icon name="smart_toy" size={18} color={colors['on-tertiary-fixed']} />
                <Text variant="label-md" weight="800" className="text-on-tertiary-fixed">
                  {t('practice.explain')}
                </Text>
              </Pressable>
            </Animated.View>
          ) : null}

          <Text variant="label-sm" className="text-center text-outline">
            {t('practice.aiNote')}
          </Text>
        </View>
      </Screen>
    );
  }

  /* ---------------------------------------------------------------- results */
  if (phase === 'done') {
    const tone = pct >= 80 ? images.trophy : pct < 50 ? images.oops : images.tutor;
    return (
      <Screen tabBar={false} headerPadding={8} header={header} bottomPad={32}>
        <View className="items-center gap-space-md px-space-md pt-space-lg">
          <Animated.View entering={FadeInUp.duration(300)} className="w-full items-center gap-space-sm rounded-2xl bg-surface-container-lowest p-space-lg" style={{ boxShadow: shadowSm }}>
            <View className="rounded-full bg-primary-fixed px-3 py-1">
              <Text variant="label-sm" weight="800" className="uppercase tracking-wide text-on-primary-fixed" numberOfLines={1}>
                {chosen?.title}
              </Text>
            </View>
            <View className="flex-row items-center gap-space-md">
              <ScoreRing percent={pct} color={pct >= 80 ? '#16A34A' : pct < 50 ? game.rose : colors['primary-container']} label={`${score}/${questions.length}`} />
              <Image source={tone} contentFit="contain" style={{ width: 96, height: 110 }} accessibilityLabel="Professor Ollie" />
            </View>
            <Text variant="headline-sm">{t('practice.score', { score: `${score}/${questions.length}` })}</Text>
          </Animated.View>

          <View className="w-full gap-3">
            {wrong.length > 0 ? (
              <TactileButton
                label={t('practice.reviewWrong')}
                tone="tertiary"
                radius={12}
                labelWeight="800"
                leadingIcon="smart_toy"
                onPress={() =>
                  openTutorWith(practiceReviewPrompt(wrong, { topic: chosen?.title ?? '', subject: chosen?.subjectName ?? '', score: `${score}/${questions.length}` }, language))
                }
              />
            ) : null}
            <TactileButton label={t('practice.again')} radius={12} labelWeight="800" leadingIcon="refresh" onPress={() => chosen && void start(chosen)} />
            <TactileButton label={t('practice.other')} tone="soft" size="md" labelWeight="700" onPress={() => setPhase('pick')} />
          </View>
          <Text variant="label-sm" className="text-center text-outline">
            {t('practice.aiNote')}
          </Text>
        </View>
      </Screen>
    );
  }

  /* ---------------------------------------------------------------- generating */
  if (phase === 'loading') {
    return (
      <Screen tabBar={false} headerPadding={8} header={header}>
        <View className="items-center gap-space-md px-space-lg pt-space-xl">
          <Image source={images.thinking} contentFit="contain" style={{ width: 132, height: 143 }} accessibilityLabel="Professor Ollie is thinking" />
          <ActivityIndicator color={colors.primary} />
          <Text variant="headline-sm" className="text-center">
            {t('practice.writing', { topic: chosen?.title ?? '' })}
          </Text>
          <Text variant="body-md" className="text-center text-on-surface-variant">
            {t('practice.checking')}
          </Text>
        </View>
      </Screen>
    );
  }

  /* ---------------------------------------------------------------- pick a topic */
  const customOk = custom.trim().length >= 2;
  const subjectForCustom = group ? { subjectId: group.id, subjectName: group.name } : null;

  return (
    <Screen tabBar={false} headerPadding={8} header={header} bottomPad={32}>
      <View className="gap-space-md px-space-md pt-space-md">
        <View className="gap-1">
          <Text variant="headline-md">{t('practice.pick')}</Text>
          <Text variant="body-md" className="text-on-surface-variant">
            {t('practice.pickHelp')}
          </Text>
          {Number.isFinite(left) ? (
            <View className="mt-1 flex-row items-center gap-1.5 self-start rounded-full bg-surface-container px-2.5 py-0.5">
              <Icon name="bolt" size={14} color={colors['secondary-container']} />
              <Text variant="label-sm" className="text-on-surface-variant">
                {t('practice.left', { left })}
              </Text>
            </View>
          ) : null}
        </View>

        {topicsError ? (
          <View className="items-center gap-2 rounded-2xl bg-surface-container-low p-space-md">
            <Text variant="body-md" className="text-center text-on-surface-variant">
              {topicsError}
            </Text>
            <Pressable accessibilityRole="button" onPress={retryTopics} className="rounded-full bg-surface-container px-3 py-1.5">
              <Text variant="label-md" weight="800" className="text-primary">
                {t('tutor.retry')}
              </Text>
            </Pressable>
          </View>
        ) : !groups ? (
          <View className="flex-row items-center justify-center gap-2 py-space-lg">
            <ActivityIndicator color={colors.primary} />
            <Text variant="body-md" className="text-on-surface-variant">
              {t('practice.loadingTopics')}
            </Text>
          </View>
        ) : (
          <>
            {isGce && groups.length > 1 ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} keyboardShouldPersistTaps="handled">
                {groups.map((g) => {
                  const on = g.id === group?.id;
                  return (
                    <Pressable
                      key={g.id}
                      accessibilityRole="button"
                      accessibilityState={{ selected: on }}
                      onPress={() => {
                        haptic.select();
                        setGroupId(g.id);
                      }}
                      className="h-9 justify-center rounded-full px-3.5"
                      style={{ backgroundColor: on ? colors.primary : colors['surface-container-lowest'], boxShadow: on ? shadowSm : `0 2px 0 0 ${colors['outline-variant']}` }}
                    >
                      <Text variant="label-md" weight={on ? '800' : '700'} style={{ color: on ? colors['on-primary'] : colors['on-surface'] }}>
                        {g.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            ) : group && !isGce ? (
              <Text variant="label-sm" weight="800" className="uppercase tracking-wider text-on-surface-variant">
                {group.name}
              </Text>
            ) : null}

            {group && group.topics.length > 0 ? (
              <View className="gap-2.5">
                {group.topics.map((topic) => (
                  <Pressable
                    key={topic.id}
                    accessibilityRole="button"
                    accessibilityLabel={topic.title}
                    onPress={() => void start({ subjectId: group.id, subjectName: group.name, title: topic.title, hint: topic.hint })}
                  >
                    {({ pressed }) => (
                      <View
                        className="flex-row items-center gap-3 rounded-xl bg-surface-container-lowest px-4 py-3"
                        style={{ transform: [{ translateY: pressed ? 2 : 0 }], boxShadow: pressed ? undefined : `0 3px 0 0 ${colors['outline-variant']}` }}
                      >
                        <View className="min-w-0 flex-1">
                          <Text variant="label-lg" weight="800" numberOfLines={2}>
                            {topic.title}
                          </Text>
                          {topic.hint ? (
                            <Text variant="body-sm" className="text-on-surface-variant" numberOfLines={1}>
                              {topic.hint}
                            </Text>
                          ) : null}
                        </View>
                        <Icon name="play_arrow" size={22} color={colors.primary} />
                      </View>
                    )}
                  </Pressable>
                ))}
              </View>
            ) : (
              <Text variant="body-md" className="rounded-xl bg-surface-container-low p-space-md text-on-surface-variant">
                {t('practice.noTopics')}
              </Text>
            )}

            <View className="gap-2">
              <Text variant="label-sm" weight="800" className="uppercase tracking-wider text-on-surface-variant">
                {t('practice.custom')}
              </Text>
              <View className="flex-row items-center gap-2 rounded-2xl bg-surface-container-lowest p-1.5" style={{ boxShadow: `0 3px 0 0 ${colors['outline-variant']}` }}>
                <TextInput
                  value={custom}
                  onChangeText={setCustom}
                  maxLength={120}
                  placeholder={t('practice.customPlaceholder')}
                  placeholderTextColor={colors.outline}
                  returnKeyType="go"
                  onSubmitEditing={() => customOk && subjectForCustom && void start({ ...subjectForCustom, title: custom.trim() })}
                  className="min-w-0 flex-1 px-3 py-2.5 text-on-surface"
                  style={{ fontFamily: 'NunitoSans_500Medium', fontSize: 15 }}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('practice.start')}
                  disabled={!customOk || !subjectForCustom}
                  onPress={() => subjectForCustom && void start({ ...subjectForCustom, title: custom.trim() })}
                  className="h-10 w-10 items-center justify-center rounded-full"
                  style={{ backgroundColor: customOk ? colors['primary-container'] : colors['surface-container-high'] }}
                >
                  <Icon name="arrow_forward" size={20} color={customOk ? colors['on-primary'] : colors.outline} />
                </Pressable>
              </View>
            </View>
          </>
        )}
      </View>
    </Screen>
  );
}
