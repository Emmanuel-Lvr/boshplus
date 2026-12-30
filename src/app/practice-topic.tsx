import { Image } from 'expo-image';
import { useLocalSearchParams, usePreventRemove, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, View } from 'react-native';
import Animated, { FadeInDown, FadeInUp } from 'react-native-reanimated';

import { images } from '@/assets';
import { AnswerTile, type AnswerState } from '@/components/game/AnswerTile';
import { Btn, Chip, Col, Confetti, Foot, Hdr, IconBtn, KCard, KPill, List, Ms, Ring, Row, SearchBox, Sect, T, kp } from '@/components/kit';
import { Screen } from '@/components/layout/Screen';
import { AnswerReview, FactChip, LoadingSteps, QuestionDots, TopicCard, TopicRow } from '@/components/practice/TopicParts';
import { Reveal } from '@/components/ui/motion';
import type { QuizQuestion } from '@/data/quiz';
import { explainMistakePrompt, practiceReviewPrompt } from '@/data/tutor-handoff';
import { useT } from '@/i18n';
import { track } from '@/lib/analytics';
import { ensureAiConsent } from '@/lib/consent';
import { haptic } from '@/lib/haptics';
import { fetchTopics, generateQuestions, type PracticeQuestion, type TopicGroup } from '@/lib/practice';
import { playSound } from '@/lib/sounds';
import { bandFor, filterTopics, recentTopics, topicKey } from '@/lib/topic-practice';
import { openTutorWith } from '@/lib/tutor-handoff';
import { TutorError } from '@/lib/tutor';
import { usePremium } from '@/premium/store';
import { useAcademicProfile } from '@/store/academic';
import { useSettingsStore } from '@/store/settings';
import { useTopicPractice } from '@/store/topicPractice';
import { practiceLeft, useTutorStore } from '@/store/tutor';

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
        // A subject picked on the way here (the Practice tab's first training) opens on that subject.
        setGroupId((cur) => cur ?? (g.find((x) => x.id === wanted.subject) ?? g[0])?.id ?? null);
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

  const p = kp();
  const header = <Hdr inset={false} title={t('practice.title')} onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))} backIcon={phase === 'quiz' || phase === 'done' ? 'close' : 'arrow_back'} />;

  /* ---------------------------------------------------------------- quiz */
  if (phase === 'quiz' && q) {
    const right = picked === q.correct;
    return (
      <Screen
        tabBar={false}
        footer={
          <Foot>
            {checked ? <Btn label={isLast ? t('practice.finish') : t('practice.next')} tone={right ? 'mint' : 'primary'} trailingIcon="arrow_forward" onPress={next} /> : <Btn label={t('practice.check')} tone={picked === null ? 'off' : 'primary'} disabled={picked === null} onPress={check} />}
          </Foot>
        }
      >
        {header}
        <View style={{ paddingHorizontal: 16, gap: 14, paddingBottom: 24 }}>
          <Row between gap={8}>
            <T k="lbl" color={p.sub} numberOfLines={1} style={{ flexShrink: 1 }}>
              {chosen?.title ?? ''}
            </T>
            <T k="lbl" color={p.primary}>
              {t('practice.question', { n: index + 1, total: questions.length })}
            </T>
          </Row>
          <QuestionDots total={questions.length} current={index} results={results.map((r, i) => r.picked === questions[i]?.correct)} />
          <Animated.View key={index} entering={FadeInUp.duration(260)} style={{ gap: 14 }}>
            <T k="h2" accessibilityRole="header">
              {q.prompt}
            </T>
            <Col gap={10}>
              {q.options.map((o, i) => (
                <AnswerTile key={i} letter={LETTERS[i]} text={o} state={tileState(i)} disabled={checked} onPress={() => pick(i)} />
              ))}
            </Col>
          </Animated.View>

          {checked ? (
            <Animated.View entering={FadeInDown.duration(260)}>
              <KCard flat bg={right ? p.mintBg : p.roseBg} borderColor={right ? '#22C55E' : '#FF4D6D'} style={{ gap: 8 }}>
                <Row gap={8}>
                  <Ms name={right ? 'check_circle' : 'cancel'} color={right ? p.mintInk : p.roseInk} fill />
                  <T k="h3" color={right ? p.mintInk : p.roseInk}>
                    {right ? t('practice.correct') : t('practice.wrong')}
                  </T>
                </Row>
                {!right ? (
                  <T w="800" color={p.roseInk}>
                    {t('practice.rightIs', { answer: `${LETTERS[q.correct]}) ${q.options[q.correct]}` })}
                  </T>
                ) : null}
                <T k="b" color={right ? p.mintInk : p.roseInk} style={{ lineHeight: 22 }}>
                  {q.explanation}
                </T>
                {!q.verified ? (
                  <T k="tag" color={p.roseInk}>
                    {t('practice.notChecked')}
                  </T>
                ) : null}
                <Btn sm tone="violet" icon="smart_toy" label={t('practice.explain')} onPress={() => openTutorWith(explainMistakePrompt(asQuiz(q, index), picked ?? undefined, language))} />
              </KCard>
            </Animated.View>
          ) : null}

          <T k="tag" center color={p.mute}>
            {t('practice.aiNote')}
          </T>
        </View>
      </Screen>
    );
  }

  /* ---------------------------------------------------------------- results */
  if (phase === 'done') {
    const band = bandFor(score, questions.length);
    const tone = band === 'great' ? images.trophy : band === 'keep' ? images.oops : images.tutor;
    const message = band === 'great' ? t('practice.great') : band === 'good' ? t('practice.good') : t('practice.keep');
    const ringColor = band === 'great' ? '#22C55E' : band === 'keep' ? '#FF4D6D' : '#3d5afe';
    const pieces = [
      { c: '#FFC93C', style: { left: 28, top: 26 } },
      { c: '#22C55E', style: { left: 64, top: 70 } },
      { c: '#7C4DFF', style: { right: 36, top: 30 } },
      { c: '#FF8F1F', style: { right: 70, top: 84 } },
      { c: '#3d5afe', style: { left: 40, top: 130 } },
      { c: '#EC4899', style: { right: 30, top: 140 } },
    ];
    return (
      <Screen tabBar={false} bottomPad={32}>
        {header}
        <View style={{ paddingHorizontal: 16, gap: 16 }}>
          <Animated.View entering={FadeInUp.duration(300)}>
            <KCard style={{ alignItems: 'center', gap: 12, overflow: 'hidden' }}>
              {band === 'great' ? pieces.map((c, i) => <Confetti key={i} color={c.c} width={8} height={12} style={c.style} delay={i * 90} driftDelay={i * 200} />) : null}
              <KPill tone="blue" label={chosen?.title ?? ''} upper style={{ maxWidth: '100%', alignSelf: 'center' }} />
              <Ring value={pct} color={ringColor} accessibilityLabel={`${score}/${questions.length}`}>
                <T k="big">{`${score}/${questions.length}`}</T>
                <T k="tag" color={p.sub}>
                  {t('practice.rightWord')}
                </T>
              </Ring>
              <T k="h1" center>
                {t('practice.score', { score: `${score}/${questions.length}` })}
              </T>
              <Row gap={10}>
                <Image source={tone} contentFit="contain" style={{ width: 56, height: 56 }} accessibilityLabel="Professor Ollie" />
                <T k="b" color={p.sub} style={{ flex: 1 }}>
                  {message}
                </T>
              </Row>
            </KCard>
          </Animated.View>

          <Col gap={10}>
            {wrong.length > 0 ? (
              <Btn
                tone="violet"
                icon="auto_awesome"
                label={t('practice.reviewWrong')}
                onPress={() => openTutorWith(practiceReviewPrompt(wrong, { topic: chosen?.title ?? '', subject: chosen?.subjectName ?? '', score: `${score}/${questions.length}` }, language))}
              />
            ) : null}
            <Btn tone="soft" label={t('practice.again')} icon="refresh" onPress={() => chosen && void start(chosen)} />
            <Btn tone="ghost" label={t('practice.other')} onPress={() => setPhase('pick')} />
          </Col>

          <Col gap={10}>
            <Sect title={t('practice.yourAnswers')} />
            <List>
              {questions.map((question, i) => {
                const choice = results[i]?.picked ?? -1;
                // The first mistake opens by itself, so the student sees what to learn first.
                const firstWrong = questions.findIndex((x, k) => (results[k]?.picked ?? -1) !== x.correct);
                return (
                  <AnswerReview
                    key={i}
                    index={i}
                    last={i === questions.length - 1}
                    prompt={question.prompt}
                    right={choice === question.correct}
                    chosen={choice >= 0 ? `${LETTERS[choice]}) ${question.options[choice]}` : null}
                    correct={`${LETTERS[question.correct]}) ${question.options[question.correct]}`}
                    explanation={question.explanation}
                    defaultOpen={i === firstWrong}
                  />
                );
              })}
            </List>
          </Col>
          <T k="tag" center color={p.mute}>
            {t('practice.aiNote')}
          </T>
        </View>
      </Screen>
    );
  }

  /* ---------------------------------------------------------------- generating */
  if (phase === 'loading') {
    return (
      <Screen tabBar={false}>
        {header}
        <View style={{ alignItems: 'center', gap: 16, paddingHorizontal: 24, paddingTop: 24 }}>
          <Image source={images.thinking} contentFit="contain" style={{ width: 132, height: 143 }} accessibilityLabel="Professor Ollie is thinking" />
          <KPill tone="blue" label={chosen?.title ?? ''} style={{ maxWidth: '100%', alignSelf: 'center' }} />
          <T k="h3" center>
            {t('practice.making')}
          </T>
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
    <Screen tabBar={false} bottomPad={32}>
      {header}
      <View style={{ paddingHorizontal: 16, gap: 16 }}>
        <Reveal index={0}>
          <Row gap={12} top>
            <Col gap={6} f1>
              <T k="h1" accessibilityRole="header">
                {t('practice.pick')}
              </T>
              <T k="sm" color={p.sub}>
                {t('practice.pickHelp')}
              </T>
            </Col>
            <Image source={images.thinking} contentFit="contain" style={{ width: 80, height: 84 }} accessibilityIgnoresInvertColors />
          </Row>
        </Reveal>
        <Row gap={6} wrap>
          <FactChip icon="quiz" tone="blue" label={t('practice.chipQuestions')} />
          <FactChip icon="verified" tone="mint" label={t('practice.chipChecked')} />
          <FactChip icon="schedule" label={t('practice.chipTime')} />
          {Number.isFinite(left) ? <KPill tone="gold" label={t('practice.left', { left })} upper /> : null}
        </Row>

        {topicsError ? (
          <KCard flat style={{ alignItems: 'center', gap: 8 }}>
            <T k="b" center color={p.sub}>
              {topicsError}
            </T>
            <Btn sm tone="soft" label={t('tutor.retry')} onPress={retryTopics} />
          </KCard>
        ) : !groups ? (
          <Row gap={8} style={{ justifyContent: 'center', paddingVertical: 24 }}>
            <ActivityIndicator color={p.primary} />
            <T k="b" color={p.sub}>
              {t('practice.loadingTopics')}
            </T>
          </Row>
        ) : (
          <>
            <SearchBox
              value={query}
              onChangeText={setQuery}
              maxLength={120}
              placeholder={t('practice.search')}
              returnKeyType="go"
              autoCorrect={false}
              onSubmitEditing={() => (shown.length === 1 && group ? void start({ subjectId: group.id, subjectName: group.name, title: shown[0].title, hint: shown[0].hint }) : offerCustom && group ? void start({ subjectId: group.id, subjectName: group.name, title: q2 }) : undefined)}
              right={searching ? <IconBtn icon="close" label={t('practice.clearSearch')} onPress={() => setQuery('')} size={20} /> : undefined}
            />

            {recent.length > 0 ? (
              <Col gap={10}>
                <Sect title={t('practice.recent')} />
                {recent.map((r) => (
                  <TopicCard key={topicKey(r.subjectId, r.title)} icon="replay" subjectId={r.subjectId} title={r.title} record={r} onPress={() => void start({ subjectId: r.subjectId, subjectName: r.subjectName, title: r.title })} />
                ))}
              </Col>
            ) : null}

            {isGce && groups.length > 1 ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }} keyboardShouldPersistTaps="handled">
                {groups.map((g) => (
                  <Chip
                    key={g.id}
                    label={g.name}
                    on={g.id === group?.id}
                    onPress={() => {
                      haptic.select();
                      setGroupId(g.id);
                    }}
                  />
                ))}
              </ScrollView>
            ) : null}

            {group ? (
              <Col gap={10}>
                <Sect title={searching ? group.name : t('practice.allTopics')} right={searching ? undefined : <T k="tag" color={p.sub}>{group.name}</T>} />
                {shown.length > 0 ? (
                  <List>
                    {shown.map((topic, i) => (
                      <TopicRow
                        key={topic.id}
                        last={i === shown.length - 1}
                        title={topic.title}
                        hint={topic.hint}
                        record={recordFor(group.id, topic.title)}
                        onPress={() => void start({ subjectId: group.id, subjectName: group.name, title: topic.title, hint: topic.hint })}
                      />
                    ))}
                  </List>
                ) : null}
                {shown.length === 0 && group.topics.length > 0 ? (
                  <KCard flat>
                    <T k="b" color={p.sub}>
                      {t('practice.noMatch')}
                    </T>
                  </KCard>
                ) : null}
                {group.topics.length === 0 ? (
                  <KCard flat>
                    <T k="b" color={p.sub}>
                      {t('practice.noTopics')}
                    </T>
                  </KCard>
                ) : null}
                {offerCustom ? <TopicCard icon="auto_awesome" title={t('practice.customRow', { topic: q2 })} hint={t('practice.customRowHint')} onPress={() => void start({ subjectId: group.id, subjectName: group.name, title: q2 })} /> : null}
              </Col>
            ) : null}
          </>
        )}
      </View>
    </Screen>
  );
}
