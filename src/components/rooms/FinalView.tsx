import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Share, View } from 'react-native';

import { ConfettiRain } from '@/components/game/ConfettiRain';
import { StudentAvatar } from '@/components/profile/StudentAvatar';
import { Icon } from '@/components/ui/Icon';
import { Rise } from '@/components/ui/motion';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { useT } from '@/i18n';
import type { StringKey } from '@/i18n/strings';
import { haptic } from '@/lib/haptics';
import { playSound } from '@/lib/sounds';
import { roomTopics, subjectName } from '@/rooms/quiz/bank';
import { quizRoomApi } from '@/rooms/quiz/api';
import type { RematchKind, RoomState } from '@/rooms/quiz/types';
import type { QuizRoomView } from '@/rooms/quiz/useQuizRoom';
import { claimRewards } from '@/rooms/quiz/store';
import { colors, game } from '@/theme';

import { AwardChips, Podium, StatBox, TeamDot, TeamScores, secondsText } from './QuizStage';
import { OllieLine, SectionTitle, Sheet, SheetRow } from './RoomUi';

/** The end of a game: podium, the student's numbers and awards, rewards, the full ranking, and what to do next. */
export function FinalView({ view, state, language }: { view: QuizRoomView; state: RoomState; language: string }) {
  const t = useT();
  const router = useRouter();
  const final = state.final!;
  const me = final.standings.find((s) => s.you) ?? null;
  const host = state.you?.host === true;
  const [rematch, setRematch] = useState(false);
  const [topicPick, setTopicPick] = useState(false);
  const [busy, setBusy] = useState(false);
  const claimed = useRef(false);
  const [added, setAdded] = useState<{ xp: number; coins: number } | null>(null);
  const reward = final.rewards.reduce((sum, r) => ({ xp: sum.xp + r.xp, coins: sum.coins + r.coins }), { xp: 0, coins: 0 });
  const won = me?.rank === 1 && final.standings.length >= 2;

  // The rewards go into the student's XP once (the server will not hand them out again).
  useEffect(() => {
    if (claimed.current) return;
    claimed.current = true;
    if (won || (state.room.mode === 'teams' && final.winnerTeam && final.winnerTeam === state.you?.team)) {
      haptic.success();
      playSound('levelUp');
    } else playSound('complete');
    claimRewards(quizRoomApi).then(
      (r) => r.xp > 0 && setAdded({ xp: r.xp, coins: r.coins }),
      () => {},
    );
  }, [won, final.winnerTeam, state.room.mode, state.you?.team]);

  const again = async (kind: RematchKind, topic?: string | null) => {
    setBusy(true);
    setRematch(false);
    setTopicPick(false);
    await view.actions.rematch(kind, topic);
    setBusy(false);
  };

  const share = () => {
    const place = me ? t('qr.placeN', { n: me.rank, total: final.standings.length }) : '';
    void Share.share({ message: t('qr.shareResult', { place, room: state.room.name, score: me?.score ?? 0, accuracy: me?.accuracy ?? 0 }) }).catch(() => {});
  };

  const topics = roomTopics(state.room.level, state.room.subject).filter((x) => x !== state.room.topic);

  return (
    <View className="gap-space-md">
      {won ? <ConfettiRain /> : null}
      <Rise>
        <View className="overflow-hidden rounded-3xl px-space-md pt-space-md" style={{ backgroundColor: colors.hero, boxShadow: `0 5px 0 0 ${colors['hero-edge']}` }}>
          <Text variant="label-md" weight="900" className="text-center uppercase tracking-widest" style={{ color: 'rgba(255,255,255,0.85)' }}>
            {t('qr.finalKicker', { name: state.room.name })}
          </Text>
          <Text variant="headline-md" weight="900" className="mb-space-md text-center" style={{ color: colors['on-primary'] }} accessibilityRole="header">
            {me ? (won ? t('qr.youWon') : t('qr.youCame', { n: me.rank, total: final.standings.length })) : t('qr.gameOver')}
          </Text>
          <Podium standings={final.standings} language={language} />
        </View>
      </Rise>

      {state.teams && state.room.mode === 'teams' ? (
        <View className="gap-2">
          <TeamScores teams={state.teams} winner={final.winnerTeam} />
          <Text variant="body-md" weight="800" className="text-center">
            {final.winnerTeam ? t('qr.teamWins', { team: final.winnerTeam === 'red' ? t('qr.teamRed') : t('qr.teamBlue') }) : t('qr.teamDraw')}
          </Text>
        </View>
      ) : null}

      {me ? (
        <Rise delay={120}>
          <View className="gap-space-sm">
            <View className="flex-row gap-2">
              <StatBox value={`${me.accuracy}%`} label={t('qr.accuracy')} />
              <StatBox value={`${me.correct}/${me.correct + me.wrong + me.unanswered}`} label={t('qr.correct')} />
              <StatBox value={secondsText(me.avgMs)} label={t('qr.average')} />
              <StatBox value={String(me.longestStreak)} label={t('qr.bestStreak')} />
            </View>
            <AwardChips awards={me.awards} />
          </View>
        </Rise>
      ) : null}

      {reward.xp > 0 ? (
        <Rise delay={190}>
          <View className="flex-row items-center gap-space-sm rounded-3xl px-space-md py-3" style={{ backgroundColor: '#FFF1C9', boxShadow: `0 4px 0 0 ${game['yellow-edge']}` }}>
            <Icon name="redeem" size={30} color="#8a6200" />
            <View className="min-w-0 flex-1">
              <Text variant="body-lg" weight="900" style={{ color: game.ink }}>
                {t('qr.rewardLine', { xp: reward.xp, coins: reward.coins })}
              </Text>
              <Text variant="label-md" weight="700" style={{ color: game.ink }}>
                {added ? t('qr.rewardAdded') : t('qr.rewardOnce')}
              </Text>
            </View>
          </View>
        </Rise>
      ) : null}

      <SectionTitle>{t('qr.fullRanking')}</SectionTitle>
      <View className="gap-2">
        {final.standings.map((s) => (
          <View
            key={`${s.pid}:${s.rank}:${s.name}`}
            accessible
            accessibilityLabel={`${t('qr.rankA11y', { n: s.rank })}, ${s.you ? t('qr.you') : s.name}, ${s.score}, ${s.accuracy}%`}
            className="min-h-[56px] flex-row items-center gap-space-sm rounded-2xl px-3 py-2"
            style={{ backgroundColor: s.you ? colors['primary-fixed'] : colors['surface-container-lowest'], borderWidth: s.you ? 2 : 1, borderColor: s.you ? colors['primary-container'] : colors['outline-variant'], opacity: s.left ? 0.6 : 1 }}
          >
            <Text variant="headline-sm" weight="900" style={{ width: 28 }}>
              {s.rank}
            </Text>
            <StudentAvatar id={s.avatar} size={36} />
            <View className="min-w-0 flex-1">
              <View className="flex-row items-center gap-1.5">
                <Text variant="body-md" weight="900" numberOfLines={1} className="shrink">
                  {s.you ? t('qr.you') : s.name}
                </Text>
                {s.team ? <TeamDot team={s.team} /> : null}
              </View>
              <Text variant="label-md" className="text-on-surface-variant">
                {t('qr.standingLine', { correct: s.correct, accuracy: s.accuracy, streak: s.longestStreak })}
                {s.awards.length ? ` · ${s.awards.map((a) => t(`qr.award.${a}` as StringKey)).join(', ')}` : ''}
              </Text>
            </View>
            <Text variant="stats-counter">{s.score}</Text>
          </View>
        ))}
      </View>

      <View className="gap-2 pt-space-sm">
        {host ? (
          <TactileButton label={busy ? t('qr.preparing') : t('qr.playAgain')} leadingIcon="replay" disabled={busy} onPress={() => setRematch(true)} />
        ) : (
          <OllieLine text={t('qr.waitingForHostAgain')} />
        )}
        <View className="flex-row gap-2">
          <View style={{ flex: 1 }}>
            <TactileButton label={t('qr.review')} leadingIcon="fact_check" tone="soft" size="md" onPress={() => router.push(`/study-tools/rooms/game?session=${final.sessionId}` as never)} />
          </View>
          <View style={{ flex: 1 }}>
            <TactileButton label={t('qr.share')} leadingIcon="ios_share" tone="soft" size="md" onPress={share} />
          </View>
        </View>
      </View>

      <Sheet visible={rematch} onClose={() => setRematch(false)} title={t('qr.playAgain')}>
        <SheetRow icon="autorenew" label={t('qr.rematch.new')} detail={t('qr.rematch.newBody')} onPress={() => again('new')} />
        <SheetRow icon="repeat" label={t('qr.rematch.same')} detail={t('qr.rematch.sameBody')} onPress={() => again('same')} />
        <SheetRow icon="trending_up" label={t('qr.rematch.harder')} detail={t('qr.rematch.harderBody')} onPress={() => again('harder')} />
        {topics.length ? <SheetRow icon="swap_horiz" label={t('qr.rematch.topic')} detail={t('qr.rematch.topicBody')} onPress={() => { setRematch(false); setTopicPick(true); }} /> : null}
      </Sheet>
      <Sheet visible={topicPick} onClose={() => setTopicPick(false)} title={t('qr.rematch.topic')}>
        {topics.map((x) => (
          <SheetRow key={x} icon="menu_book" label={x} detail={subjectName(state.room.subject)} onPress={() => again('topic', x)} />
        ))}
      </Sheet>
    </View>
  );
}
