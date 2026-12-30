import { Image } from 'expo-image';
import { useEffect, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Modal, Pressable, ScrollView, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { FadeInDown, FadeOutUp, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ACADEMIC_PATH_INFO } from '@/academic/types';
import { images } from '@/assets';
import { SUBJECT_ART } from '@/academic/subject-art';
import { Btn, Col, IconBtn, Ico, K, KCard, KPill, Ms, Row, Sect, T, kp, tint, type Tone } from '@/components/kit';
import { StudentAvatar } from '@/components/profile/StudentAvatar';
import { Icon } from '@/components/ui/Icon';
import { useSheetSound } from '@/hooks/use-sound';
import { useT } from '@/i18n';
import type { StringKey } from '@/i18n/strings';
import { subjectName } from '@/rooms/quiz/bank';
import type { Difficulty, RoomLanguage, RoomLevel, RoomStatus } from '@/rooms/quiz/rules';
import type { Player, RoomCard, RoomEvent } from '@/rooms/quiz/types';
import { colors } from '@/theme';

/** Shared pieces of the Quiz Battles screens. */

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

/** A country the student chose to show: a small tag with its code (no emoji in BoshPlus). */
export function FlagPill({ code, language = 'en' }: { code: string; language?: string }) {
  const t = useT();
  return <KPill tone="grey" icon="flag" label={code} accessibilityLabel={t('qr.flagA11y', { country: countryName(code, language) })} />;
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return <Sect title={String(children)} right={right} />;
}

/** The icon, colour and picture a subject is shown with in the room lists (the picture is the app's subject picture). */
export function roomSubjectLook(subject: string): { icon: string; tone: Tone; art?: number } {
  const name = subjectName(subject).toLowerCase();
  const has = (...words: string[]) => words.some((w) => name.includes(w));
  if (has('math')) return { icon: 'calculate', tone: 'blue', art: SUBJECT_ART.mathematics };
  if (has('physic')) return { icon: 'speed', tone: 'violet', art: SUBJECT_ART.physics };
  if (has('chem')) return { icon: 'science', tone: 'pink', art: SUBJECT_ART.chemistry };
  if (has('bio')) return { icon: 'eco', tone: 'lime', art: SUBJECT_ART.biology };
  if (has('english', 'literature')) return { icon: 'menu_book', tone: 'orange', art: SUBJECT_ART.english };
  if (has('french', 'français')) return { icon: 'translate', tone: 'rose', art: SUBJECT_ART.french };
  if (has('comput', 'ict', 'program')) return { icon: 'terminal', tone: 'cyan', art: SUBJECT_ART.computing };
  if (has('econom')) return { icon: 'trending_up', tone: 'teal', art: SUBJECT_ART.economics };
  if (has('account')) return { icon: 'trending_up', tone: 'teal', art: SUBJECT_ART.accounting };
  if (has('commerce')) return { icon: 'trending_up', tone: 'teal', art: SUBJECT_ART.commerce };
  if (has('geo')) return { icon: 'public', tone: 'mint', art: SUBJECT_ART.geography };
  if (has('citizen')) return { icon: 'history_edu', tone: 'gold', art: SUBJECT_ART.citizenship };
  if (has('history')) return { icon: 'history_edu', tone: 'gold', art: SUBJECT_ART.history };
  return { icon: 'quiz', tone: 'blue' };
}

/** A subject's tile in the room lists: its picture, or its icon in a tinted tile when it has none. */
export function RoomSubjectTile({ subject, locked }: { subject: string; locked?: boolean }) {
  const look = roomSubjectLook(subject);
  if (locked) return <Ico icon="lock" tone={look.tone} round />;
  if (look.art) return <Image source={look.art} contentFit="contain" style={{ width: 44, height: 44 }} accessible={false} accessibilityIgnoresInvertColors />;
  return <Ico icon={look.icon} tone={look.tone} />;
}

/** A bubble of Professor Ollie's, short and encouraging. */
export function OllieLine({ text, pose = 'tutorAvatar', tone = 'calm' }: { text: string; pose?: keyof typeof images; tone?: 'calm' | 'good' | 'oops' }) {
  const t = useT();
  const p = kp();
  const c = tone === 'good' ? tint('mint') : tone === 'oops' ? tint('orange') : { bg: p.violetBg, fg: p.text };
  return (
    <View accessible accessibilityLabel={`${t('tutor.name')}: ${text}`} accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingLeft: 8, paddingRight: 14, borderRadius: 18, backgroundColor: c.bg }}>
      <Image source={images[pose]} style={{ width: 36, height: 36 }} contentFit="contain" accessibilityIgnoresInvertColors />
      <T k="sm" w="700" color={c.fg} style={{ flex: 1 }}>
        {text}
      </T>
    </View>
  );
}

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
export function RoomCardView({ card, onJoin, busy, language, nowMs }: { card: RoomCard; onJoin: () => void; busy: boolean; language: string; nowMs: number }) {
  const t = useT();
  const p = kp();
  const full = card.players >= card.maxPlayers;
  const playing = card.status !== 'waiting';
  const startsIn = card.startsAt ? Math.max(0, Math.round((Date.parse(card.startsAt) - nowMs) / 1000)) : null;
  const host = [t('qr.hostedBy', { name: card.hostName }), card.flags[0] ? countryName(card.flags[0], language) : null].filter(Boolean).join(' · ');
  const meta = [topicLabel(t, card.topic), t('qr.nQuestions', { n: card.questionCount }), t('qr.secondsEach', { s: card.timePerQuestion }), difficultyLabel(t, card.difficulty)].join(' · ');
  return (
    <KCard style={{ gap: 10 }}>
      <Row gap={12}>
        <RoomSubjectTile subject={card.subject} />
        <Col f1>
          <T k="b" w="800" numberOfLines={1}>
            {card.name}
          </T>
          <T k="sm" color={p.sub} numberOfLines={1}>
            {host}
          </T>
        </Col>
        <StatusTag status={card.status} />
      </Row>
      <T k="sm" color={p.sub}>
        {[levelLabel(card.level), subjectName(card.subject)].join(' · ')} · {meta}
        {card.mode === 'teams' ? ` · ${t('qr.mode.teams')}` : ''}
      </T>
      <Row gap={8} between>
        <Row gap={8} f1>
          <StudentAvatar id={card.hostAvatar} size={32} />
          <T k="lbl" numberOfLines={1} style={{ flexShrink: 1 }}>
            {t('qr.nOfMax', { n: card.players, max: card.maxPlayers })}
            {startsIn !== null && !playing ? ` · ${t('qr.startsIn', { s: startsIn })}` : ''}
          </T>
        </Row>
        <Btn sm label={full ? t('qr.full') : playing ? t('qr.watch') : t('qr.join')} tone={full ? 'off' : playing ? 'soft' : 'primary'} disabled={busy || (full && !playing)} onPress={onJoin} style={{ paddingHorizontal: 20 }} />
      </Row>
    </KCard>
  );
}

export function Tag({ icon, text, color }: { icon: string; text: string; color?: string }) {
  return <KPill tone="grey" icon={icon} label={text} fg={color} />;
}

export function StatusTag({ status }: { status: RoomStatus }) {
  const t = useT();
  return <KPill upper tone={status === 'waiting' ? 'gold' : status === 'finished' || status === 'closed' ? 'grey' : 'mint'} label={statusLabel(t, status)} />;
}

/** A grey placeholder that breathes while rooms load (still when the phone asks for less motion). */
export function Skeleton({ height, style }: { height: number; style?: StyleProp<ViewStyle> }) {
  const calm = useReducedMotion();
  const o = useSharedValue(0.55);
  useEffect(() => {
    if (!calm) o.value = withRepeat(withTiming(1, { duration: 700 }), -1, true);
  }, [calm, o]);
  const anim = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[{ height, borderRadius: 22, backgroundColor: kp().track }, anim, style]} />;
}

export function SkeletonList({ count = 3, height = 150 }: { count?: number; height?: number }) {
  const t = useT();
  return (
    <View style={{ gap: 12 }} accessible accessibilityLabel={t('qr.loading')}>
      {Array.from({ length: count }, (_, i) => (
        <Skeleton key={i} height={height} />
      ))}
    </View>
  );
}

/** An empty or error state with Ollie, a line of explanation and one action. */
export function StatePanel({ pose, title, body, action, onAction, tone = 'soft' }: { pose: keyof typeof images; title: string; body: string; action?: string; onAction?: () => void; tone?: 'soft' | 'primary' }) {
  return (
    <KCard style={{ alignItems: 'center', gap: 10, paddingVertical: 24 }}>
      <Image source={images[pose]} style={{ width: 120, height: 120 }} contentFit="contain" accessibilityIgnoresInvertColors />
      <T k="h3" center>
        {title}
      </T>
      <T k="sm" center color={kp().sub}>
        {body}
      </T>
      {action && onAction ? <Btn label={action} tone={tone} onPress={onAction} style={{ alignSelf: 'stretch' }} /> : null}
    </KCard>
  );
}

/** A bottom sheet. */
export function Sheet({ visible, onClose, title, children }: { visible: boolean; onClose: () => void; title: string; children: ReactNode }) {
  useSheetSound(visible);
  const insets = useSafeAreaInsets();
  const t = useT();
  const p = kp();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} accessibilityViewIsModal>
      <Pressable accessibilityRole="button" accessibilityLabel={t('qr.close')} onPress={onClose} style={{ flex: 1, backgroundColor: p.scrim }} />
      <View style={{ backgroundColor: p.card, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 20, paddingTop: 10, paddingBottom: Math.max(insets.bottom, 16), maxHeight: '88%' }}>
        <View style={{ alignSelf: 'center', width: 40, height: 5, borderRadius: 999, backgroundColor: p.field }} />
        <Row gap={8} between style={{ marginBottom: 8, marginTop: 6 }}>
          <T k="h3" accessibilityRole="header" style={{ flex: 1 }}>
            {title}
          </T>
          <IconBtn icon="close" label={t('qr.close')} onPress={onClose} />
        </Row>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12, paddingBottom: 8 }}>
          {children}
        </ScrollView>
      </View>
    </Modal>
  );
}

/** A row in a sheet: icon, label, optional description, whole row tappable (48 pt tall at least). */
export function SheetRow({ icon, label, detail, onPress, danger }: { icon: string; label: string; detail?: string; onPress: () => void; danger?: boolean }) {
  const p = kp();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityHint={detail} onPress={onPress} style={{ minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 18, borderWidth: 1.5, borderColor: p.line, backgroundColor: p.card, paddingHorizontal: 12, paddingVertical: 8 }}>
      <Ico size="sm" icon={icon} tone={danger ? 'rose' : 'grey'} iconFill={false} />
      <Col f1>
        <T k="b" w="800" color={danger ? p.roseInk : p.text}>
          {label}
        </T>
        {detail ? (
          <T k="sm" color={p.sub}>
            {detail}
          </T>
        ) : null}
      </Col>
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
  const insets = useSafeAreaInsets();
  // Events up to this id have had their moment.
  const [hiddenUpTo, setHiddenUpTo] = useState(0);
  const shown = events
    .filter((e) => e.id > hiddenUpTo)
    .map((e) => ({ id: e.id, text: eventText(t, e, players, youPid) }))
    .filter((x): x is { id: number; text: string } => x.text !== null)
    .slice(-3);
  const newest = events.length ? events[events.length - 1].id : 0;
  const spoken = shown.map((s) => s.text).join('. ');
  useEffect(() => {
    if (!spoken) return undefined;
    AccessibilityInfo.announceForAccessibility(spoken);
    const timer = setTimeout(() => setHiddenUpTo(newest), 3200);
    return () => clearTimeout(timer);
  }, [spoken, newest]);
  if (!shown.length) return null;
  return (
    <View pointerEvents="none" className="absolute left-0 right-0 z-10 items-center gap-1.5 px-gutter" style={{ top: insets.top + 8 }}>
      {shown.map((s) => (
        <Animated.View key={s.id} entering={FadeInDown.duration(220)} exiting={FadeOutUp.duration(200)} style={{ borderRadius: 999, paddingHorizontal: 16, paddingVertical: 8, backgroundColor: K.ink }}>
          <T k="lbl" color="#e8e6ff">
            {s.text}
          </T>
        </Animated.View>
      ))}
    </View>
  );
}

/** A banner saying the phone lost the room for a moment (the game goes on without waiting). */
export function ReconnectBanner() {
  const t = useT();
  const c = tint('orange');
  return (
    <View accessibilityRole="alert" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 10, backgroundColor: c.bg }}>
      <Ms name="wifi_off" size={18} color={c.fg} />
      <T k="lbl" color={c.fg} style={{ flex: 1 }}>
        {t('qr.reconnecting')}
      </T>
    </View>
  );
}
