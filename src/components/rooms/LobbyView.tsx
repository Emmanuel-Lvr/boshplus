import { useState } from 'react';
import { Pressable, Share, TextInput, View } from 'react-native';

import { useCopy } from '@/components/studytools/parts';
import { Icon } from '@/components/ui/Icon';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { useT } from '@/i18n';
import type { StringKey } from '@/i18n/strings';
import { haptic } from '@/lib/haptics';
import { subjectName } from '@/rooms/quiz/bank';
import { CHAT_MAX, REACTIONS, SPECTATOR_REACTIONS, type Reaction } from '@/rooms/quiz/rules';
import type { Player, RoomState } from '@/rooms/quiz/types';
import type { QuizRoomView } from '@/rooms/quiz/useQuizRoom';
import { secondsLeft } from '@/rooms/quiz/useQuizRoom';
import { colors, FONT_SCALE_CAP, game } from '@/theme';

import { TeamDot } from './QuizStage';
import { FlagPill, OllieLine, PlayerBadge, SectionTitle, Tag, difficultyLabel, languageLabel, levelLabel, topicLabel } from './RoomUi';

export const REACTION_ICON: Record<Reaction, { icon: string; color: string }> = {
  clap: { icon: 'celebration', color: '#183ce6' },
  fire: { icon: 'local_fire_department', color: '#D66C00' },
  wow: { icon: 'auto_awesome', color: '#5e25e1' },
  laugh: { icon: 'sentiment_very_satisfied', color: '#183ce6' },
  heart: { icon: 'favorite', color: '#D92546' },
  think: { icon: 'psychology', color: '#444656' },
};

/** The lobby before a game: the room, who is in it and ready, the code to share, reactions and lobby chat. */
export function LobbyView({ view, state, language, onPlayer, onHostMenu }: { view: QuizRoomView; state: RoomState; language: string; onPlayer: (p: Player) => void; onHostMenu: () => void }) {
  const t = useT();
  const { room, you } = state;
  const host = you?.host === true;
  const spectator = you?.role === 'spectator';
  const players = state.players.filter((p) => p.role !== 'spectator');
  const spectators = state.players.filter((p) => p.role === 'spectator');
  const ready = players.filter((p) => p.ready || p.role === 'host').length;
  const autoIn = room.autoStartAt ? secondsLeft(room.autoStartAt, view.nowMs) : null;
  const alone = players.length < 2;

  return (
    <View className="gap-space-md">
      <View className="gap-1">
        <Text variant="headline-md" weight="900" accessibilityRole="header">
          {room.name}
        </Text>
        <Text variant="label-md" className="text-on-surface-variant">
          {[levelLabel(room.level), subjectName(room.subject), topicLabel(t, room.topic)].join(' · ')}
        </Text>
        <View className="mt-1 flex-row flex-wrap gap-1.5">
          <Tag icon={room.visibility === 'private' ? 'lock' : 'public'} text={room.visibility === 'private' ? t('qr.private') : t('qr.public')} />
          <Tag icon="speed" text={difficultyLabel(t, room.difficulty)} />
          <Tag icon="translate" text={languageLabel(t, room.language)} />
          {room.mode === 'teams' ? <Tag icon="groups" text={t('qr.mode.teams')} /> : null}
          {room.locked ? <Tag icon="lock" text={t('qr.locked')} color={colors.error} /> : null}
        </View>
      </View>

      {room.code ? <CodeCard code={room.code} name={room.name} /> : null}

      <View className="flex-row gap-2">
        <Fact value={String(room.questionCount)} label={t('qr.questions')} />
        <Fact value={t('qr.secondsShort', { s: room.timePerQuestion })} label={t('qr.each')} />
        <Fact value={`${players.length} / ${room.maxPlayers}`} label={t('qr.players')} />
      </View>

      {room.questionsNote ? <OllieLine text={room.questionsNote === 'fallback' ? t('qr.noteFallback') : t('qr.noteRelaxed')} /> : null}
      {autoIn !== null ? <OllieLine text={t('qr.autoStart', { s: autoIn })} tone="good" /> : room.quick && alone ? <OllieLine text={host ? t('qr.quickAloneHost') : t('qr.quickAlone')} /> : null}

      {room.mode === 'teams' && !spectator && you ? (
        <View className="flex-row gap-2">
          {(['red', 'blue'] as const).map((team) => (
            <Pressable
              key={team}
              accessibilityRole="button"
              accessibilityState={{ selected: you.team === team }}
              accessibilityLabel={t('qr.joinTeam', { team: team === 'red' ? t('qr.teamRed') : t('qr.teamBlue') })}
              onPress={() => view.actions.team(team)}
              className="min-h-[52px] flex-1 flex-row items-center justify-center gap-2 rounded-2xl"
              style={{ backgroundColor: you.team === team ? (team === 'red' ? '#ffe4ea' : colors['primary-fixed']) : colors['surface-container-lowest'], borderWidth: 2, borderColor: you.team === team ? (team === 'red' ? game['rose-edge'] : game['blue-edge']) : colors['outline-variant'] }}
            >
              <TeamDot team={team} />
              <Text variant="body-md" weight="900">
                {team === 'red' ? t('qr.teamRed') : t('qr.teamBlue')} · {players.filter((p) => p.team === team).length}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      <SectionTitle right={host && state.pending.length ? <Text variant="label-md" weight="800" className="text-on-surface-variant">{t('qr.knockingN', { n: state.pending.length })}</Text> : undefined}>
        {t('qr.playersReady', { n: ready, total: players.length })}
      </SectionTitle>
      <View className="gap-2">
        {players.map((p) => (
          <PlayerRow key={p.pid} player={p} language={language} onPress={p.you ? undefined : () => onPlayer(p)} />
        ))}
        {host
          ? state.pending.map((p) => (
              <View key={p.pid} className="min-h-[64px] flex-row items-center gap-space-sm rounded-2xl px-3 py-2" style={{ backgroundColor: '#fff7e0', borderWidth: 1, borderStyle: 'dashed', borderColor: game['yellow-edge'] }}>
                <PlayerBadge player={{ avatar: p.avatar, role: 'player', here: true, left: false }} size={44} />
                <View className="min-w-0 flex-1">
                  <Text variant="body-md" weight="900">
                    {p.name}
                  </Text>
                  <Text variant="label-md" className="text-on-surface-variant">
                    {t('qr.wantsToJoin')}
                  </Text>
                </View>
                <IconBtn icon="close" label={t('qr.denyA11y', { name: p.name })} onPress={() => view.actions.host('deny', p.pid)} />
                <IconBtn icon="check" label={t('qr.approveA11y', { name: p.name })} onPress={() => view.actions.host('approve', p.pid)} primary />
              </View>
            ))
          : null}
      </View>
      {spectators.length ? (
        <Text variant="label-md" className="text-on-surface-variant">
          {t('qr.spectatorsN', { n: spectators.length })}
        </Text>
      ) : null}

      <ReactionBar view={view} state={state} />
      {room.chat ? <ChatBox view={view} state={state} /> : null}

      <View className="gap-2 pt-space-sm">
        {host ? (
          <>
            <TactileButton label={alone ? t('qr.startAlone') : t('qr.startQuiz')} leadingIcon="play_arrow" onPress={() => view.actions.start()} />
            <TactileButton label={t('qr.hostControls')} leadingIcon="admin_panel_settings" tone="soft" size="md" onPress={onHostMenu} />
          </>
        ) : spectator ? (
          <OllieLine text={t('qr.spectatorLobby')} />
        ) : (
          <TactileButton label={you?.ready ? t('qr.notReady') : t('qr.imReady')} leadingIcon={you?.ready ? 'undo' : 'check'} tone={you?.ready ? 'soft' : 'primary'} onPress={() => view.actions.ready(!you?.ready)} />
        )}
      </View>
    </View>
  );
}

function Fact({ value, label }: { value: string; label: string }) {
  return (
    <View className="flex-1 items-center rounded-2xl py-2" style={{ backgroundColor: colors['surface-container'] }} accessible accessibilityLabel={`${value} ${label}`}>
      <Text variant="stats-counter">{value}</Text>
      <Text variant="label-md" className="text-on-surface-variant">
        {label}
      </Text>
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
  return (
    <View className="flex-row items-center gap-space-sm rounded-2xl bg-surface-container-lowest px-3.5 py-2.5" style={{ borderWidth: 1, borderColor: colors['outline-variant'] }}>
      <View className="min-w-0 flex-1">
        <Text variant="label-md" className="text-on-surface-variant">
          {t('qr.roomCode')}
        </Text>
        <Text variant="headline-sm" weight="900" style={{ color: colors.primary, letterSpacing: 2 }} accessibilityLabel={code.split('').join(' ')}>
          {code}
        </Text>
      </View>
      <IconBtn icon={copied ? 'check' : 'content_copy'} label={copied ? t('qr.copied') : t('qr.copyCode')} onPress={() => copy(code)} />
      <IconBtn icon="ios_share" label={t('qr.invite')} onPress={share} />
    </View>
  );
}

export function IconBtn({ icon, label, onPress, primary }: { icon: string; label: string; onPress: () => void; primary?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      className="h-12 w-12 items-center justify-center rounded-xl"
      style={{ backgroundColor: primary ? colors['primary-container'] : colors['surface-container'], boxShadow: primary ? `0 3px 0 0 ${game['blue-edge']}` : undefined }}
    >
      <Icon name={icon} size={22} color={primary ? colors['on-primary'] : colors.primary} />
    </Pressable>
  );
}

function PlayerRow({ player: p, language, onPress }: { player: Player; language: string; onPress?: () => void }) {
  const t = useT();
  const status = p.role === 'host' ? t('qr.host') : p.ready ? t('qr.ready') : t('qr.notReadyTag');
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={`${p.you ? t('qr.you') : p.name}, ${status}${p.here ? '' : `, ${t('qr.away')}`}`}
      accessibilityHint={onPress ? t('qr.playerOptionsHint') : undefined}
      disabled={!onPress}
      onPress={onPress}
      className="min-h-[64px] flex-row items-center gap-space-sm rounded-2xl bg-surface-container-lowest px-3 py-2"
      style={{ borderWidth: 1, borderColor: colors['outline-variant'] }}
    >
      <PlayerBadge player={p} size={44} />
      <View className="min-w-0 flex-1">
        <View className="flex-row items-center gap-1.5">
          <Text variant="body-md" weight="900" numberOfLines={1} className="shrink">
            {p.you ? t('qr.youName', { name: p.name }) : p.name}
          </Text>
          {p.team ? <TeamDot team={p.team} /> : null}
        </View>
        <View className="flex-row items-center gap-1.5">
          {p.role === 'host' ? (
            <Text variant="label-md" weight="900" style={{ color: colors.tertiary }}>
              {t('qr.host').toUpperCase()}
            </Text>
          ) : null}
          {p.country ? <FlagPill code={p.country} language={language} /> : null}
          {!p.here ? (
            <Text variant="label-md" className="text-on-surface-variant">
              {t('qr.away')}
            </Text>
          ) : null}
        </View>
      </View>
      {p.role !== 'host' ? (
        <View className="flex-row items-center gap-1 rounded-full px-2.5 py-1" style={{ backgroundColor: p.ready ? '#DCF7E6' : colors['surface-container'] }}>
          {p.ready ? <Icon name="check" size={16} color="#14532d" /> : null}
          <Text variant="label-md" weight="900" style={{ color: p.ready ? '#14532d' : colors['on-surface-variant'] }}>
            {status}
          </Text>
        </View>
      ) : null}
      {onPress ? <Icon name="more_vert" size={22} color={colors['on-surface-variant']} /> : null}
    </Pressable>
  );
}

/** Preset reactions, and the ones others sent in the last few seconds. Spectators have two. */
export function ReactionBar({ view, state }: { view: QuizRoomView; state: RoomState }) {
  const t = useT();
  const spectator = state.you?.role === 'spectator';
  const kinds = spectator ? SPECTATOR_REACTIONS : REACTIONS;
  const recent = state.reactions.slice(-4);
  return (
    <View className="gap-2">
      {recent.length ? (
        <View className="flex-row flex-wrap gap-1.5" accessibilityLiveRegion="polite">
          {recent.map((r) => {
            const who = state.players.find((p) => p.pid === r.pid);
            return (
              <View key={`${r.pid}:${r.at}`} className="flex-row items-center gap-1 rounded-full px-2.5 py-1" style={{ backgroundColor: colors['surface-container'] }}>
                <Icon name={REACTION_ICON[r.kind].icon} size={16} color={REACTION_ICON[r.kind].color} />
                <Text variant="label-md" weight="800">
                  {who?.you ? t('qr.you') : (who?.name ?? t('qr.someone'))}
                </Text>
              </View>
            );
          })}
        </View>
      ) : null}
      <View className="flex-row flex-wrap justify-between gap-2" accessibilityRole="toolbar" accessibilityLabel={t('qr.sendReaction')}>
        {kinds.map((k) => (
          <Pressable
            key={k}
            accessibilityRole="button"
            accessibilityLabel={t(`qr.react.${k}` as StringKey)}
            onPress={() => {
              haptic.tap();
              void view.actions.react(k);
            }}
            className="h-12 min-w-[48px] flex-1 items-center justify-center rounded-2xl"
            style={{ backgroundColor: colors['surface-container'] }}
          >
            <Icon name={REACTION_ICON[k].icon} size={24} color={REACTION_ICON[k].color} />
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function ChatBox({ view, state }: { view: QuizRoomView; state: RoomState }) {
  const t = useT();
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
    <View className="gap-2 rounded-2xl bg-surface-container-lowest p-3" style={{ borderWidth: 1, borderColor: colors['outline-variant'] }}>
      <Text variant="label-md" weight="800" className="uppercase tracking-wider text-on-surface-variant">
        {t('qr.chatTitle')}
      </Text>
      {state.chat.length ? (
        state.chat.slice(-8).map((m) => (
          <Text key={m.id} variant="body-sm">
            <Text variant="body-sm" weight="900">
              {m.you ? t('qr.you') : m.name}{' '}
            </Text>
            {m.body}
          </Text>
        ))
      ) : (
        <Text variant="body-sm" className="text-on-surface-variant">
          {t('qr.chatEmpty')}
        </Text>
      )}
      <View className="flex-row items-center gap-2">
        <TextInput
          value={text}
          onChangeText={setText}
          maxLength={CHAT_MAX}
          placeholder={t('qr.chatPlaceholder')}
          placeholderTextColor={colors.outline}
          accessibilityLabel={t('qr.chatPlaceholder')}
          onSubmitEditing={send}
          returnKeyType="send"
          maxFontSizeMultiplier={FONT_SCALE_CAP.input}
          style={{ flex: 1, minHeight: 48, borderRadius: 12, paddingHorizontal: 12, fontSize: 15, color: colors['on-surface'], backgroundColor: colors.surface, borderWidth: 2, borderColor: colors['outline-variant'] }}
        />
        <IconBtn icon="send" label={t('qr.send')} onPress={send} primary />
      </View>
    </View>
  );
}
