import { useState } from 'react';
import { Platform, Pressable, Share, TextInput, View } from 'react-native';

import { Btn, Bubble, Col, Foot, Grid, Hero, K, KPill, List, Ms, Row, RowI, Sect, T, kp, tint, type Tone } from '@/components/kit';
import { StudentAvatar } from '@/components/profile/StudentAvatar';
import { useCopy } from '@/components/studytools/parts';
import { useT } from '@/i18n';
import type { StringKey } from '@/i18n/strings';
import { haptic } from '@/lib/haptics';
import { CHAT_MAX, REACTIONS, SPECTATOR_REACTIONS, type Reaction } from '@/rooms/quiz/rules';
import type { Player, RoomState } from '@/rooms/quiz/types';
import type { QuizRoomView } from '@/rooms/quiz/useQuizRoom';
import { secondsLeft } from '@/rooms/quiz/useQuizRoom';
import { FONT_SCALE_CAP } from '@/theme';

import { TeamDot } from './QuizStage';
import { OllieLine, PlayerBadge, countryName, difficultyLabel, languageLabel } from './RoomUi';

/** A reaction's colour in the theme the phone is using. */
export function reactionColour(kind: Reaction): string {
  const p = kp();
  return kind === 'fire' ? p.orangeInk : kind === 'wow' ? p.violetInk : kind === 'heart' ? p.roseInk : kind === 'think' ? p.sub : p.primary;
}

export const REACTION_ICON: Record<Reaction, { icon: string; color: string }> = {
  clap: { icon: 'celebration', color: '#183ce6' },
  fire: { icon: 'local_fire_department', color: '#D66C00' },
  wow: { icon: 'auto_awesome', color: '#5e25e1' },
  laugh: { icon: 'sentiment_very_satisfied', color: '#183ce6' },
  heart: { icon: 'favorite', color: '#D92546' },
  think: { icon: 'psychology', color: '#444656' },
};

/** The lobby before a game: the room, who is in it and ready, the code to share, reactions and lobby chat. */
export function LobbyView({ view, state, language, onPlayer }: { view: QuizRoomView; state: RoomState; language: string; onPlayer: (p: Player) => void; onHostMenu?: () => void }) {
  const t = useT();
  const p = kp();
  const { room, you } = state;
  const host = you?.host === true;
  const spectator = you?.role === 'spectator';
  const players = state.players.filter((x) => x.role !== 'spectator');
  const spectators = state.players.filter((x) => x.role === 'spectator');
  const ready = players.filter((x) => x.ready || x.role === 'host').length;
  const autoIn = room.autoStartAt ? secondsLeft(room.autoStartAt, view.nowMs) : null;
  const alone = players.length < 2;
  const seats = Math.max(0, room.maxPlayers - players.length);

  return (
    <Col gap={16}>
      <Row gap={6} wrap>
        <KPill upper tone="blue" icon={room.visibility === 'private' ? 'lock' : 'public'} iconFill={false} label={room.visibility === 'private' ? t('qr.private') : t('qr.public')} />
        <KPill upper tone="orange" label={difficultyLabel(t, room.difficulty)} />
        <KPill upper tone="grey" label={languageLabel(t, room.language)} />
        {room.mode === 'teams' ? <KPill upper tone="violet" label={t('qr.mode.teams')} /> : null}
        {room.locked ? <KPill upper tone="rose" icon="lock" label={t('qr.locked')} /> : null}
      </Row>

      {room.code ? <CodeCard code={room.code} name={room.name} /> : null}

      <Grid cols={3}>
        <Fact tone="blue" icon="quiz" value={String(room.questionCount)} label={t('qr.questions')} />
        <Fact tone="orange" icon="timer" value={t('qr.secondsShort', { s: room.timePerQuestion })} label={t('qr.each')} />
        <Fact tone="mint" icon="group" value={t('qr.nOfMax', { n: players.length, max: room.maxPlayers })} label={t('qr.players')} />
      </Grid>

      {room.questionsNote ? <OllieLine text={room.questionsNote === 'fallback' ? t('qr.noteFallback') : t('qr.noteRelaxed')} /> : null}
      {autoIn !== null ? <OllieLine text={t('qr.autoStart', { s: autoIn })} tone="good" /> : room.quick && alone ? <OllieLine text={host ? t('qr.quickAloneHost') : t('qr.quickAlone')} /> : null}
      {spectator ? <OllieLine text={t('qr.spectatorLobby')} /> : null}

      {room.mode === 'teams' && !spectator && you ? (
        <Row gap={8}>
          {(['red', 'blue'] as const).map((team) => {
            const on = you.team === team;
            const edge = team === 'red' ? K.rose : K.blue;
            return (
              <Pressable
                key={team}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                accessibilityLabel={t('qr.joinTeam', { team: team === 'red' ? t('qr.teamRed') : t('qr.teamBlue') })}
                onPress={() => view.actions.team(team)}
                style={{ flex: 1, minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 16, borderWidth: 2, borderColor: on ? edge : p.line, backgroundColor: on ? (team === 'red' ? p.roseBg : p.tint) : p.card }}
              >
                <TeamDot team={team} />
                <T k="b" w="800">
                  {team === 'red' ? t('qr.teamRed') : t('qr.teamBlue')} · {players.filter((x) => x.team === team).length}
                </T>
              </Pressable>
            );
          })}
        </Row>
      ) : null}

      <Col gap={8}>
        <Sect
          title={t('qr.playersReady', { n: ready, total: players.length })}
          right={
            <T k="tag" color={p.sub}>
              {host && state.pending.length ? t('qr.knockingN', { n: state.pending.length }) : seats > 0 ? t(seats === 1 ? 'qr.seatOpen' : 'qr.seatsOpen', { n: seats }) : ''}
            </T>
          }
        />
        <List>
          {players.map((x, i) => (
            <PlayerRow key={x.pid} player={x} language={language} last={i === players.length - 1 && !(host && state.pending.length)} onPress={x.you ? undefined : () => onPlayer(x)} />
          ))}
          {host
            ? state.pending.map((x, i) => (
                <RowI key={x.pid} last={i === state.pending.length - 1} bg={p.goldBg}>
                  <PlayerBadge player={{ avatar: x.avatar, role: 'player', here: true, left: false }} size={44} />
                  <Col f1>
                    <T k="b" w="800" numberOfLines={1}>
                      {x.name}
                    </T>
                    <T k="sm" color={p.sub}>
                      {t('qr.wantsToJoin')}
                    </T>
                  </Col>
                  <IconBtn icon="close" label={t('qr.denyA11y', { name: x.name })} onPress={() => view.actions.host('deny', x.pid)} />
                  <IconBtn icon="check" label={t('qr.approveA11y', { name: x.name })} onPress={() => view.actions.host('approve', x.pid)} primary />
                </RowI>
              ))
            : null}
        </List>
        {spectators.length ? (
          <T k="sm" color={p.sub}>
            {t('qr.spectatorsN', { n: spectators.length })}
          </T>
        ) : null}
      </Col>

      <ReactionBar view={view} state={state} />
      {room.chat ? <ChatBox view={view} state={state} /> : null}
    </Col>
  );
}

/** The lobby's one main action, fixed to the bottom of the screen: the host starts, a player says they are ready. */
export function LobbyFoot({ view, state }: { view: QuizRoomView; state: RoomState }) {
  const t = useT();
  const { you } = state;
  if (!you || you.role === 'spectator') return null;
  const alone = state.players.filter((x) => x.role !== 'spectator').length < 2;
  return (
    <Foot>
      {you.host ? (
        <Btn tone="mint" icon="play_arrow" label={alone ? t('qr.startAlone') : t('qr.startQuiz')} onPress={() => view.actions.start()} />
      ) : (
        <Btn tone={you.ready ? 'soft' : 'mint'} icon={you.ready ? 'undo' : 'check_circle'} label={you.ready ? t('qr.notReady') : t('qr.imReady')} onPress={() => view.actions.ready(!you.ready)} />
      )}
    </Foot>
  );
}

function Fact({ value, label, icon, tone }: { value: string; label: string; icon: string; tone: Tone }) {
  const c = tint(tone);
  return (
    <View accessible accessibilityLabel={`${value} ${label}`} style={{ alignItems: 'center', gap: 2, paddingVertical: 12, paddingHorizontal: 6, borderRadius: 16, backgroundColor: c.bg }}>
      <Ms name={icon} fill color={c.fg} />
      <T k="num" color={c.fg} numberOfLines={1}>
        {value}
      </T>
      <T k="tag" color={c.fg} numberOfLines={1}>
        {label}
      </T>
    </View>
  );
}

function CodeCard({ code, name }: { code: string; name: string }) {
  const t = useT();
  const { copied, copy } = useCopy();
  const share = () => {
    haptic.tap();
    void Share.share({ message: t('qr.shareInvite', { name, code, link: `boshplus://study-tools/rooms/join?code=${code}` }) }).catch(() => {});
  };
  const act = (icon: string, label: string, a11y: string, onPress: () => void) => (
    <Pressable accessibilityRole="button" accessibilityLabel={a11y} onPress={onPress} style={{ height: 44, paddingHorizontal: 14, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.14)', flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <Ms name={icon} size={20} color="#fff" />
      <T k="lbl" size={14} lh={18} color="#fff">
        {label}
      </T>
    </Pressable>
  );
  return (
    <Hero style={{ gap: 10 }}>
      <T k="tag" color={K.gold}>
        {t('qr.roomCode')}
      </T>
      <T accessibilityLabel={code.split('').join(' ')} color="#fff" selectable style={{ fontFamily: Platform.select({ ios: 'Menlo', default: 'monospace' }), fontWeight: '900', fontSize: 32, lineHeight: 40, letterSpacing: 3 }} maxFontSizeMultiplier={1.1}>
        {code}
      </T>
      <Row gap={8}>
        {act(copied ? 'check' : 'content_copy', copied ? t('qr.copied') : t('qr.copy'), copied ? t('qr.copied') : t('qr.copyCode'), () => copy(code))}
        {act('ios_share', t('qr.share'), t('qr.invite'), share)}
      </Row>
    </Hero>
  );
}

export function IconBtn({ icon, label, onPress, primary }: { icon: string; label: string; onPress: () => void; primary?: boolean }) {
  const p = kp();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={{ width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: primary ? K.blue : p.card, borderWidth: primary ? 0 : 1.5, borderColor: p.line }}>
      <Ms name={icon} size={22} color={primary ? '#fff' : p.text} />
    </Pressable>
  );
}

function PlayerRow({ player: x, language, onPress, last }: { player: Player; language: string; onPress?: () => void; last?: boolean }) {
  const t = useT();
  const p = kp();
  const isHost = x.role === 'host';
  const isReady = x.ready || isHost;
  const status = isHost ? t('qr.host') : x.ready ? t('qr.ready') : t('qr.notReadyTag');
  const sub = [x.country ? countryName(x.country, language) : null, !x.here ? t('qr.away') : null].filter(Boolean).join(' · ');
  return (
    <RowI last={last} bg={x.you ? p.tint : undefined} onPress={onPress} accessibilityRole={onPress ? 'button' : undefined} accessibilityLabel={`${x.you ? t('qr.you') : x.name}, ${status}${x.here ? '' : `, ${t('qr.away')}`}`}>
      {x.you ? (
        <View style={{ padding: 2, borderWidth: 3, borderColor: K.blue, borderRadius: 999 }}>
          <StudentAvatar id={x.avatar} size={38} />
        </View>
      ) : (
        <View style={{ opacity: x.here ? 1 : 0.6 }}>
          <StudentAvatar id={x.avatar} size={44} />
        </View>
      )}
      <Col f1>
        <Row gap={6}>
          <T k="b" w="800" numberOfLines={1} style={{ flexShrink: 1 }}>
            {x.name}
          </T>
          {isHost ? <KPill upper tone="gold" icon="star" label={t('qr.host')} /> : null}
          {x.you ? <KPill upper tone="blue" label={t('qr.you')} /> : null}
          {x.team ? <TeamDot team={x.team} /> : null}
        </Row>
        {sub ? (
          <T k="sm" color={p.sub} numberOfLines={1}>
            {sub}
          </T>
        ) : null}
      </Col>
      <Row gap={4}>
        <Ms name={isReady ? 'check_circle' : 'hourglass_empty'} fill={isReady} size={18} color={isReady ? p.mintInk : p.sub} />
        <T k="lbl" color={isReady ? p.mintInk : p.sub}>
          {isReady ? t('qr.ready') : t('qr.notYet')}
        </T>
      </Row>
    </RowI>
  );
}

/** Preset reactions, and the ones others sent in the last few seconds. Spectators have two. */
export function ReactionBar({ view, state }: { view: QuizRoomView; state: RoomState }) {
  const t = useT();
  const p = kp();
  const spectator = state.you?.role === 'spectator';
  const kinds = spectator ? SPECTATOR_REACTIONS : REACTIONS;
  const recent = state.reactions.slice(-4);
  return (
    <Col gap={8}>
      {recent.length ? (
        <Row gap={6} wrap accessibilityLiveRegion="polite">
          {recent.map((r) => {
            const who = state.players.find((x) => x.pid === r.pid);
            return (
              <KPill key={`${r.pid}:${r.at}`} tone="grey">
                <Ms name={REACTION_ICON[r.kind].icon} fill size={16} color={reactionColour(r.kind)} />
                <T k="lbl" size={12} color={p.text}>
                  {who?.you ? t('qr.you') : (who?.name ?? t('qr.someone'))}
                </T>
              </KPill>
            );
          })}
        </Row>
      ) : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }} accessibilityRole="toolbar" accessibilityLabel={t('qr.sendReaction')}>
        {kinds.map((k) => (
          <Pressable
            key={k}
            accessibilityRole="button"
            accessibilityLabel={t(`qr.react.${k}` as StringKey)}
            onPress={() => {
              haptic.tap();
              void view.actions.react(k);
            }}
            style={{ flexGrow: 1, flexBasis: kinds.length > 4 ? '30%' : 0, minHeight: 56, borderRadius: 16, borderWidth: 1.5, borderColor: p.line, backgroundColor: p.card, alignItems: 'center', justifyContent: 'center', gap: 2, paddingVertical: 6 }}
          >
            <Ms name={REACTION_ICON[k].icon} fill color={reactionColour(k)} />
            <T k="tag" size={11} lh={14} style={{ textTransform: 'none', letterSpacing: 0 }} numberOfLines={1}>
              {t(`qr.react.${k}` as StringKey)}
            </T>
          </Pressable>
        ))}
      </View>
    </Col>
  );
}

function ChatBox({ view, state }: { view: QuizRoomView; state: RoomState }) {
  const t = useT();
  const p = kp();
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
    <Col gap={8}>
      <Sect title={t('qr.lobbyChat')} />
      {state.chat.slice(-8).map((m) => {
        const who = state.players.find((x) => x.name === m.name);
        return (
          <Row key={m.id} gap={8} top style={m.you ? { flexDirection: 'row-reverse' } : undefined}>
            <StudentAvatar id={who?.avatar ?? null} size={32} />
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
        );
      })}
      <View style={{ height: 52, paddingLeft: 14, paddingRight: 4, borderRadius: 16, borderWidth: 1.5, borderColor: p.line, backgroundColor: p.card, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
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
          style={{ flex: 1, height: '100%', fontSize: 15, color: p.text }}
        />
        <Pressable accessibilityRole="button" accessibilityLabel={t('qr.send')} onPress={send} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Ms name="send" color={p.primary} />
        </Pressable>
      </View>
      <T k="sm" color={p.sub}>
        {t('qr.chatOffNote')}
      </T>
    </Col>
  );
}
