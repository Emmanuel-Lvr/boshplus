import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';

import { subjectArt } from '@/academic/subject-art';
import { images } from '@/assets';
import { Btn, Col, Field, Hero, IconBtn, K, KCard, List, Ms, Note, Row, RowI, Sect, T, kp } from '@/components/kit';
import { Chips, ToolScreen, useToolUsed } from '@/components/studytools/parts';
import { getSubject } from '@/academic/subjects';
import { haptic } from '@/lib/haptics';
import { roomApi, RoomError } from '@/rooms/api';
import { lengthText } from '@/rooms/format';
import { useRoomStats, minutesToday } from '@/rooms/store';
import { totalSec } from '@/rooms/timer';
import { useAccountId } from '@/rooms/useAccount';
import { useAcademicStore } from '@/store/academic';
import { ArtIcon } from '@/components/ui/ArtIcon';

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
  const subjectOptions = [{ id: 'general', label: 'Anything' }, ...subjects.map((id) => ({ id, label: getSubject(id)?.name ?? id, art: subjectArt(id) }))];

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

  const p = kp();
  const step = (options: number[], value: string, by: 1 | -1) => String(options[Math.max(0, Math.min(options.length - 1, Math.max(0, options.indexOf(Number(value))) + by))]);
  const mono = Platform.select({ ios: 'Menlo', default: 'monospace' });
  return (
    <ToolScreen title="Study Room" subtitle="Focus together" tool="room" fallback="/study-tools">
      <Col gap={16} style={{ paddingHorizontal: 16, paddingBottom: 32 }}>
        <Hero>
          <Row gap={12}>
            <Col gap={4} f1>
              <T k="tag" color={K.gold}>
                Focus together
              </T>
              <T k="h2" color="#fff" accessibilityRole="header">
                {minutes > 0 ? `${minutes} min focused today` : 'One Shared Timer'}
              </T>
              <T k="sm" color="#c9ceff">
                {blocks > 0 ? `${blocks} focus ${blocks === 1 ? 'block' : 'blocks'} finished so far.` : 'No quiz and no chat. Just you, your friends and the clock.'}
              </T>
            </Col>
            <Image source={images.friends} contentFit="contain" style={{ width: 128, height: 80, borderRadius: 14 }} accessibilityLabel="Ollie studying with friends" />
          </Row>
        </Hero>

        {invitedCode && code === invitedCode ? (
          <KCard bg={p.goldBg} borderColor={K.gold} lipColor="#E0A800" style={{ gap: 8 }}>
            <T k="h3">You are invited to a study room</T>
            <T k="sm" color={p.sub}>
              Room {invitedCode.slice(0, 3)} {invitedCode.slice(3)}. {account ? 'Press Join to go in.' : 'Sign in to your BoshPlus account to join it.'}
            </T>
            <Btn sm tone={!account || busy !== null ? 'off' : 'mint'} icon="login" label={busy === 'join' ? 'Joining...' : 'Join this room'} disabled={!account || busy !== null} onPress={join} />
          </KCard>
        ) : null}

        {current ? (
          <KCard tight sel onPress={() => enter(current)} accessibilityRole="button" accessibilityLabel="Go back to your room">
            <Row gap={12}>
              <ArtIcon name="room-create" size={48} />
              <Col f1>
                <T k="b" w="800">
                  You are in a room
                </T>
                <T k="sm" color={p.sub}>
                  Tap to go back to it
                </T>
              </Col>
              <Ms name="chevron_right" color={p.mute} />
            </Row>
          </KCard>
        ) : null}

        <Col gap={8}>
          <Sect title="Make A Room" />
          <List>
            <RowI>
              <Col f1>
                <T k="b" w="800">
                  Focus for
                </T>
                <T k="sm" color={p.sub}>
                  minutes
                </T>
              </Col>
              <Stepper value={focus} less="Less focus time" more="More focus time" onLess={() => setFocus(step(FOCUS, focus, -1))} onMore={() => setFocus(step(FOCUS, focus, 1))} />
            </RowI>
            <RowI>
              <Col f1>
                <T k="b" w="800">
                  Break of
                </T>
                <T k="sm" color={p.sub}>
                  minutes
                </T>
              </Col>
              <Stepper value={rest} less="Shorter break" more="Longer break" onLess={() => setRest(step(BREAK, rest, -1))} onMore={() => setRest(step(BREAK, rest, 1))} />
            </RowI>
            <RowI last>
              <Col f1>
                <T k="b" w="800">
                  Rounds
                </T>
                <T k="sm" color={p.sub}>
                  {lengthText(total)} in all
                </T>
              </Col>
              <Stepper value={rounds} less="Fewer rounds" more="More rounds" onLess={() => setRounds(step(ROUNDS, rounds, -1))} onMore={() => setRounds(step(ROUNDS, rounds, 1))} />
            </RowI>
          </List>
          <T k="lbl">Studying</T>
          <Chips options={subjectOptions} value={subject} onChange={setSubject} label="Subject" />
          <Btn icon="group_add" label={busy === 'create' ? 'Making your room...' : 'Start a room with friends'} tone={!account || busy !== null ? 'off' : 'primary'} disabled={!account || busy !== null} onPress={create} />
          <Btn tone="soft" icon="person" label="Study alone" disabled={busy !== null} onPress={alone} />
          {!account ? (
            <T k="sm" color={p.sub}>
              Sign in to your BoshPlus account to study with friends. You can always study alone.
            </T>
          ) : null}
        </Col>

        <Col gap={8}>
          <Sect title="Join A Room" />
          <T k="tag" color={p.sub}>
            Room code
          </T>
          <Row gap={8}>
            <Field
              value={code}
              onChangeText={(text) => setCode(text.toUpperCase().replace(/[^A-Z0-9 -]/g, '').slice(0, 8))}
              placeholder="K7M 3QP"
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={8}
              accessibilityLabel="Room code"
              style={{ flex: 1, fontFamily: mono, fontWeight: '800', letterSpacing: 2 }}
            />
            <Btn sm label={busy === 'join' ? '...' : 'Join'} tone={!account || busy !== null || code.replace(/[\s-]+/g, '').length < 6 ? 'off' : 'primary'} disabled={!account || busy !== null || code.replace(/[\s-]+/g, '').length < 6} onPress={join} style={{ width: 96, height: 52 }} />
          </Row>
        </Col>

        {message ? (
          <View accessibilityRole="alert" style={{ borderRadius: 16, padding: 12, backgroundColor: p.roseBg }}>
            <T k="sm" w="700" color={p.roseInk}>
              {message}
            </T>
          </View>
        ) : null}

        <Note icon="info">
          <T k="sm" color={p.sub}>
            <T k="sm" w="800" color={p.sub}>
              How it works.{' '}
            </T>
            Everyone in a room sees the same timer. The student who made the room starts it. You can send a cheer, and there is no chat, so nobody can write to you. A room holds 8 students.
          </T>
        </Note>
      </Col>
    </ToolScreen>
  );
}

function Stepper({ value, less, more, onLess, onMore }: { value: string; less: string; more: string; onLess: () => void; onMore: () => void }) {
  return (
    <Row gap={4}>
      <IconBtn solid icon="remove" label={less} onPress={onLess} />
      <T k="num" center style={{ minWidth: 32 }}>
        {value}
      </T>
      <IconBtn solid icon="add" label={more} onPress={onMore} />
    </Row>
  );
}
