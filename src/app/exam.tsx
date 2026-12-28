import { Image } from 'expo-image';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, View } from 'react-native';

import { images } from '@/assets';
import { QuestionGrid } from '@/components/exam-centre/QuestionGrid';
import { SourceBadge } from '@/components/exam-centre/SourceBadge';
import { AnswerTile, type AnswerState } from '@/components/game/AnswerTile';
import { QuizFeedbackBar, sheetFooter } from '@/components/game/QuizFeedbackBar';
import { soft } from '@/components/kit/soft';
import { StateCard } from '@/components/hnd/HndUi';
import { Bar, Btn, Col, Foot, Hdr, Hero, IconBtn, K, KCard, KPill, LinkBtn, Ms, Note, Row, T, kp } from '@/components/kit';
import { Screen } from '@/components/layout/Screen';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { getPaper, type PastPaper } from '@/data/past-questions';
import { clock, counts, LOW_TIME_S, secondsLeft } from '@/exams/rules';
import { openAttemptFor, useExams, type LocalAttempt } from '@/exams/store';
import { syncAttempt } from '@/exams/sync';
import type { ExamMode } from '@/exams/types';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { playSound } from '@/lib/sounds';
import { usePremium } from '@/premium/store';
import { useAcademicProfile } from '@/store/academic';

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
      <Screen tabBar={false}>
        <Hdr inset={false} title={t('exams.title')} onBack={back} />
        <View style={{ paddingHorizontal: 16 }}>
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
  const p = kp();
  const [mode, setMode] = useState<ExamMode>('exam');
  const n = paper.questions.length;
  return (
    <Screen tabBar={false} bottomPad={24} footer={<Foot><Btn tone="gold" label={mode === 'exam' ? t('exams.startExam') : t('exams.startLearning')} trailingIcon="arrow_forward" onPress={() => onStart(mode)} /></Foot>}>
      <Hdr inset={false} title={t('exams.paperReady')} onBack={onBack} />
      <View style={{ paddingHorizontal: 16, gap: 16 }}>
        <Hero>
          <Row gap={12}>
            <Image source={images.exam} contentFit="contain" style={{ width: 76, height: 76 }} accessibilityLabel={t('papers.ollieCheering')} />
            <Col gap={4} f1>
              <T k="tag" color={K.gold}>
                {paper.subject} · {paper.label}
              </T>
              <T k="h3" color="#ffffff">
                {t('exams.paperSize', { n, m: paper.durationMin })}
              </T>
              <SourceBadge source="ai" />
            </Col>
          </Row>
        </Hero>

        <T k="h2" accessibilityRole="header">
          {t('exams.howToSit')}
        </T>

        <View accessibilityRole="radiogroup" style={{ gap: 12 }}>
          <ModeCard on={mode === 'exam'} icon="timer" fill="orange" tag="exams.modeExamTag" title={t('exams.modeExam')} body={t('exams.modeExamBody', { m: paper.durationMin })} onPress={() => setMode('exam')} />
          <ModeCard on={mode === 'learning'} icon="school" fill="mint" tag="exams.modeLearningTag" title={t('exams.modeLearning')} body={t('exams.modeLearningBody')} onPress={() => setMode('learning')} />
        </View>

        <Note icon="cloud_done" iconColor={p.primary}>
          {t('exams.savedEverywhere')}
        </Note>
      </View>
    </Screen>
  );
}

function ModeCard({ on, icon, fill, tag, title, body, onPress }: { on: boolean; icon: string; fill: 'orange' | 'mint'; tag: 'exams.modeExamTag' | 'exams.modeLearningTag'; title: string; body: string; onPress: () => void }) {
  const t = useT();
  const p = kp();
  return (
    <KCard sel={on} onPress={onPress} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`${title}. ${body}`} style={{ gap: 10 }}>
      <Row gap={12}>
        <ArtIcon name={fill === 'orange' ? 'exam-practice' : 'plan-lesson'} size={48} />
        <Col f1>
          <T k="h3">{title}</T>
          <T k="tag" color={fill === 'orange' ? p.orangeInk : p.mintInk}>
            {t(tag)}
          </T>
        </Col>
        <Ms name={on ? 'check_circle' : 'radio_button_unchecked'} color={on ? p.primary : p.mute} fill={on} />
      </Row>
      <T k="sm" color={p.sub}>
        {body}
      </T>
    </KCard>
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
    playSound('select');
    store.choose(clientId, current, choice === i ? null : i);
  };
  const next = () => (isLast ? setGrid(true) : store.go(clientId, current + 1));

  const tileState = (i: number): AnswerState => {
    if (!exam && checked) return i === q.correct ? 'correct' : i === choice ? 'incorrect' : 'default';
    return i === choice ? 'selected' : 'default';
  };
  const c = counts(attempt.answers, attempt.flags);
  const low = left !== null && left <= LOW_TIME_S;
  const p = kp();
  const flaggedCount = attempt.flags.filter(Boolean).length;

  const footer = exam ? (
    <Foot style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Btn tone="ghost" icon="arrow_back" label={t('exams.prev')} disabled={current === 0} onPress={() => store.go(clientId, current - 1)} />
        </View>
        <View style={{ flex: 1 }}>
          <Btn
            tone="soft"
            icon="flag"
            iconFill={!!attempt.flags[current]}
            label={attempt.flags[current] ? t('exams.flagged') : t('exams.flag')}
            onPress={() => {
              haptic.tap();
              store.toggleFlag(clientId, current);
            }}
          />
        </View>
        <View style={{ flex: 1.3 }}>
          <Btn label={isLast ? t('exams.finish') : t('exams.next')} trailingIcon={isLast ? 'task_alt' : 'arrow_forward'} onPress={next} />
        </View>
      </View>
      <LinkBtn
        center
        label={t('exams.handIn')}
        onPress={() =>
          Alert.alert(t('exams.handInTitle'), c.unanswered ? t('exams.handInOpen', { n: c.unanswered }) : t('exams.handInAll'), [
            { text: t('exams.keepGoing'), style: 'cancel' },
            { text: t('exams.handIn'), onPress: () => handIn('student') },
          ])
        }
      />
    </Foot>
  ) : (
    <QuizFeedbackBar
      state={!checked ? 'idle' : choice === q.correct ? 'correct' : 'incorrect'}
      question={q}
      canCheck={choice !== null}
      isLast={isLast}
      hintShown={hintAt === current || !q.tip}
      onHint={() => {
        haptic.success();
        playSound('reply');
        setHintAt(current);
      }}
      onCheck={() => {
        if (choice === null) return;
        const right = choice === q.correct;
        if (right) haptic.success();
        else haptic.error();
        playSound(right ? 'correct' : 'wrong');
        store.check(clientId, current);
      }}
      onContinue={next}
      onFlag={() => store.toggleFlag(clientId, current)}
      onListen={() => undefined}
    />
  );

  return (
    <Screen tabBar={false} footer={footer} bottomPad={24} {...(exam ? {} : { ...sheetFooter(checked ? 'correct' : 'idle'), background: soft().page })}>
      <Hdr
        inset={false}
        title={t('exams.questionOf', { n: current + 1, total: paper.questions.length })}
        onBack={leave}
        backIcon="close"
        backLabel={t('exams.leave')}
        right={
          <Row gap={6} style={{ paddingRight: 6 }}>
            {left !== null ? <KPill lg tone={low ? 'rose' : 'orange'} icon="timer" label={clock(left)} accessibilityLabel={t('exams.timeLeftA11y', { time: clock(left) })} /> : null}
            <IconBtn icon="apps" label={t('exams.allQuestions')} onPress={() => setGrid(true)} />
          </Row>
        }
      />
      <View style={{ paddingHorizontal: 16, gap: 14 }}>
        <Col gap={6}>
          <Bar thin value={Math.round((c.answered / paper.questions.length) * 100)} accessibilityLabel={t('exams.answeredOf', { n: c.answered, total: paper.questions.length })} />
          <Row between>
            <T k="tag" color={p.sub}>
              {exam ? t('exams.answeredOf', { n: c.answered, total: paper.questions.length }) : t('exams.modeLearning')}
            </T>
            {flaggedCount > 0 ? (
              <T k="tag" color={p.orangeInk}>
                {`${flaggedCount} ${t('exams.legendFlagged').toLowerCase()}`}
              </T>
            ) : null}
          </Row>
        </Col>

        <KCard style={{ gap: 10 }}>
          <Row gap={8}>
            {q.topic ? <KPill tone="blue" label={q.topic} upper style={{ maxWidth: '70%' }} /> : null}
            <View style={{ flex: 1 }} />
            {attempt.flags[current] ? <KPill tone="orange" icon="flag" label={t('exams.flagged')} /> : null}
          </Row>
          <T k="h2" accessibilityRole="header">
            {q.prompt}
          </T>
        </KCard>

        {!exam && hintAt === current && q.tip ? (
          <Note icon="lightbulb" iconColor={p.violetInk} style={{ backgroundColor: p.violetBg }}>
            <T k="sm" color={p.violetInk}>
              {q.tip}
            </T>
          </Note>
        ) : null}
        <View accessibilityRole="radiogroup" style={{ gap: 10 }}>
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
