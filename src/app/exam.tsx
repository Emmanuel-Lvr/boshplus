import { Image } from 'expo-image';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';

import { images } from '@/assets';
import { SourceBadge } from '@/components/exam-centre/SourceBadge';
import { QuestionGrid } from '@/components/exam-centre/QuestionGrid';
import { AnswerTile, type AnswerState } from '@/components/game/AnswerTile';
import { QuizFeedbackBar } from '@/components/game/QuizFeedbackBar';
import { HndHeader, StateCard } from '@/components/hnd/HndUi';
import { Screen } from '@/components/layout/Screen';
import { Icon } from '@/components/ui/Icon';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { getPaper, type PastPaper } from '@/data/past-questions';
import { clock, counts, LOW_TIME_S, secondsLeft } from '@/exams/rules';
import { openAttemptFor, useExams, type LocalAttempt } from '@/exams/store';
import { syncAttempt } from '@/exams/sync';
import type { ExamMode } from '@/exams/types';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { usePremium } from '@/premium/store';
import { useAcademicProfile } from '@/store/academic';
import { colors } from '@/theme';

/**
 * Sitting a paper in the Exam Centre. First the student picks a mode: Learning (each answer is checked as it is given, with
 * the working) or Exam (timed, flags, the all-questions grid, nothing shown until it is handed in). Every answer is kept on
 * the phone at once and sent to the server in the background (src/exams), so a lost connection or a closed app loses
 * nothing: opening the paper again carries on where it stopped.
 */

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];
/** Changes are sent this long after the last one, so a burst of taps is one request. */
const SYNC_DELAY_MS = 1500;

export default function ExamScreen() {
  const t = useT();
  const router = useRouter();
  const params = useLocalSearchParams<{ paper?: string; attempt?: string }>();
  const path = useAcademicProfile().path;
  const premium = usePremium();
  const attempts = useExams((s) => s.attempts);
  const [clientId, setClientId] = useState<string | null>(() => params.attempt ?? (params.paper ? (openAttemptFor(useExams.getState().attempts, params.paper)?.clientId ?? null) : null));
  const attempt = clientId ? attempts[clientId] : undefined;
  const paper = getPaper(path, attempt?.paperRef ?? params.paper);
  const back = () => (router.canGoBack() ? router.back() : router.navigate('/past-questions'));

  if (!paper) {
    return (
      <Screen tabBar={false} headerPadding={16} header={<HndHeader title={t('exams.title')} subtitle={t('exams.sourceAi')} onBack={back} />}>
        <View className="px-margin pt-space-md">
          <StateCard image={images.thinking} title={t('exams.paperGone')} action={t('exams.backToExams')} onAction={back} />
        </View>
      </Screen>
    );
  }
  if (attempt?.status === 'handed_in') return <Redirect href={{ pathname: '/exam-results', params: { attempt: attempt.clientId } }} />;
  if (!attempt) {
    const start = (mode: ExamMode) => {
      if (!paper.free && !premium) {
        router.push('/paywall');
        return;
      }
      haptic.tap();
      const id = useExams.getState().begin(paper, mode);
      setClientId(id);
      void syncAttempt(id);
    };
    return <StartView paper={paper} onBack={back} onStart={start} />;
  }
  return <Sitting paper={paper} attempt={attempt} />;
}

/* ------------------------------------------------------------------------------------------------ choosing a mode */

function StartView({ paper, onBack, onStart }: { paper: PastPaper; onBack: () => void; onStart: (mode: ExamMode) => void }) {
  const t = useT();
  const [mode, setMode] = useState<ExamMode>('exam');
  const n = paper.questions.length;
  return (
    <Screen tabBar={false} headerPadding={16} header={<HndHeader title={paper.subject} subtitle={paper.label} onBack={onBack} />} bottomPad={24}>
      <View className="gap-space-md px-margin pt-space-md">
        <SourceBadge source="ai" />
        <View className="flex-row items-center gap-3">
          <Image source={images.mascotAvatar} contentFit="contain" style={{ width: 56, height: 56 }} accessibilityLabel={t('papers.ollieCheering')} />
          <View className="min-w-0 flex-1">
            <Text variant="headline-md" accessibilityRole="header">
              {t('exams.howToSit')}
            </Text>
            <Text variant="body-sm" className="text-on-surface-variant">
              {t('exams.paperSize', { n, m: paper.durationMin })}
            </Text>
          </View>
        </View>

        <View accessibilityRole="radiogroup" className="gap-3">
          <ModeCard on={mode === 'exam'} icon="timer" title={t('exams.modeExam')} body={t('exams.modeExamBody', { m: paper.durationMin })} onPress={() => setMode('exam')} />
          <ModeCard on={mode === 'learning'} icon="school" title={t('exams.modeLearning')} body={t('exams.modeLearningBody')} onPress={() => setMode('learning')} />
        </View>

        <View className="flex-row items-start gap-2 rounded-2xl bg-surface-container-low p-3">
          <Icon name="cloud_done" size={20} color={colors.primary} />
          <Text variant="body-sm" className="min-w-0 flex-1 text-on-surface-variant">
            {t('exams.savedEverywhere')}
          </Text>
        </View>

        <TactileButton label={mode === 'exam' ? t('exams.startExam') : t('exams.startLearning')} trailingIcon="arrow_forward" onPress={() => onStart(mode)} />
      </View>
    </Screen>
  );
}

function ModeCard({ on, icon, title, body, onPress }: { on: boolean; icon: string; title: string; body: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      onPress={onPress}
      className="flex-row items-start gap-3 rounded-[20px] bg-surface-container-lowest p-space-md"
      style={{ borderWidth: 2, borderColor: on ? colors['primary-container'] : colors['surface-container-high'], boxShadow: on ? `0 3px 0 0 ${colors.primary}` : undefined }}
    >
      <View className="h-11 w-11 items-center justify-center rounded-xl" style={{ backgroundColor: on ? colors['primary-fixed'] : colors['surface-container'] }}>
        <Icon name={icon} size={24} color={on ? colors.primary : colors['on-surface-variant']} />
      </View>
      <View className="min-w-0 flex-1">
        <Text variant="body-lg" weight="900">
          {title}
        </Text>
        <Text variant="body-sm" className="text-on-surface-variant">
          {body}
        </Text>
      </View>
      <Icon name={on ? 'radio_button_checked' : 'radio_button_unchecked'} size={24} color={on ? colors.primary : colors.outline} />
    </Pressable>
  );
}

/* ------------------------------------------------------------------------------------------------ answering */

function Sitting({ paper, attempt }: { paper: PastPaper; attempt: LocalAttempt }) {
  const t = useT();
  const router = useRouter();
  const [now, setNow] = useState(() => Date.now());
  const [grid, setGrid] = useState(false);
  const [hintAt, setHintAt] = useState<number | null>(null);
  const { clientId, mode, current } = attempt;
  const exam = mode === 'exam';
  const q = paper.questions[current];
  const choice = attempt.answers[current];
  const checked = attempt.checked[current];
  const isLast = current === paper.questions.length - 1;
  const left = secondsLeft(attempt.deadline, now);
  const store = useExams.getState();

  const handIn = (by: 'student' | 'time') => {
    setGrid(false);
    useExams.getState().handIn(clientId, paper, by);
    void syncAttempt(clientId);
    router.replace({ pathname: '/exam-results', params: { attempt: clientId } });
  };

  // The clock ticks every second; at zero the exam is handed in with what has been answered.
  useEffect(() => {
    if (!exam) return;
    const timer = setInterval(() => {
      const at = Date.now();
      setNow(at);
      const a = useExams.getState().attempts[clientId];
      if (a?.status === 'in_progress' && a.deadline !== null && at >= a.deadline) {
        clearInterval(timer);
        handIn('time');
      }
    }, 1000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `handIn` only reads the store and the router.
  }, [exam, clientId]);

  // Changes go to the server a moment after the last one, and again every 20 seconds while the paper is open.
  useEffect(() => {
    const timer = setTimeout(() => void syncAttempt(clientId), SYNC_DELAY_MS);
    return () => clearTimeout(timer);
  }, [clientId, attempt.seq]);
  useEffect(() => {
    const timer = setInterval(() => void syncAttempt(clientId), 20_000);
    return () => clearInterval(timer);
  }, [clientId]);

  const leave = () =>
    Alert.alert(t('exams.leaveTitle'), exam ? t('exams.leaveBodyExam') : t('exams.leaveBody'), [
      { text: t('exams.keepGoing'), style: 'cancel' },
      { text: t('exams.leave'), onPress: () => (router.canGoBack() ? router.back() : router.navigate('/past-questions')) },
    ]);

  const pick = (i: number) => {
    if (checked) return;
    haptic.select();
    store.choose(clientId, current, choice === i ? null : i);
  };
  const next = () => (isLast ? setGrid(true) : store.go(clientId, current + 1));

  const tileState = (i: number): AnswerState => {
    if (!exam && checked) return i === q.correct ? 'correct' : i === choice ? 'incorrect' : 'default';
    return i === choice ? 'selected' : 'default';
  };
  const c = counts(attempt.answers, attempt.flags);
  const low = left !== null && left <= LOW_TIME_S;

  const header = (
    <View className="flex-row items-center gap-2">
      <Pressable accessibilityRole="button" accessibilityLabel={t('exams.leave')} onPress={leave} className="h-12 w-12 items-center justify-center rounded-2xl bg-surface-container">
        <Icon name="close" size={22} color={colors['on-surface']} />
      </Pressable>
      <View className="min-w-0 flex-1">
        <Text variant="label-md" weight="900" numberOfLines={1}>
          {t('exams.questionOf', { n: current + 1, total: paper.questions.length })}
        </Text>
        <Text variant="body-sm" className="text-on-surface-variant" numberOfLines={1}>
          {exam ? t('exams.answeredOf', { n: c.answered, total: paper.questions.length }) : t('exams.modeLearning')}
        </Text>
      </View>
      {left !== null ? (
        <View accessibilityLabel={t('exams.timeLeftA11y', { time: clock(left) })} className="h-10 flex-row items-center gap-1 rounded-full px-3" style={{ backgroundColor: low ? '#ffe4e6' : colors['surface-container'] }}>
          <Icon name="timer" size={18} color={low ? '#9f1239' : colors['on-surface']} />
          <Text variant="label-lg" weight="900" style={{ color: low ? '#9f1239' : colors['on-surface'], fontVariant: ['tabular-nums'] }}>
            {clock(left)}
          </Text>
        </View>
      ) : null}
      <Pressable accessibilityRole="button" accessibilityLabel={t('exams.allQuestions')} onPress={() => setGrid(true)} className="h-12 w-12 items-center justify-center rounded-2xl bg-surface-container">
        <Icon name="grid_view" size={22} color={colors['on-surface']} />
      </Pressable>
    </View>
  );

  const footer = exam ? (
    <View className="max-w-[640px] flex-row items-center gap-2 self-center px-gutter py-space-md" style={{ width: '100%' }}>
      <TactileButton label={t('exams.prev')} tone="soft" size="md" fullWidth={false} leadingIcon="arrow_back" disabled={current === 0} onPress={() => store.go(clientId, current - 1)} />
      <TactileButton
        label={attempt.flags[current] ? t('exams.flagged') : t('exams.flag')}
        tone="soft"
        size="md"
        fullWidth={false}
        leadingIcon="flag"
        fgColor={attempt.flags[current] ? '#D66C00' : undefined}
        onPress={() => {
          haptic.tap();
          store.toggleFlag(clientId, current);
        }}
      />
      <TactileButton label={isLast ? t('exams.finish') : t('exams.next')} size="md" flex trailingIcon={isLast ? 'task_alt' : 'arrow_forward'} onPress={next} />
    </View>
  ) : (
    <QuizFeedbackBar
      state={!checked ? 'idle' : choice === q.correct ? 'correct' : 'incorrect'}
      question={q}
      canCheck={choice !== null}
      isLast={isLast}
      hintShown={hintAt === current || !q.tip}
      onHint={() => {
        haptic.success();
        setHintAt(current);
      }}
      onCheck={() => {
        if (choice === null) return;
        const right = choice === q.correct;
        if (right) haptic.success();
        else haptic.error();
        store.check(clientId, current);
      }}
      onContinue={next}
      onFlag={() => store.toggleFlag(clientId, current)}
      onListen={() => undefined}
    />
  );

  return (
    <Screen tabBar={false} headerPadding={12} header={header} footer={footer} bottomPad={24}>
      <View className="w-full max-w-[640px] gap-space-md self-center px-gutter pt-space-md">
        <View className="h-2 overflow-hidden rounded-full bg-surface-container" accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: paper.questions.length, now: c.answered }}>
          <View className="h-2 rounded-full bg-primary" style={{ width: `${Math.round((c.answered / paper.questions.length) * 100)}%` }} />
        </View>
        {attempt.flags[current] ? (
          <View className="flex-row items-center gap-1 self-start rounded-lg px-2 py-1" style={{ backgroundColor: '#FFE7D1' }}>
            <Icon name="flag" size={14} color="#8a4500" />
            <Text variant="label-sm" weight="900" style={{ color: '#8a4500' }}>
              {t('exams.flagged')}
            </Text>
          </View>
        ) : null}
        <Text variant="headline-md" accessibilityRole="header">
          {q.prompt}
        </Text>
        {!exam && hintAt === current && q.tip ? (
          <View className="flex-row items-start gap-2 rounded-2xl bg-surface-container-low p-3">
            <Icon name="lightbulb" size={20} color={colors.tertiary} />
            <Text variant="body-md" className="min-w-0 flex-1">
              {q.tip}
            </Text>
          </View>
        ) : null}
        <View accessibilityRole="radiogroup" className="gap-space-sm">
          {q.options.map((o, i) => (
            <AnswerTile key={i} letter={LETTERS[i] ?? String(i + 1)} text={o} state={tileState(i)} disabled={!exam && checked} onPress={() => pick(i)} />
          ))}
        </View>
      </View>
      <QuestionGrid
        visible={grid}
        answers={attempt.answers}
        flags={attempt.flags}
        current={current}
        secondsLeft={left}
        onGo={(i) => {
          setGrid(false);
          store.go(clientId, i);
        }}
        onClose={() => setGrid(false)}
        onHandIn={() =>
          Alert.alert(t('exams.handInTitle'), c.unanswered ? t('exams.handInOpen', { n: c.unanswered }) : t('exams.handInAll'), [
            { text: t('exams.keepGoing'), style: 'cancel' },
            { text: t('exams.handIn'), onPress: () => handIn('student') },
          ])
        }
      />
    </Screen>
  );
}
