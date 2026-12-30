import { useState } from 'react';
import { Share, TextInput, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';

import { Btn, Bubble, IconBtn, Row, T, Toggle, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { RoundBtn, SoftCard } from '@/components/kit/SoftParts';
import { StudentAvatar } from '@/components/profile/StudentAvatar';
import { SoftBtn } from '@/components/room/PanelParts';
import { useCopy } from '@/components/studytools/parts';
import { Icon } from '@/components/ui/Icon';
import { images } from '@/assets';
import { useKeyboardHeight } from '@/hooks/use-keyboard-height';
import { useT } from '@/i18n';
import { subjectName } from '@/rooms/quiz/bank';
import { CHAT_MAX, type Team } from '@/rooms/quiz/rules';
import type { Player, RoomState } from '@/rooms/quiz/types';
import { secondsLeft, type QuizRoomView } from '@/rooms/quiz/useQuizRoom';
import { FONT_SCALE_CAP } from '@/theme';

import { OllieLine, PlayerBadge, Sheet, countryName } from './RoomUi';
import { Pic } from './stage/art';
import { GOLD, TEAM_PAINT, paintAt, seatsOf, useStageSize, type StageSize } from './stage/look';
import { Middle, Plate, ReactionFlights, Reactions, Says } from './stage/parts';
import { Stage } from './stage/Stage';
import { StageFrame } from './stage/StageFrame';
import { Stand } from './stage/Stand';

/** The five places of the waiting room: you in front, two beside you, two behind. */
export const LOBBY_PLACES: readonly (readonly [number, number])[] = [
  [195, 372],
  [72, 372],
  [318, 372],
  [133, 244],
  [257, 244],
];
const LOBBY_SCALE = 0.86;
/** Each team's three places, on its own half of the stage. */
const TEAM_PLACES: Record<Team, readonly (readonly [number, number])[]> = {
  red: [
    [52, 372],
    [138, 372],
    [72, 270],
  ],
  blue: [
    [252, 372],
    [338, 372],
    [326, 270],
  ],
};

const isReady = (p: Player) => p.ready || p.role === 'host';
export const teamName = (t: ReturnType<typeof useT>, team: Team) => t(team === 'red' ? 'qr.teamRed' : 'qr.teamBlue');

/** What the screen reader says about a student on the stage. */
function standLabel(t: ReturnType<typeof useT>, p: Player) {
  const what = p.role === 'host' ? t('qr.host') : p.ready ? t('qr.ready') : t('qr.notReadyTag');
  return [p.you ? t('qr.you') : p.name, what, p.here ? null : t('qr.away'), p.team ? teamName(t, p.team) : null].filter(Boolean).join(', ');
}

/** Everyone on the waiting stage: a hand on the buzzer means ready. Free places stand open. */
export function LobbyStands({ state, size, back }: { state: RoomState; size: StageSize; back?: boolean }) {
  const t = useT();
  const seats = seatsOf(state.players);
  const places = Math.min(LOBBY_PLACES.length, Math.max(state.room.maxPlayers, seats.length));
  // The back row is drawn first, so the front row stands before it.
  const order = [3, 4, 1, 2, 0].filter((i) => i < places);
  return (
    <>
      {order.map((i) => {
        const seat = seats[i];
        const [x, y] = LOBBY_PLACES[i];
        return (
          <Stand
            key={i}
            avatar={seat?.player.avatar}
            name={seat ? (seat.player.you ? t('qr.you') : seat.player.name) : t('qr.open')}
            paint={seat?.paint ?? paintAt(i)}
            empty={!seat}
            faded={seat ? !seat.player.here : false}
            on={seat ? isReady(seat.player) : false}
            x={size.x(x)}
            y={size.y(y)}
            s={LOBBY_SCALE * size.k}
            rise={!back}
            delay={i * 90}
            label={seat ? standLabel(t, seat.player) : undefined}
          />
        );
      })}
    </>
  );
}

function TeamStands({ state, size }: { state: RoomState; size: StageSize }) {
  const t = useT();
  const { k } = size;
  const playing = seatsOf(state.players, true);
  const tint = (team: Team) => <View style={{ position: 'absolute', left: team === 'red' ? 0 : size.w / 2, top: size.h - 170 * k, width: size.w / 2, height: 170 * k, backgroundColor: TEAM_PAINT[team].bg, opacity: 0.38 }} />;
  return (
    <>
      {tint('red')}
      {tint('blue')}
      {(['red', 'blue'] as const).flatMap((team) =>
        playing
          .filter((s) => s.player.team === team)
          .slice(0, 3)
          .map((s, i) => ({ s, place: TEAM_PLACES[team][i], i }))
          .reverse()
          .map(({ s, place, i }) => (
            <Stand key={s.player.pid} avatar={s.player.avatar} name={s.player.you ? t('qr.you') : s.player.name} paint={s.paint} faded={!s.player.here} on={isReady(s.player)} x={size.x(place[0])} y={size.y(place[1])} s={0.7 * k} rise delay={i * 90} label={standLabel(t, s.player)} />
          )),
      )}
      {(['red', 'blue'] as const).map((team) => {
        const n = playing.filter((s) => s.player.team === team).length;
        return (
          <View key={team} style={{ position: 'absolute', left: size.x(team === 'red' ? 20 : 220), top: size.y(112), width: 150 * k, minHeight: 40 * k, borderRadius: 14, justifyContent: 'center', backgroundColor: TEAM_PAINT[team].bg, boxShadow: `0 4px 0 0 ${TEAM_PAINT[team].lip}` }}>
            <T size={16} lh={21} w="900" center color="#ffffff" numberOfLines={1} maxFontSizeMultiplier={1.1}>
              {`${teamName(t, team)} · ${n}`}
            </T>
          </View>
        );
      })}
      <Animated.View entering={ZoomIn.delay(400).duration(350)} pointerEvents="none" style={{ position: 'absolute', left: size.w / 2 - 28 * k, top: size.y(200), width: 56 * k, height: 56 * k, borderRadius: 28 * k, alignItems: 'center', justifyContent: 'center', backgroundColor: GOLD.bg, boxShadow: `0 5px 0 0 ${GOLD.lip}` }}>
        <T size={21 * k} lh={27 * k} w="900" color={GOLD.ink} maxFontSizeMultiplier={1}>
          VS
        </T>
      </Animated.View>
    </>
  );
}

/** The room's code, to copy or to send. */
function CodeCard({ code, name }: { code: string; name: string }) {
  const t = useT();
  const p = kp();
  const { copied, copy } = useCopy();
  const invite = () => void Share.share({ message: t('qr.shareInvite', { name, code, link: `boshplus://study-tools/rooms/join?code=${code}` }) }).catch(() => {});
  return (
    <SoftCard style={{ paddingVertical: 10, paddingLeft: 16, paddingRight: 10 }}>
      <Row gap={8}>
        <View accessible accessibilityLabel={`${t('qr.roomCode')}: ${code.split('').join(' ')}`} style={{ flex: 1 }}>
          <T size={13} lh={17} w="800" color={p.sub}>
            {copied ? t('qr.copied') : t('qr.roomCode')}
          </T>
          <T size={21} lh={27} w="900" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} maxFontSizeMultiplier={1.1} style={{ letterSpacing: 1 }}>
            {code}
          </T>
        </View>
        <Btn sm tone="lilac" icon={copied ? 'check' : 'content_copy'} label="" accessibilityLabel={copied ? t('qr.copied') : t('qr.copyCode')} onPress={() => copy(code)} style={{ marginBottom: 0 }} />
        <Btn sm tone="lilac" icon="ios_share" label={t('qr.invite')} onPress={invite} style={{ marginBottom: 0 }} />
      </Row>
    </SoftCard>
  );
}

export interface RoomDoors {
  onLeave: () => void;
  /** The list of players (and, for the host, everything they can do). */
  onPeople: () => void;
  onSettings: () => void;
}

/** The waiting room: everyone walks on to the stage and hits their buzzer when they are ready. */
export function LobbyPage({ view, state, doors }: { view: QuizRoomView; state: RoomState; doors: RoomDoors }) {
  const t = useT();
  const p = kp();
  const [chat, setChat] = useState(false);
  const { room, you } = state;
  const size = useStageSize(400);
  const host = you?.host === true;
  const watcher = you?.role === 'spectator';
  const teams = room.mode === 'teams';
  const players = state.players.filter((x) => x.role !== 'spectator');
  const seats = seatsOf(state.players);
  const ready = players.filter(isReady).length;
  const alone = players.length < 2;
  const nobody = alone && room.quick && !teams;
  const autoIn = room.autoStartAt ? secondsLeft(room.autoStartAt, view.nowMs) : null;
  const last = state.chat[state.chat.length - 1];
  const settings = [subjectName(room.subject), room.topic, t('qr.nQuestions', { n: room.questionCount }), t('qr.secondsEach', { s: room.timePerQuestion }), teams ? null : t('qr.mode.classic')].filter(Boolean).join(', ');
  const hidden = teams ? 0 : seats.length - LOBBY_PLACES.length;

  /** Where a reaction lands: the head of whoever sent it. */
  const spotOf = (pid: string) => {
    if (teams) {
      const who = players.find((x) => x.pid === pid);
      const i = who?.team ? seatsOf(state.players, true).filter((s) => s.player.team === who.team).findIndex((s) => s.player.pid === pid) : -1;
      const place = who?.team ? TEAM_PLACES[who.team][i] : undefined;
      return place ? { x: size.x(place[0] + 26), y: size.y(place[1] - 100) } : null;
    }
    const place = LOBBY_PLACES[seats.findIndex((s) => s.player.pid === pid)];
    return place ? { x: size.x(place[0] + 34), y: size.y(place[1] - 122) } : null;
  };

  const start = <Btn tone="gold" label={alone ? t('qr.startAlone') : t('qr.startQuiz')} onPress={() => void view.actions.start()} />;
  return (
    <>
      <StageFrame
        title={room.name}
        backLabel={t('qr.leaveRoom')}
        onBack={doors.onLeave}
        right={<RoundBtn icon={host ? 'tune' : 'group'} label={host ? t('qr.hostControls') : t('qr.playersBtn')} onPress={doors.onPeople} />}
        stage={
          <View>
            <Stage size={size} floor={170}>
              {teams ? <TeamStands state={state} size={size} /> : <LobbyStands state={state} size={size} />}
              {nobody ? (
                <View style={{ position: 'absolute', left: size.x(262), top: size.y(218) }}>
                  <Pic source={images.wave as number} w={112 * size.k} h={148 * size.k} />
                </View>
              ) : null}
            </Stage>
            {hidden > 0 ? (
              <View style={{ position: 'absolute', right: 14, top: size.y(122) }}>
                <Plate label={t('qr.nMore', { n: hidden })} />
              </View>
            ) : null}
          </View>
        }
        over={
          <>
            {nobody ? null : (
              // On the edge between the stage and the card, so it covers nobody's name.
              <Middle top={size.h - 16 - 18}>
                <Plate label={t('qr.readyOf', { n: ready, total: players.length })}>
                  <Icon name="check" size={18} color="#35e08a" />
                </Plate>
              </Middle>
            )}
            <ReactionFlights state={state} nowMs={view.nowMs} from={{ x: size.w / 2, y: size.h + 170 }} spotOf={spotOf} />
          </>
        }
        footer={
          watcher || !you ? undefined : host ? (
            <>
              {start}
              {nobody ? (
                <Row gap={10} style={{ marginTop: 9 }}>
                  <SoftBtn label={t('qr.changeSubject')} onPress={doors.onSettings} />
                  <SoftBtn label={t('qr.leave')} onPress={doors.onLeave} />
                </Row>
              ) : null}
            </>
          ) : (
            <Btn tone={you.ready ? 'right' : 'gold'} icon={you.ready ? 'check' : undefined} label={you.ready ? t('qr.iAmSet') : t('qr.imReady')} accessibilityHint={you.ready ? t('qr.notReady') : undefined} onPress={() => void view.actions.ready(!you.ready)} />
          )
        }
      >
        <View style={{ gap: 13, paddingTop: nobody ? 0 : 10 }}>
          {host
            ? state.pending.map((x) => (
                <SoftCard key={x.pid} style={{ paddingVertical: 8, paddingHorizontal: 12 }}>
                  <Knock view={view} person={x} />
                </SoftCard>
              ))
            : null}
          {nobody ? <Says size={21} title={t('qr.lobbyOpenTitle')} sub={t('qr.lobbyOpenBody')} /> : null}
          {room.code ? <CodeCard code={room.code} name={room.name} /> : null}
          {teams && you?.team ? (
            <>
              <Says title={t('qr.youPlayFor', { team: teamName(t, you.team) })} sub={t('qr.pointsTeam')} />
              <Row>
                <SoftBtn label={t('qr.joinTeam', { team: teamName(t, you.team === 'red' ? 'blue' : 'red') })} onPress={() => void view.actions.team(you.team === 'red' ? 'blue' : 'red')} />
              </Row>
            </>
          ) : null}
          <T size={15} lh={20} w="800" center color={p.sub}>
            {settings}
          </T>
          {autoIn !== null ? (
            <Row gap={8} center>
              <Icon name="schedule" size={22} color={soft().ink} />
              <T size={16} lh={22} w="900">
                {t('qr.startsInS', { s: autoIn })}
              </T>
            </Row>
          ) : nobody ? (
            <Row gap={8} center>
              <Icon name="lightbulb" size={22} color={soft().ink} />
              <T size={15} lh={20} w="800" color={p.sub} style={{ flexShrink: 1 }}>
                {t('qr.stageLights')}
              </T>
            </Row>
          ) : null}
          {room.questionsNote ? <OllieLine text={room.questionsNote === 'fallback' ? t('qr.noteFallback') : t('qr.noteRelaxed')} /> : null}
          {watcher ? <OllieLine text={t('qr.spectatorLobby')} /> : null}
          {nobody ? null : <Reactions watcher={watcher} onReact={(kind) => void view.actions.react(kind)} />}
          {room.chat && !nobody ? (
            <SoftCard style={{ paddingVertical: 6, paddingHorizontal: 12 }}>
              <Row gap={10}>
                <StudentAvatar id={last ? (state.players.find((x) => x.pid === last.pid)?.avatar ?? null) : (players.find((x) => x.you)?.avatar ?? null)} size={36} />
                <T size={15} lh={20} w="700" numberOfLines={1} style={{ flex: 1 }}>
                  {last ? (
                    <>
                      <T size={15} lh={20} w="900">
                        {last.you ? t('qr.you') : last.name}
                      </T>
                      {`  ${last.body}`}
                    </>
                  ) : (
                    t('qr.sayHello')
                  )}
                </T>
                <Btn sm tone="ghost" label={t('qr.chat')} onPress={() => setChat(true)} style={{ marginBottom: 0 }} />
              </Row>
            </SoftCard>
          ) : null}
        </View>
      </StageFrame>
      <ChatSheet view={view} state={state} open={chat} onClose={() => setChat(false)} />
    </>
  );
}

function Knock({ view, person: x }: { view: QuizRoomView; person: { pid: string; name: string; avatar: string | null } }) {
  const t = useT();
  return (
    <Row gap={10} style={{ minHeight: 48 }}>
      <StudentAvatar id={x.avatar} size={44} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <T size={16} lh={20} w="900" numberOfLines={1}>
          {x.name}
        </T>
        <T size={13} lh={17} w="700" color={kp().sub}>
          {t('qr.wantsToJoin')}
        </T>
      </View>
      <Btn sm tone="right" label={t('qr.letIn')} accessibilityLabel={t('qr.approveA11y', { name: x.name })} onPress={() => void view.actions.host('approve', x.pid)} style={{ marginBottom: 0 }} />
      <IconBtn icon="close" label={t('qr.denyA11y', { name: x.name })} onPress={() => void view.actions.host('deny', x.pid)} />
    </Row>
  );
}

function ChatSheet({ view, state, open, onClose }: { view: QuizRoomView; state: RoomState; open: boolean; onClose: () => void }) {
  const t = useT();
  const p = kp();
  const keyboard = useKeyboardHeight();
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const send = async () => {
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    const ok = await view.actions.chat(body);
    setSending(false);
    if (ok) setText('');
  };
  return (
    <Sheet visible={open} onClose={onClose} title={t('qr.lobbyChat')}>
      {state.chat.slice(-12).map((m) => (
        <Row key={m.id} gap={8} top style={m.you ? { flexDirection: 'row-reverse' } : undefined}>
          <StudentAvatar id={state.players.find((x) => x.pid === m.pid)?.avatar ?? null} size={32} />
          <Bubble me={m.you} style={{ flexShrink: 1 }}>
            {m.you ? null : (
              <T k="tag" color={p.sub}>
                {m.name}
              </T>
            )}
            <T k="b" color={m.you ? '#fff' : p.text}>
              {m.body}
            </T>
          </Bubble>
        </Row>
      ))}
      <View style={{ height: 54, paddingLeft: 14, paddingRight: 4, borderRadius: 16, borderWidth: 2, borderColor: '#7c4dff', backgroundColor: p.card, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <TextInput
          value={text}
          onChangeText={setText}
          maxLength={CHAT_MAX}
          placeholder={t('qr.chatPlaceholder')}
          placeholderTextColor={p.mute}
          accessibilityLabel={t('qr.chatPlaceholder')}
          onSubmitEditing={send}
          returnKeyType="send"
          maxFontSizeMultiplier={FONT_SCALE_CAP.input}
          style={{ flex: 1, height: '100%', fontSize: 16, color: p.text }}
        />
        <IconBtn icon="send" color={soft().ink} label={t('qr.send')} onPress={() => void send()} />
      </View>
      <T size={14} lh={19} w="700" center color={p.sub}>
        {t('qr.chatOffNote')}
      </T>
      <View style={{ height: keyboard > 0 ? keyboard - 16 : 0 }} />
    </Sheet>
  );
}

/** Everyone in the room. The host also lets people in, locks the door, makes a new code and starts the quiz from here. */
export function PeopleSheet({ view, state, open, onClose, language, onPlayer, onSettings, onEnd }: { view: QuizRoomView; state: RoomState; open: boolean; onClose: () => void; language: string; onPlayer: (p: Player) => void; onSettings: () => void; onEnd: () => void }) {
  const t = useT();
  const p = kp();
  const { room, you } = state;
  const host = you?.host === true;
  const waiting = room.status === 'waiting';
  const players = [...state.players].sort((a, b) => Number(b.you) - Number(a.you));
  const line = (x: Player) =>
    [x.role === 'host' ? t('qr.host') : x.role === 'spectator' ? t('qr.watching') : waiting ? t(x.ready ? 'qr.ready' : 'qr.notReadyTag') : t('qr.pointsN', { n: x.score }), x.team ? teamName(t, x.team) : null, x.here ? null : t('qr.away'), x.country ? countryName(x.country, language) : null].filter(Boolean).join(', ');
  const set = (op: string, value?: string) => void view.actions.host(op, null, value);
  return (
    <Sheet visible={open} onClose={onClose} title={host ? t('qr.runShow') : t('qr.playersBtn')}>
      <SoftCard style={{ paddingVertical: 2, paddingHorizontal: 12 }}>
        {host
          ? state.pending.map((x) => (
              <View key={x.pid} style={{ paddingVertical: 6, borderBottomWidth: 1.5, borderBottomColor: soft().line }}>
                <Knock view={view} person={x} />
              </View>
            ))
          : null}
        {players.map((x, i) => (
          <Row key={x.pid} gap={10} style={{ minHeight: 62, borderBottomWidth: i === players.length - 1 ? 0 : 1.5, borderBottomColor: soft().line }}>
            <PlayerBadge player={x} size={44} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <T size={16} lh={20} w="900" numberOfLines={1}>
                {x.you ? t('qr.youName', { name: x.name }) : x.name}
              </T>
              <T size={13} lh={17} w="700" color={p.sub} numberOfLines={2}>
                {line(x)}
              </T>
            </View>
            {waiting && x.role !== 'spectator' && isReady(x) ? <Icon name="check_circle" size={26} color={soft().doneInk} fill /> : null}
            {x.you ? null : <IconBtn icon="more_horiz" label={t('qr.optionsFor', { name: x.name })} onPress={() => onPlayer(x)} />}
          </Row>
        ))}
      </SoftCard>
      {host ? (
        <>
          <SoftCard style={{ paddingVertical: 2, paddingHorizontal: 14 }}>
            <Switch title={t('qr.lock')} sub={t('qr.lockBody')} on={room.locked} onChange={(v) => set(v ? 'lock' : 'unlock')} />
            {room.visibility === 'private' ? <Switch title={t('qr.approvalOn')} sub={t('qr.approvalBody')} on={room.approval} onChange={(v) => set('approval', v ? 'on' : 'off')} /> : null}
            <Switch last title={t('qr.lobbyChat')} sub={t('qr.chatOffSub')} on={room.chat} onChange={(v) => set('chat', v ? 'on' : 'off')} />
          </SoftCard>
          {waiting ? (
            <Row gap={10}>
              <SoftBtn label={t('qr.newCode')} onPress={() => set('new_code')} />
              <SoftBtn label={t('qr.changeSettings')} onPress={onSettings} />
            </Row>
          ) : null}
          <Btn sm tone="danger" label={t('qr.endRoom')} onPress={onEnd} />
          {waiting ? (
            <Btn
              tone="gold"
              label={players.filter((x) => x.role !== 'spectator').length < 2 ? t('qr.startAlone') : t('qr.startQuiz')}
              onPress={() => {
                onClose();
                void view.actions.start();
              }}
            />
          ) : null}
        </>
      ) : null}
    </Sheet>
  );
}

function Switch({ title, sub, on, onChange, last }: { title: string; sub: string; on: boolean; onChange: (v: boolean) => void; last?: boolean }) {
  return (
    <Row gap={12} style={{ minHeight: 60, paddingVertical: 6, borderBottomWidth: last ? 0 : 1.5, borderBottomColor: soft().line }}>
      <View style={{ flex: 1 }}>
        <T size={16} lh={20} w="900">
          {title}
        </T>
        <T size={13} lh={17} w="700" color={kp().sub}>
          {sub}
        </T>
      </View>
      <Toggle on={on} label={title} onChange={onChange} />
    </Row>
  );
}

/** Beside the stage, until the host lets the student in. */
export function KnockingPage({ state, onLeave }: { state: RoomState; onLeave: () => void }) {
  const t = useT();
  const size = useStageSize(420);
  return (
    <StageFrame
      title={state.room.name}
      backLabel={t('qr.leaveRoom')}
      onBack={onLeave}
      stage={
        <Stage size={size} floor={120}>
          <View style={{ position: 'absolute', left: size.w / 2 - 96 * size.k, top: size.y(140) }}>
            <Pic source={images.wave as number} w={192 * size.k} h={250 * size.k} />
          </View>
        </Stage>
      }
      footer={
        <Row>
          <SoftBtn label={t('qr.leave')} onPress={onLeave} />
        </Row>
      }
    >
      <Says size={22} title={t('qr.waitingOutside', { name: state.players.find((x) => x.role === 'host')?.name ?? t('qr.theHost') })} sub={t('qr.waitingOutsideBody')} />
    </StageFrame>
  );
}
