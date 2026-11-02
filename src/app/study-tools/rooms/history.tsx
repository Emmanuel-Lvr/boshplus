import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { ToolScreen } from '@/components/studytools/parts';
import { SkeletonList, StatePanel, levelLabel } from '@/components/rooms/RoomUi';
import { Icon } from '@/components/ui/Icon';
import { Reveal } from '@/components/ui/motion';
import { Text } from '@/components/ui/Text';
import { useT } from '@/i18n';
import { subjectName } from '@/rooms/quiz/bank';
import { quizRoomApi } from '@/rooms/quiz/api';
import type { HistoryGame } from '@/rooms/quiz/types';
import { useSettingsStore } from '@/store/settings';
import { colors, game } from '@/theme';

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

  return (
    <ToolScreen title={t('qr.history')} tool="room" fallback="/study-tools/rooms">
      <View className="gap-space-sm px-gutter pb-space-xl">
        {error && !games ? (
          <StatePanel pose="offline" title={t('qr.cantLoad')} body={error} action={t('qr.tryAgain')} onAction={() => setKick((k) => k + 1)} />
        ) : !games ? (
          <SkeletonList count={4} height={84} />
        ) : games.length === 0 ? (
          <StatePanel pose="thinking" title={t('qr.noHistoryTitle')} body={t('qr.noHistoryBody')} action={t('qr.quick')} onAction={() => router.push('/study-tools/rooms/quick' as never)} tone="primary" />
        ) : (
          games.map((g, i) => {
            const accuracy = g.questions ? Math.round((100 * g.correct) / g.questions) : 0;
            return (
              <Reveal key={g.sessionId} index={i}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('qr.historyA11y', { name: g.name, rank: g.rank, n: g.players, score: g.score })}
                  onPress={() => router.push(`/study-tools/rooms/game?session=${g.sessionId}` as never)}
                  className="min-h-[76px] flex-row items-center gap-space-sm rounded-2xl bg-surface-container-lowest px-3.5 py-3"
                  style={{ borderWidth: 1, borderColor: colors['outline-variant'], boxShadow: `0 3px 0 0 ${colors['outline-variant']}` }}
                >
                  <View className="h-12 w-12 items-center justify-center rounded-2xl" style={{ backgroundColor: g.rank === 1 && g.players > 1 ? '#FFF1C9' : colors['surface-container'] }}>
                    <Text variant="headline-sm" weight="900" style={{ color: g.rank === 1 && g.players > 1 ? game['yellow-edge'] : colors['on-surface'] }}>
                      #{g.rank}
                    </Text>
                  </View>
                  <View className="min-w-0 flex-1">
                    <Text variant="body-md" weight="900" numberOfLines={1}>
                      {g.name}
                    </Text>
                    <Text variant="label-md" className="text-on-surface-variant" numberOfLines={1}>
                      {[levelLabel(g.level), subjectName(g.subject), date(g.finishedAt)].join(' · ')}
                    </Text>
                    <Text variant="label-md" weight="800" className="text-on-surface-variant">
                      {t('qr.historyLine', { score: g.score, accuracy, n: g.players })}
                    </Text>
                  </View>
                  <Icon name="chevron_right" size={22} color={colors['on-surface-variant']} />
                </Pressable>
              </Reveal>
            );
          })
        )}
      </View>
    </ToolScreen>
  );
}
