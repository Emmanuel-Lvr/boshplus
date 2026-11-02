import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, View } from 'react-native';

import { images } from '@/assets';
import { ToolScreen } from '@/components/studytools/parts';
import { FinalView } from '@/components/rooms/FinalView';
import { IconBtn, LobbyView, ReactionBar } from '@/components/rooms/LobbyView';
import { AnswerList, Countdown, Leaderboard, QuizTopBar, RevealCard, SubmittedBanner, TeamScores, TimerBar, type OptionState } from '@/components/rooms/QuizStage';
import { OllieLine, ReconnectBanner, Sheet, SheetRow, SkeletonList, StatePanel, Toasts } from '@/components/rooms/RoomUi';
import { PopIn } from '@/components/ui/motion';
import { Text } from '@/components/ui/Text';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { playSound } from '@/lib/sounds';
import { useStudyTimer } from '@/lib/useStudyTimer';
import { errorText } from '@/rooms/quiz/api';
import { REPORT_REASONS, type ReportReason } from '@/rooms/quiz/rules';
import type { Player, RoomState } from '@/rooms/quiz/types';
import { secondsLeft, useQuizRoom, type QuizRoomView } from '@/rooms/quiz/useQuizRoom';
import { useSettingsStore } from '@/store/settings';
import { colors } from '@/theme';

/**
 * One quiz room, from lobby to podium. What is on screen follows the server's phase for the room
 * (waiting, countdown, question, locked, results, next, finished, closed): this screen never decides a time, a score or a rank.
 */
export default function QuizRoomScreen() {
  const t = useT();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  useStudyTimer();
  const view = useQuizRoom(String(id));
  const language = useSettingsStore((s) => s.language);
  const [player, setPlayer] = useState<Player | null>(null);
  const [hostMenu, setHostMenu] = useState(false);
  const [reporting, setReporting] = useState<Player | null>(null);
  const state = view.state;

  const leave = () => {
    Alert.alert(t('qr.leaveTitle'), state?.you?.host ? t('qr.leaveHostBody') : t('qr.leaveBody'), [
      { text: t('qr.stay'), style: 'cancel' },
      {
        text: t('qr.leave'),
        style: 'destructive',
        onPress: async () => {
          await view.actions.leave();
          router.replace('/study-tools/rooms' as never);
        },
      },
    ]);
  };

  const title = state?.room.name ?? t('qr.title');
  const right = state && view.status === 'ready' && state.room.status !== 'closed' ? <IconBtn icon="logout" label={t('qr.leave')} onPress={leave} /> : undefined;

  let body: React.ReactNode;
  if (view.status === 'gone') {
    body = (
      <StatePanel
        pose="thinking"
        title={view.goneReason === 'removed' ? t('qr.removedTitle') : t('qr.goneTitle')}
        body={view.goneReason === 'removed' ? errorText('removed') : t('qr.goneBody')}
        action={t('qr.backToRooms')}
        onAction={() => router.replace('/study-tools/rooms' as never)}
      />
    );
  } else if (!state) {
    body = view.status === 'error' ? <StatePanel pose="offline" title={t('qr.cantReach')} body={view.error ?? t('qr.cantReachBody')} action={t('qr.tryAgain')} onAction={view.actions.refresh} /> : <SkeletonList count={4} height={88} />;
  } else if (state.room.status === 'closed') {
    body = (
      <StatePanel
        pose="sleepy"
        title={t('qr.closedTitle')}
        body={t(`qr.closed.${state.room.closedReason ?? 'empty'}` as 'qr.closed.empty')}
        action={t('qr.backToRooms')}
        onAction={() => router.replace('/study-tools/rooms' as never)}
      />
    );
  } else if (state.you?.status === 'pending') {
    body = (
      <View className="items-center gap-space-md py-space-lg">
        <Image source={images.thinking} style={{ width: 140, height: 140 }} contentFit="contain" accessibilityIgnoresInvertColors />
        <Text variant="headline-sm" className="text-center" accessibilityRole="header">
          {t('qr.pendingTitle')}
        </Text>
        <Text variant="body-md" className="text-center text-on-surface-variant">
          {t('qr.pendingBody', { name: state.players.find((p) => p.role === 'host')?.name ?? t('qr.theHost') })}
        </Text>
      </View>
    );
  } else {
    body = <Stage view={view} state={state} language={language} onPlayer={setPlayer} onHostMenu={() => setHostMenu(true)} />;
  }

  const host = state?.you?.host === true;
  const room = state?.room;
  return (
    <View style={{ flex: 1 }}>
      <ToolScreen title={title} tool="room" fallback="/study-tools/rooms" right={right}>
        <View className="gap-space-md px-gutter pb-space-xl">
          {view.reconnecting ? <ReconnectBanner /> : null}
          {view.error && state ? (
            <View accessibilityRole="alert" className="rounded-2xl p-space-sm" style={{ backgroundColor: colors['error-container'] }}>
              <Text variant="body-sm" weight="700" style={{ color: colors['on-error-container'] }} onPress={view.actions.clearError}>
                {view.error}
              </Text>
            </View>
          ) : null}
          {body}
        </View>
      </ToolScreen>
      {state ? <Toasts events={view.events} players={state.players} youPid={state.you?.pid ?? null} /> : null}

      <Sheet visible={player !== null} onClose={() => setPlayer(null)} title={player?.name ?? ''}>
        {player && host && room?.status === 'waiting' && player.role === 'player' ? (
          <SheetRow icon="crown" label={t('qr.makeHost')} detail={t('qr.makeHostBody')} onPress={() => { void view.actions.host('promote', player.pid); setPlayer(null); }} />
        ) : null}
        {player && host && room?.mode === 'teams' && room.status === 'waiting' && player.role !== 'spectator' ? (
          <SheetRow icon="swap_horiz" label={t('qr.moveTeam', { team: player.team === 'red' ? t('qr.teamBlue') : t('qr.teamRed') })} onPress={() => { void view.actions.host('team', player.pid, player.team === 'red' ? 'blue' : 'red'); setPlayer(null); }} />
        ) : null}
        {player && host ? (
          <SheetRow icon="person_remove" label={t('qr.remove')} detail={t('qr.removeBody')} danger onPress={() => { void view.actions.host('remove', player.pid); setPlayer(null); }} />
        ) : null}
        {player ? <SheetRow icon="flag" label={t('qr.report')} detail={t('qr.reportBody')} onPress={() => { setReporting(player); setPlayer(null); }} /> : null}
        {player ? (
          <SheetRow
            icon="block"
            label={t('qr.block')}
            detail={t('qr.blockBody')}
            danger
            onPress={async () => {
              const p = player;
              setPlayer(null);
              if (await view.actions.report(p.pid, null, true)) Alert.alert(t('qr.blockedTitle', { name: p.name }), t('qr.blockedBody'));
            }}
          />
        ) : null}
      </Sheet>

      <Sheet visible={reporting !== null} onClose={() => setReporting(null)} title={t('qr.reportTitle', { name: reporting?.name ?? '' })}>
        {REPORT_REASONS.map((r: ReportReason) => (
          <SheetRow
            key={r}
            icon="flag"
            label={t(`qr.reason.${r}` as 'qr.reason.abuse')}
            onPress={async () => {
              const p = reporting;
              setReporting(null);
              if (p && (await view.actions.report(p.pid, r, false))) Alert.alert(t('qr.reportedTitle'), t('qr.reportedBody'));
            }}
          />
        ))}
      </Sheet>

      <Sheet visible={hostMenu} onClose={() => setHostMenu(false)} title={t('qr.hostControls')}>
        {room?.status === 'waiting' ? <SheetRow icon="tune" label={t('qr.changeSettings')} detail={t('qr.changeSettingsBody')} onPress={() => { setHostMenu(false); router.push(`/study-tools/rooms/create?room=${room.id}` as never); }} /> : null}
        {room ? <SheetRow icon={room.locked ? 'lock_open' : 'lock'} label={room.locked ? t('qr.unlock') : t('qr.lock')} detail={room.locked ? t('qr.unlockBody') : t('qr.lockBody')} onPress={() => { void view.actions.host(room.locked ? 'unlock' : 'lock'); setHostMenu(false); }} /> : null}
        {room?.status === 'waiting' ? <SheetRow icon="refresh" label={t('qr.newCode')} detail={t('qr.newCodeBody')} onPress={() => { void view.actions.host('new_code'); setHostMenu(false); }} /> : null}
        {room?.visibility === 'private' ? <SheetRow icon="how_to_reg" label={room.approval ? t('qr.approvalOff') : t('qr.approvalOn')} onPress={() => { void view.actions.host('approval', null, room.approval ? 'off' : 'on'); setHostMenu(false); }} /> : null}
        {room ? <SheetRow icon="chat" label={room.chat ? t('qr.chatOff') : t('qr.chatOn')} onPress={() => { void view.actions.host('chat', null, room.chat ? 'off' : 'on'); setHostMenu(false); }} /> : null}
        {room ? (
          <SheetRow
            icon="cancel"
            label={t('qr.endRoom')}
            detail={t('qr.endRoomBody')}
            danger
            onPress={() => {
              setHostMenu(false);
              Alert.alert(t('qr.endRoomTitle'), t('qr.endRoomBody'), [
                { text: t('qr.stay'), style: 'cancel' },
                { text: t('qr.endRoom'), style: 'destructive', onPress: () => void view.actions.host('end') },
              ]);
            }}
          />
        ) : null}
      </Sheet>
    </View>
  );
}

/** The part of the room that changes with the phase. */
function Stage({ view, state, language, onPlayer, onHostMenu }: { view: QuizRoomView; state: RoomState; language: string; onPlayer: (p: Player) => void; onHostMenu: () => void }) {
  const t = useT();
  const { room, question, reveal } = state;
  const me = state.players.find((p) => p.you);
  const spectator = state.you?.role === 'spectator';
  const left = secondsLeft(question?.endsAt ?? room.phaseEndsAt, view.nowMs);
  const lastReveal = useRef<string | null>(null);

  // A reveal is felt as well as seen: once per question.
  useEffect(() => {
    if (room.status !== 'results' || !reveal) return;
    const key = `${room.sessionId}:${reveal.index}`;
    if (lastReveal.current === key) return;
    lastReveal.current = key;
    if (spectator || !reveal.you) return;
    if (reveal.you.correct) {
      haptic.success();
      playSound(reveal.you.streak >= 3 ? 'streak' : 'correct');
    } else if (reveal.you.choice !== null) {
      haptic.error();
      playSound('wrong');
    }
  }, [room.status, room.sessionId, reveal, spectator]);

  switch (room.status) {
    case 'waiting':
      return <LobbyView view={view} state={state} language={language} onPlayer={onPlayer} onHostMenu={onHostMenu} />;
    case 'countdown':
      return <Countdown secondsLeft={secondsLeft(room.phaseEndsAt, view.nowMs)} />;
    case 'next':
      return (
        <View className="gap-space-md">
          <PopIn>
            <View className="items-center gap-1 rounded-3xl py-space-lg" style={{ backgroundColor: colors.hero }}>
              <Text variant="label-md" weight="900" className="uppercase tracking-widest" style={{ color: 'rgba(255,255,255,0.85)' }}>
                {t('qr.upNext')}
              </Text>
              <Text variant="headline-md" weight="900" style={{ color: colors['on-primary'] }} accessibilityLiveRegion="polite">
                {t('qr.questionOf', { n: (question?.index ?? 0) + 1, total: question?.total ?? room.questionCount })}
              </Text>
            </View>
          </PopIn>
          {state.teams ? <TeamScores teams={state.teams} /> : null}
          <Leaderboard players={state.players} />
        </View>
      );
    case 'question':
    case 'locked': {
      if (!question?.options) return <SkeletonList count={2} />;
      const chosen = question.yourChoice ?? view.sending;
      const locked = room.status === 'locked' || chosen !== null || spectator;
      const stateOf = (i: number): OptionState => (chosen === null ? (locked ? 'faded' : 'idle') : i === chosen ? 'chosen' : 'faded');
      return (
        <View className="gap-space-md">
          <QuizTopBar index={question.index} total={question.total} score={me?.score ?? 0} rank={me?.rank ?? null} streak={me?.streak ?? 0} />
          <TimerBar secondsLeft={room.status === 'locked' ? 0 : left} totalSec={room.timePerQuestion} answered={question.answered} eligible={question.eligible} />
          <View className="gap-2 rounded-3xl bg-surface-container-lowest p-space-md" style={{ borderWidth: 1, borderColor: colors['outline-variant'], boxShadow: `0 4px 0 0 ${colors['outline-variant']}` }}>
            {room.topic ? (
              <Text variant="label-md" weight="800" className="uppercase tracking-wider text-on-surface-variant">
                {room.topic}
              </Text>
            ) : null}
            <Text variant="headline-sm" weight="800" accessibilityRole="header">
              {question.prompt}
            </Text>
            {question.media ? <Image source={{ uri: question.media.url }} accessibilityLabel={question.media.alt} contentFit="contain" style={{ width: '100%', height: 180, borderRadius: 12 }} /> : null}
          </View>
          <AnswerList options={question.options} stateOf={stateOf} disabled={locked} onPick={(i) => void view.actions.answer(i)} />
          {chosen !== null || spectator ? <SubmittedBanner spectator={spectator} /> : room.status === 'locked' ? <OllieLine text={t('qr.timeUp')} /> : null}
          {spectator ? <ReactionBar view={view} state={state} /> : null}
        </View>
      );
    }
    case 'results':
      return (
        <View className="gap-space-md">
          <View className="flex-row items-center justify-between">
            <Text variant="body-md" weight="900">
              {t('qr.questionOf', { n: (question?.index ?? 0) + 1, total: question?.total ?? room.questionCount })}
            </Text>
            <Text variant="label-md" weight="800" className="text-on-surface-variant">
              {t('qr.nextIn', { s: secondsLeft(room.phaseEndsAt, view.nowMs) })}
            </Text>
          </View>
          {reveal && question?.options ? <RevealCard reveal={reveal} options={question.options} spectator={spectator} /> : null}
          {state.teams ? <TeamScores teams={state.teams} /> : null}
          <Leaderboard players={state.players} />
        </View>
      );
    case 'finished':
      return state.final ? <FinalView view={view} state={state} language={language} /> : <SkeletonList count={3} />;
    default:
      return null;
  }
}
