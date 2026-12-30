import * as Clipboard from 'expo-clipboard';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, Alert, Pressable, Share, View } from 'react-native';
import Animated, { FadeInDown, FadeOut, useReducedMotion } from 'react-native-reanimated';

import { subjectArt } from '@/academic/subject-art';
import { getSubject } from '@/academic/subjects';
import { images } from '@/assets';
import { Btn, Row, T } from '@/components/kit';
import { RoundBtn } from '@/components/kit/SoftParts';
import { RoomDoneMoment } from '@/components/moments/RoomDone';
import { Icon } from '@/components/ui/Icon';
import { useT, type StringKey } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { dayKey } from '@/lib/progress';
import { playEvent } from '@/lib/sounds';
import { minutesOf, weekStart } from '@/lib/study-time';
import type { RoomMember } from '@/rooms/api';
import { ROOM_CAPACITY, type Cheer } from '@/rooms/constants';
import { CHEER_LABEL, CHEER_ORDER, lengthText } from '@/rooms/format';
import { SCENE, SOLO_SPOTS, comingOf, deskKeys, deskSpots, nextDesks, progressOf, skyAt, stretchStartMs, windowClock, type Coming, type Desk as RoomDesk, type Spot } from '@/rooms/scene';
import { totalSec } from '@/rooms/timer';
import { cancelRoomAlerts, useRoomAlerts } from '@/rooms/useRoomAlerts';
import type { RoomView } from '@/rooms/useRoom';
import { secOf, useStudyLog } from '@/store/studyLog';
import { useUserStore } from '@/store/user';
import { isDark } from '@/theme';

import { roomColours } from './art';
import { Desk, LEAVE_MS } from './Desk';
import { AlertRow, CheerRow, CodeCard, PanelLine, Problem, SignalStrip, SoftBtn, WaitingFor } from './PanelParts';
import { RoomFrame } from './RoomFrame';
import { RoomWindow, Sill } from './RoomWindow';
import { Sticker, stickerSpot } from './Sticker';
import { studentPicture } from './students';

/** With no touch for this long during focus, the buttons slide away. */
const QUIET_MS = 8000;
/** The server takes one cheer in three seconds. */
const REST_MS = 3000;
const NEWS_MS = 4000;
const BACK_MS = 3400;

const COMING: Record<Coming['kind'], { words: StringKey; dot: string }> = {
  joined: { words: 'sr.came.joined', dot: '#22C55E' },
  back: { words: 'sr.came.back', dot: '#22C55E' },
  away: { words: 'sr.came.away', dot: '#FFC93C' },
  left: { words: 'sr.came.left', dot: '#a99fc9' },
};

/** A screen reader is on: the buttons must stay where they are. */
function useScreenReader(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let live = true;
    AccessibilityInfo.isScreenReaderEnabled().then(
      (v) => live && setOn(v),
      () => {},
    );
    const sub = AccessibilityInfo.addEventListener('screenReaderChanged', setOn);
    return () => {
      live = false;
      sub?.remove();
    };
  }, []);
  return on;
}

/** The subject's name and picture as a room shows them; "general" is no subject in particular. */
export function useRoomTitle(subject: string): { name: string | null; art: number | undefined } {
  const known = subject === 'general' ? undefined : getSubject(subject);
  return { name: known?.name ?? null, art: known ? (subjectArt(subject) as number | undefined) : undefined };
}

/** The desks of a room as members come and go, and the one line of news worth saying. */
function useDesks(members: RoomMember[]) {
  const [first] = useState(() => deskKeys(members));
  const [seen, setSeen] = useState(members);
  const [desks, setDesks] = useState<RoomDesk[]>(() => nextDesks([], members));
  const [news, setNews] = useState<Coming | null>(null);
  if (seen !== members) {
    setSeen(members);
    const next = nextDesks(desks, members);
    const coming = comingOf(desks, next);
    setDesks(next);
    if (coming) setNews(coming);
  }
  const going = desks.some((d) => d.leaving);
  useEffect(() => {
    if (!going) return undefined;
    const id = setTimeout(() => setDesks((all) => all.filter((d) => !d.leaving)), LEAVE_MS);
    return () => clearTimeout(id);
  }, [going]);
  useEffect(() => {
    if (!news) return undefined;
    const id = setTimeout(() => setNews(null), NEWS_MS);
    return () => clearTimeout(id);
  }, [news]);
  return { desks, news, first };
}

/** A room that is open: the window is the timer, and every student sits at a desk under a lamp (canvas "BoshPlus Study Room redesign"). */
export function LiveRoom({ view, solo }: { view: RoomView; solo: boolean }) {
  const t = useT();
  const router = useRouter();
  const calm = useReducedMotion();
  const reader = useScreenReader();
  const room = view.room!;
  const { timer } = view;
  const { phase } = timer;
  const { name: subject, art } = useRoomTitle(room.subject);
  const myAvatar = useUserStore((s) => s.avatar);
  const { desks, news, first } = useDesks(room.members);
  const startedMs = room.startedAt ? Date.parse(room.startedAt) : null;
  const settings = { focusSec: room.focusSec, breakSec: room.breakSec, rounds: room.rounds };
  const alerts = useRoomAlerts(settings, startedMs, view.nowMs, phase === 'done');
  const running = phase === 'focus' || phase === 'break';
  const friends = room.members.length > 1;

  const [copied, setCopied] = useState(false);
  const [hops, setHops] = useState(0);
  useEffect(() => {
    if (!copied) return undefined;
    const id = setTimeout(() => setCopied(false), 1800);
    return () => clearTimeout(id);
  }, [copied]);

  // ---- what plays when something changes
  const [seenPhase, setSeenPhase] = useState(phase);
  const [quiet, setQuiet] = useState(false);
  const [aim, setAim] = useState<string | null>(null);
  // The "timer finished" moment plays when the last round ends while the room is open here, after a last look at the lamps; a
  // room that was already finished when opened does not play it.
  const [moment, setMoment] = useState<'no' | 'soon' | 'play'>('no');
  if (seenPhase !== phase) {
    setSeenPhase(phase);
    setQuiet(false);
    setAim(null);
    setMoment(phase === 'done' ? 'soon' : 'no');
  }
  useEffect(() => {
    if (moment !== 'soon') return undefined;
    const id = setTimeout(() => setMoment('play'), 900);
    return () => clearTimeout(id);
  }, [moment]);

  const out = view.reconnecting;
  const [wasOut, setWasOut] = useState(out);
  const [back, setBack] = useState(false);
  if (wasOut !== out) {
    setWasOut(out);
    setBack(!out);
  }
  useEffect(() => {
    if (!back) return undefined;
    const id = setTimeout(() => setBack(false), BACK_MS);
    return () => clearTimeout(id);
  }, [back]);

  // ---- quiet mode
  const [touches, setTouches] = useState(0);
  const mayHush = phase === 'focus' && !calm && !reader && !out && !view.error;
  const hush = quiet && mayHush;
  useEffect(() => {
    if (!mayHush || hush) return undefined;
    const id = setTimeout(() => {
      setQuiet(true);
      setAim(null);
    }, QUIET_MS);
    return () => clearTimeout(id);
  }, [mayHush, hush, touches]);

  // ---- the week's minutes, for the finished moment
  const studyDays = useStudyLog((st) => st.days);
  const weekMinutes = useMemo(() => {
    const from = weekStart(dayKey());
    return Object.entries(studyDays).reduce((n, [key, day]) => (key >= from ? n + minutesOf(secOf(day)) : n), 0);
  }, [studyDays]);
  const allMinutes = Math.round((room.focusSec * room.rounds) / 60);

  // ---- actions
  const leave = () =>
    Alert.alert(solo ? t('sr.stopAloneQ') : t('sr.leaveQ'), solo ? t('sr.stopAloneQSub') : t('sr.leaveQSub'), [
      { text: t('sr.stay'), style: 'cancel' },
      {
        text: solo ? t('sr.stopYes') : t('sr.leaveYes'),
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
    const link = `boshplus://study-tools/room?code=${room.code}`;
    await Share.share({ message: `${t('sr.shareText', { code: room.code })}\n\n${t('sr.shareOpen', { link })}` }).catch(() => {});
  };
  const copy = async () => {
    await Clipboard.setStringAsync(room.code);
    haptic.success();
    playEvent('clipboard.copy');
    setCopied(true);
    setHops((n) => n + 1);
  };
  const start = () => {
    void view.actions.start();
    // The first time, the phone asks whether alerts may be shown (while the screen is off).
    void alerts.ask();
  };
  const stop = () =>
    Alert.alert(t('sr.stopQ'), solo ? t('sr.stopQSolo') : t('sr.stopQAll'), [
      { text: t('sr.keepGoing'), style: 'cancel' },
      { text: t('sr.stopYes'), style: 'destructive', onPress: () => void view.actions.stop() },
    ]);
  const [resting, setResting] = useState(false);
  useEffect(() => {
    if (!resting) return undefined;
    const id = setTimeout(() => setResting(false), REST_MS);
    return () => clearTimeout(id);
  }, [resting]);
  const cheer = (kind: Cheer) => {
    setResting(true);
    void view.actions.cheer(kind, aim);
    setAim(null);
  };
  const choose = useCallback((key: string) => setAim((now) => (now === key ? null : key)), []);

  // ---- the window
  // Under Reduce Motion the sky takes one step a minute instead of one a second.
  const progress = calm && running ? progressOf({ ...timer, remainingSec: Math.min(timer.lengthSec, Math.ceil(timer.remainingSec / 60) * 60) }) : progressOf(timer);
  const sky = skyAt(phase, progress, isDark());
  const length = lengthText(totalSec(settings));
  const digits = phase === 'waiting' ? windowClock(room.focusSec) : phase === 'done' ? '00:00' : windowClock(timer.remainingSec);
  const sub =
    phase === 'waiting'
      ? room.rounds === 1
        ? t('sr.roundsOne', { length })
        : t('sr.roundsN', { n: room.rounds, length })
      : phase === 'focus'
        ? t('sr.focusRound', { n: timer.round, of: room.rounds })
        : phase === 'break'
          ? view.finishedBlock
            ? t('sr.roundDone', { n: timer.round })
            : t('sr.breakNext', { n: timer.round + 1 })
          : room.rounds === 1
            ? t('sr.allDoneOne')
            : t('sr.allDone', { n: room.rounds });

  // ---- the desks
  const { spots, free } = deskSpots(desks.map((d) => d.member));
  const since = stretchStartMs(settings, startedMs, timer);
  const newest = view.cheers[view.cheers.length - 1];
  const spotOf = (key: string): Spot | undefined => spots[desks.findIndex((d) => d.key === key)];
  const status = (m: RoomMember) => t(!m.here ? 'sr.st.away' : phase === 'focus' ? 'sr.st.focus' : phase === 'break' ? 'sr.st.break' : phase === 'done' ? 'sr.st.done' : 'sr.st.here');
  const names = (m: RoomMember) => (m.you ? t('mo.room.you') : m.here || desks.length > 6 ? m.name : t('sr.plateAway', { name: m.name }));
  const light = moment === 'soon' ? 1 : sky.light;
  const c = roomColours();
  const back4 = desks.map((d, i) => ({ d, i, spot: spots[i] })).sort((a, b) => a.spot.y - b.spot.y);

  const scene = (
    <>
      <RoomWindow sky={sky} digits={digits} sub={sub} cloud={out} label={running ? t('sr.windowLeft', { phase: sub, time: digits }) : `${digits}. ${sub}`} />
      <Sill books={timer.blocksDone} rounds={room.rounds} ollie={solo ? null : phase === 'break' ? 'stretching' : 'reading'} stretch={phase === 'break'} />
      {solo ? (
        <>
          <Desk spot={SOLO_SPOTS.you} picture={studentPicture(myAvatar)} plate={t('mo.room.you')} label={t('mo.room.you')} you on light={light} tea={phase === 'break'} />
          <Desk spot={SOLO_SPOTS.ollie} picture={images.reading} ollie plate="Ollie" label={t('sr.ollieA11y')} on light={light} delay={90} tea={phase === 'break'} />
        </>
      ) : (
        back4.map(({ d: { key, member: m, leaving }, i, spot }) => (
          <Desk
            key={key}
            spot={spot}
            picture={studentPicture(m.you ? (myAvatar ?? m.avatar) : m.avatar)}
            plate={names(m)}
            label={`${t('sr.deskA11y', { name: m.you ? t('sr.deskYou', { name: m.name }) : m.name, status: status(m), level: m.level })}${m.owner ? `, ${t('sr.deskHost')}` : ''}`}
            you={m.you}
            on={m.here && (m.you || !out)}
            light={light}
            faint={!m.you && (!m.here || out)}
            leaving={leaving}
            arriving={!first.includes(key)}
            delay={back ? i * 500 : i * 90}
            tea={phase === 'break' && m.here && !out}
            selected={aim === key}
            onPress={running && !out && !m.you && m.seat && !leaving ? () => choose(key) : undefined}
          />
        ))
      )}
      {!solo && phase === 'waiting' && free && !out ? (
        <Pressable accessibilityRole="button" accessibilityLabel={t('sr.inviteA11y')} onPress={share} style={{ position: 'absolute', left: free.x - 63, top: free.y - 112, width: 126, height: 108, borderWidth: 3, borderStyle: 'dashed', borderColor: c.dashed, borderRadius: 20, backgroundColor: c.dashedFill, alignItems: 'center', justifyContent: 'center', gap: 4 }}>
          <Icon name="add" size={32} color={c.dashed} />
          <T size={15} lh={19} w="900" color={c.dashed} maxFontSizeMultiplier={1.2}>
            {t('sr.invite')}
          </T>
        </Pressable>
      ) : null}
      {desks.map(({ key, leaving }, i) => {
        // The last cheer for this desk, or for everybody but the one who sent it, since this stretch of the timer began.
        const last = leaving ? undefined : view.cheers.filter((x) => x.atMs >= since && (x.to === null ? x.from !== key : x.to === key)).pop();
        if (!last) return null;
        const at = stickerSpot(spots[i]);
        const sender = spotOf(last.from);
        const mine = desks.find((d) => d.member.you)?.key === last.from;
        // When several arrive together only the newest flies; the others are simply there.
        const from = last !== newest ? null : mine ? { x: (SCENE.width / CHEER_ORDER.length) * (CHEER_ORDER.indexOf(last.cheer) + 0.5), y: SCENE.height + 95 } : sender ? { x: sender.x, y: sender.y - 90 * sender.scale } : null;
        return <Sticker key={`${key}|${last.key}`} kind={last.cheer} x={at.x} y={at.y} scale={spots[i].scale} from={from} />;
      })}
      {view.finishedBlock ? (
        <Animated.View key={view.finishedBlock.key} entering={FadeInDown.duration(600).delay(500)} exiting={FadeOut.duration(400)} pointerEvents="none" style={{ position: 'absolute', right: 26, top: 74, height: 32, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 16, backgroundColor: '#FFC93C', boxShadow: '0 3px 0 0 #d9a313' }}>
          <T size={16} lh={21} w="900" color="#3f2f00" maxFontSizeMultiplier={1.1}>
            {`+${view.finishedBlock.xp} XP`}
          </T>
        </Animated.View>
      ) : null}
    </>
  );

  // ---- the words
  const owner = room.members.find((m) => m.owner);
  const canAim = desks.some((d) => !d.member.you && d.member.seat);
  const aimed = aim ? desks.find((d) => d.key === aim && !d.leaving)?.member : undefined;
  const intoSec = timer.lengthSec - timer.remainingSec;
  const headline = () => {
    if (out) return <SignalStrip ok={false} title={t('sr.noSignal')} sub={t(running ? 'sr.noSignalSub' : 'sr.noSignalWait')} />;
    if (back) return <SignalStrip ok title={t('sr.isBack')} sub={t('sr.isBackSub')} />;
    if (view.incoming) return <PanelLine title={t('sr.cheerFrom', { name: view.incoming.name, cheer: t(CHEER_LABEL[view.incoming.cheer]) })} sub={phase === 'focus' ? t('sr.cheerStays') : phase === 'break' ? t('sr.cheerStaysBreak') : null} />;
    if (aimed) return <PanelLine title={t('sr.cheerOne', { name: aimed.name })} sub={t('sr.cheerOneSub')} />;
    if (news) return <PanelLine dot={COMING[news.kind].dot} title={t(COMING[news.kind].words, { name: news.name })} sub={room.members.length > 4 ? t('sr.desksTaken', { n: room.members.length }) : null} />;
    if (phase === 'waiting') return solo ? <PanelLine title={t('sr.soloT')} sub={t('sr.soloSub')} /> : null;
    if (phase === 'break') {
      const tip = Math.min(2, Math.floor((intoSec / timer.lengthSec) * 3));
      const [title, more] = ([['sr.tip1', 'sr.tip1Sub'], ['sr.tip2', 'sr.tip2Sub'], ['sr.tip3', 'sr.tip3Sub']] as const)[tip];
      return (
        <PanelLine
          title={t(title)}
          sub={t(more, { n: timer.round + 1 })}
          right={
            <View style={{ flexDirection: 'row', gap: 5, paddingTop: 9 }}>
              {[0, 1, 2].map((i) => (
                <View key={i} style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: isDark() ? '#c9b6ff' : '#4a2bd1', opacity: i === tip ? 1 : 0.3 }} />
              ))}
            </View>
          }
        />
      );
    }
    if (phase === 'done') {
      const n = room.rounds;
      return (
        <PanelLine
          title={t(solo ? 'sr.togetherSolo' : 'sr.togetherT', { min: allMinutes })}
          sub={subject ? t(n === 1 ? 'sr.togetherSubOne' : 'sr.togetherSub', { n, subject }) : t(n === 1 ? 'sr.togetherAnyOne' : 'sr.togetherAny', { n })}
        />
      );
    }
    if (timer.round === room.rounds && timer.remainingSec <= 60) return <PanelLine title={t('sr.almost')} sub={t('sr.almostSub')} />;
    // The first seconds say what focus is; whoever brings the buttons back later is looking for them.
    if (intoSec < 10 || !friends) return solo ? <PanelLine title={t('sr.soloT')} sub={t('sr.soloSub')} /> : <PanelLine title={t('sr.putDown')} sub={t('sr.putDownSub')} />;
    return <PanelLine title={t('sr.cheerAll')} sub={t(canAim ? 'sr.cheerAim' : 'sr.rulesB')} />;
  };

  const alertRow = phase !== 'done' && (alerts.permission === 'undetermined' || alerts.permission === 'denied') ? <AlertRow off={alerts.permission === 'denied'} onAllow={() => void alerts.ask()} /> : null;
  const words = headline();
  const panel = (
    <View style={{ gap: 14 }}>
      {words}
      {view.error && !out ? <Problem text={view.error} /> : null}
      {phase === 'waiting' ? (
        <>
          {solo ? null : <CodeCard code={room.code} copied={copied} hops={hops} onCopy={copy} onSend={share} />}
          {alertRow}
          {room.owner ? (
            <Btn tone="gold" label={t('sr.start')} onPress={start} />
          ) : (
            <WaitingFor moving={Boolean(owner?.here)} text={owner ? t(owner.here ? 'sr.willStart' : 'sr.ownerAway', { name: owner.name }) : t('sr.someoneStart')} />
          )}
        </>
      ) : phase === 'done' ? (
        <>
          {room.owner ? <Btn tone="gold" label={t('sr.again')} onPress={start} /> : null}
          <Row>
            <SoftBtn label={solo ? t('sr.stopSession') : t('sr.leave')} onPress={leave} />
          </Row>
        </>
      ) : (
        <>
          {friends ? <CheerRow onCheer={cheer} resting={resting} off={out} /> : null}
          {alertRow}
          {room.owner ? (
            <Row>
              <SoftBtn icon="stop_circle" label={t('sr.stop')} disabled={out && !solo} onPress={stop} />
            </Row>
          ) : null}
        </>
      )}
    </View>
  );

  return (
    <View style={{ flex: 1 }} onTouchStart={() => setTouches((n) => n + 1)}>
      <RoomFrame
        title={solo ? t('sr.soloTitle') : (subject ?? t('sr.title'))}
        art={solo ? undefined : art}
        backLabel={solo ? t('sr.stopSession') : t('sr.leave')}
        onBack={leave}
        right={!solo && phase !== 'waiting' && room.members.length < ROOM_CAPACITY ? <RoundBtn icon="ios_share" label={t('sr.share')} onPress={share} /> : undefined}
        shade={sky.shade}
        quiet={hush}
        onWake={() => setQuiet(false)}
        wakeLabel={t('sr.tapToSee')}
        panel={panel}
      >
        {scene}
      </RoomFrame>
      {moment === 'play' ? (
        <RoomDoneMoment
          faces={room.members.filter((m) => m.here).map((m) => ({ name: m.name, you: m.you, avatar: m.you ? (myAvatar ?? m.avatar) : m.avatar }))}
          minutes={allMinutes}
          weekBefore={Math.max(0, weekMinutes - allMinutes)}
          weekAfter={weekMinutes}
          onDone={() => setMoment('no')}
        />
      ) : null}
    </View>
  );
}
