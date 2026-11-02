import { Image } from 'expo-image';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Modal, Pressable, ScrollView, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { FadeInDown, FadeOutUp, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ACADEMIC_PATH_INFO } from '@/academic/types';
import { images } from '@/assets';
import { StudentAvatar } from '@/components/profile/StudentAvatar';
import { Icon } from '@/components/ui/Icon';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { useT } from '@/i18n';
import type { StringKey } from '@/i18n/strings';
import { subjectName } from '@/rooms/quiz/bank';
import type { Difficulty, RoomLanguage, RoomLevel, RoomStatus } from '@/rooms/quiz/rules';
import type { Player, RoomCard, RoomEvent } from '@/rooms/quiz/types';
import { colors } from '@/theme';

/** Shared pieces of the Study Rooms screens. */

export type Translate = ReturnType<typeof useT>;

export const levelLabel = (level: RoomLevel) => ACADEMIC_PATH_INFO[level].short;
export const difficultyLabel = (t: Translate, d: Difficulty) => t(`qr.diff.${d}` as StringKey);
export const languageLabel = (t: Translate, l: RoomLanguage) => t(`qr.lang.${l}` as StringKey);
export const statusLabel = (t: Translate, s: RoomStatus) => t(s === 'waiting' ? 'qr.status.waiting' : s === 'finished' ? 'qr.status.finished' : s === 'closed' ? 'qr.status.closed' : 'qr.status.playing');
export const topicLabel = (t: Translate, topic: string | null) => topic ?? t('qr.anyTopic');

/** The country's name in the student's language where the phone knows it, otherwise its code. */
export function countryName(code: string, language: string): string {
  try {
    const names = new (Intl as unknown as { DisplayNames: new (l: string[], o: { type: string }) => { of: (c: string) => string | undefined } }).DisplayNames([language], { type: 'region' });
    return names.of(code) ?? code;
  } catch {
    return code;
  }
}

/** A country the student chose to show: a small two-tone tag with its code (no emoji in BoshPlus). */
export function FlagPill({ code, language = 'en' }: { code: string; language?: string }) {
  const t = useT();
  return (
    <View
      accessible
      accessibilityLabel={t('qr.flagA11y', { country: countryName(code, language) })}
      className="flex-row items-center gap-0.5 rounded-md px-1.5"
      style={{ backgroundColor: colors['secondary-container'], minHeight: 20 }}
    >
      <Icon name="flag" size={13} color={colors['on-secondary-container']} />
      <Text variant="label-md" weight="800" style={{ color: colors['on-secondary-container'] }}>
        {code}
      </Text>
    </View>
  );
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <View className="flex-row items-center justify-between gap-2">
      <Text variant="label-md" weight="800" accessibilityRole="header" className="uppercase tracking-wider text-on-surface-variant">
        {children}
      </Text>
      {right}
    </View>
  );
}

/** A bubble of Professor Ollie's, short and encouraging. */
export function OllieLine({ text, pose = 'tutorAvatar', tone = 'calm' }: { text: string; pose?: keyof typeof images; tone?: 'calm' | 'good' | 'oops' }) {
  const t = useT();
  const bg = tone === 'good' ? colors['secondary-container'] : tone === 'oops' ? colors['tertiary-fixed'] : colors['surface-container'];
  const fg = tone === 'good' ? colors['on-secondary-container'] : tone === 'oops' ? colors['on-tertiary-fixed'] : colors['on-surface'];
  return (
    <View className="flex-row items-center gap-space-sm" accessible accessibilityLabel={`${t('tutor.name')}: ${text}`} accessibilityLiveRegion="polite">
      <Image source={images[pose]} style={{ width: 44, height: 44 }} contentFit="contain" accessibilityIgnoresInvertColors />
      <View className="min-w-0 flex-1 rounded-2xl rounded-bl-sm px-3 py-2" style={{ backgroundColor: bg }}>
        <Text variant="body-sm" weight="700" style={{ color: fg }}>
          {text}
        </Text>
      </View>
    </View>
  );
}

/** A player's picture with their host badge and (when shared) flag. */
export function PlayerBadge({ player, size = 44 }: { player: Pick<Player, 'avatar' | 'role' | 'here' | 'left'>; size?: number }) {
  return (
    <View style={{ width: size, height: size, opacity: player.here || player.left ? (player.left ? 0.5 : 1) : 0.6 }}>
      <StudentAvatar id={player.avatar} size={size} />
      {player.role === 'host' ? (
        <View className="absolute -right-1 -top-1 h-5 w-5 items-center justify-center rounded-full" style={{ backgroundColor: colors.tertiary }}>
          <Icon name="crown" size={13} color={colors['on-tertiary']} />
        </View>
      ) : null}
    </View>
  );
}

/** A room in Explore: what it is, who is in it, and a Join button. */
export function RoomCardView({ card, onJoin, busy, language }: { card: RoomCard; onJoin: () => void; busy: boolean; language: string }) {
  const t = useT();
  const full = card.players >= card.maxPlayers;
  const playing = card.status !== 'waiting';
  const startsIn = card.startsAt ? Math.max(0, Math.round((Date.parse(card.startsAt) - Date.now()) / 1000)) : null;
  const meta = [levelLabel(card.level), subjectName(card.subject), topicLabel(t, card.topic)].join(' · ');
  return (
    <View
      className="gap-space-sm rounded-3xl bg-surface-container-lowest p-space-md"
      style={{ borderWidth: 1, borderColor: colors['outline-variant'], boxShadow: `0 3px 0 0 ${colors['outline-variant']}` }}
    >
      <View className="flex-row items-start gap-space-sm">
        <View className="min-w-0 flex-1 gap-0.5">
          <Text variant="headline-sm" numberOfLines={1}>
            {card.name}
          </Text>
          <Text variant="label-md" className="text-on-surface-variant" numberOfLines={2}>
            {meta}
          </Text>
        </View>
        <StatusTag status={card.status} />
      </View>
      <View className="flex-row flex-wrap items-center gap-1.5">
        <Tag icon="speed" text={difficultyLabel(t, card.difficulty)} />
        <Tag icon="translate" text={languageLabel(t, card.language)} />
        <Tag icon="quiz" text={t('qr.nQuestions', { n: card.questionCount })} />
        {card.mode === 'teams' ? <Tag icon="groups" text={t('qr.mode.teams')} /> : null}
        {card.flags.map((f) => (
          <FlagPill key={f} code={f} language={language} />
        ))}
      </View>
      <View className="flex-row items-center gap-space-sm">
        <StudentAvatar id={card.hostAvatar} size={32} />
        <View className="min-w-0 flex-1">
          <Text variant="label-md" weight="700" numberOfLines={1}>
            {t('qr.hostedBy', { name: card.hostName })}
          </Text>
          <Text variant="label-md" className="text-on-surface-variant">
            {t('qr.playersOf', { n: card.players, max: card.maxPlayers })}
            {startsIn !== null && !playing ? ` · ${t('qr.startsIn', { s: startsIn })}` : ''}
          </Text>
        </View>
        <View style={{ width: 112 }}>
          <TactileButton
            label={full ? t('qr.full') : playing ? t('qr.watch') : t('qr.join')}
            tone={full ? 'soft' : 'primary'}
            size="sm"
            height={48}
            disabled={busy || (full && !playing)}
            onPress={onJoin}
          />
        </View>
      </View>
    </View>
  );
}

export function Tag({ icon, text, color }: { icon: string; text: string; color?: string }) {
  return (
    <View className="flex-row items-center gap-1 rounded-full bg-surface-container px-2 py-0.5">
      <Icon name={icon} size={14} color={color ?? colors['on-surface-variant']} />
      <Text variant="label-md" weight="700" className="text-on-surface-variant">
        {text}
      </Text>
    </View>
  );
}

export function StatusTag({ status }: { status: RoomStatus }) {
  const t = useT();
  const waiting = status === 'waiting';
  return (
    <View className="rounded-full px-2.5 py-1" style={{ backgroundColor: waiting ? colors['secondary-container'] : colors['tertiary-fixed'] }}>
      <Text variant="label-md" weight="800" style={{ color: waiting ? colors['on-secondary-container'] : colors['on-tertiary-fixed'] }}>
        {statusLabel(t, status)}
      </Text>
    </View>
  );
}

/** A grey placeholder that breathes while rooms load (still when the phone asks for less motion). */
export function Skeleton({ height, style }: { height: number; style?: StyleProp<ViewStyle> }) {
  const calm = useReducedMotion();
  const o = useSharedValue(0.55);
  useEffect(() => {
    if (!calm) o.value = withRepeat(withTiming(1, { duration: 700 }), -1, true);
  }, [calm, o]);
  const anim = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[{ height, borderRadius: 24, backgroundColor: colors['surface-container-high'] }, anim, style]} />;
}

export function SkeletonList({ count = 3, height = 150 }: { count?: number; height?: number }) {
  const t = useT();
  return (
    <View className="gap-space-sm" accessible accessibilityLabel={t('qr.loading')}>
      {Array.from({ length: count }, (_, i) => (
        <Skeleton key={i} height={height} />
      ))}
    </View>
  );
}

/** An empty or error state with Ollie, a line of explanation and one action. */
export function StatePanel({ pose, title, body, action, onAction, tone = 'soft' }: { pose: keyof typeof images; title: string; body: string; action?: string; onAction?: () => void; tone?: 'soft' | 'primary' }) {
  return (
    <View className="items-center gap-space-sm rounded-3xl bg-surface-container-lowest px-space-md py-space-lg" accessibilityRole="summary">
      <Image source={images[pose]} style={{ width: 120, height: 120 }} contentFit="contain" accessibilityIgnoresInvertColors />
      <Text variant="headline-sm" className="text-center">
        {title}
      </Text>
      <Text variant="body-sm" className="text-center text-on-surface-variant">
        {body}
      </Text>
      {action && onAction ? (
        <View className="self-stretch">
          <TactileButton label={action} tone={tone} size="md" onPress={onAction} />
        </View>
      ) : null}
    </View>
  );
}

/** A bottom sheet. */
export function Sheet({ visible, onClose, title, children }: { visible: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const t = useT();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} accessibilityViewIsModal>
      <Pressable accessibilityRole="button" accessibilityLabel={t('qr.close')} onPress={onClose} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' }} />
      <View className="rounded-t-3xl bg-surface px-gutter pt-space-md" style={{ paddingBottom: Math.max(insets.bottom, 16), maxHeight: '88%' }}>
        <View className="mb-space-sm flex-row items-center justify-between">
          <Text variant="headline-sm" accessibilityRole="header">
            {title}
          </Text>
          <Pressable accessibilityRole="button" accessibilityLabel={t('qr.close')} onPress={onClose} className="h-12 w-12 items-center justify-center rounded-full bg-surface-container">
            <Icon name="close" size={22} color={colors['on-surface']} />
          </Pressable>
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12, paddingBottom: 8 }}>
          {children}
        </ScrollView>
      </View>
    </Modal>
  );
}

/** A row in a sheet: icon, label, optional description, whole row tappable (48 pt tall at least). */
export function SheetRow({ icon, label, detail, onPress, danger }: { icon: string; label: string; detail?: string; onPress: () => void; danger?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityHint={detail} onPress={onPress} className="min-h-[52px] flex-row items-center gap-space-sm rounded-2xl bg-surface-container-lowest px-space-sm py-2">
      <Icon name={icon} size={22} color={danger ? colors.error : colors['on-surface']} />
      <View className="min-w-0 flex-1">
        <Text variant="body-md" weight="800" style={danger ? { color: colors.error } : undefined}>
          {label}
        </Text>
        {detail ? (
          <Text variant="label-md" className="text-on-surface-variant">
            {detail}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

/** What an event says, for the toasts. Returns null for events that are not news to a person. */
export function eventText(t: Translate, e: RoomEvent, players: Player[], youPid: string | null): string | null {
  const name = typeof e.data.name === 'string' ? e.data.name : players.find((p) => p.pid === e.data.pid)?.name ?? t('qr.someone');
  const isYou = e.data.pid && e.data.pid === youPid;
  switch (e.type) {
    case 'player_joined':
      return isYou ? null : t('qr.ev.joined', { name });
    case 'player_left':
      return isYou ? null : t('qr.ev.left', { name });
    case 'player_removed':
      return isYou ? null : t('qr.ev.removed', { name });
    case 'player_reconnected':
      return isYou ? null : t('qr.ev.back', { name });
    case 'approval_requested':
      return t('qr.ev.knocking', { name });
    case 'host_changed':
      return isYou ? t('qr.ev.youHost') : t('qr.ev.newHost', { name });
    case 'room_locked':
      return t('qr.ev.locked');
    case 'room_unlocked':
      return t('qr.ev.unlocked');
    case 'settings_changed':
      return t('qr.ev.settings');
    case 'code_changed':
      return t('qr.ev.code');
    case 'rematch_started':
      return t('qr.ev.rematch');
    default:
      return null;
  }
}

/** Short messages that come and go at the top of the room (also read out by screen readers). */
export function Toasts({ events, players, youPid }: { events: RoomEvent[]; players: Player[]; youPid: string | null }) {
  const t = useT();
  const [shown, setShown] = useState<{ id: number; text: string }[]>([]);
  const seen = useRef(new Set<number>());
  const items = useMemo(() => events.filter((e) => !seen.current.has(e.id)), [events]);
  useEffect(() => {
    const fresh = items.map((e) => ({ id: e.id, text: eventText(t, e, players, youPid) })).filter((x): x is { id: number; text: string } => x.text !== null);
    for (const e of items) seen.current.add(e.id);
    if (!fresh.length) return;
    setShown((s) => [...s, ...fresh].slice(-3));
    AccessibilityInfo.announceForAccessibility(fresh.map((f) => f.text).join('. '));
    const ids = fresh.map((f) => f.id);
    const timer = setTimeout(() => setShown((s) => s.filter((x) => !ids.includes(x.id))), 3200);
    return () => clearTimeout(timer);
  }, [items, players, t, youPid]);
  if (!shown.length) return null;
  return (
    <View pointerEvents="none" className="absolute left-0 right-0 top-2 z-10 items-center gap-1.5 px-gutter">
      {shown.map((s) => (
        <Animated.View key={s.id} entering={FadeInDown.duration(220)} exiting={FadeOutUp.duration(200)} className="rounded-full px-4 py-2" style={{ backgroundColor: colors['inverse-surface'] }}>
          <Text variant="label-md" weight="800" style={{ color: colors['inverse-on-surface'] }}>
            {s.text}
          </Text>
        </Animated.View>
      ))}
    </View>
  );
}

/** A banner saying the phone lost the room for a moment (the game goes on without waiting). */
export function ReconnectBanner() {
  const t = useT();
  return (
    <View accessibilityRole="alert" className="flex-row items-center gap-2 rounded-2xl px-space-sm py-2" style={{ backgroundColor: colors['tertiary-fixed'] }}>
      <Icon name="wifi_off" size={18} color={colors['on-tertiary-fixed']} />
      <Text variant="label-md" weight="800" style={{ color: colors['on-tertiary-fixed'] }}>
        {t('qr.reconnecting')}
      </Text>
    </View>
  );
}
