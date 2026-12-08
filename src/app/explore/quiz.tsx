import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { ChipRow, Empty, ExploreScreen, ListSkeleton, Problem, SourceLine } from '@/components/edu/parts';
import { Ans, Bar, Btn, Col, Grid, KCard, KPill, Ms, Note, Ring, Row, Sect, Seg, Segs, T, Toggle, K, kp, type SegState } from '@/components/kit';
import { SUBJECT_ART } from '@/academic/subject-art';
import { ICON_ART } from '@/components/ui/ArtIcon';
import { EduClientError, isAbort } from '@/edu/client';
import { QUIZ_SOURCES, markQuiz, type QuizRequest } from '@/edu/quizSource';
import { quizSummary, useEduStore, type QuizRecord } from '@/edu/store';
import type { SourceCredit, TriviaQuestion } from '@/edu/types';
import type { EduProblem } from '@/edu/useEdu';

/** Each trivia topic's picture (a topic without one keeps its icon). */
const TOPIC_ART: Record<string, number | undefined> = { general: ICON_ART['ui-hint'], science: ICON_ART['explore-science'], maths: ICON_ART['explore-maths'], history: SUBJECT_ART.history, geography: SUBJECT_ART.geography, computers: SUBJECT_ART.computing };

/** Seconds allowed for each question when the timer is on. */
const SECONDS_PER_QUESTION = 20;
const COUNTS = ['5', '10', '15', '20'] as const;
const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];
const LEVEL_LABEL: Record<string, string> = { any: 'Any level', easy: 'Easy', medium: 'Medium', hard: 'Hard' };
const KIND_LABEL: Record<string, string> = { any: 'Mixed', multiple: 'Multiple choice', boolean: 'True or false' };

type Phase = 'setup' | 'loading' | 'playing' | 'done' | 'history';

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
const dateOf = (at: number) => new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

function HistoryRow({ record, topicLabel }: { record: QuizRecord; topicLabel: string }) {
  const p = kp();
  const pct = record.total > 0 ? Math.round((record.correct / record.total) * 100) : 0;
  return (
    <KCard tight flat>
      <Row gap={12} accessible accessibilityLabel={`${topicLabel}, ${dateOf(record.at)}: ${record.correct} out of ${record.total}, ${pct} percent`}>
        <Col gap={2} f1>
          <T w="800">{topicLabel}</T>
          <T k="sm" color={p.sub}>
            {dateOf(record.at)} · {LEVEL_LABEL[record.level] ?? record.level} · {clock(record.seconds)}
            {record.timed ? ' · timed' : ''}
          </T>
        </Col>
        <T k="h3" color={pct >= 70 ? K.mint : pct >= 40 ? p.text : K.rose}>
          {record.correct}/{record.total}
        </T>
      </Row>
    </KCard>
  );
}

/**
 * Quiz Centre: general-knowledge quizzes with a topic, a level, a question type and an optional timer; marked at once, with
 * the scores kept on the phone. The questions are trivia, and every screen says so: they are never shown as exam questions.
 */
export default function QuizScreen() {
  const p = kp();
  const source = QUIZ_SOURCES[0];
  const quizzes = useEduStore((s) => s.quizzes);
  const addQuiz = useEduStore((s) => s.addQuiz);
  const clearQuizzes = useEduStore((s) => s.clearQuizzes);
  const summary = quizSummary(quizzes);
  const topicLabel = (id: string) => source.topics.find((t) => t.id === id)?.label ?? id;

  const [phase, setPhase] = useState<Phase>('setup');
  const [topic, setTopic] = useState(source.topics[0].id);
  const [level, setLevel] = useState<QuizRequest['level']>('any');
  const [kind, setKind] = useState<QuizRequest['kind']>('any');
  const [count, setCount] = useState<(typeof COUNTS)[number]>('10');
  const [timed, setTimed] = useState(false);

  const [questions, setQuestions] = useState<TriviaQuestion[]>([]);
  const [credit, setCredit] = useState<SourceCredit | null>(null);
  const [problem, setProblem] = useState<EduProblem | null>(null);
  const [chosen, setChosen] = useState<(number | null)[]>([]);
  const [at, setAt] = useState(0);
  const [answered, setShown] = useState(false);
  const [left, setLeft] = useState(SECONDS_PER_QUESTION);
  // The answer shows once the student picks one, or when a timed question runs out of time.
  const shown = answered || (timed && phase === 'playing' && left === 0);
  const [seconds, setSeconds] = useState(0);
  const startedAt = useRef(0);
  const loading = useRef<AbortController | null>(null);

  useEffect(() => () => loading.current?.abort(), []);

  const start = async () => {
    loading.current?.abort();
    const controller = new AbortController();
    loading.current = controller;
    setProblem(null);
    setPhase('loading');
    try {
      const got = await source.load({ topic, level, kind, count: Number(count) }, controller.signal);
      if (controller.signal.aborted) return;
      if (got.questions.length === 0) {
        setProblem({ code: 'not_found', message: 'There are not enough questions for this choice. Try another level or question type.' });
        setPhase('setup');
        return;
      }
      setQuestions(got.questions);
      setCredit(got.credit);
      setChosen(got.questions.map(() => null));
      setAt(0);
      setShown(false);
      setLeft(SECONDS_PER_QUESTION);
      startedAt.current = Date.now();
      setPhase('playing');
    } catch (error) {
      if (isAbort(error)) return;
      setProblem(error instanceof EduClientError ? { code: error.code, message: error.message } : { code: 'failed', message: 'The quiz could not be loaded. Try again.' });
      setPhase('setup');
    }
  };

  const answer = (index: number | null) => {
    if (shown) return;
    setChosen((list) => list.map((value, i) => (i === at ? index : value)));
    setShown(true);
  };

  // The countdown for the question on screen. Running out of time counts as no answer.
  const ticking = phase === 'playing' && timed && !shown;
  useEffect(() => {
    if (!ticking) return;
    const timer = setInterval(() => setLeft((value) => Math.max(0, value - 1)), 1000);
    return () => clearInterval(timer);
  }, [ticking, at]);

  const next = () => {
    if (at + 1 < questions.length) {
      setAt(at + 1);
      setShown(false);
      setLeft(SECONDS_PER_QUESTION);
      return;
    }
    const took = Math.max(1, Math.round((Date.now() - startedAt.current) / 1000));
    const mark = markQuiz(questions, chosen);
    setSeconds(took);
    addQuiz({ topic, level, kind, total: mark.total, correct: mark.correct, seconds: took, timed });
    setPhase('done');
  };

  const leave = () => {
    loading.current?.abort();
    setPhase('setup');
  };

  if (phase === 'history') {
    return (
      <ExploreScreen title="Quiz history">
        <Btn sm tone="soft" icon="arrow_back" label="Back to the Quiz Centre" onPress={() => setPhase('setup')} />
        {quizzes.length === 0 ? (
          <Empty icon="history" title="No quiz taken yet" body="Your scores appear here after your first quiz. They stay on this phone." />
        ) : (
          <>
            <Grid cols={3}>
              {[
                ['Quizzes', String(summary.taken)],
                ['Best', `${summary.best}%`],
                ['Average', `${summary.average}%`],
              ].map(([label, value]) => (
                <KCard key={label} tight flat style={{ alignItems: 'center' }}>
                  <T k="h2">{value}</T>
                  <T k="tag" color={p.sub}>
                    {label}
                  </T>
                </KCard>
              ))}
            </Grid>
            <Col gap={10}>
              {quizzes.map((record) => (
                <HistoryRow key={record.id} record={record} topicLabel={topicLabel(record.topic)} />
              ))}
            </Col>
            <Btn sm tone="ghost" icon="delete" label="Clear my quiz history" onPress={clearQuizzes} />
          </>
        )}
      </ExploreScreen>
    );
  }

  if (phase === 'loading') {
    return (
      <ExploreScreen title="Quiz Centre">
        <T k="b" color={p.sub}>
          Fetching your questions…
        </T>
        <ListSkeleton rows={4} picture={false} />
        <Btn sm tone="soft" label="Cancel" onPress={leave} />
      </ExploreScreen>
    );
  }

  if (phase === 'playing' && questions[at]) {
    const question = questions[at];
    const picked = chosen[at];
    const segs: SegState[] = questions.map((q, i) => (i < at || (i === at && shown) ? (chosen[i] === q.answer ? 'ok' : 'no') : i === at ? 'now' : 'off'));
    const right = picked === question.answer;
    return (
      <ExploreScreen title={`Question ${at + 1} of ${questions.length}`}>
        <Segs items={segs} accessibilityLabel={`Question ${at + 1} of ${questions.length}`} />
        <Row gap={8} wrap>
          <KPill label="TRIVIA · NOT AN EXAM QUESTION" tone="gold" icon="lightbulb" />
          <KPill label={question.difficulty.toUpperCase()} tone="grey" />
        </Row>
        {timed ? (
          <Row gap={10}>
            <Ms name="timer" size={20} color={left <= 5 ? K.rose : p.sub} />
            <Bar value={(left / SECONDS_PER_QUESTION) * 100} tone={left <= 5 ? 'rose' : 'blue'} style={{ flex: 1 }} accessibilityLabel={`${left} seconds left`} />
            <T k="tag" color={left <= 5 ? K.rose : p.sub} style={{ width: 28, textAlign: 'right' }}>
              {left}s
            </T>
          </Row>
        ) : null}
        <T k="h2" accessibilityRole="header">
          {question.question}
        </T>
        <Col gap={10}>
          {question.options.map((option, i) => (
            <Ans key={`${at}-${i}`} k={LETTERS[i]} label={option} disabled={shown} onPress={() => answer(i)} state={!shown ? 'idle' : i === question.answer ? 'ok' : i === picked ? 'no' : 'idle'} />
          ))}
        </Col>
        {shown ? (
          <KCard flat style={{ gap: 10 }}>
            <View accessible accessibilityLiveRegion="polite">
              <T k="h3" color={right ? K.mint : K.rose}>
                {right ? 'Correct' : picked === null ? 'Time is up' : 'Not quite'}
              </T>
              {!right ? <T k="b">The answer is: {question.options[question.answer]}</T> : null}
            </View>
            <Btn label={at + 1 < questions.length ? 'Next question' : 'See my score'} trailingIcon="arrow_forward" onPress={next} />
          </KCard>
        ) : null}
        <Btn sm tone="ghost" label="Stop this quiz" onPress={leave} />
        <SourceLine source={credit} note={question.category} />
      </ExploreScreen>
    );
  }

  if (phase === 'done') {
    const mark = markQuiz(questions, chosen);
    const pct = mark.total > 0 ? Math.round((mark.correct / mark.total) * 100) : 0;
    return (
      <ExploreScreen title="Your score">
        <KCard flat style={{ alignItems: 'center', gap: 10 }}>
          <Ring value={pct} color={pct >= 70 ? K.mint : pct >= 40 ? K.blue : K.rose} accessibilityLabel={`${mark.correct} out of ${mark.total}, ${pct} percent`}>
            <T k="big">{pct}%</T>
          </Ring>
          <T k="h2" center>
            {mark.correct} out of {mark.total} correct
          </T>
          <T k="sm" center color={p.sub}>
            {topicLabel(topic)} · {LEVEL_LABEL[level]} · {clock(seconds)}
            {timed ? ' · timed' : ''}
          </T>
        </KCard>
        <Row gap={10}>
          <Btn flex label="Play again" icon="replay" onPress={start} />
          <Btn flex tone="soft" label="Change quiz" onPress={() => setPhase('setup')} />
        </Row>
        <Col gap={10}>
          <Sect title="Review" />
          {questions.map((q, i) => {
            const ok = chosen[i] === q.answer;
            return (
              <KCard key={q.id} tight flat>
                <Row gap={10} top>
                  <Ms name={ok ? 'check_circle' : 'cancel'} fill size={22} color={ok ? K.mint : K.rose} />
                  <Col gap={4} f1>
                    <T k="b" w="700">
                      {q.question}
                    </T>
                    {!ok ? (
                      <T k="sm" color={p.sub}>
                        Your answer: {chosen[i] === null ? 'none' : q.options[chosen[i] as number]}
                      </T>
                    ) : null}
                    <T k="sm" color={p.sub}>
                      Correct answer: {q.options[q.answer]}
                    </T>
                  </Col>
                </Row>
              </KCard>
            );
          })}
        </Col>
        <Note icon="lightbulb">{source.notice}</Note>
        <SourceLine source={credit} />
      </ExploreScreen>
    );
  }

  return (
    <ExploreScreen title="Quiz Centre">
      <Note icon="lightbulb">{source.notice} For real exam practice, use Practice and Papers.</Note>
      {problem ? <Problem error={problem} onRetry={start} /> : null}

      <Col gap={8}>
        <Sect title="Topic" />
        <Grid cols={2}>
          {source.topics.map((item) => (
            <KCard key={item.id} tight sel={item.id === topic} onPress={() => setTopic(item.id)} accessibilityRole="radio" accessibilityState={{ selected: item.id === topic }} accessibilityLabel={item.label}>
              <Row gap={8}>
                {TOPIC_ART[item.id] ? <Image source={TOPIC_ART[item.id]} contentFit="contain" style={{ width: 32, height: 32 }} accessibilityIgnoresInvertColors /> : <Ms name={item.icon} size={22} color={item.id === topic ? p.primary : p.sub} />}
                <T k="b" w="800" style={{ flex: 1 }}>
                  {item.label}
                </T>
              </Row>
            </KCard>
          ))}
        </Grid>
      </Col>

      <Col gap={8}>
        <Sect title="Level" />
        <ChipRow label="Level" value={level} onChange={setLevel} items={(['any', 'easy', 'medium', 'hard'] as const).map((key) => ({ key, label: LEVEL_LABEL[key] }))} />
      </Col>
      <Col gap={8}>
        <Sect title="Question type" />
        <ChipRow label="Question type" value={kind} onChange={setKind} items={(['any', 'multiple', 'boolean'] as const).map((key) => ({ key, label: KIND_LABEL[key] }))} />
      </Col>
      <Col gap={8}>
        <Sect title="How many questions" />
        <Seg value={count} onChange={setCount} accessibilityLabel="How many questions" items={COUNTS.map((key) => ({ key, label: key }))} />
      </Col>
      <KCard tight flat>
        <Row gap={12} between>
          <Col gap={2} f1>
            <T w="800">Timed quiz</T>
            <T k="sm" color={p.sub}>
              {SECONDS_PER_QUESTION} seconds for each question
            </T>
          </Col>
          <Toggle on={timed} onChange={setTimed} label="Timed quiz" />
        </Row>
      </KCard>

      <Btn label="Start the quiz" icon="play_arrow" onPress={start} />
      <Btn tone="soft" icon="history" label={summary.taken ? `Quiz history (${summary.taken})` : 'Quiz history'} onPress={() => setPhase('history')} />
    </ExploreScreen>
  );
}
