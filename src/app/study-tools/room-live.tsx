import * as Clipboard from 'expo-clipboard';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Alert, LayoutAnimation, Pressable, ScrollView, Share, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getSubject } from '@/academic/subjects';
import { images } from '@/assets';
import { EmptyState } from '@/components/studytools/parts';
import { Icon } from '@/components/ui/Icon';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { haptic } from '@/lib/haptics';
import { CHEER_INFO, CHEER_ORDER, lengthText, prettyCode } from '@/rooms/format';
import { clock, totalSec } from '@/rooms/timer';
import { cancelRoomAlerts, useRoomAlerts } from '@/rooms/useRoomAlerts';
import { useRemoteRoom, useSoloRoom, type RoomView } from '@/rooms/useRoom';
import { BREAK_MINUTES, FOCUS_MINUTES, MAX_ROUNDS } from '@/rooms/constants';
import { colors } from '@/theme';
import { useStudyTimer } from '@/lib/useStudyTimer';

const GOOD = '#16a34a';
const BREAK_COLOR = '#0ea5e9';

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
      <View className="flex-1 justify-center bg-surface p-gutter">
        <EmptyState icon="groups" title="No room" body="Start a room, or join one with a code." action={<TactileButton label="Back to Study Room" tone="soft" size="sm" onPress={() => router.replace('/study-tools/room')} />} />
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
      <View className="flex-1 justify-center bg-surface p-gutter">
        <EmptyState
          icon="groups"
          title="This room has ended"
          body="Everyone left, or it was quiet for too long. Start a new one, or join with a code."
          action={<TactileButton label="Back to Study Room" tone="soft" size="sm" onPress={() => router.replace('/study-tools/room')} />}
        />
      </View>
    );
  }
  if (view.status === 'error' && !view.room) {
    return (
      <View className="flex-1 justify-center bg-surface p-gutter">
        <EmptyState
          icon="wifi_off"
          title="Could not reach the room"
          body={view.error ?? 'Check your internet connection. This screen keeps trying.'}
          action={<TactileButton label="Back to Study Room" tone="soft" size="sm" onPress={() => router.replace('/study-tools/room')} />}
        />
      </View>
    );
  }
  if (!view.room) {
    return (
      <View className="flex-1 items-center justify-center bg-surface">
        <Text variant="body-lg" weight="800">
          Getting your room...
        </Text>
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

  const alerts = useRoomAlerts({ focusSec: room.focusSec, breakSec: room.breakSec, rounds: room.rounds }, room.startedAt ? Date.parse(room.startedAt) : null, view.nowMs, timer.phase === 'done');

  const phaseColor = timer.phase === 'break' ? BREAK_COLOR : timer.phase === 'done' ? GOOD : colors.primary;
  const progress = timer.lengthSec > 0 ? Math.min(1, Math.max(0, 1 - timer.remainingSec / timer.lengthSec)) : timer.phase === 'done' ? 1 : 0;
  const here = room.members.filter((m) => m.here).length;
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
    setCopied(true);
  };

  return (
    <View className="flex-1 bg-surface" style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}>
      <View className="flex-row items-center gap-space-xs px-2" style={{ height: 56 }}>
        <Pressable accessibilityRole="button" accessibilityLabel={solo ? 'Stop the session' : 'Leave the room'} onPress={leave} className="h-11 w-11 items-center justify-center rounded-xl" style={{ backgroundColor: colors['surface-container'] }}>
          <Icon name="close" size={22} color={colors['on-surface']} />
        </Pressable>
        <View className="min-w-0 flex-1">
          <Text variant="label-sm" weight="800" className="uppercase tracking-wider text-primary" numberOfLines={1}>
            {solo ? 'Studying alone' : `Study room · ${here} here`}
          </Text>
          <Text variant="headline-sm" numberOfLines={1} accessibilityRole="header">
            {subject}
          </Text>
        </View>
        {view.reconnecting ? (
          <View className="flex-row items-center gap-1 rounded-full px-2 py-1" style={{ backgroundColor: colors['secondary-fixed'] }}>
            <Icon name="wifi_off" size={14} color={colors['on-secondary-fixed']} />
            <Text variant="label-sm" weight="800" style={{ color: colors['on-secondary-fixed'] }}>
              Reconnecting
            </Text>
          </View>
        ) : null}
      </View>

      <ScrollView className="flex-1" contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24, gap: 12 }}>
        {/* The timer */}
        <View className="items-center gap-2 rounded-3xl bg-surface-container-lowest p-space-md" style={{ boxShadow: `0 4px 0 0 ${colors['outline-variant']}` }}>
          <View className="flex-row items-center gap-2">
            <View className="rounded-full px-3 py-1" style={{ backgroundColor: phaseColor }}>
              <Text variant="label-md" weight="900" className="uppercase tracking-widest" style={{ color: '#ffffff' }}>
                {timer.phase === 'waiting' ? 'Ready' : timer.phase === 'focus' ? 'Focus' : timer.phase === 'break' ? 'Break' : 'Finished'}
              </Text>
            </View>
            {timer.phase === 'focus' || timer.phase === 'break' ? (
              <Text variant="label-md" weight="800" className="text-on-surface-variant">
                Round {timer.round} of {room.rounds}
              </Text>
            ) : null}
          </View>
          <Text
            accessibilityRole="timer"
            accessibilityLabel={timer.phase === 'waiting' ? `Focus block of ${lengthText(room.focusSec)}` : `${clock(timer.remainingSec)} left`}
            style={{ fontSize: 64, lineHeight: 72, fontWeight: '900', color: phaseColor, fontVariant: ['tabular-nums'] }}
          >
            {timer.phase === 'waiting' ? clock(room.focusSec) : timer.phase === 'done' ? '00:00' : clock(timer.remainingSec)}
          </Text>
          <View className="h-3 w-full overflow-hidden rounded-full" style={{ backgroundColor: colors['surface-container-high'] }}>
            <View style={{ width: `${Math.round(progress * 100)}%`, height: '100%', borderRadius: 999, backgroundColor: phaseColor }} />
          </View>
          <View className="flex-row gap-1.5">
            {Array.from({ length: room.rounds }, (_, i) => (
              <View key={i} style={{ width: 22, height: 8, borderRadius: 4, backgroundColor: i < timer.blocksDone ? GOOD : i === timer.round - 1 && timer.phase === 'focus' ? colors.primary : colors['surface-container-high'] }} />
            ))}
          </View>
          <Text variant="label-md" className="text-on-surface-variant">
            {room.rounds} {room.rounds === 1 ? 'round' : 'rounds'} · {lengthText(room.focusSec)} focus · {lengthText(room.breakSec)} break · {lengthText(total)} in all
          </Text>
        </View>

        {/* Ollie, and anything that just happened */}
        <View className="flex-row items-center gap-space-sm rounded-3xl p-space-sm" style={{ backgroundColor: colors['tertiary-fixed'] }}>
          <Image source={timer.phase === 'done' ? images.celebrate : timer.phase === 'break' ? images.sleepy : images.reading} contentFit="contain" style={{ width: 64, height: 76 }} accessibilityLabel="Ollie" />
          <Text variant="body-md" weight="700" className="min-w-0 flex-1" style={{ color: colors['on-tertiary-fixed'] }}>
            {ollieLine}
          </Text>
        </View>

        {view.finishedBlock ? (
          <View className="flex-row items-center gap-2 rounded-2xl p-space-md" style={{ backgroundColor: 'rgba(34,197,94,0.14)' }}>
            <Icon name="check_circle" size={24} color={GOOD} />
            <Text variant="body-md" weight="800" style={{ color: GOOD }}>
              Focus block done. +{view.finishedBlock.xp} XP
            </Text>
          </View>
        ) : null}

        {view.incoming ? (
          <View className="flex-row items-center gap-2 rounded-2xl p-space-md" style={{ backgroundColor: colors['secondary-fixed'] }}>
            <Icon name={CHEER_INFO[view.incoming.cheer].icon} size={26} color={colors['on-secondary-fixed']} />
            <Text variant="body-md" weight="800" style={{ color: colors['on-secondary-fixed'] }}>
              {view.incoming.name}: {CHEER_INFO[view.incoming.cheer].label}
            </Text>
          </View>
        ) : null}

        {view.error ? (
          <View className="rounded-2xl p-space-md" style={{ backgroundColor: colors['error-container'] }}>
            <Text variant="body-sm" style={{ color: colors['on-error-container'] }}>
              {view.error}
            </Text>
          </View>
        ) : null}

        {/* The timer is the owner's to start and stop */}
        {room.owner ? (
          timer.phase === 'waiting' || timer.phase === 'done' ? (
            <TactileButton
              label={timer.phase === 'done' ? 'Study again' : 'Start the timer'}
              tone="success"
              size="lg"
              leadingIcon="play_arrow"
              labelWeight="900"
              onPress={() => {
                ease();
                void view.actions.start();
                // The first time, the phone asks whether alerts may be shown (while the screen is off).
                void alerts.ask();
              }}
            />
          ) : (
            <TactileButton
              label="Stop the timer"
              tone="soft"
              size="md"
              leadingIcon="stop"
              onPress={() =>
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
                ])
              }
            />
          )
        ) : null}

        {/* Alerts with the screen off */}
        {timer.phase !== 'done' && alerts.permission === 'undetermined' ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Allow alerts for breaks"
            onPress={() => void alerts.ask()}
            className="flex-row items-center gap-space-sm rounded-2xl p-3"
            style={{ backgroundColor: colors['secondary-fixed'] }}
          >
            <Icon name="notifications" size={22} color={colors['on-secondary-fixed']} />
            <Text variant="body-sm" weight="700" className="min-w-0 flex-1" style={{ color: colors['on-secondary-fixed'] }}>
              Get an alert when it is break time, even with the screen off.
            </Text>
            <Text variant="label-md" weight="900" style={{ color: colors['on-secondary-fixed'] }}>
              Allow
            </Text>
          </Pressable>
        ) : timer.phase !== 'done' && alerts.permission === 'denied' ? (
          <Text variant="label-md" className="text-on-surface-variant">
            Alerts are off for BoshPlus in your phone settings, so you will not hear when a break starts with the screen off.
          </Text>
        ) : null}

        {/* Invite */}
        {!solo ? (
          <View className="gap-2 rounded-3xl bg-surface-container-lowest p-space-md" style={{ boxShadow: `0 3px 0 0 ${colors['outline-variant']}` }}>
            <Text variant="label-md" weight="800" className="uppercase tracking-wider text-on-surface-variant">
              Room code
            </Text>
            <Text accessibilityLabel={`Room code ${room.code.split('').join(' ')}`} style={{ fontSize: 36, lineHeight: 44, fontWeight: '900', letterSpacing: 6, color: colors['on-surface'] }}>
              {prettyCode(room.code)}
            </Text>
            <View className="flex-row gap-space-sm">
              <View style={{ flex: 1 }}>
                <TactileButton label="Share" tone="primary" size="md" leadingIcon="ios_share" onPress={share} />
              </View>
              <View style={{ flex: 1 }}>
                <TactileButton label={copied ? 'Copied' : 'Copy'} tone="soft" size="md" leadingIcon={copied ? 'check' : 'content_copy'} onPress={copy} />
              </View>
            </View>
          </View>
        ) : null}

        {/* Who is here */}
        {!solo ? (
          <View className="gap-2">
            <Text variant="label-md" weight="800" className="uppercase tracking-wider text-on-surface-variant" accessibilityRole="header">
              In this room · {room.members.length}
            </Text>
            {room.members.map((m, i) => {
              const status = !m.here ? 'Away' : timer.phase === 'focus' ? 'Focusing' : timer.phase === 'break' ? 'On a break' : timer.phase === 'done' ? 'Finished' : 'Here';
              return (
                <View key={`${m.name}-${i}`} className="flex-row items-center gap-space-sm rounded-2xl bg-surface-container-lowest p-3" style={{ opacity: m.here ? 1 : 0.6 }}>
                  <View className="h-10 w-10 items-center justify-center rounded-full" style={{ backgroundColor: m.you ? colors['primary-container'] : colors['surface-container-high'] }}>
                    <Text variant="body-lg" weight="900" style={{ color: m.you ? colors['on-primary'] : colors['on-surface'] }}>
                      {m.name.slice(0, 1).toUpperCase()}
                    </Text>
                  </View>
                  <View className="min-w-0 flex-1">
                    <View className="flex-row items-center gap-1.5">
                      <Text variant="body-lg" weight="800" numberOfLines={1} className="shrink">
                        {m.you ? `${m.name} (you)` : m.name}
                      </Text>
                      {m.owner ? <Icon name="star" size={15} color={colors['secondary-container']} /> : null}
                    </View>
                    <Text variant="label-md" className="text-on-surface-variant">
                      Level {m.level}
                    </Text>
                  </View>
                  <View className="rounded-full px-2.5 py-1" style={{ backgroundColor: m.here ? (timer.phase === 'focus' ? 'rgba(61,90,254,0.14)' : 'rgba(34,197,94,0.14)') : colors['surface-container-high'] }}>
                    <Text variant="label-sm" weight="800" style={{ color: m.here ? (timer.phase === 'focus' ? colors.primary : GOOD) : colors['on-surface-variant'] }}>
                      {status}
                    </Text>
                  </View>
                </View>
              );
            })}
          </View>
        ) : null}

        {/* Cheers: the only way to say something */}
        {!solo && room.members.length > 1 ? (
          <View className="gap-2">
            <Text variant="label-md" weight="800" className="uppercase tracking-wider text-on-surface-variant">
              Send a cheer
            </Text>
            <View className="flex-row gap-2">
              {CHEER_ORDER.map((kind) => (
                <Pressable
                  key={kind}
                  accessibilityRole="button"
                  accessibilityLabel={`Cheer: ${CHEER_INFO[kind].label}`}
                  onPress={() => {
                    haptic.tap();
                    void view.actions.cheer(kind);
                  }}
                  className="flex-1 items-center justify-center rounded-2xl bg-surface-container-lowest"
                  style={{ height: 52, boxShadow: `0 3px 0 0 ${colors['outline-variant']}` }}
                >
                  <Icon name={CHEER_INFO[kind].icon} size={26} color={colors.primary} />
                </Pressable>
              ))}
            </View>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}
