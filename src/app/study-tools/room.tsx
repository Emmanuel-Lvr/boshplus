import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { subjectArt } from '@/academic/subject-art';
import { getSubject } from '@/academic/subjects';
import { softPage } from '@/components/exam-centre/ExamParts';
import { Btn, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { SoftCard, SoftChip, TitleRow } from '@/components/kit/SoftParts';
import { Screen } from '@/components/layout/Screen';
import { Book } from '@/components/room/art';
import { useGlide } from '@/components/room/glide';
import { JoinRoom } from '@/components/room/JoinRoom';
import { Problem, SoftBtn } from '@/components/room/PanelParts';
import { RoomWindow, Sill } from '@/components/room/RoomWindow';
import { useToolUsed } from '@/components/studytools/parts';
import { Icon } from '@/components/ui/Icon';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { roomApi, RoomError } from '@/rooms/api';
import { BREAK_MINUTES, FOCUS_MINUTES, MAX_ROUNDS } from '@/rooms/constants';
import { lengthText } from '@/rooms/format';
import { SCENE, skyAt, windowClock } from '@/rooms/scene';
import { minutesToday, useRoomStats } from '@/rooms/store';
import { totalSec } from '@/rooms/timer';
import { useAccountId } from '@/rooms/useAccount';
import { useAcademicStore } from '@/store/academic';
import { isDark } from '@/theme';

/** A stable empty list: a selector that returns a new [] every time would never settle. */
const NO_SUBJECTS: string[] = [];
const WINDOW_H = 212;

/** The Study Room's door: a link with a code in it goes to the code screen, everybody else sets a room up. */
export default function StudyRoomLobby() {
  useToolUsed('room');
  const params = useLocalSearchParams<{ code?: string }>();
  // A code in the link someone shared (boshplus://study-tools/room?code=K7M3QP) is put in the boxes, ready to go in.
  const invited = typeof params.code === 'string' ? params.code.replace(/[\s-]+/g, '').toUpperCase() : '';
  return /^[A-Z0-9]{6}$/.test(invited) ? <JoinRoom invited={invited} /> : <SetUp />;
}

function SetUp() {
  const t = useT();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const account = useAccountId();
  const subjects = useAcademicStore((s) => s.profile?.subjects) ?? NO_SUBJECTS;
  const minutes = useRoomStats((s) => minutesToday(s));
  const blocks = useRoomStats((s) => s.blocks);

  const [subject, setSubject] = useState('general');
  const [focus, setFocus] = useState(25);
  const [rest, setRest] = useState(5);
  const [rounds, setRounds] = useState(4);
  const [busy, setBusy] = useState(false);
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
        // Not reachable now: this screen still works, and opening a room will say so.
      },
    );
    return () => {
      stale = true;
    };
  }, [account]);

  const enter = (id: string) => router.push({ pathname: '/study-tools/room-live', params: { id } });
  const create = async () => {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    try {
      const { room } = await roomApi.create({ subject, focusMin: focus, breakMin: rest, rounds });
      haptic.success();
      enter(room.id);
    } catch (e) {
      haptic.error();
      setMessage(e instanceof RoomError ? e.message : t('sr.createFail'));
    } finally {
      setBusy(false);
    }
  };
  const alone = () => router.push({ pathname: '/study-tools/room-live', params: { solo: '1', f: String(focus), b: String(rest), r: String(rounds), s: subject } });

  const p = kp();
  const length = lengthText(totalSec({ focusSec: focus * 60, breakSec: rest * 60, rounds }));
  const summary = rounds === 1 ? t('sr.roundsOne', { length }) : t('sr.roundsN', { n: rounds, length });
  const scale = Math.min(1.35, width / SCENE.width);
  const arm = useSunArm(focus);
  const options = [{ id: 'general', label: t('sr.anything'), art: undefined }, ...subjects.map((id) => ({ id, label: getSubject(id)?.name ?? id, art: subjectArt(id) }))];
  return (
    <Screen
      tabBar={false}
      bottomPad={16}
      {...softPage()}
      footer={
        <View style={{ paddingHorizontal: 16, paddingTop: 10, gap: 12, backgroundColor: soft().page }}>
          <Btn tone="gold" label={busy ? t('sr.opening') : t('sr.open')} disabled={!account || busy} onPress={create} />
          <Row gap={10}>
            <SoftBtn label={t('sr.alone')} disabled={busy} onPress={alone} />
            <SoftBtn label={t('sr.haveCode')} disabled={busy} onPress={() => router.push('/study-tools/room-join')} />
          </Row>
        </View>
      }
    >
      <TitleRow title={t('sr.title')} label={t('sr.back')} onBack={() => (router.canGoBack() ? router.back() : router.replace('/study-tools'))} />
      <View style={{ height: WINDOW_H * scale }}>
        <View style={{ position: 'absolute', left: (width - SCENE.width) / 2, top: 0, width: SCENE.width, height: WINDOW_H, transformOrigin: '50% 0%', transform: [{ scale }] }}>
          <RoomWindow sky={{ ...skyAt('waiting', 0, isDark()), arm }} digits={windowClock(focus * 60)} sub={summary} label={`${t('sr.focusOf', { n: focus })}. ${summary}`} />
          <Sill books={0} rounds={rounds} ollie="reading" preview />
        </View>
      </View>

      <View style={{ paddingHorizontal: 16, paddingTop: 12, gap: 14 }}>
        {current ? (
          <Pressable accessibilityRole="button" accessibilityLabel={t('sr.inRoomA11y')} onPress={() => enter(current)}>
            <SoftCard style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14, backgroundColor: isDark() ? p.goldBg : '#fff1c9' }}>
              <View style={{ flex: 1 }}>
                <T size={16} lh={21} w="900" color={isDark() ? p.goldInk : '#4a3700'}>
                  {t('sr.inRoom')}
                </T>
                <T size={14} lh={18} w="700" color={isDark() ? p.goldInk : '#4a3700'}>
                  {t('sr.inRoomSub')}
                </T>
              </View>
              <Icon name="chevron_right" size={24} color={isDark() ? p.goldInk : '#4a3700'} />
            </SoftCard>
          </Pressable>
        ) : null}

        <SoftCard style={{ paddingVertical: 2, paddingHorizontal: 14, borderRadius: 22 }}>
          <Line title={t('sr.focus')} sub={t('sr.minutes')}>
            {FOCUS_MINUTES.map((n) => (
              <Pick key={n} label={t('sr.focusOf', { n })} value={n} on={focus === n} onPress={() => setFocus(n)} />
            ))}
          </Line>
          <Line title={t('sr.break')} sub={t('sr.minutes')}>
            {BREAK_MINUTES.map((n) => (
              <Pick key={n} label={t('sr.breakOf', { n })} value={n} on={rest === n} onPress={() => setRest(n)} />
            ))}
          </Line>
          <Line title={t('sr.rounds')} sub={t('sr.oneBook')} last>
            {Array.from({ length: MAX_ROUNDS }, (_, i) => (
              <RoundBook key={i} index={i} on={i < rounds} label={i === 0 ? t('sr.nRoundsOne') : t('sr.nRounds', { n: i + 1 })} chosen={rounds === i + 1} onPress={() => setRounds(i + 1)} />
            ))}
          </Line>
        </SoftCard>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityLabel={t('sr.subject')} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
          {options.map((o) => (
            <SoftChip key={o.id} label={o.label} art={o.art} on={subject === o.id} onPress={() => setSubject(o.id)} />
          ))}
        </ScrollView>

        {message ? <Problem text={message} /> : null}
        <View style={{ gap: 2 }}>
          {account ? (
            <T size={15} lh={21} w="700" color={p.sub} center>
              {t('sr.rulesA')}
              {'\n'}
              {t('sr.rulesB')}
            </T>
          ) : (
            <T size={15} lh={21} w="700" color={p.sub} center>
              {t('sr.signIn')}
            </T>
          )}
          {blocks > 0 ? (
            <T size={14} lh={20} w="800" color={soft().ink} center style={{ marginTop: 4 }}>
              {blocks === 1 ? t('sr.todayOne', { min: minutes }) : t('sr.today', { min: minutes, n: blocks })}
            </T>
          ) : null}
        </View>
      </View>
    </Screen>
  );
}

/** A longer focus time puts the sun a little further along, so the window answers the choice. */
const useSunArm = (focus: number) => -52 + (FOCUS_MINUTES as readonly number[]).indexOf(focus) * 14;

function Line({ title, sub, last, children }: { title: string; sub: string; last?: boolean; children: React.ReactNode }) {
  return (
    <View style={{ minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 6, borderBottomWidth: last ? 0 : 1.5, borderBottomColor: soft().line }}>
      <View style={{ flex: 1 }}>
        <T size={16} lh={20} w="900" numberOfLines={1}>
          {title}
        </T>
        <T size={13} lh={17} w="700" color={kp().sub} numberOfLines={2}>
          {sub}
        </T>
      </View>
      {children}
    </View>
  );
}

function Pick({ value, label, on, onPress }: { value: number; label: string; on: boolean; onPress: () => void }) {
  const v = useGlide(on ? 1 : 0, { ms: 220 });
  const style = useAnimatedStyle(() => ({ transform: [{ scale: 1 + 0.06 * v.value }] }));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: on }}
      onPress={() => {
        haptic.select();
        onPress();
      }}
    >
      <Animated.View style={[{ width: 48, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? '#7c4dff' : soft().track }, style]}>
        <T size={17} lh={22} w="900" color={on ? '#fff' : soft().ink} maxFontSizeMultiplier={1.15}>
          {value}
        </T>
      </Animated.View>
    </Pressable>
  );
}

/** Tapping the third book asks for three rounds: the books up to it stand up straight. */
function RoundBook({ index, on, label, chosen, onPress }: { index: number; on: boolean; label: string; chosen: boolean; onPress: () => void }) {
  const v = useGlide(on ? 1 : 0, { ms: 300 });
  const style = useAnimatedStyle(() => ({ opacity: 0.24 + 0.76 * v.value, transform: [{ scaleY: 0.82 + 0.18 * v.value }] }));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: chosen }}
      onPress={() => {
        haptic.select();
        onPress();
      }}
      style={{ width: 32, height: 52, alignItems: 'center', justifyContent: 'flex-end' }}
    >
      <Animated.View style={[{ transformOrigin: '50% 100%' }, style]}>
        <Book index={index} width={20} />
      </Animated.View>
    </Pressable>
  );
}
