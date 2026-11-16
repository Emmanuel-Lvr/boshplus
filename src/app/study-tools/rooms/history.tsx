import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Col, Ico, K, KCard, Ms, Rise, Row, T, kp } from '@/components/kit';
import { SkeletonList, StatePanel, levelLabel } from '@/components/rooms/RoomUi';
import { ToolScreen } from '@/components/studytools/parts';
import { useT } from '@/i18n';
import { subjectName } from '@/rooms/quiz/bank';
import { quizRoomApi } from '@/rooms/quiz/api';
import type { HistoryGame } from '@/rooms/quiz/types';
import { useSettingsStore } from '@/store/settings';

/** Every finished game the student played, newest first; each opens its review. */
export default function RoomHistory() {
  const t = useT();
  const router = useRouter();
  const language = useSettingsStore((s) => s.language);
  const [games, setGames] = useState<HistoryGame[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [kick, setKick] = useState(0);

  useEffect(() => {
    let stale = false;
    quizRoomApi.history().then(
      (g) => {
        if (stale) return;
        setGames(g);
        setError(null);
      },
      (e) => !stale && setError(e instanceof Error ? e.message : t('qr.err.generic')),
    );
    return () => {
      stale = true;
    };
  }, [kick, t]);

  const date = (iso: string) => new Date(iso).toLocaleDateString(language === 'fr' ? 'fr-FR' : 'en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

  const p = kp();
  return (
    <ToolScreen title={t('qr.history')} tool="room" fallback="/study-tools/rooms">
      <Col gap={12} style={{ paddingHorizontal: 16, paddingBottom: 32 }}>
        {error && !games ? (
          <StatePanel pose="offline" title={t('qr.cantLoad')} body={error} action={t('qr.tryAgain')} onAction={() => setKick((k) => k + 1)} />
        ) : !games ? (
          <SkeletonList count={4} height={84} />
        ) : games.length === 0 ? (
          <StatePanel pose="thinking" title={t('qr.noHistoryTitle')} body={t('qr.noHistoryBody')} action={t('qr.quick')} onAction={() => router.push('/study-tools/rooms/quick' as never)} tone="primary" />
        ) : (
          games.map((g, i) => {
            const accuracy = g.questions ? Math.round((100 * g.correct) / g.questions) : 0;
            const won = g.rank === 1 && g.players > 1;
            return (
              <Rise key={g.sessionId} delay={Math.min(i, 6) * 50}>
                <KCard tight onPress={() => router.push(`/study-tools/rooms/game?session=${g.sessionId}` as never)} accessibilityRole="button" accessibilityLabel={t('qr.historyA11y', { name: g.name, rank: g.rank, n: g.players, score: g.score })}>
                  <Row gap={12}>
                    {won ? (
                      <Ico fill="gold">
                        <T k="lbl" w="900" color={K.ink}>
                          #{g.rank}
                        </T>
                      </Ico>
                    ) : (
                      <Ico tone="grey">
                        <T k="lbl" w="900" color={p.sub}>
                          #{g.rank}
                        </T>
                      </Ico>
                    )}
                    <Col f1>
                      <T k="b" w="800" numberOfLines={1}>
                        {g.name}
                      </T>
                      <T k="sm" color={p.sub} numberOfLines={1}>
                        {[levelLabel(g.level), subjectName(g.subject), date(g.finishedAt)].join(' · ')}
                      </T>
                      <T k="sm" w="800" color={p.sub}>
                        {t('qr.historyLine', { score: g.score, accuracy, n: g.players })}
                      </T>
                    </Col>
                    <Ms name="chevron_right" color={p.mute} />
                  </Row>
                </KCard>
              </Rise>
            );
          })
        )}
      </Col>
    </ToolScreen>
  );
}
