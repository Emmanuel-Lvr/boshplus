import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';

import { images } from '@/assets';
import { Col, Hero, IconBtn as KitIconBtn, K, Pop, T, kp } from '@/components/kit';
import { MascotImage } from '@/components/ollie/MascotImage';
import { FinalFoot, FinalView, type FinalControls } from '@/components/rooms/FinalView';
import { LobbyFoot, LobbyView, ReactionBar } from '@/components/rooms/LobbyView';
import { AnswerList, Countdown, FasterNote, Leaderboard, QuestionCard, QuizTopBar, RevealCard, SubmittedBanner, TeamScores, TimerBar, type OptionState } from '@/components/rooms/QuizStage';
import { OllieLine, ReconnectBanner, Sheet, SheetRow, SkeletonList, StatePanel, Toasts, topicLabel } from '@/components/rooms/RoomUi';
import { ToolScreen } from '@/components/studytools/parts';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { playSound } from '@/lib/sounds';
import { useStudyTimer } from '@/lib/useStudyTimer';
import { errorText } from '@/rooms/quiz/api';
import { subjectName } from '@/rooms/quiz/bank';
import { REPORT_REASONS, type ReportReason } from '@/rooms/quiz/rules';
import type { Player, RoomState } from '@/rooms/quiz/types';
import { secondsLeft, useQuizRoom, type QuizRoomView } from '@/rooms/quiz/useQuizRoom';
import { useSettingsStore } from '@/store/settings';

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

  const [rematch, setRematch] = useState(false);
  const [rematchBusy, setRematchBusy] = useState(false);
  const controls: FinalControls = { rematch, setRematch, busy: rematchBusy, setBusy: setRematchBusy };
  const inRoom = !!state && view.status === 'ready' && state.room.status !== 'closed';
  const phase = inRoom ? state.room.status : null;
  const playing = phase === 'question' || phase === 'locked' || phase === 'results' || phase === 'next';
  const seated = state?.players.filter((x) => x.role !== 'spectator').length ?? 0;
  const title = !state ? t('qr.title') : playing && state.question ? t('qr.questionOf', { n: state.question.index + 1, total: state.question.total }) : phase === 'finished' ? t('qr.finalKicker', { name: state.room.name }) : state.room.name;
  const subtitle = !state || !inRoom ? undefined : playing ? state.room.name : phase === 'finished' ? t('qr.finalSub', { q: state.room.questionCount, p: seated }) : phase === 'waiting' ? `${t('qr.lobby')} · ${topicLabel(t, state.room.topic)}` : undefined;
  const right = inRoom && state.you?.host ? <KitIconBtn icon="more_vert" label={t('qr.hostControls')} onPress={() => setHostMenu(true)} /> : undefined;
  const pending = state?.you?.status === 'pending';
  const footer = !inRoom || pending ? undefined : phase === 'waiting' ? <LobbyFoot view={view} state={state} /> : phase === 'finished' && state.final ? <FinalFoot state={state} controls={controls} /> : undefined;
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
      <Col gap={12} style={{ alignItems: 'center', paddingVertical: 24 }}>
        <MascotImage source={images.thinking} style={{ width: 140, height: 140 }} contentFit="contain" accessibilityIgnoresInvertColors />
        <T k="h2" center accessibilityRole="header">
          {t('qr.pendingTitle')}
        </T>
        <T k="b" center color={kp().sub}>
          {t('qr.pendingBody', { name: state.players.find((x) => x.role === 'host')?.name ?? t('qr.theHost') })}
        </T>
      </Col>
    );
  } else {
    body = <Stage view={view} state={state} language={language} onPlayer={setPlayer} controls={controls} />;
  }

  const host = state?.you?.host === true;
  const room = state?.room;
  return (
    <View style={{ flex: 1 }}>
      <ToolScreen title={title} subtitle={subtitle} tool="room" fallback="/study-tools/rooms" right={right} footer={footer} onBack={inRoom ? leave : undefined} backIcon={playing || phase === 'finished' ? 'close' : 'arrow_back'} backLabel={inRoom ? (playing ? t('qr.leaveQuiz') : t('qr.leaveRoom')) : undefined}>
        <Col gap={14} style={{ paddingHorizontal: 16, paddingBottom: 32 }}>
          {view.reconnecting ? <ReconnectBanner /> : null}
          {view.error && state ? (
            <Pressable accessibilityRole="alert" onPress={view.actions.clearError} style={{ borderRadius: 16, padding: 12, backgroundColor: kp().roseBg }}>
              <T k="sm" w="700" color={kp().roseInk}>
                {view.error}
              </T>
            </Pressable>
          ) : null}
          {body}
        </Col>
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
function Stage({ view, state, language, onPlayer, controls }: { view: QuizRoomView; state: RoomState; language: string; onPlayer: (p: Player) => void; controls: FinalControls }) {
  const t = useT();
  const { room, question, reveal } = state;
  const me = state.players.find((x) => x.you);
  const seated = state.players.filter((x) => x.role !== 'spectator').length;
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

  const kicker = [subjectName(room.subject), room.topic].filter(Boolean).join(' · ');
  const top = <QuizTopBar score={me?.score ?? 0} rank={me?.rank ?? null} players={seated} streak={me?.streak ?? 0} />;

  switch (room.status) {
    case 'waiting':
      return <LobbyView view={view} state={state} language={language} onPlayer={onPlayer} />;
    case 'countdown':
      return <Countdown secondsLeft={secondsLeft(room.phaseEndsAt, view.nowMs)} />;
    case 'next':
      return (
        <Col gap={14}>
          {top}
          <Pop>
            <Hero style={{ alignItems: 'center', gap: 4, paddingVertical: 24 }}>
              <T k="tag" color={K.gold}>
                {t('qr.upNext')}
              </T>
              <T k="h2" color="#fff" accessibilityLiveRegion="polite">
                {t('qr.questionOf', { n: (question?.index ?? 0) + 1, total: question?.total ?? room.questionCount })}
              </T>
            </Hero>
          </Pop>
          {state.teams ? <TeamScores teams={state.teams} /> : null}
          <Leaderboard players={state.players} />
        </Col>
      );
    case 'question':
    case 'locked': {
      if (!question?.options) return <SkeletonList count={2} />;
      const chosen = question.yourChoice ?? view.sending;
      const locked = room.status === 'locked' || chosen !== null || spectator;
      const stateOf = (i: number): OptionState => (chosen === null ? 'idle' : i === chosen ? 'chosen' : 'idle');
      return (
        <Col gap={14}>
          {top}
          <TimerBar secondsLeft={left} totalSec={room.timePerQuestion} answered={question.answered} eligible={question.eligible} over={room.status === 'locked'} />
          <QuestionCard kicker={kicker} prompt={question.prompt ?? ""} media={question.media} />
          <AnswerList options={question.options} stateOf={stateOf} disabled={locked} onPick={(i) => void view.actions.answer(i)} />
          {chosen !== null || spectator ? <SubmittedBanner spectator={spectator} /> : room.status === 'locked' ? <OllieLine text={t('qr.timeUp')} /> : <FasterNote />}
          {spectator ? <ReactionBar view={view} state={state} /> : null}
        </Col>
      );
    }
    case 'results': {
      const yours = reveal?.you?.choice ?? null;
      const stateOf = (i: number): OptionState => (reveal && i === reveal.correct ? 'correct' : i === yours && !spectator ? 'wrong' : 'idle');
      return (
        <Col gap={14}>
          {top}
          <TimerBar secondsLeft={0} totalSec={room.timePerQuestion} answered={question?.answered} eligible={question?.eligible} over />
          {question ? <QuestionCard kicker={kicker} prompt={question.prompt ?? ""} media={question.media} /> : null}
          {reveal && question?.options ? <AnswerList options={question.options} stateOf={stateOf} disabled onPick={() => undefined} counts={reveal.distribution} /> : null}
          {reveal && question?.options ? <RevealCard reveal={reveal} options={question.options} spectator={spectator} nextIn={secondsLeft(room.phaseEndsAt, view.nowMs)} /> : null}
          {state.teams ? <TeamScores teams={state.teams} /> : null}
          <Leaderboard players={state.players} />
        </Col>
      );
    }
    case 'finished':
      return state.final ? <FinalView view={view} state={state} controls={controls} /> : <SkeletonList count={3} />;
    default:
      return null;
  }
}
