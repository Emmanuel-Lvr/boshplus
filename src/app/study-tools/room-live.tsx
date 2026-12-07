import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Alert, LayoutAnimation, Platform, Pressable, ScrollView, Share, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getSubject } from '@/academic/subjects';
import { images } from '@/assets';
import { Btn, Col, Hero, IconBtn, K, KCard, KPill, List, Ms, Note, Ring, Row, RowI, Sect, Segs, T, kp, type SegState } from '@/components/kit';
import { MascotImage } from '@/components/ollie/MascotImage';
import { EmptyState } from '@/components/studytools/parts';
import { RoomDoneMoment } from '@/components/moments/RoomDone';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { haptic } from '@/lib/haptics';
import { playEvent } from '@/lib/sounds';
import { CHEER_INFO, CHEER_ORDER, lengthText, prettyCode } from '@/rooms/format';
import { clock, totalSec } from '@/rooms/timer';
import { cancelRoomAlerts, useRoomAlerts } from '@/rooms/useRoomAlerts';
import { useRemoteRoom, useSoloRoom, type RoomView } from '@/rooms/useRoom';
import { BREAK_MINUTES, FOCUS_MINUTES, MAX_ROUNDS } from '@/rooms/constants';
import { useStudyTimer } from '@/lib/useStudyTimer';
import { dayKey } from '@/lib/progress';
import { minutesOf, weekStart } from '@/lib/study-time';
import { secOf, useStudyLog } from '@/store/studyLog';


const pick = <T extends number>(list: readonly T[], v: string | undefined, fallback: T): T => {
  const n = Number(v);
  return (list as readonly number[]).includes(n) ? (n as T) : fallback;
};

/** The route: a room kept on the server (`id`), or one for a student on their own (`solo`). */
export default function RoomLiveRoute() {
  // The time in a study room counts towards the student's study time.
  useStudyTimer();
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string; solo?: string; f?: string; b?: string; r?: string; s?: string }>();
  if (params.solo === '1') {
    const rounds = Math.min(MAX_ROUNDS, Math.max(1, Math.round(Number(params.r) || 4)));
    return (
      <SoloRoom
        focusSec={pick(FOCUS_MINUTES, params.f, 25) * 60}
        breakSec={pick(BREAK_MINUTES, params.b, 5) * 60}
        rounds={rounds}
        subject={typeof params.s === 'string' && (params.s === 'general' || getSubject(params.s)) ? params.s : 'general'}
      />
    );
  }
  if (!params.id) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', padding: 16, backgroundColor: kp().bg }}>
        <EmptyState title="No room" body="Start a room, or join one with a code." action={<Btn sm tone="soft" label="Back to Study Room" onPress={() => router.replace('/study-tools/room')} />} />
      </View>
    );
  }
  return <RemoteRoom id={params.id} />;
}

function SoloRoom({ focusSec, breakSec, rounds, subject }: { focusSec: number; breakSec: number; rounds: number; subject: string }) {
  const view = useSoloRoom({ focusSec, breakSec, rounds, subject });
  return <RoomBody view={view} solo />;
}

function RemoteRoom({ id }: { id: string }) {
  const router = useRouter();
  const view = useRemoteRoom(id);
  // A room that has ended must not go on sending "break time".
  useEffect(() => {
    if (view.status === 'gone') void cancelRoomAlerts();
  }, [view.status]);
  if (view.status === 'gone') {
    return (
      <View style={{ flex: 1, justifyContent: 'center', padding: 16, backgroundColor: kp().bg }}>
        <EmptyState
          title="This room has ended"
          body="Everyone left, or it was quiet for too long. Start a new one, or join with a code."
          action={<Btn sm tone="soft" label="Back to Study Room" onPress={() => router.replace('/study-tools/room')} />}
        />
      </View>
    );
  }
  if (view.status === 'error' && !view.room) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', padding: 16, backgroundColor: kp().bg }}>
        <EmptyState
          art={images.offline}
          title="Could not reach the room"
          body={view.error ?? 'Check your internet connection. This screen keeps trying.'}
          action={<Btn sm tone="soft" label="Back to Study Room" onPress={() => router.replace('/study-tools/room')} />}
        />
      </View>
    );
  }
  if (!view.room) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: kp().bg }}>
        <T k="b" w="800">
          Getting your room...
        </T>
      </View>
    );
  }
  return <RoomBody view={view} solo={false} />;
}

function RoomBody({ view, solo }: { view: RoomView; solo: boolean }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const room = view.room!;
  const { timer } = view;
  const subject = room.subject === 'general' ? 'Anything' : (getSubject(room.subject)?.name ?? 'Anything');
  const total = totalSec(room);
  const ease = () => LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);

  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return undefined;
    const t = setTimeout(() => setCopied(false), 1800);
    return () => clearTimeout(t);
  }, [copied]);

  // The "timer finished" moment (canvas "BoshPlus app animations", board 10) plays when the last round ends while the room is
  // open here; a room that was already finished when opened does not play it.
  const [seenPhase, setSeenPhase] = useState(timer.phase);
  const [doneMoment, setDoneMoment] = useState(false);
  if (seenPhase !== timer.phase) {
    setSeenPhase(timer.phase);
    if (timer.phase === 'done') setDoneMoment(true);
  }
  const studyDays = useStudyLog((st) => st.days);
  const weekMinutes = useMemo(() => {
    const from = weekStart(dayKey());
    return Object.entries(studyDays).reduce((n, [key, day]) => (key >= from ? n + minutesOf(secOf(day)) : n), 0);
  }, [studyDays]);

  const alerts = useRoomAlerts({ focusSec: room.focusSec, breakSec: room.breakSec, rounds: room.rounds }, room.startedAt ? Date.parse(room.startedAt) : null, view.nowMs, timer.phase === 'done');

  const progress = timer.lengthSec > 0 ? Math.min(1, Math.max(0, 1 - timer.remainingSec / timer.lengthSec)) : timer.phase === 'done' ? 1 : 0;
  const owner = room.members.find((m) => m.owner);

  const ollieLine = useMemo(() => {
    if (timer.phase === 'waiting') {
      if (solo) return 'Press Start when you are ready. I will keep the time.';
      if (room.owner) return 'Press Start when everyone is here.';
      if (owner && !owner.here) return `${owner.name} is away from the room. The timer starts when they are back.`;
      return `Waiting for ${owner?.name ?? 'the room owner'} to start.`;
    }
    if (timer.phase === 'focus') return 'Focus. Put the phone down and I will keep the time.';
    if (timer.phase === 'break') return 'Break. Stand up, stretch and drink some water.';
    return solo ? 'All rounds done. Well done!' : 'All rounds done. Well done, everyone!';
  }, [timer.phase, room.owner, owner, solo]);

  const leave = () =>
    Alert.alert(solo ? 'Stop this session?' : 'Leave the room?', solo ? 'Your timer will stop.' : 'You can join again with the code while the room is open.', [
      { text: 'Stay', style: 'cancel' },
      {
        text: solo ? 'Stop' : 'Leave',
        style: 'destructive',
        onPress: async () => {
          await cancelRoomAlerts();
          await view.actions.leave();
          if (router.canGoBack()) router.back();
          else router.replace('/study-tools/room');
        },
      },
    ]);

  const share = async () => {
    haptic.tap();
    await Share.share({ message: `Study with me on BoshPlus! Join my study room with the code ${room.code}.\n\nOr open: boshplus://study-tools/room?code=${room.code}` }).catch(() => {});
  };
  const copy = async () => {
    await Clipboard.setStringAsync(room.code);
    haptic.success();
    playEvent('clipboard.copy');
    setCopied(true);
  };

  const p = kp();
  const running = timer.phase === 'focus' || timer.phase === 'break';
  const phaseWord = timer.phase === 'waiting' ? 'Ready' : timer.phase === 'focus' ? 'Focus' : timer.phase === 'break' ? 'Break' : 'Finished';
  const shown = timer.phase === 'waiting' ? clock(room.focusSec) : timer.phase === 'done' ? '00:00' : clock(timer.remainingSec);
  const next = timer.phase === 'focus' ? (timer.round < room.rounds ? `A ${lengthText(room.breakSec)} break comes next.` : 'This is the last round.') : timer.phase === 'break' ? `${lengthText(room.focusSec)} of focus comes next.` : `${room.rounds} ${room.rounds === 1 ? 'round' : 'rounds'} · ${lengthText(room.focusSec)} focus · ${lengthText(room.breakSec)} break · ${lengthText(total)} in all.`;
  const heroAct = (icon: string, label: string, onPress: () => void) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={{ alignSelf: 'stretch', height: 48, paddingHorizontal: 20, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.14)', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
      <Ms name={icon} fill size={20} color="#fff" />
      <T k="b" w="900" color="#fff">
        {label}
      </T>
    </Pressable>
  );
  const CHEER_COLOUR = [p.goldInk, p.primary, p.orangeInk, p.violetInk];
  return (
    <View style={{ flex: 1, backgroundColor: p.bg, paddingTop: insets.top, paddingBottom: insets.bottom }}>
      <View style={{ height: 56, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 6 }}>
        <IconBtn icon="arrow_back" label={solo ? 'Stop the session' : 'Leave the room'} onPress={leave} />
        <Col f1>
          <T k="h3" numberOfLines={1} accessibilityRole="header">
            Study Room
          </T>
          <T k="tag" color={p.sub} numberOfLines={1}>
            {solo ? `Studying alone · ${subject}` : `Focus together · ${subject}`}
          </T>
        </Col>
        {view.reconnecting ? <KPill tone="gold" icon="wifi_off" label="Reconnecting" style={{ marginRight: 10 }} /> : null}
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 32, gap: 16 }}>
        <Hero style={{ gap: 14, alignItems: 'center' }}>
          <Row gap={6}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: running ? K.mint : 'rgba(255,255,255,0.4)' }} />
            <T k="tag" color={K.gold}>
              {running ? `${phaseWord} · Round ${timer.round} of ${room.rounds}` : phaseWord}
            </T>
          </Row>
          <Ring value={Math.round(progress * 100)} color={timer.phase === 'break' ? K.mint : K.gold} track="rgba(255,255,255,0.18)" hole="#1b2163" accessibilityLabel={timer.phase === 'waiting' ? `Focus block of ${lengthText(room.focusSec)}` : `${shown} left`}>
            <T k="h1" color="#fff" style={{ fontVariant: ['tabular-nums'] }} maxFontSizeMultiplier={1.1}>
              {shown}
            </T>
            <T k="tag" color="#c9ceff">
              {timer.phase === 'break' ? 'Break left' : timer.phase === 'done' ? 'Done' : timer.phase === 'waiting' ? 'Focus' : 'Focus left'}
            </T>
          </Ring>
          <Segs style={{ alignSelf: 'stretch' }} items={Array.from({ length: room.rounds }, (_, i): SegState => (i < timer.blocksDone ? 'ok' : i === timer.round - 1 && running ? 'now' : 'off'))} accessibilityLabel={`Round ${Math.max(1, timer.round)} of ${room.rounds}`} />
          <T k="sm" color="#c9ceff" center>
            {next}
            {solo ? '' : ' Everyone in the room sees this same timer.'}
          </T>
          {room.owner
            ? timer.phase === 'waiting' || timer.phase === 'done'
              ? heroAct('play_circle', timer.phase === 'done' ? 'Study again' : 'Start the timer', () => {
                  ease();
                  void view.actions.start();
                  // The first time, the phone asks whether alerts may be shown (while the screen is off).
                  void alerts.ask();
                })
              : heroAct('stop_circle', 'Stop the timer', () =>
                  Alert.alert('Stop the timer?', solo ? 'The session ends.' : 'It stops for everyone in the room.', [
                    { text: 'Keep going', style: 'cancel' },
                    {
                      text: 'Stop',
                      style: 'destructive',
                      onPress: () => {
                        ease();
                        void view.actions.stop();
                      },
                    },
                  ]),
                )
            : null}
        </Hero>

        <View accessible accessibilityLabel={`Ollie: ${ollieLine}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingLeft: 8, paddingRight: 14, borderRadius: 18, backgroundColor: p.violetBg }}>
          <MascotImage source={timer.phase === 'done' ? images.celebrate : timer.phase === 'break' ? images.sleepy : images.reading} contentFit="contain" style={{ width: 44, height: 52 }} />
          <T k="sm" w="700" style={{ flex: 1 }}>
            {ollieLine}
          </T>
        </View>

        {view.finishedBlock ? (
          <KCard tight bg={p.goldBg} borderColor={K.gold} lipColor="#E0A800">
            <Row gap={12}>
              <Ms name="check_circle" fill color={p.mintInk} />
              <T k="b" w="800" style={{ flex: 1 }}>
                Focus block done
              </T>
              <KPill xp label={`+${view.finishedBlock.xp} XP`} />
            </Row>
          </KCard>
        ) : null}

        {view.incoming ? (
          <KCard tight bg={p.violetBg} borderColor={K.violet} lipColor={K.violet}>
            <Row gap={12} accessibilityLiveRegion="polite">
              <Ms name={CHEER_INFO[view.incoming.cheer].icon} fill color={p.violetInk} />
              <T k="b" w="800" style={{ flex: 1 }}>
                {view.incoming.name}: {CHEER_INFO[view.incoming.cheer].label}
              </T>
            </Row>
          </KCard>
        ) : null}

        {view.error ? (
          <View accessibilityRole="alert" style={{ borderRadius: 16, padding: 12, backgroundColor: p.roseBg }}>
            <T k="sm" w="700" color={p.roseInk}>
              {view.error}
            </T>
          </View>
        ) : null}

        {timer.phase !== 'done' && alerts.permission === 'undetermined' ? (
          <KCard tight onPress={() => void alerts.ask()} accessibilityRole="button" accessibilityLabel="Allow alerts for breaks">
            <Row gap={12}>
              <ArtIcon name="icon-bell" size={36} />
              <T k="sm" w="700" style={{ flex: 1 }}>
                Get an alert when it is break time, even with the screen off.
              </T>
              <T k="lbl" color={p.primary}>
                Allow
              </T>
            </Row>
          </KCard>
        ) : timer.phase !== 'done' && alerts.permission === 'denied' ? (
          <Note icon="notifications_off">Alerts are off for BoshPlus in your phone settings, so you will not hear when a break starts with the screen off.</Note>
        ) : null}

        {!solo ? (
          <KCard tight>
            <Row gap={12}>
              <Col f1>
                <T k="tag" color={p.sub}>
                  Room code
                </T>
                <T accessibilityLabel={`Room code ${room.code.split('').join(' ')}`} selectable maxFontSizeMultiplier={1.1} style={{ fontFamily: Platform.select({ ios: 'Menlo', default: 'monospace' }), fontWeight: '900', fontSize: 26, lineHeight: 32, letterSpacing: 3 }}>
                  {prettyCode(room.code)}
                </T>
              </Col>
              <IconBtn solid icon={copied ? 'check' : 'content_copy'} label={copied ? 'Copied' : 'Copy the room code'} onPress={copy} />
              <IconBtn solid icon="ios_share" label="Share the room code" onPress={share} />
            </Row>
          </KCard>
        ) : null}

        {!solo ? (
          <Col gap={8}>
            <Sect title={`In The Room · ${room.members.length}`} />
            <List>
              {room.members.map((m, i) => {
                const status = !m.here ? 'Away' : timer.phase === 'focus' ? 'Focusing' : timer.phase === 'break' ? 'On a break' : timer.phase === 'done' ? 'Finished' : 'Here';
                const cheered = view.incoming && view.incoming.name === m.name ? view.incoming.cheer : null;
                return (
                  <RowI key={`${m.name}-${i}`} last={i === room.members.length - 1} bg={m.you ? p.tint : undefined} style={{ opacity: m.here ? 1 : 0.6 }} accessibilityLabel={`${m.you ? `${m.name}, you` : m.name}, ${status}, level ${m.level}${m.owner ? ', made the room' : ''}`}>
                    <View style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: m.you ? K.blue : p.track, borderWidth: m.you ? 3 : 0, borderColor: p.card }}>
                      <T k="b" w="900" size={16} color={m.you ? '#fff' : p.sub}>
                        {m.name.slice(0, 1).toUpperCase()}
                      </T>
                    </View>
                    <Col f1>
                      <Row gap={6}>
                        <T k="b" w="800" numberOfLines={1} style={{ flexShrink: 1 }}>
                          {m.name}
                        </T>
                        {m.owner ? <KPill upper tone="gold" icon="star" label={m.you ? 'Your room' : 'Host'} /> : m.you ? <KPill upper tone="blue" label="You" /> : null}
                      </Row>
                      <T k="sm" color={p.sub}>
                        {status} · Level {m.level}
                      </T>
                    </Col>
                    {cheered ? <KPill upper tone="violet" icon={CHEER_INFO[cheered].icon} label={CHEER_INFO[cheered].label} /> : null}
                  </RowI>
                );
              })}
            </List>
          </Col>
        ) : null}

        {!solo && room.members.length > 1 ? (
          <Col gap={8}>
            <Sect title="Send a Cheer" />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
              {CHEER_ORDER.map((kind, i) => (
                <Pressable
                  key={kind}
                  accessibilityRole="button"
                  accessibilityLabel={`Cheer: ${CHEER_INFO[kind].label}`}
                  onPress={() => {
                    haptic.tap();
                    void view.actions.cheer(kind);
                  }}
                  style={{ flexBasis: '46%', flexGrow: 1, minHeight: 52, borderRadius: 16, borderWidth: 1.5, borderColor: p.line, backgroundColor: p.card, boxShadow: `0 3px 0 0 ${p.line}`, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 8 }}
                >
                  <Ms name={CHEER_INFO[kind].icon} fill color={CHEER_COLOUR[i % CHEER_COLOUR.length]} />
                  <T k="lbl" size={14} lh={18} numberOfLines={1} style={{ flexShrink: 1 }}>
                    {CHEER_INFO[kind].label}
                  </T>
                </Pressable>
              ))}
            </View>
            <T k="sm" color={p.sub}>
              Cheers are ready-made. There is no chat, so the room stays quiet.
            </T>
          </Col>
        ) : null}

        <Btn tone="ghost" label={solo ? 'Stop the session' : 'Leave the room'} onPress={leave} />
      </ScrollView>
      {doneMoment ? (
        <RoomDoneMoment
          faces={room.members.filter((m) => m.here).map((m) => ({ name: m.name, you: m.you }))}
          minutes={Math.round((room.focusSec * room.rounds) / 60)}
          weekBefore={Math.max(0, weekMinutes - Math.round((room.focusSec * room.rounds) / 60))}
          weekAfter={weekMinutes}
          onDone={() => setDoneMoment(false)}
        />
      ) : null}
    </View>
  );
}
