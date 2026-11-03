import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { ToolScreen } from '@/components/studytools/parts';
import { AwardChips, StatBox, secondsText } from '@/components/rooms/QuizStage';
import { SectionTitle, SkeletonList, StatePanel, levelLabel, topicLabel } from '@/components/rooms/RoomUi';
import { Icon } from '@/components/ui/Icon';
import { Reveal } from '@/components/ui/motion';
import { Text } from '@/components/ui/Text';
import { useT } from '@/i18n';
import { subjectName } from '@/rooms/quiz/bank';
import { quizRoomApi } from '@/rooms/quiz/api';
import type { GameDetail, GameQuestion } from '@/rooms/quiz/types';
import { colors, game, isDark } from '@/theme';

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
    <ToolScreen title={s?.name ?? t('qr.review')} tool="room" fallback="/study-tools/rooms/history">
      <View className="gap-space-md px-gutter pb-space-xl">
        {error && !detail ? (
          <StatePanel pose="offline" title={t('qr.cantLoad')} body={error} action={t('qr.tryAgain')} onAction={() => setKick((k) => k + 1)} />
        ) : !detail ? (
          <SkeletonList count={4} height={110} />
        ) : (
          <>
            <Text variant="label-md" className="text-on-surface-variant">
              {[s?.level ? levelLabel(s.level) : null, s?.subject ? subjectName(s.subject) : null, topicLabel(t, s?.topic ?? null)].filter(Boolean).join(' · ')}
            </Text>
            <View className="flex-row gap-2">
              <StatBox value={`#${detail.you.rank}`} label={t('qr.rank')} />
              <StatBox value={String(detail.you.score)} label={t('qr.points')} />
              <StatBox value={`${detail.you.accuracy}%`} label={t('qr.accuracy')} />
              <StatBox value={secondsText(detail.you.avgMs)} label={t('qr.average')} />
            </View>
            <AwardChips awards={detail.you.awards} />

            <SectionTitle>{t('qr.rankJourney')}</SectionTitle>
            <RankJourney questions={detail.questions} />

            <SectionTitle>{t('qr.everyQuestion')}</SectionTitle>
            {detail.questions.map((q, i) => (
              <Reveal key={q.index} index={i}>
                <QuestionReview q={q} />
              </Reveal>
            ))}
          </>
        )}
      </View>
    </ToolScreen>
  );
}

/** The rank after each question, as a row of steps: up, down or the same. */
function RankJourney({ questions }: { questions: GameQuestion[] }) {
  const t = useT();
  const steps = questions.filter((q) => q.rank !== null);
  if (!steps.length) return null;
  return (
    <View className="flex-row flex-wrap gap-2" accessibilityRole="list">
      {steps.map((q, i) => {
        const before = i > 0 ? steps[i - 1].rank : null;
        const up = before !== null && q.rank! < before;
        const down = before !== null && q.rank! > before;
        return (
          <View
            key={q.index}
            accessible
            accessibilityLabel={t('qr.rankAfter', { n: q.index + 1, rank: q.rank ?? 0 })}
            className="min-w-[60px] items-center rounded-2xl px-2 py-1.5"
            style={{ backgroundColor: q.rank === 1 ? '#FFF1C9' : colors['surface-container-lowest'], borderWidth: 1, borderColor: colors['outline-variant'] }}
          >
            <Text variant="label-md" className="text-on-surface-variant">
              {t('qr.qShort', { n: q.index + 1 })}
            </Text>
            <View className="flex-row items-center gap-0.5">
              {q.rank === 1 ? <Icon name="crown" size={14} color={game['yellow-edge']} /> : null}
              <Text variant="body-md" weight="900">
                #{q.rank}
              </Text>
              {up ? <Icon name="arrow_upward" size={14} color={game['mint-edge']} /> : down ? <Icon name="arrow_downward" size={14} color={colors.error} /> : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

function QuestionReview({ q }: { q: GameQuestion }) {
  const t = useT();
  const right = q.isCorrect === true;
  return (
    <View className="gap-2 rounded-3xl bg-surface-container-lowest p-space-md" style={{ borderWidth: 1, borderColor: colors['outline-variant'] }}>
      <View className="flex-row items-center gap-2">
        <Icon name={!q.asked ? 'remove' : right ? 'check_circle' : q.choice === null ? 'schedule' : 'cancel'} size={22} color={!q.asked ? colors.outline : right ? game['mint-edge'] : q.choice === null ? colors.outline : game['rose-edge']} />
        <Text variant="label-md" weight="900" className="flex-1 uppercase tracking-wider text-on-surface-variant">
          {t('qr.questionN', { n: q.index + 1 })} · {!q.asked ? t('qr.notAsked') : right ? t('qr.correctLabel') : q.choice === null ? t('qr.notAnswered') : t('qr.incorrectLabel')}
        </Text>
        {q.asked ? (
          <Text variant="label-md" weight="900">
            +{q.points}
          </Text>
        ) : null}
      </View>
      <Text variant="body-lg" weight="800">
        {q.prompt}
      </Text>
      {q.options.map((o, i) => {
        const isRight = i === q.correct;
        const mine = i === q.choice;
        return (
          <View
            key={i}
            accessible
            accessibilityLabel={`${LETTERS[i]}: ${o}${isRight ? `, ${t('qr.correctAnswer')}` : ''}${mine ? `, ${t('qr.yourAnswer')}` : ''}`}
            className="min-h-[44px] flex-row items-center gap-2 rounded-xl px-3 py-2"
            style={{ backgroundColor: isRight ? (isDark() ? '#10281a' : '#eafaf1') : mine ? (isDark() ? '#2a1219' : '#ffe4ea') : colors['surface-container'] }}
          >
            <Text variant="label-md" weight="900">
              {LETTERS[i]}
            </Text>
            <Text variant="body-sm" weight="700" className="flex-1">
              {o}
            </Text>
            {isRight ? <Icon name="check" size={18} color={game['mint-edge']} /> : mine ? <Icon name="close" size={18} color="#9f1239" /> : null}
          </View>
        );
      })}
      {q.explanation ? (
        <Text variant="body-sm" className="text-on-surface-variant">
          {q.explanation}
        </Text>
      ) : null}
      {q.asked && q.responseMs !== null ? (
        <Text variant="label-md" weight="800" className="text-on-surface-variant">
          {t('qr.reviewLine', { time: secondsText(q.responseMs), speed: q.speedBonus, streak: q.streakBonus, rank: q.rank ?? 0 })}
        </Text>
      ) : null}
    </View>
  );
}
