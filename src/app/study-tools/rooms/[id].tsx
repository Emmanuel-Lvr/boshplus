import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FinalPages } from '@/components/rooms/Final';
import { KnockingPage, LobbyPage, PeopleSheet } from '@/components/rooms/Lobby';
import { BackAgain, CurtainFalls, EmptyStage, LightsOut, useLasting } from '@/components/rooms/OffAir';
import { Opening } from '@/components/rooms/Opening';
import { QuestionPage } from '@/components/rooms/Question';
import { RacePage } from '@/components/rooms/Race';
import { Sheet, SheetRow, Toasts } from '@/components/rooms/RoomUi';
import { useBefore } from '@/components/rooms/scores';
import { stageLook } from '@/components/rooms/stage/look';
import { Trouble } from '@/components/rooms/stage/parts';
import { TugPage } from '@/components/rooms/Tug';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { playSound } from '@/lib/sounds';
import { useStudyTimer } from '@/lib/useStudyTimer';
import { errorText } from '@/rooms/quiz/api';
import { inPile, saveMiss } from '@/rooms/quiz/misses';
import { REPORT_REASONS, isPlaying, type ReportReason } from '@/rooms/quiz/rules';
import type { Player, RoomState } from '@/rooms/quiz/types';
import { useQuizRoom, type QuizRoomView } from '@/rooms/quiz/useQuizRoom';
import { useSettingsStore } from '@/store/settings';

/** The answer is shown first; the last part of the same phase is the race. */
const RACE_MS = 4000;
/** A gap this long is a lost connection, not a slow answer. */
const LOST_MS = 3500;

/**
 * One quiz battle, from the waiting room to the podium. What is on screen follows the server's phase for the room
 * (waiting, countdown, question, locked, results, next, finished, closed): this screen never decides a time, a score or a rank.
 */
export default function QuizRoomScreen() {
  const t = useT();
  const router = useRouter();
  const { top } = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  useStudyTimer();
  const view = useQuizRoom(String(id));
  const language = useSettingsStore((s) => s.language);
  const [player, setPlayer] = useState<Player | null>(null);
  const [people, setPeople] = useState(false);
  const [reporting, setReporting] = useState<Player | null>(null);
  const { state } = view;
  const room = state?.room;
  const host = state?.you?.host === true;
  const home = () => router.replace('/study-tools/rooms' as never);

  // The ceremony is for those who were there when the game ended, not for someone who opens the room later.
  const [seen, setSeen] = useState<string | null>(null);
  if (room && isPlaying(room.status) && room.sessionId && seen !== room.sessionId) setSeen(room.sessionId);

  const lost = useLasting(view.reconnecting && view.status === 'ready' && room?.status !== 'finished' && room?.status !== 'closed', LOST_MS);

  const leave = () => {
    Alert.alert(t('qr.leaveTitle'), host ? t('qr.leaveHostBody') : t('qr.leaveBody'), [
      { text: t('qr.stay'), style: 'cancel' },
      {
        text: t('qr.leave'),
        style: 'destructive',
        onPress: async () => {
          await view.actions.leave();
          home();
        },
      },
    ]);
  };
  const settings = () => {
    setPeople(false);
    router.push(`/study-tools/rooms/create?room=${room?.id}` as never);
  };
  const endRoom = () => {
    setPeople(false);
    Alert.alert(t('qr.endRoomTitle'), t('qr.endRoomBody'), [
      { text: t('qr.stay'), style: 'cancel' },
      { text: t('qr.endRoom'), style: 'destructive', onPress: () => void view.actions.host('end') },
    ]);
  };

  let page: ReactNode;
  if (view.status === 'gone') {
    page = view.goneReason === 'removed' ? <CurtainFalls title={t('qr.removedTitle')} reason={errorText('removed')} /> : <CurtainFalls title={t('qr.goneTitle')} reason={t('qr.goneBody')} />;
  } else if (!state || !room) {
    page = <EmptyStage error={view.status === 'error' ? (view.error ?? t('qr.cantReachBody')) : null} onRetry={view.actions.refresh} onLeave={home} />;
  } else if (room.status === 'closed') {
    page = <CurtainFalls title={t('qr.showOver')} reason={t(`qr.closed.${room.closedReason ?? 'empty'}` as 'qr.closed.empty')} />;
  } else if (state.you?.status === 'pending') {
    page = <KnockingPage state={state} onLeave={leave} />;
  } else if (lost) {
    page = <LightsOut state={state} onRetry={view.actions.refresh} onLeave={leave} />;
  } else if (room.status === 'waiting') {
    page = <LobbyPage view={view} state={state} doors={{ onLeave: leave, onPeople: () => setPeople(true), onSettings: settings }} />;
  } else if (room.status === 'countdown') {
    page = <Opening state={state} nowMs={view.nowMs} />;
  } else if (room.status === 'finished') {
    page = state.final ? <FinalPages key={state.final.sessionId} view={view} state={state} live={seen === state.final.sessionId} onLeave={leave} /> : <EmptyStage error={null} onRetry={view.actions.refresh} onLeave={home} />;
  } else {
    page = <Playing view={view} state={state} onLeave={leave} />;
  }

  return (
    <View style={{ flex: 1, backgroundColor: stageLook().wall }}>
      {page}
      {view.error && state ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`${view.error}. ${t('qr.close')}`} onPress={view.actions.clearError} style={{ position: 'absolute', left: 16, right: 16, top: top + 60 }}>
          <Trouble text={view.error} />
        </Pressable>
      ) : null}
      {state ? <BackAgain out={lost} /> : null}
      {state ? <Toasts events={view.events} players={state.players} youPid={state.you?.pid ?? null} /> : null}

      {state && room && room.status !== 'closed' ? (
        <PeopleSheet
          view={view}
          state={state}
          open={people}
          onClose={() => setPeople(false)}
          language={language}
          onPlayer={(p) => {
            setPeople(false);
            setPlayer(p);
          }}
          onSettings={settings}
          onEnd={endRoom}
        />
      ) : null}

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
    </View>
  );
}

/** A question, its answer, and then the points driving everybody along (or pulling the rope). */
function Playing({ view, state, onLeave }: { view: QuizRoomView; state: RoomState; onLeave: () => void }) {
  const t = useT();
  const { room, question, reveal } = state;
  const before = useBefore(state);
  const watcher = state.you?.role === 'spectator';
  const key = `${room.sessionId}:${reveal?.index ?? question?.index}`;
  const told = useRef<string | null>(null);
  // The student asked to read the explanation again: the race waits for the next question.
  const [reading, setReading] = useState<string | null>(null);
  const label = t('qr.battleLabel');

  // A reveal is felt as well as seen, and a wrong pick is kept for later: once per question.
  useEffect(() => {
    if (room.status !== 'results' || !reveal || told.current === key) return;
    told.current = key;
    const { you } = reveal;
    if (watcher || !you) return;
    if (you.correct) {
      haptic.success();
      playSound(you.streak >= 3 ? 'streak' : 'correct');
    } else if (you.choice !== null) {
      haptic.error();
      playSound('wrong');
      if (question?.prompt && question.options) saveMiss(room, label, key, { prompt: question.prompt, options: question.options, correct: reveal.correct, explanation: reveal.explanation, choice: you.choice });
    }
  }, [key, label, question, reveal, room, watcher]);

  const playing = state.players.filter((x) => x.role !== 'spectator').length;
  const left = room.phaseEndsAt ? Date.parse(room.phaseEndsAt) - view.nowMs : 0;
  if (room.status === 'results' && reveal && playing > 1 && left <= RACE_MS && reading !== key) {
    const Page = room.mode === 'teams' && state.teams ? TugPage : RacePage;
    return <Page key={key} view={view} state={state} before={before} onLeave={onLeave} onWhy={() => setReading(key)} />;
  }
  return <QuestionPage view={view} state={state} onLeave={onLeave} saved={inPile(room.level)} />;
}
