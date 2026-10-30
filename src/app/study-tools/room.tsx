import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { images } from '@/assets';
import { Chips, ToolScreen, useToolUsed } from '@/components/studytools/parts';
import { Icon } from '@/components/ui/Icon';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { getSubject } from '@/academic/subjects';
import { haptic } from '@/lib/haptics';
import { roomApi, RoomError } from '@/rooms/api';
import { lengthText } from '@/rooms/format';
import { useRoomStats, minutesToday } from '@/rooms/store';
import { totalSec } from '@/rooms/timer';
import { useAccountId } from '@/rooms/useAccount';
import { useAcademicStore } from '@/store/academic';
import { colors, FONT_SCALE_CAP } from '@/theme';

/** A stable empty list: a selector that returns a new [] every time would never settle. */
const NO_SUBJECTS: string[] = [];
const FOCUS = [15, 25, 45, 60];
const BREAK = [5, 10, 15];
const ROUNDS = [1, 2, 3, 4, 5, 6];

/** The Study Room lobby: start a room, join one with a code, or study alone. */
export default function StudyRoomLobby() {
  const router = useRouter();
  const params = useLocalSearchParams<{ code?: string }>();
  useToolUsed('room');
  const account = useAccountId();
  const subjects = useAcademicStore((s) => s.profile?.subjects) ?? NO_SUBJECTS;
  const minutes = useRoomStats((s) => minutesToday(s));
  const blocks = useRoomStats((s) => s.blocks);

  const [subject, setSubject] = useState('general');
  const [focus, setFocus] = useState('25');
  const [rest, setRest] = useState('5');
  const [rounds, setRounds] = useState('4');
  // A code in the link someone shared (boshplus://study-tools/room?code=K7M3QP) is put in the box, ready to join.
  const invited = typeof params.code === 'string' ? params.code.replace(/[\s-]+/g, '').toUpperCase() : '';
  const invitedCode = /^[A-Z0-9]{6}$/.test(invited) ? invited : '';
  const [code, setCode] = useState(invitedCode);
  const [busy, setBusy] = useState<'create' | 'join' | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  /** The room the student is already in (so they can go back to it), once the server has said. */
  const [current, setCurrent] = useState<string | null>(null);

  useEffect(() => {
    if (!account) return undefined;
    let stale = false;
    roomApi.mine().then(
      (id) => {
        if (!stale) setCurrent(id);
      },
      () => {
        // Not reachable now: the lobby still works, and joining or making a room will say so.
      },
    );
    return () => {
      stale = true;
    };
  }, [account]);

  const total = totalSec({ focusSec: Number(focus) * 60, breakSec: Number(rest) * 60, rounds: Number(rounds) });
  const subjectOptions = [{ id: 'general', label: 'Anything' }, ...subjects.map((id) => ({ id, label: getSubject(id)?.name ?? id }))];

  const enter = (id: string) => router.push({ pathname: '/study-tools/room-live', params: { id } });

  const create = async () => {
    if (busy) return;
    setBusy('create');
    setMessage(null);
    try {
      const { room } = await roomApi.create({ subject, focusMin: Number(focus), breakMin: Number(rest), rounds: Number(rounds) });
      haptic.success();
      enter(room.id);
    } catch (e) {
      haptic.error();
      setMessage(e instanceof RoomError ? e.message : 'Could not make a room just now. Please try again.');
    } finally {
      setBusy(null);
    }
  };

  const join = async () => {
    if (busy) return;
    const clean = code.replace(/[\s-]+/g, '').toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(clean)) {
      setMessage('A room code has 6 letters and numbers, like K7M3QP.');
      return;
    }
    setBusy('join');
    setMessage(null);
    try {
      const { room } = await roomApi.join(clean);
      haptic.success();
      enter(room.id);
    } catch (e) {
      haptic.error();
      setMessage(e instanceof RoomError ? e.message : 'Could not join just now. Please try again.');
    } finally {
      setBusy(null);
    }
  };

  const alone = () =>
    router.push({ pathname: '/study-tools/room-live', params: { solo: '1', f: focus, b: rest, r: rounds, s: subject } });

  return (
    <ToolScreen title="Study Room" subtitle="Focus together" tool="room" fallback="/study-tools">
      <View className="gap-space-lg px-gutter pb-space-xl">
        <View className="gap-space-xs rounded-3xl p-space-md" style={{ backgroundColor: colors.hero, boxShadow: `0 4px 0 0 ${colors['hero-edge']}` }}>
          <View className="gap-1">
            <Text variant="label-sm" weight="900" className="uppercase tracking-widest" style={{ color: 'rgba(255,255,255,0.8)' }}>
              Study together
            </Text>
            <Text variant="headline-md" weight="900" style={{ color: colors['on-primary'] }}>
              {minutes > 0 ? `${minutes} min focused today` : 'Focus is easier together'}
            </Text>
            <Text variant="body-sm" style={{ color: 'rgba(255,255,255,0.85)' }}>
              {blocks > 0 ? `${blocks} focus ${blocks === 1 ? 'block' : 'blocks'} finished so far.` : 'Start a room, share the code, and everyone sees the same timer.'}
            </Text>
          </View>
          <Image source={images.friends} contentFit="contain" style={{ width: '100%', height: 175 }} accessibilityLabel="Ollie studying with friends" />
        </View>

        {invitedCode && code === invitedCode ? (
          <View className="gap-2 rounded-3xl p-space-md" style={{ backgroundColor: colors['secondary-fixed'] }}>
            <Text variant="headline-sm" weight="900" style={{ color: colors['on-secondary-fixed'] }}>
              You are invited to a study room
            </Text>
            <Text variant="body-sm" style={{ color: colors['on-secondary-fixed'] }}>
              Room {invitedCode.slice(0, 3)} {invitedCode.slice(3)}. {account ? 'Press Join to go in.' : 'Sign in to your BoshPlus account to join it.'}
            </Text>
            <TactileButton label={busy === 'join' ? 'Joining...' : 'Join this room'} tone="success" size="md" leadingIcon="login" disabled={!account || busy !== null} onPress={join} />
          </View>
        ) : null}

        {current ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go back to your room"
            onPress={() => enter(current)}
            className="flex-row items-center gap-space-sm rounded-3xl p-3"
            style={{ backgroundColor: colors['tertiary-fixed'], boxShadow: `0 3px 0 0 ${colors['outline-variant']}` }}
          >
            <Icon name="groups" size={26} color={colors.tertiary} />
            <View className="min-w-0 flex-1">
              <Text variant="body-lg" weight="900" style={{ color: colors['on-tertiary-fixed'] }}>
                You are in a room
              </Text>
              <Text variant="label-md" style={{ color: colors['on-tertiary-fixed'] }}>
                Tap to go back to it
              </Text>
            </View>
            <Icon name="arrow_forward" size={22} color={colors.tertiary} />
          </Pressable>
        ) : null}

        <View className="gap-space-sm">
          <Text variant="label-md" weight="800" className="uppercase tracking-wider text-on-surface-variant" accessibilityRole="header">
            Make a room
          </Text>
          <Text variant="label-md" weight="700" className="text-on-surface-variant">
            Studying
          </Text>
          <Chips options={subjectOptions} value={subject} onChange={setSubject} label="Subject" />
          <Text variant="label-md" weight="700" className="text-on-surface-variant">
            Focus for
          </Text>
          <Chips options={FOCUS.map((m) => ({ id: String(m), label: `${m} min` }))} value={focus} onChange={setFocus} label="Focus length" />
          <Text variant="label-md" weight="700" className="text-on-surface-variant">
            Break of
          </Text>
          <Chips options={BREAK.map((m) => ({ id: String(m), label: `${m} min` }))} value={rest} onChange={setRest} label="Break length" />
          <Text variant="label-md" weight="700" className="text-on-surface-variant">
            Rounds
          </Text>
          <Chips options={ROUNDS.map((r) => ({ id: String(r), label: String(r) }))} value={rounds} onChange={setRounds} label="Rounds" />
          <Text variant="body-sm" className="text-on-surface-variant">
            {rounds} {Number(rounds) === 1 ? 'round' : 'rounds'} of {focus} min focus with {rest} min breaks: {lengthText(total)} in all.
          </Text>
        </View>

        <View className="gap-2">
          <TactileButton
            label={busy === 'create' ? 'Making your room...' : 'Start a room with friends'}
            tone="success"
            size="lg"
            leadingIcon="group_add"
            labelWeight="900"
            disabled={!account || busy !== null}
            onPress={create}
          />
          <TactileButton label="Study alone" tone="soft" size="md" leadingIcon="timer" disabled={busy !== null} onPress={alone} />
          {!account ? (
            <Text variant="body-sm" className="text-on-surface-variant">
              Sign in to your BoshPlus account to study with friends. You can always study alone.
            </Text>
          ) : null}
        </View>

        <View className="gap-space-sm">
          <Text variant="label-md" weight="800" className="uppercase tracking-wider text-on-surface-variant" accessibilityRole="header">
            Join a room
          </Text>
          <View className="flex-row items-center gap-space-sm">
            <TextInput maxFontSizeMultiplier={FONT_SCALE_CAP.input}
              value={code}
              onChangeText={(t) => setCode(t.toUpperCase().replace(/[^A-Z0-9 -]/g, '').slice(0, 8))}
              placeholder="K7M 3QP"
              placeholderTextColor={colors.outline}
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={8}
              accessibilityLabel="Room code"
              style={{ flex: 1, height: 52, borderRadius: 16, paddingHorizontal: 16, fontSize: 20, letterSpacing: 3, fontWeight: '800', color: colors['on-surface'], backgroundColor: colors['surface-container-lowest'], borderWidth: 2, borderColor: colors['outline-variant'] }}
            />
            <View style={{ width: 120 }}>
              <TactileButton label={busy === 'join' ? '...' : 'Join'} tone="primary" size="md" disabled={!account || busy !== null || code.replace(/[\s-]+/g, '').length < 6} onPress={join} />
            </View>
          </View>
        </View>

        {message ? (
          <View className="rounded-2xl p-space-md" style={{ backgroundColor: colors['error-container'] }}>
            <Text variant="body-sm" style={{ color: colors['on-error-container'] }}>
              {message}
            </Text>
          </View>
        ) : null}

        <View className="gap-1 rounded-2xl p-space-md" style={{ backgroundColor: colors['surface-container'] }}>
          <Text variant="label-md" weight="800">
            How it works
          </Text>
          <Text variant="body-sm" className="text-on-surface-variant">
            Everyone in a room sees the same timer. The student who made the room starts it. You can send a cheer, and there is no chat, so nobody can write to you. A room holds 8 students.
          </Text>
        </View>
      </View>
    </ToolScreen>
  );
}
