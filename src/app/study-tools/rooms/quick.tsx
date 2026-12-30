import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { images } from '@/assets';
import { Btn, Col, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { SoftCard, SoftChip } from '@/components/kit/SoftParts';
import { cubic, kf } from '@/components/moments/kit';
import { useGlide } from '@/components/room/glide';
import { SoftBtn } from '@/components/room/PanelParts';
import { studentPicture } from '@/components/room/students';
import { RoomSubjectTile, difficultyLabel, languageLabel, levelLabel, roomSubjectLook, topicLabel } from '@/components/rooms/RoomUi';
import { paintAt, useStageSize, type Paint, type StageSize } from '@/components/rooms/stage/look';
import { Pick, Says, Trouble } from '@/components/rooms/stage/parts';
import { Stage } from '@/components/rooms/stage/Stage';
import { StageFrame } from '@/components/rooms/stage/StageFrame';
import { Chips } from '@/components/studytools/parts';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { Icon } from '@/components/ui/Icon';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { playSound } from '@/lib/sounds';
import { quizRoomApi, QuizRoomError, type StateAnswer } from '@/rooms/quiz/api';
import { roomSubjects, roomTopics, subjectName } from '@/rooms/quiz/bank';
import { DIFFICULTIES, LEVELS, ROOM_LANGUAGES, type Difficulty, type RoomLanguage, type RoomLevel } from '@/rooms/quiz/rules';
import { sharedCountry, useQuizRoomPrefs } from '@/rooms/quiz/store';
import type { QuickMatchInput } from '@/rooms/quiz/types';
import { useAcademicStore } from '@/store/academic';
import { useSettingsStore } from '@/store/settings';
import { useUserStore } from '@/store/user';

type Step = { kind: 'setup' } | { kind: 'finding' } | { kind: 'found'; answer: StateAnswer; atMs: number } | { kind: 'error'; message: string };

/** "Match found" stays this long, then the stage. */
const FOUND_MS = 3200;

/**
 * Quick Match: the server puts the student in the best open room (or makes one others are matched into). One request, a few
 * seconds at most, so nobody waits forever; Cancel and Change work at every moment. Someone who has chosen before is matched
 * on the same choices straight away.
 */
export default function QuickMatch() {
  const t = useT();
  const router = useRouter();
  const last = useQuizRoomPrefs((s) => s.lastQuick);
  const remember = useQuizRoomPrefs((s) => s.setLastQuick);
  const profile = useAcademicStore((s) => s.profile);
  const appLanguage = useSettingsStore((s) => s.language);
  const avatar = useUserStore((u) => u.avatar);

  const [level, setLevel] = useState<RoomLevel>(last?.level ?? (profile?.path as RoomLevel | undefined) ?? 'GCE_OL');
  const subjects = useMemo(() => roomSubjects(level).filter((s) => s.official), [level]);
  const [subject, setSubject] = useState<string>(last?.subject ?? profile?.subjects?.[0] ?? '');
  const subjectOk = subjects.some((s) => s.id === subject) ? subject : (subjects[0]?.id ?? '');
  const topics = useMemo(() => (subjectOk ? roomTopics(level, subjectOk) : []), [level, subjectOk]);
  const [topic, setTopic] = useState<string>(last?.topic ?? '');
  const topicOk = topics.includes(topic) ? topic : '';
  const [difficulty, setDifficulty] = useState<Difficulty>(last?.difficulty ?? 'mixed');
  const [language, setLanguage] = useState<RoomLanguage>(last?.language ?? appLanguage);
  const straightAway = last !== null && subjectOk === last.subject;
  const [step, setStep] = useState<Step>({ kind: straightAway ? 'finding' : 'setup' });
  /** The search on screen. An answer to an older one leaves the room it found. */
  const search = useRef(0);
  const [elapsed, setElapsed] = useState(0);

  const run = useCallback(
    async (prefs: QuickMatchInput) => {
      const mine = ++search.current;
      // A short search is still shown, so "finding" never flashes past unread.
      const [result] = await Promise.allSettled([quizRoomApi.quick(prefs, sharedCountry()), new Promise((r) => setTimeout(r, 1800))]);
      if (search.current !== mine) {
        // Cancelled while the server was matching: take them back out of the room it found.
        if (result.status === 'fulfilled') void quizRoomApi.leave(result.value.state.room.id).catch(() => {});
        return;
      }
      if (result.status === 'rejected') {
        haptic.error();
        setStep({ kind: 'error', message: result.reason instanceof QuizRoomError ? result.reason.message : t('qr.err.generic') });
        return;
      }
      const { state } = result.value;
      // Nobody was free: the room that was opened says so itself.
      if (!state.players.some((x) => x.role !== 'spectator' && !x.you)) return router.replace(`/study-tools/rooms/${state.room.id}` as never);
      haptic.success();
      setStep({ kind: 'found', answer: result.value, atMs: Date.now() });
    },
    [router, t],
  );

  const first = useRef(straightAway ? last : null);
  useEffect(() => {
    if (!first.current) return;
    const prefs = first.current;
    first.current = null;
    void run(prefs);
  }, [run]);
  // Leaving the screen any way at all ends the search.
  useEffect(() => () => void (search.current += 1), []);

  useEffect(() => {
    if (step.kind !== 'finding') return undefined;
    const started = Date.now();
    const id = setInterval(() => setElapsed(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => clearInterval(id);
  }, [step.kind]);

  useEffect(() => {
    if (step.kind !== 'found') return undefined;
    const boom = setTimeout(() => playSound('start'), 600);
    const id = setTimeout(() => router.replace(`/study-tools/rooms/${step.answer.state.room.id}` as never), FOUND_MS);
    return () => {
      clearTimeout(boom);
      clearTimeout(id);
    };
  }, [step, router]);

  const find = () => {
    if (!subjectOk) return;
    const prefs = { level, subject: subjectOk, topic: topicOk || null, difficulty, language };
    remember(prefs);
    setElapsed(0);
    setStep({ kind: 'finding' });
    void run(prefs);
  };

  /** Back to the choices, out of any room that was found. */
  const change = () => {
    search.current += 1;
    if (step.kind === 'found') void quizRoomApi.leave(step.answer.state.room.id).catch(() => {});
    setStep({ kind: 'setup' });
  };
  const leave = () => {
    search.current += 1;
    if (step.kind === 'found') void quizRoomApi.leave(step.answer.state.room.id).catch(() => {});
    if (router.canGoBack()) router.back();
    else router.replace('/study-tools/rooms' as never);
  };

  const searching = step.kind === 'finding' || step.kind === 'found';
  const size = useStageSize(searching ? 520 : 250);
  const p = kp();

  if (searching) {
    const found = step.kind === 'found' ? step.answer : null;
    const tier = found?.match?.tier ?? null;
    const room = found?.state.room;
    const other = found?.state.players.find((x) => x.role !== 'spectator' && !x.you);
    const starts = step.kind === 'found' && room?.autoStartAt ? Math.max(1, Math.round((Date.parse(room.autoStartAt) - Date.parse(step.answer.state.now)) / 1000)) : null;
    const k = size.k;
    return (
      <StageFrame
        title={t('qr.quick')}
        backLabel={t('qr.cancel')}
        onBack={leave}
        stage={
          <Stage size={size} floor={120} beams={false}>
            <Search size={size} busy={!found} label={t('qr.searchingA11y')} />
            {other ? (
              <>
                <Rival size={size} side={-1} avatar={avatar} name={t('qr.you')} paint={paintAt(0)} />
                <Rival size={size} side={1} avatar={other.avatar} name={other.name} paint={paintAt(1)} />
                <Bolt size={72 * k} x={size.w / 2} y={size.y(282)} />
              </>
            ) : null}
          </Stage>
        }
        footer={<SoftBtn label={t('qr.cancel')} onPress={leave} />}
      >
        {found ? <Says size={22} title={t('qr.matchFound')} sub={tier && tier > 1 ? t(`qr.broadened${Math.min(tier, 4)}` as 'qr.broadened2') : t('qr.exactMatch')} /> : <Says size={22} title={t('qr.finding')} sub={elapsed >= 6 ? t('qr.stillLooking') : t('qr.findingBody')} />}
        <SoftCard style={{ marginTop: 14, padding: 14 }}>
          <Row gap={12}>
            <RoomSubjectTile subject={room?.subject ?? subjectOk} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <T size={17} lh={22} w="900" numberOfLines={1}>
                {[subjectName(room?.subject ?? subjectOk), levelLabel(room?.level ?? level)].join(', ')}
              </T>
              <T size={14} lh={19} w="700" color={p.sub} numberOfLines={2}>
                {room ? [t('qr.nQuestions', { n: room.questionCount }), t('qr.secondsEach', { s: room.timePerQuestion })].join(', ') : [topicLabel(t, topicOk || null), difficultyLabel(t, difficulty)].join(', ')}
              </T>
            </View>
            <Btn sm tone="ghost" label={t('qr.change')} onPress={change} style={{ marginBottom: 0 }} />
          </Row>
        </SoftCard>
        {starts ? (
          <Row gap={8} center style={{ marginTop: 14 }}>
            <Icon name="schedule" size={22} color={soft().ink} />
            <T size={16} lh={22} w="800">
              {t('qr.startsInS', { s: starts })}
            </T>
          </Row>
        ) : null}
      </StageFrame>
    );
  }

  return (
    <StageFrame
      title={t('qr.quick')}
      backLabel={t('qr.back')}
      onBack={leave}
      stage={
        <Stage size={size} floor={60}>
          <View style={{ position: 'absolute', left: size.w / 2 - 60 * size.k, top: size.y(124), width: 120 * size.k, height: 116 * size.k }}>
            <Image source={images.search} contentFit="contain" contentPosition="bottom" style={{ width: '100%', height: '100%' }} accessible={false} accessibilityIgnoresInvertColors />
          </View>
        </Stage>
      }
      footer={<Btn tone="gold" icon="bolt" iconFill label={t('qr.findMatch')} disabled={!subjectOk} onPress={find} />}
    >
      <Col gap={9}>
        <Says title={t('qr.quickIntro')} sub={t('qr.quickIntroBody')} />
        {step.kind === 'error' ? <Trouble text={step.message} /> : null}
        <Heading text={t('qr.level')} />
        <Pick label={t('qr.level')} value={level} onChange={setLevel} items={LEVELS.map((l) => ({ key: l, label: levelLabel(l) }))} />
        <Heading text={t('qr.subject')} />
        {subjects.length ? (
          <Row gap={8} wrap>
            {subjects.map((x) => (
              <SoftChip key={x.id} label={x.name} art={roomSubjectLook(x.id).art} on={x.id === subjectOk} onPress={() => setSubject(x.id)} />
            ))}
          </Row>
        ) : (
          <T k="sm" color={p.sub}>
            {t('qr.noOfficialLevel')}
          </T>
        )}
        {topics.length ? (
          <>
            <Heading text={t('qr.topic')} />
            <Chips options={[{ id: '', label: t('qr.anyTopic') }, ...topics.map((x) => ({ id: x, label: x }))]} value={topicOk} onChange={setTopic} label={t('qr.topic')} />
          </>
        ) : null}
        <Heading text={t('qr.difficulty')} />
        <Pick label={t('qr.difficulty')} value={difficulty} onChange={setDifficulty} items={DIFFICULTIES.map((d) => ({ key: d, label: difficultyLabel(t, d) }))} />
        <Heading text={t('qr.language')} />
        <Pick label={t('qr.language')} value={language} onChange={setLanguage} items={ROOM_LANGUAGES.map((l) => ({ key: l, label: languageLabel(t, l) }))} />
      </Col>
    </StageFrame>
  );
}

const Heading = ({ text }: { text: string }) => (
  <T size={16} lh={20} w="900" style={{ marginTop: 6 }}>
    {text}
  </T>
);

/** The searchlight sweeps the dark stage and Ollie looks left and right through the magnifier, until someone is found. */
function Search({ size, busy, label }: { size: StageSize; busy: boolean; label: string }) {
  const calm = useReducedMotion();
  const v = useSharedValue(0);
  useEffect(() => {
    if (calm || !busy) return;
    const side = (to: number, ms: number) => withTiming(to, { duration: ms, easing: Easing.inOut(Easing.sin) });
    v.value = withSequence(side(-1, 650), withRepeat(side(1, 1300), -1, true));
  }, [busy, calm, v]);
  const gone = useGlide(busy ? 0 : 1, { ms: 450 });
  const beam = useAnimatedStyle(() => ({ opacity: 1 - 0.3 * gone.value, transform: [{ rotate: `${16 * v.value * (1 - gone.value)}deg` }] }));
  const { k } = size;
  const ollie = useAnimatedStyle(() => ({ opacity: 1 - gone.value, transform: [{ translateX: -46 * k * v.value }, { translateY: 120 * k * gone.value }] }));
  const w = 210 * k;
  return (
    <>
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: (size.w - w) / 2, top: size.y(60), width: w, height: 380 * k, transformOrigin: '50% 0%' }, beam]}>
        <Svg width={w} height={380 * k} viewBox="0 0 210 380">
          <Path d="M92 0H118L210 380H0Z" fill="#ffffff" opacity={0.16} />
        </Svg>
      </Animated.View>
      <Animated.View accessible accessibilityLabel={label} style={[{ position: 'absolute', left: size.w / 2 - 75 * k, top: size.y(236), width: 150 * k, height: 196 * k }, ollie]}>
        <Image source={images.search} contentFit="contain" contentPosition="bottom" style={{ width: '100%', height: '100%' }} accessible={false} accessibilityIgnoresInvertColors />
      </Animated.View>
    </>
  );
}

/** One of the two students, sliding in from their side and bumping when the lightning lands. */
function Rival({ size, side, avatar, name, paint }: { size: StageSize; side: 1 | -1; avatar: string | null; name: string; paint: Paint }) {
  const calm = useReducedMotion();
  const v = useSharedValue(calm ? 1100 : 0);
  useEffect(() => {
    if (!calm) v.value = withTiming(1100, { duration: 1100, easing: Easing.linear });
  }, [calm, v]);
  const { k } = size;
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: side * (210 * k * (1 - cubic(0.3, 1.25, 0.5, 1, Math.min(1, v.value / 550))) - 9 * k * kf(v.value, 1100, [[650, 0], [800, 1], [1050, 0]])) }] }));
  return (
    <Animated.View style={[{ position: 'absolute', left: size.w / 2 + (side === 1 ? 17 : -167) * k, top: size.y(196), width: 150 * k, alignItems: 'center' }, style]}>
      <Image source={studentPicture(avatar)} contentFit="contain" contentPosition="bottom" style={{ width: 140 * k, height: 132 * k }} accessible={false} accessibilityIgnoresInvertColors />
      <View style={{ width: '100%', height: 44 * k, marginTop: -6, borderRadius: 14, justifyContent: 'center', paddingHorizontal: 8, backgroundColor: paint.bg, boxShadow: `0 4px 0 0 ${paint.lip}` }}>
        <T size={19 * k} lh={25 * k} w="900" center color={paint.ink} numberOfLines={1} maxFontSizeMultiplier={1.1}>
          {name}
        </T>
      </View>
    </Animated.View>
  );
}

function Bolt({ size, x, y }: { size: number; x: number; y: number }) {
  const calm = useReducedMotion();
  const v = useSharedValue(calm ? 1100 : 0);
  useEffect(() => {
    if (!calm) v.value = withTiming(1100, { duration: 1100, easing: Easing.linear });
  }, [calm, v]);
  const style = useAnimatedStyle(() => {
    const go = cubic(0.3, 1.5, 0.5, 1, Math.min(1, Math.max(0, (v.value - 550) / 450)));
    return { opacity: v.value > 550 ? 1 : 0, transform: [{ translateY: -190 * (1 - go) }] };
  });
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: x - size / 2, top: y - size / 2 }, style]}>
      <ArtIcon name="icon-xp" size={size} />
    </Animated.View>
  );
}
