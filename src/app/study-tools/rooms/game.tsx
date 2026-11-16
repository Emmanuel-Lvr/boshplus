import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { Col, K, KCard, KPill, Ms, Rise, Row, Sect, T, kp } from '@/components/kit';
import { AwardChips, StatBox, secondsText } from '@/components/rooms/QuizStage';
import { SkeletonList, StatePanel, levelLabel, topicLabel } from '@/components/rooms/RoomUi';
import { ToolScreen } from '@/components/studytools/parts';
import { useT } from '@/i18n';
import { subjectName } from '@/rooms/quiz/bank';
import { quizRoomApi } from '@/rooms/quiz/api';
import type { GameDetail, GameQuestion } from '@/rooms/quiz/types';

const LETTERS = 'ABCDEF';

/** The review of one game: the rank after each question, then every question with the student's answer and the right one. */
export default function GameReview() {
  const t = useT();
  const { session } = useLocalSearchParams<{ session: string }>();
  const [detail, setDetail] = useState<GameDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [kick, setKick] = useState(0);

  useEffect(() => {
    let stale = false;
    quizRoomApi.game(String(session)).then(
      (g) => {
        if (stale) return;
        setDetail(g);
        setError(null);
      },
      (e) => !stale && setError(e instanceof Error ? e.message : t('qr.err.generic')),
    );
    return () => {
      stale = true;
    };
  }, [session, kick, t]);

  const s = detail?.settings;
  return (
    <ToolScreen title={s?.name ?? t('qr.review')} subtitle={[s?.level ? levelLabel(s.level) : null, s?.subject ? subjectName(s.subject) : null, topicLabel(t, s?.topic ?? null)].filter(Boolean).join(' · ')} tool="room" fallback="/study-tools/rooms/history">
      <Col gap={16} style={{ paddingHorizontal: 16, paddingBottom: 32 }}>
        {error && !detail ? (
          <StatePanel pose="offline" title={t('qr.cantLoad')} body={error} action={t('qr.tryAgain')} onAction={() => setKick((k) => k + 1)} />
        ) : !detail ? (
          <SkeletonList count={4} height={110} />
        ) : (
          <>
            <Row gap={8}>
              <StatBox tone="gold" value={`#${detail.you.rank}`} label={t('qr.rank')} />
              <StatBox tone="blue" value={String(detail.you.score)} label={t('qr.points')} />
              <StatBox tone="mint" value={`${detail.you.accuracy}%`} label={t('qr.accuracy')} />
              <StatBox tone="violet" value={secondsText(detail.you.avgMs)} label={t('qr.average')} />
            </Row>
            <AwardChips awards={detail.you.awards} />

            <Col gap={8}>
              <Sect title={t('qr.rankJourney')} />
              <RankJourney questions={detail.questions} />
            </Col>

            <Col gap={10}>
              <Sect title={t('qr.everyQuestion')} />
              {detail.questions.map((q, i) => (
                <Rise key={q.index} delay={Math.min(i, 6) * 50}>
                  <QuestionReview q={q} />
                </Rise>
              ))}
            </Col>
          </>
        )}
      </Col>
    </ToolScreen>
  );
}

/** The rank after each question, as a row of steps: up, down or the same. */
function RankJourney({ questions }: { questions: GameQuestion[] }) {
  const t = useT();
  const p = kp();
  const steps = questions.filter((q) => q.rank !== null);
  if (!steps.length) return null;
  return (
    <Row gap={8} wrap accessibilityRole="list">
      {steps.map((q, i) => {
        const before = i > 0 ? steps[i - 1].rank : null;
        const up = before !== null && q.rank! < before;
        const down = before !== null && q.rank! > before;
        return (
          <View key={q.index} accessible accessibilityLabel={t('qr.rankAfter', { n: q.index + 1, rank: q.rank ?? 0 })} style={{ minWidth: 60, alignItems: 'center', borderRadius: 14, paddingHorizontal: 8, paddingVertical: 6, backgroundColor: q.rank === 1 ? p.goldBg : p.card, borderWidth: 1.5, borderColor: q.rank === 1 ? K.gold : p.line }}>
            <T k="tag" color={p.sub}>
              {t('qr.qShort', { n: q.index + 1 })}
            </T>
            <Row gap={2}>
              {q.rank === 1 ? <Ms name="crown" fill size={14} color={K.gold} /> : null}
              <T k="b" w="900">
                #{q.rank}
              </T>
              {up ? <Ms name="arrow_upward" size={14} color={p.mintInk} /> : down ? <Ms name="arrow_downward" size={14} color={p.roseInk} /> : null}
            </Row>
          </View>
        );
      })}
    </Row>
  );
}

function QuestionReview({ q }: { q: GameQuestion }) {
  const t = useT();
  const p = kp();
  const right = q.isCorrect === true;
  const tone = !q.asked || q.choice === null ? 'grey' : right ? 'mint' : 'rose';
  return (
    <KCard style={{ gap: 8 }}>
      <Row gap={8}>
        <KPill upper tone={tone} icon={!q.asked ? 'remove' : right ? 'check_circle' : q.choice === null ? 'schedule' : 'cancel'} label={!q.asked ? t('qr.notAsked') : right ? t('qr.correctLabel') : q.choice === null ? t('qr.notAnswered') : t('qr.incorrectLabel')} />
        <T k="tag" color={p.sub} style={{ flex: 1 }}>
          {t('qr.questionN', { n: q.index + 1 })}
        </T>
        {q.asked ? <KPill xp label={`+${q.points}`} /> : null}
      </Row>
      <T k="b" w="800" size={16} lh={22}>
        {q.prompt}
      </T>
      {q.options.map((o, i) => {
        const isRight = i === q.correct;
        const mine = i === q.choice;
        return (
          <View key={i} accessible accessibilityLabel={`${LETTERS[i]}: ${o}${isRight ? `, ${t('qr.correctAnswer')}` : ''}${mine ? `, ${t('qr.yourAnswer')}` : ''}`} style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: isRight ? p.mintBg : mine ? p.roseBg : p.track }}>
            <T k="lbl" w="900">
              {LETTERS[i]}
            </T>
            <T k="sm" w="700" style={{ flex: 1 }}>
              {o}
            </T>
            {isRight ? <Ms name="check_circle" fill size={18} color={p.mintInk} /> : mine ? <Ms name="cancel" fill size={18} color={p.roseInk} /> : null}
          </View>
        );
      })}
      {q.explanation ? (
        <T k="sm" color={p.sub}>
          {q.explanation}
        </T>
      ) : null}
      {q.asked && q.responseMs !== null ? (
        <T k="tag" color={p.sub} style={{ textTransform: 'none', letterSpacing: 0 }}>
          {t('qr.reviewLine', { time: secondsText(q.responseMs), speed: q.speedBonus, streak: q.streakBonus, rank: q.rank ?? 0 })}
        </T>
      ) : null}
    </KCard>
  );
}
