import { Image } from 'expo-image';
import { useLocalSearchParams, usePreventRemove, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, TextInput, View } from 'react-native';
import Animated, { FadeInDown, FadeInUp } from 'react-native-reanimated';

import { images } from '@/assets';
import { AnswerTile, type AnswerState } from '@/components/game/AnswerTile';
import { ScoreRing } from '@/components/game/ScoreRing';
import { FlowHeader } from '@/components/layout/FlowHeader';
import { Screen } from '@/components/layout/Screen';
import { Icon } from '@/components/ui/Icon';
import { AnswerReview, FactChip, LoadingSteps, QuestionDots, TopicCard } from '@/components/practice/TopicParts';
import { Reveal } from '@/components/ui/motion';
import { Surface } from '@/components/ui/Surface';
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
import { bandFor, filterTopics, recentTopics, topicKey } from '@/lib/topic-practice';
import { useAcademicProfile } from '@/store/academic';
import { useTopicPractice } from '@/store/topicPractice';
import { useSettingsStore } from '@/store/settings';
import { practiceLeft, useTutorStore } from '@/store/tutor';
import { usePremium } from '@/premium/store';
import { colors, FONT_SCALE_CAP, game, glass, shadowSm } from '@/theme';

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
  const t = useT();
  const language = useSettingsStore((s) => s.language);
  const profile = useAcademicProfile();
  const premium = usePremium();
  const practice = useTutorStore((s) => s.practice);
  const left = practiceLeft(practice, premium);

  const [phase, setPhase] = useState<Phase>('pick');
  const [groups, setGroups] = useState<TopicGroup[] | null>(null);
  const [topicsError, setTopicsError] = useState<string | null>(null);
  const [groupId, setGroupId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const history = useTopicPractice((h) => h.history);
  const [chosen, setChosen] = useState<Chosen | null>(null);
  const [questions, setQuestions] = useState<PracticeQuestion[]>([]);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);
  const [results, setResults] = useState<{ picked: number }[]>([]);


  // Leaving in the middle of a set asks first, because the answers are not saved.
  usePreventRemove(phase === 'quiz', ({ repeat }) => {
    Alert.alert(t('practice.exit'), t('practice.exitBody'), [
      { text: t('practice.stay'), style: 'cancel' },
      { text: t('practice.leave'), style: 'destructive', onPress: repeat },
    ]);
  });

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

  // Opened on one topic (Smart Revision, today's plan, a topic in "Your topics"): the drill starts on it straight away, once.
  const wanted = useLocalSearchParams<{ subject?: string; topic?: string }>();
  const autoStarted = useRef(false);

  const loadTopics = () => {
    fetchTopics(profile)
      .then((g) => {
        setGroups(g);
        setGroupId((cur) => cur ?? g[0]?.id ?? null);
        const topic = wanted.topic?.trim();
        if (!topic || autoStarted.current || g.length === 0) return;
        autoStarted.current = true;
        const key = topic.toLowerCase();
        const holder = g.find((x) => x.id === wanted.subject && x.topics.some((tp) => tp.title.toLowerCase() === key)) ?? g.find((x) => x.topics.some((tp) => tp.title.toLowerCase() === key)) ?? g.find((x) => x.id === wanted.subject) ?? g[0];
        const match = holder.topics.find((tp) => tp.title.toLowerCase() === key);
        setGroupId(holder.id);
        void start({ subjectId: holder.id, subjectName: holder.name, title: match?.title ?? topic, hint: match?.hint });
      })
      .catch((e) => setTopicsError(e instanceof TutorError ? e.message : 'Something went wrong. Please try again.'));
  };
  const retryTopics = () => {
    setTopicsError(null);
    setGroups(null);
    loadTopics();
  };
  useEffect(loadTopics, []); // eslint-disable-line react-hooks/exhaustive-deps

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
      if (chosen) useTopicPractice.getState().record({ title: chosen.title, subjectId: chosen.subjectId, subjectName: chosen.subjectName, score: nextResults.filter((r, i) => r.picked === questions[i]?.correct).length, total: questions.length });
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
          <View className="gap-2 bg-surface-container-low px-space-md py-space-xs">
            <View className="flex-row items-center justify-between">
              <Text variant="label-md" weight="800" className="text-on-surface-variant" numberOfLines={1} style={{ flexShrink: 1 }}>
                {chosen?.title ?? ''}
              </Text>
              <Text variant="label-md" weight="800" className="text-primary">
                {t('practice.question', { n: index + 1, total: questions.length })}
              </Text>
            </View>
            <QuestionDots total={questions.length} current={index} results={results.map((r, i) => r.picked === questions[i]?.correct)} />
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
            <Surface elevation="sm" className="gap-1.5 rounded-2xl bg-surface-container-lowest p-space-md">
              <Text variant="label-sm" weight="800" className="uppercase tracking-wider text-primary">
                {t('practice.questionOf', { n: index + 1 })}
              </Text>
              <Text variant="headline-sm" style={{ lineHeight: 28 }}>
                {q.prompt}
              </Text>
            </Surface>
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
    const band = bandFor(score, questions.length);
    const tone = band === 'great' ? images.trophy : band === 'keep' ? images.oops : images.tutor;
    const message = band === 'great' ? t('practice.great') : band === 'good' ? t('practice.good') : t('practice.keep');
    return (
      <Screen tabBar={false} headerPadding={8} header={header} bottomPad={32}>
        <View className="gap-space-md px-space-md pt-space-md">
          <Animated.View entering={FadeInUp.duration(300)} className="w-full items-center gap-space-sm rounded-2xl bg-surface-container-lowest p-space-lg" style={{ boxShadow: shadowSm }}>
            <View className="rounded-full bg-primary-fixed px-3 py-1">
              <Text variant="label-sm" weight="800" className="uppercase tracking-wide text-on-primary-fixed" numberOfLines={1}>
                {chosen?.title ?? ''}
              </Text>
            </View>
            <View className="flex-row items-center gap-space-md">
              <ScoreRing percent={pct} color={band === 'great' ? '#16A34A' : band === 'keep' ? game.rose : colors['primary-container']} label={`${score}/${questions.length}`} />
              <Image source={tone} contentFit="contain" style={{ width: 96, height: 110 }} accessibilityLabel="Professor Ollie" />
            </View>
            <Text variant="headline-sm" className="text-center">
              {message}
            </Text>
            <Text variant="body-md" className="text-center text-on-surface-variant">
              {t('practice.score', { score: `${score}/${questions.length}` })}
            </Text>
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

          <View className="gap-1.5">
            <Text variant="label-sm" weight="800" className="px-1 uppercase tracking-wider text-on-surface-variant">
              {t('practice.yourAnswers')}
            </Text>
            <View className="overflow-hidden rounded-2xl bg-surface-container-lowest" style={{ boxShadow: shadowSm }}>
              {questions.map((question, i) => {
                const choice = results[i]?.picked ?? -1;
                // The first mistake opens by itself, so the student sees what to learn first.
                const firstWrong = questions.findIndex((x, k) => (results[k]?.picked ?? -1) !== x.correct);
                return (
                  <View key={i} style={i > 0 ? { borderTopWidth: 1, borderTopColor: `${colors['outline-variant']}66` } : undefined}>
                    <AnswerReview
                      index={i}
                      prompt={question.prompt}
                      right={choice === question.correct}
                      chosen={choice >= 0 ? `${LETTERS[choice]}) ${question.options[choice]}` : null}
                      correct={`${LETTERS[question.correct]}) ${question.options[question.correct]}`}
                      explanation={question.explanation}
                      defaultOpen={i === firstWrong}
                    />
                  </View>
                );
              })}
            </View>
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
          <View className="max-w-full rounded-full bg-primary-fixed px-3.5 py-1.5">
            <Text variant="label-md" weight="800" numberOfLines={1} className="text-on-primary-fixed">
              {chosen?.title ?? ''}
            </Text>
          </View>
          <Text variant="headline-sm" className="text-center">
            {t('practice.making')}
          </Text>
          <LoadingSteps />
        </View>
      </Screen>
    );
  }

  /* ---------------------------------------------------------------- pick a topic */
  const q2 = query.trim();
  const searching = q2.length > 0;
  const shown = group ? filterTopics(group.topics, query) : [];
  // Typing something that is not in the list offers to practise it as the student's own topic.
  const exact = shown.some((x) => x.title.toLowerCase() === q2.toLowerCase());
  const offerCustom = q2.length >= 2 && !exact && !!group;
  const recent = !searching ? recentTopics(history, 3) : [];
  const recordFor = (subjectId: string, title: string) => history[topicKey(subjectId, title)];

  return (
    <Screen tabBar={false} headerPadding={8} header={header} bottomPad={32}>
      <View className="gap-space-md px-space-md pt-space-md">
        <Reveal index={0} className="flex-row items-center gap-3 rounded-2xl bg-primary-fixed p-4">
          <Image source={images.tutor} contentFit="contain" style={{ width: 72, height: 80 }} accessibilityIgnoresInvertColors />
          <View className="min-w-0 flex-1 gap-1">
            <Text variant="headline-sm">{t('practice.pick')}</Text>
            <Text variant="body-sm" className="text-on-surface-variant">
              {t('practice.pickHelp')}
            </Text>
          </View>
        </Reveal>
        <View className="flex-row flex-wrap gap-1.5">
          <FactChip icon="quiz" label={t('practice.chipQuestions')} />
          <FactChip icon="verified" label={t('practice.chipChecked')} />
          <FactChip icon="schedule" label={t('practice.chipTime')} />
          {Number.isFinite(left) ? <FactChip icon="bolt" label={t('practice.left', { left })} /> : null}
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
            <View className="flex-row items-center gap-2 rounded-2xl bg-surface-container-lowest px-3" style={{ boxShadow: `0 3px 0 0 ${colors['outline-variant']}` }}>
              <Icon name="search" size={20} color={colors.outline} />
              <TextInput maxFontSizeMultiplier={FONT_SCALE_CAP.input}
                value={query}
                onChangeText={setQuery}
                maxLength={120}
                placeholder={t('practice.search')}
                placeholderTextColor={colors.outline}
                returnKeyType="go"
                autoCorrect={false}
                onSubmitEditing={() => (shown.length === 1 && group ? void start({ subjectId: group.id, subjectName: group.name, title: shown[0].title, hint: shown[0].hint }) : offerCustom && group ? void start({ subjectId: group.id, subjectName: group.name, title: q2 }) : undefined)}
                className="min-w-0 flex-1 py-3 text-on-surface"
                style={{ fontFamily: 'NunitoSans_500Medium', fontSize: 15 }}
              />
              {searching ? (
                <Pressable accessibilityRole="button" accessibilityLabel={t('practice.clearSearch')} onPress={() => setQuery('')} hitSlop={8}>
                  <Icon name="close" size={20} color={colors.outline} />
                </Pressable>
              ) : null}
            </View>

            {recent.length > 0 ? (
              <View className="gap-2">
                <Text variant="label-sm" weight="800" className="px-1 uppercase tracking-wider text-on-surface-variant">
                  {t('practice.recent')}
                </Text>
                {recent.map((r) => (
                  <TopicCard key={topicKey(r.subjectId, r.title)} icon="replay" title={r.title} record={r} onPress={() => void start({ subjectId: r.subjectId, subjectName: r.subjectName, title: r.title })} />
                ))}
              </View>
            ) : null}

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
            ) : null}

            {group ? (
              <View className="gap-2.5">
                <Text variant="label-sm" weight="800" className="px-1 uppercase tracking-wider text-on-surface-variant">
                  {searching ? group.name : t('practice.allTopics')}
                </Text>
                {shown.map((topic) => (
                  <TopicCard
                    key={topic.id}
                    title={topic.title}
                    hint={topic.hint}
                    record={recordFor(group.id, topic.title)}
                    onPress={() => void start({ subjectId: group.id, subjectName: group.name, title: topic.title, hint: topic.hint })}
                  />
                ))}
                {shown.length === 0 && group.topics.length > 0 ? (
                  <Text variant="body-md" className="rounded-2xl bg-surface-container-low p-space-md text-on-surface-variant">
                    {t('practice.noMatch')}
                  </Text>
                ) : null}
                {group.topics.length === 0 ? (
                  <Text variant="body-md" className="rounded-2xl bg-surface-container-low p-space-md text-on-surface-variant">
                    {t('practice.noTopics')}
                  </Text>
                ) : null}
                {offerCustom ? <TopicCard icon="auto_awesome" title={t('practice.customRow', { topic: q2 })} hint={t('practice.customRowHint')} onPress={() => void start({ subjectId: group.id, subjectName: group.name, title: q2 })} /> : null}
              </View>
            ) : null}
          </>
        )}
      </View>
    </Screen>
  );
}
