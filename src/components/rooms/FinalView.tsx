import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Share } from 'react-native';

import { images } from '@/assets';
import { ConfettiRain } from '@/components/game/ConfettiRain';
import { Btn, Col, Foot, Hero, K, KCard, KPill, List, Ms, Pop, Rise, Row, RowI, Sect, T, kp } from '@/components/kit';
import { StudentAvatar } from '@/components/profile/StudentAvatar';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { useT } from '@/i18n';
import type { StringKey } from '@/i18n/strings';
import { haptic } from '@/lib/haptics';
import { playSound } from '@/lib/sounds';
import { roomTopics, subjectName } from '@/rooms/quiz/bank';
import { quizRoomApi } from '@/rooms/quiz/api';
import type { RematchKind, RoomState } from '@/rooms/quiz/types';
import type { QuizRoomView } from '@/rooms/quiz/useQuizRoom';
import { claimRewards } from '@/rooms/quiz/store';

import { AwardChips, Podium, StatBox, TeamDot, TeamScores, secondsText } from './QuizStage';
import { OllieLine, Sheet, SheetRow } from './RoomUi';

/** What the room screen keeps for the end of a game, so the buttons fixed to the bottom and the page share it. */
export interface FinalControls {
  rematch: boolean;
  setRematch: (open: boolean) => void;
  busy: boolean;
  setBusy: (busy: boolean) => void;
}

/** The end of a game: podium, the student's numbers and awards, rewards, the full ranking, and what to do next. */
export function FinalView({ view, state, controls }: { view: QuizRoomView; state: RoomState; language?: string; controls: FinalControls }) {
  const t = useT();
  const p = kp();
  const router = useRouter();
  const final = state.final!;
  const me = final.standings.find((x) => x.you) ?? null;
  const host = state.you?.host === true;
  const { rematch, setRematch, setBusy } = controls;
  const [topicPick, setTopicPick] = useState(false);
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
  const topics = roomTopics(state.room.level, state.room.subject).filter((x) => x !== state.room.topic);
  const leader = final.standings.find((x) => x.rank === 1 && !x.you) ?? null;
  const rest = final.standings.filter((x) => x.rank > 3 || final.standings.length <= 1);
  const missed = me ? me.wrong + me.unanswered : 0;

  return (
    <Col gap={16}>
      {won ? <ConfettiRain /> : null}
      <Rise>
        <Hero style={{ gap: 14, paddingBottom: 0, overflow: 'hidden' }}>
          <Col gap={2} style={{ alignItems: 'center' }}>
            {me && me.rank <= 3 ? (
              <T k="tag" color={K.gold}>
                {t(`qr.finish.${me.rank}` as StringKey)}
              </T>
            ) : null}
            <T k="big" color="#fff" center accessibilityRole="header">
              {me ? (won ? t('qr.youWon') : t('qr.youCame', { n: me.rank, total: final.standings.length })) : t('qr.gameOver')}
            </T>
            {me && !won && leader && leader.score > me.score ? (
              <T k="sm" color="#c9ceff" center>
                {t('qr.behind', { n: leader.score - me.score, name: leader.name })}
              </T>
            ) : null}
          </Col>
          <Podium standings={final.standings} />
        </Hero>
      </Rise>

      {state.teams && state.room.mode === 'teams' ? (
        <Col gap={8}>
          <TeamScores teams={state.teams} winner={final.winnerTeam} />
          <T k="b" w="800" center>
            {final.winnerTeam ? t('qr.teamWins', { team: final.winnerTeam === 'red' ? t('qr.teamRed') : t('qr.teamBlue') }) : t('qr.teamDraw')}
          </T>
        </Col>
      ) : null}

      {reward.xp > 0 ? (
        <Pop>
          <KCard tight bg={p.goldBg} borderColor={K.gold} lipColor="#E0A800">
            <Row gap={12}>
              <Image source={images.chest} contentFit="contain" style={{ width: 44, height: 44 }} accessibilityIgnoresInvertColors />
              <Col f1>
                <T k="b" w="800">
                  {t('qr.treasure')}
                </T>
                <T k="sm" color={p.sub}>
                  {added ? t('qr.rewardAdded') : t('qr.rewardOnce')}
                </T>
              </Col>
              <Col gap={4} style={{ alignItems: 'flex-end' }}>
                <KPill xp label={`+${reward.xp} XP`} />
                {reward.coins > 0 ? <KPill upper tone="orange" label={`+${t('qr.coinsN', { n: reward.coins })}`} /> : null}
              </Col>
            </Row>
          </KCard>
        </Pop>
      ) : null}

      {me ? (
        <Rise delay={120}>
          <Col gap={8}>
            <Sect title={t('qr.yourGame')} />
            <Row gap={8}>
              <StatBox tone="mint" value={`${me.accuracy}%`} label={t('qr.accuracy')} />
              <StatBox tone="blue" value={`${me.correct}/${me.correct + me.wrong + me.unanswered}`} label={t('qr.correct')} />
              <StatBox tone="violet" value={secondsText(me.avgMs)} label={t('qr.average')} />
              <StatBox tone="orange" value={String(me.longestStreak)} label={t('qr.bestStreak')} />
            </Row>
            <AwardChips awards={me.awards} />
          </Col>
        </Rise>
      ) : null}

      {rest.length ? (
        <Col gap={8}>
          <Sect title={t('qr.leaderboard')} />
          <List>
            {rest.map((x, i) => (
              <RowI key={`${x.pid}:${x.rank}:${x.name}`} last={i === rest.length - 1} bg={x.you ? p.tint : undefined} minHeight={56} style={{ opacity: x.left ? 0.6 : 1 }} accessibilityLabel={`${t('qr.rankA11y', { n: x.rank })}, ${x.you ? t('qr.you') : x.name}, ${x.score}, ${x.accuracy}%`}>
                <T k="lbl" color={p.sub} style={{ width: 20 }}>
                  {x.rank}
                </T>
                <StudentAvatar id={x.avatar} size={32} />
                <Row gap={6} f1>
                  <T k="b" w="800" numberOfLines={1} style={{ flexShrink: 1 }}>
                    {x.you ? t('qr.you') : x.name}
                  </T>
                  {x.team ? <TeamDot team={x.team} /> : null}
                </Row>
                <T k="lbl">{t('qr.ptsN', { n: x.score })}</T>
              </RowI>
            ))}
          </List>
        </Col>
      ) : null}

      <KCard tight onPress={() => router.push(`/study-tools/rooms/game?session=${final.sessionId}` as never)} accessibilityRole="button" accessibilityLabel={`${missed > 0 ? t(missed === 1 ? 'qr.lookAgainOne' : 'qr.lookAgain', { n: missed }) : t('qr.review')}. ${t('qr.lookAgainBody')}`}>
        <Row gap={12}>
          <ArtIcon name={missed > 0 ? 'mistakes' : 'review-cards'} size={44} />
          <Col f1>
            <T k="b" w="800">
              {missed > 0 ? t(missed === 1 ? 'qr.lookAgainOne' : 'qr.lookAgain', { n: missed }) : t('qr.review')}
            </T>
            <T k="sm" color={p.sub}>
              {t('qr.lookAgainBody')}
            </T>
          </Col>
          <Ms name="chevron_right" color={p.mute} />
        </Row>
      </KCard>

      {!host ? <OllieLine text={t('qr.waitingForHostAgain')} /> : null}

      <Sheet visible={rematch} onClose={() => setRematch(false)} title={t('qr.playAgain')}>
        <SheetRow icon="autorenew" label={t('qr.rematch.new')} detail={t('qr.rematch.newBody')} onPress={() => again('new')} />
        <SheetRow icon="repeat" label={t('qr.rematch.same')} detail={t('qr.rematch.sameBody')} onPress={() => again('same')} />
        <SheetRow icon="trending_up" label={t('qr.rematch.harder')} detail={t('qr.rematch.harderBody')} onPress={() => again('harder')} />
        {topics.length ? (
          <SheetRow
            icon="swap_horiz"
            label={t('qr.rematch.topic')}
            detail={t('qr.rematch.topicBody')}
            onPress={() => {
              setRematch(false);
              setTopicPick(true);
            }}
          />
        ) : null}
      </Sheet>
      <Sheet visible={topicPick} onClose={() => setTopicPick(false)} title={t('qr.rematch.topic')}>
        {topics.map((x) => (
          <SheetRow key={x} icon="menu_book" label={x} detail={subjectName(state.room.subject)} onPress={() => again('topic', x)} />
        ))}
      </Sheet>
    </Col>
  );
}

/** The buttons fixed under the final results: the host starts another game, everyone can share their place. */
export function FinalFoot({ state, controls }: { state: RoomState; controls: FinalControls }) {
  const t = useT();
  const final = state.final;
  if (!final) return null;
  const me = final.standings.find((x) => x.you) ?? null;
  const share = () => {
    const place = me ? t('qr.placeN', { n: me.rank, total: final.standings.length }) : '';
    void Share.share({ message: t('qr.shareResult', { place, room: state.room.name, score: me?.score ?? 0, accuracy: me?.accuracy ?? 0 }) }).catch(() => {});
  };
  return (
    <Foot style={{ gap: 8 }}>
      {state.you?.host ? <Btn icon="replay" label={controls.busy ? t('qr.preparing') : t('qr.playAgain')} tone={controls.busy ? 'off' : 'primary'} disabled={controls.busy} onPress={() => controls.setRematch(true)} /> : null}
      <Btn sm tone="ghost" icon="ios_share" iconFill={false} label={t('qr.share')} onPress={share} />
    </Foot>
  );
}
