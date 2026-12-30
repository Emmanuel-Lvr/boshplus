import { Image } from 'expo-image';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';

import { images } from '@/assets';
import { AskOllie, ExamHero, QuietLine, SoftFoot, SoftState, Tag, softPage } from '@/components/exam-centre/ExamParts';
import { QuestionGrid } from '@/components/exam-centre/QuestionGrid';
import { SourceBadge } from '@/components/exam-centre/SourceBadge';
import { AnswerSheet } from '@/components/game/AnswerSheet';
import { AnswerTile, type AnswerState } from '@/components/game/AnswerTile';
import { Bar, Btn, Col, K, Ms, Rise, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { Eyebrow, OllieBubble, Rich, RoundBtn, SoftCard, TitleRow, TopRow } from '@/components/kit/SoftParts';
import { Screen } from '@/components/layout/Screen';
import { ArtIcon, type ArtName } from '@/components/ui/ArtIcon';
import { PopIn, SwapIn } from '@/components/ui/motion';
import { getPaper, type PastPaper } from '@/data/past-questions';
import { explainMistakePrompt } from '@/data/tutor-handoff';
import { clock, counts, LOW_TIME_S, secondsLeft } from '@/exams/rules';
import { openAttemptFor, useExams, type LocalAttempt } from '@/exams/store';
import { syncAttempt } from '@/exams/sync';
import type { ExamMode } from '@/exams/types';
import { useAnswerInView } from '@/hooks/use-answer-in-view';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { playSound } from '@/lib/sounds';
import { openTutorWith } from '@/lib/tutor-handoff';
import { usePremium } from '@/premium/store';
import { useAcademicProfile } from '@/store/academic';
import { useSettingsStore } from '@/store/settings';
import { isDark } from '@/theme';

/**
 * Sitting a paper in the Exam Centre. First the student picks a mode: Learning (each answer is checked as it is given, with
 * the working) or Exam (timed, flags, the all-questions sheet where it is handed in, nothing shown before that). Every answer is kept on
 * the phone at once and sent to the server in the background (src/exams), so a lost connection or a closed app loses
 * nothing: opening the paper again carries on where it stopped.
 */

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];
/** Changes are sent this long after the last one, so a burst of taps is one request. */
const SYNC_DELAY_MS = 1500;
/** Longer questions are set smaller. */
const LONG_PROMPT = 110;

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
      <Screen tabBar={false} background={soft().page}>
        <TitleRow title={t('exams.title')} onBack={back} />
        <View style={{ paddingHorizontal: 16 }}>
          <SoftState image={images.paperProblem} title={t('exams.paperGone')}>
            <Btn tone="violet" label={t('exams.backToExams')} onPress={back} />
          </SoftState>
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

/** What the paper is about, from its own questions: up to four topics, or its title when they are not named. */
function aboutPaper(paper: PastPaper): string {
  const topics = [...new Set(paper.questions.map((q) => q.topic).filter((x): x is string => !!x))];
  return topics.length ? topics.slice(0, 4).join(' · ') : paper.title;
}

function StartView({ paper, onBack, onStart }: { paper: PastPaper; onBack: () => void; onStart: (mode: ExamMode) => void }) {
  const t = useT();
  const [mode, setMode] = useState<ExamMode>('exam');
  const n = paper.questions.length;
  const exam = mode === 'exam';
  return (
    <Screen
      tabBar={false}
      bottomPad={24}
      {...softPage()}
      footer={
        <SoftFoot>
          <Btn tone="gold" label={exam ? t('exams.startExam') : t('exams.startLearning')} trailingIcon="arrow_forward" onPress={() => onStart(mode)} />
        </SoftFoot>
      }
    >
      <TitleRow title={t('xn.getReady')} onBack={onBack} />
      <View style={{ paddingHorizontal: 16, gap: 14 }}>
        <ExamHero tag={`${paper.label} · ${t('xn.nQuestions', { n })}`} title={paper.subject} sub={aboutPaper(paper)} image={images.exam} size={112}>
          <Row gap={8} wrap>
            <Tag tone="white" art="ui-clock" label={exam ? t('exams.minutes', { n: paper.durationMin }) : t('xn.noTimer')} />
            <Tag tone="gold" art="ui-xp" label={t('xn.upToXp', { n: n * 10 })} />
          </Row>
        </ExamHero>
        <SourceBadge source="ai" />

        <T size={20} lh={26} w="900" accessibilityRole="header" style={{ marginTop: 6, marginHorizontal: 2 }}>
          {t('exams.howToSit')}
        </T>
        <View accessibilityRole="radiogroup" accessibilityLabel={t('exams.howToSit')} style={{ gap: 12 }}>
          <ModeCard on={exam} art="ui-clock" title={t('exams.modeExam')} body={t('xn.examBody')} onPress={() => setMode('exam')} />
          <ModeCard on={!exam} art="ui-hint" title={t('exams.modeLearning')} body={t('xn.learningBody')} onPress={() => setMode('learning')} />
        </View>

        <View style={{ marginTop: 6 }}>
          <QuietLine art="icon-saved">{`${t('xn.savedHere')} ${exam ? t('xn.clockIfLeave') : t('xn.comeBack')}`}</QuietLine>
        </View>
      </View>
    </Screen>
  );
}

function ModeCard({ on, art, title, body, onPress }: { on: boolean; art: ArtName; title: string; body: string; onPress: () => void }) {
  const p = kp();
  const s = soft();
  const line = on ? K.violet : s.lip;
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={`${title}. ${body}`}
      accessibilityState={{ checked: on, selected: on }}
      onPress={() => {
        haptic.select();
        onPress();
      }}
      style={{ marginBottom: 4 }}
    >
      {({ pressed }) => (
        <View style={[{ padding: 14, borderWidth: 3, borderColor: line, borderRadius: 20, backgroundColor: p.card, flexDirection: 'row', alignItems: 'center', gap: 12 }, pressed ? { transform: [{ translateY: 3 }] } : { boxShadow: `0 4px 0 0 ${line}` }]}>
          <ArtIcon name={art} size={50} />
          <Col f1>
            <T size={18} lh={24} w="900">
              {title}
            </T>
            <T size={14} lh={20} w="600" color={p.sub}>
              {body}
            </T>
          </Col>
          <View style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 3, borderColor: on ? K.violet : s.idle, backgroundColor: on ? K.violet : 'transparent', alignItems: 'center', justifyContent: 'center' }}>{on ? <Ms name="check" size={18} color="#ffffff" /> : null}</View>
        </View>
      )}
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
  const language = useSettingsStore((st) => st.language);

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
  const go = (idx: number) => {
    store.go(clientId, idx);
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  };
  const next = () => (isLast ? setGrid(true) : go(current + 1));
  const total = paper.questions.length;
  const right = choice === q.correct;
  // In Learning mode a checked question shows its answer sheet in place of the buttons.
  const shown = !exam && checked;
  const { scrollRef, lowTile, bar, onScroll } = useAnswerInView(shown);

  const tileState = (i: number): AnswerState => {
    if (shown) return i === q.correct ? 'correct' : i === choice ? 'incorrect' : 'default';
    return i === choice ? 'selected' : 'default';
  };
  const c = counts(attempt.answers, attempt.flags);
  const low = left !== null && left <= LOW_TIME_S;
  const flagged = !!attempt.flags[current];
  const p = kp();
  const s = soft();

  const check = () => {
    if (choice === null) return;
    if (right) haptic.success();
    else haptic.error();
    playSound(right ? 'correct' : 'wrong');
    store.check(clientId, current);
  };
  const askToHandIn = () =>
    Alert.alert(t('exams.handInTitle'), c.unanswered === 0 ? t('exams.handInAll') : c.unanswered === 1 ? t('xn.handInOneOpen') : t('exams.handInOpen', { n: c.unanswered }), [
      { text: t('exams.keepGoing'), style: 'cancel' },
      { text: t('exams.handIn'), onPress: () => handIn('student') },
    ]);

  const footer = shown ? (
    <View ref={bar} collapsable={false}>
      <AnswerSheet right={right} title={right ? t('qz.right') : t('xn.notQuite')} sub={right ? t('qz.whyRight') : t('xn.nowYouKnow')}>
        <Rise delay={120}>
          <View style={{ paddingVertical: 12, paddingHorizontal: 14, borderRadius: 16, backgroundColor: s.page }}>
            <Rich text={q.explanation.map((x) => x.text).join('')} lh={22} w="700" />
          </View>
        </Rise>
        <AskOllie onPress={() => openTutorWith(explainMistakePrompt({ ...q, xp: 0 }, choice ?? undefined, language))} />
        <Btn tone="gold" label={isLast ? t('exams.finish') : t('xn.nextQuestion')} trailingIcon="arrow_forward" onPress={next} />
      </AnswerSheet>
    </View>
  ) : (
    <SoftFoot>
      <Row gap={10} top>
        <SquareBtn icon="arrow_back" label={t('xn.before')} disabled={current === 0} onPress={() => go(current - 1)} />
        <SquareBtn icon="apps" text={t('xn.allN', { n: total })} label={t('exams.allQuestions')} onPress={() => setGrid(true)} />
        {exam ? (
          <Btn flex tone="gold" label={isLast ? t('exams.finish') : t('exams.next')} trailingIcon="arrow_forward" onPress={next} />
        ) : (
          <Btn flex tone={choice === null ? 'off' : 'violet'} disabled={choice === null} label={t('qz.check')} onPress={check} />
        )}
      </Row>
    </SoftFoot>
  );

  return (
    <Screen tabBar={false} bottomPad={24} scrollRef={scrollRef} onScroll={onScroll} {...softPage()} {...(shown ? { footerBackground: 'transparent' } : {})} footer={footer}>
      <TopRow>
        <RoundBtn icon="close" label={t('exams.leave')} onPress={leave} />
        <Col gap={5} f1>
          <T size={13} lh={17} w="800" color={p.sub} maxFontSizeMultiplier={1.2}>
            {t('exams.answeredOf', { n: c.answered, total })}
          </T>
          <Bar tone="violet" track={isDark() ? s.track : '#dcd5fb'} value={(c.answered / total) * 100} accessibilityLabel={t('exams.answeredOf', { n: c.answered, total })} />
        </Col>
        <TimePill seconds={left} low={low} />
      </TopRow>
      <View style={{ paddingHorizontal: 16, paddingTop: 4, gap: 16 }}>
        {low ? (
          <PopIn>
            <View accessibilityLiveRegion="polite" style={{ paddingVertical: 10, paddingHorizontal: 14, borderRadius: 16, backgroundColor: isDark() ? p.roseBg : '#ffe4e9' }}>
              <T lh={20} w="800" color={isDark() ? p.roseInk : '#8f0f2d'}>
                {c.unanswered === 0 ? t('xn.lowDone') : c.unanswered === 1 ? t('xn.lowOne') : t('xn.lowMany', { n: c.unanswered })}
              </T>
            </View>
          </PopIn>
        ) : null}

        <SwapIn key={current} style={{ gap: 16 }}>
          <SoftCard
            head={
              <Row gap={8} style={{ minHeight: 52, paddingVertical: 4, paddingLeft: 16, paddingRight: 6 }}>
                <Col f1>
                  <Eyebrow color="#ffffff">{t('exams.questionOf', { n: current + 1, total })}</Eyebrow>
                  {q.topic ? (
                    <T size={13} lh={17} w="700" color="#ffffff" numberOfLines={1}>
                      {q.topic}
                    </T>
                  ) : null}
                </Col>
                <FlagBtn on={flagged} onPress={() => store.toggleFlag(clientId, current)} />
              </Row>
            }
          >
            <Rich text={q.prompt} size={q.prompt.length > LONG_PROMPT ? 18 : 22} lh={q.prompt.length > LONG_PROMPT ? 26 : 30} w="900" accessibilityRole="header" style={{ paddingTop: 16, paddingHorizontal: 16, paddingBottom: 20 }} />
          </SoftCard>

          <View accessibilityLabel={t('exams.questionOf', { n: current + 1, total })} style={{ gap: 11 }}>
            {q.options.map((o, i) => (
              <View key={i} ref={i === Math.max(q.correct, choice ?? 0) ? lowTile : undefined} collapsable={false}>
                <AnswerTile letter={LETTERS[i] ?? String(i + 1)} text={o} state={tileState(i)} disabled={shown} onPress={() => pick(i)} />
              </View>
            ))}
          </View>

          {exam ? (
            <T size={14} lh={19} w="700" center color={p.sub}>
              {t('xn.canChange')}
            </T>
          ) : !checked && q.tip ? (
            <View accessibilityLiveRegion="polite">
              <OllieBubble
                avatar={<Image source={images.tutorAvatar} contentFit="cover" style={{ width: 50, height: 50, borderRadius: 25 }} accessible={false} accessibilityIgnoresInvertColors />}
                title={hintAt === current ? t('qz.hint') : t('qz.needHint')}
                body={hintAt === current ? q.tip : t('qz.hintBody')}
                onPress={
                  hintAt === current
                    ? undefined
                    : () => {
                        haptic.success();
                        playSound('reply');
                        setHintAt(current);
                      }
                }
              />
            </View>
          ) : null}
        </SwapIn>
      </View>
      <QuestionGrid
        visible={grid}
        answers={attempt.answers}
        flags={attempt.flags}
        current={current}
        onGo={(i) => {
          setGrid(false);
          go(i);
        }}
        onClose={() => setGrid(false)}
        onHandIn={askToHandIn}
      />
    </Screen>
  );
}

/** The time left, red in the last five minutes; Learning mode says there is none. */
function TimePill({ seconds, low }: { seconds: number | null; low: boolean }) {
  const t = useT();
  const p = kp();
  const text = seconds === null ? t('xn.noTimer') : clock(seconds);
  return (
    <View
      accessible
      accessibilityLabel={seconds === null ? text : t('exams.timeLeftA11y', { time: text })}
      style={{ minHeight: 40, paddingLeft: 7, paddingRight: 13, borderRadius: 999, flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: low ? '#c2183f' : p.card, marginBottom: 3, boxShadow: `0 3px 0 0 ${low ? '#8f0f2d' : soft().lip}` }}
    >
      <ArtIcon name={seconds === null ? 'ui-hint' : 'ui-clock'} size={25} />
      <T size={seconds === null ? 14 : 17} lh={22} w="900" color={low ? '#ffffff' : p.text} maxFontSizeMultiplier={1.15} style={{ fontVariant: ['tabular-nums'] }}>
        {text}
      </T>
    </View>
  );
}

/** Marks the question to come back to. On the violet band: gold when it is on. */
function FlagBtn({ on, onPress }: { on: boolean; onPress: () => void }) {
  const t = useT();
  const ink = on ? '#4a3700' : '#ffffff';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={on ? t('exams.flagged') : t('exams.flag')}
      accessibilityState={{ selected: on }}
      onPress={() => {
        haptic.tap();
        onPress();
      }}
    >
      {({ pressed }) => (
        <View style={{ minHeight: 44, paddingLeft: 9, paddingRight: 12, borderRadius: 14, flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: on ? K.gold : 'rgba(255,255,255,0.18)', opacity: pressed ? 0.7 : 1 }}>
          <Ms name="flag" size={20} fill={on} color={ink} />
          <T size={14} lh={18} w="900" color={ink} maxFontSizeMultiplier={1.2}>
            {on ? t('exams.flagged') : t('exams.flag')}
          </T>
        </View>
      )}
    </Pressable>
  );
}

/** The white buttons beside Next: the question before, and all the questions. */
function SquareBtn({ icon, text, label, disabled, onPress }: { icon: string; text?: string; label: string; disabled?: boolean; onPress: () => void }) {
  const p = kp();
  const s = soft();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      style={{ marginBottom: 5 }}
    >
      {({ pressed }) => (
        <View style={[{ height: 56, minWidth: 54, paddingHorizontal: text ? 14 : 0, borderRadius: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: p.card, opacity: disabled ? 0.45 : 1 }, pressed ? { transform: [{ translateY: 4 }] } : { boxShadow: `0 5px 0 0 ${s.lip}` }]}>
          <Ms name={icon} size={23} color={text ? s.ink : p.text} />
          {text ? (
            <T lh={20} w="900" color={s.ink} maxFontSizeMultiplier={1.15}>
              {text}
            </T>
          ) : null}
        </View>
      )}
    </Pressable>
  );
}
