import { useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Btn, Col, Foot, Hdr, K, KCard, KPill, Note, Pop, Row, Seg, T, kp } from '@/components/kit';
import { StudentAvatar } from '@/components/profile/StudentAvatar';
import { OllieLine, difficultyLabel, languageLabel, levelLabel, roomSubjectLook, RoomSubjectTile, topicLabel } from '@/components/rooms/RoomUi';
import { Chips, ToolScreen } from '@/components/studytools/parts';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { roomSubjects, roomTopics, subjectName } from '@/rooms/quiz/bank';
import { quizRoomApi, QuizRoomError, type StateAnswer } from '@/rooms/quiz/api';
import { DIFFICULTIES, LEVELS, ROOM_LANGUAGES, type Difficulty, type RoomLanguage, type RoomLevel } from '@/rooms/quiz/rules';
import { sharedCountry, useQuizRoomPrefs } from '@/rooms/quiz/store';
import { useAcademicStore } from '@/store/academic';
import { useSettingsStore } from '@/store/settings';
import { useUserStore } from '@/store/user';

type Stage = { kind: 'setup' } | { kind: 'finding' } | { kind: 'found'; answer: StateAnswer } | { kind: 'error'; message: string };

/**
 * Quick Match: choose what to play, and the server puts the student in the best open room (or makes one others are
 * matched into). One request, a few seconds at most, so nobody waits forever; Cancel works at every moment.
 */
export default function QuickMatch() {
  const t = useT();
  const router = useRouter();
  const last = useQuizRoomPrefs((s) => s.lastQuick);
  const remember = useQuizRoomPrefs((s) => s.setLastQuick);
  const profile = useAcademicStore((s) => s.profile);
  const appLanguage = useSettingsStore((s) => s.language);
  const insets = useSafeAreaInsets();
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
  const [stage, setStage] = useState<Stage>({ kind: 'setup' });
  const cancelled = useRef(false);
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (stage.kind !== 'finding') return undefined;
    const started = Date.now();
    const id = setInterval(() => setElapsed(Math.floor((Date.now() - started) / 1000)), 500);
    return () => clearInterval(id);
  }, [stage.kind]);

  // "Match found" shows for a moment, then the lobby.
  useEffect(() => {
    if (stage.kind !== 'found') return undefined;
    const id = setTimeout(() => router.replace(`/study-tools/rooms/${stage.answer.state.room.id}` as never), 2600);
    return () => clearTimeout(id);
  }, [stage, router]);

  const find = async () => {
    if (!subjectOk) return;
    const prefs = { level, subject: subjectOk, topic: topicOk || null, difficulty, language };
    remember(prefs);
    cancelled.current = false;
    setStage({ kind: 'finding' });
    haptic.tap();
    // A short search is still shown, so "finding" never flashes past unread.
    const [result] = await Promise.allSettled([quizRoomApi.quick(prefs, sharedCountry()), new Promise((r) => setTimeout(r, 1400))]);
    if (cancelled.current) {
      // The student cancelled while the server was matching: take them back out of the room it found.
      if (result.status === 'fulfilled') void quizRoomApi.leave(result.value.state.room.id).catch(() => {});
      return;
    }
    if (result.status === 'fulfilled') {
      haptic.success();
      setStage({ kind: 'found', answer: result.value });
    } else {
      haptic.error();
      setStage({ kind: 'error', message: result.reason instanceof QuizRoomError ? result.reason.message : t('qr.err.generic') });
    }
  };

  const cancel = () => {
    cancelled.current = true;
    setStage({ kind: 'setup' });
  };

  const p = kp();
  if (stage.kind === 'finding' || stage.kind === 'found') {
    const found = stage.kind === 'found' ? stage.answer : null;
    const tier = found?.match?.tier ?? null;
    const created = found?.match?.created === true;
    const room = found?.state.room;
    const others = found ? found.state.players.filter((x) => x.role !== 'spectator' && !x.you) : [];
    const look = roomSubjectLook(subjectOk);
    const leaveFound = () => {
      if (found) void quizRoomApi.leave(found.state.room.id).catch(() => {});
      router.back();
    };
    return (
      <View style={{ flex: 1, backgroundColor: p.bg }}>
        <Hdr title={t('qr.quick')} onBack={found ? leaveFound : cancel} backLabel={t('qr.cancel')} />
        <Col gap={20} f1 style={{ alignItems: 'center', paddingHorizontal: 16, paddingTop: 12 }}>
          <Radar busy={!found} me={avatar} others={others.slice(0, 3).map((x) => x.avatar)} label={t('qr.searchingA11y')} />
          <Col gap={6} style={{ alignItems: 'center' }} accessibilityLiveRegion="polite">
            {found && !created && others.length > 0 ? (
              <T k="tag" color={p.mintInk}>
                {t('qr.studentsReady', { n: others.length })}
              </T>
            ) : null}
            <T k="h1" center accessibilityRole="header">
              {found ? (created ? t('qr.roomMadeTitle') : t('qr.matchFound')) : t('qr.finding')}
            </T>
            <T k="b" center color={p.sub}>
              {found ? (created ? t('qr.roomMadeBody') : tier && tier > 1 ? t(`qr.broadened${Math.min(tier, 4)}` as 'qr.broadened2') : t('qr.exactMatch')) : elapsed >= 6 ? t('qr.stillLooking') : t('qr.findingBody')}
            </T>
          </Col>
          <Row gap={6} wrap center>
            <KPill lg tone="blue" icon="school" iconFill={false} label={levelLabel(level)} />
            <KPill lg tone="blue" icon={look.icon} iconFill={false} label={subjectName(subjectOk)} />
            <KPill lg tone="blue" icon="translate" iconFill={false} label={languageLabel(t, language)} />
          </Row>
          {found && room ? (
            <Pop style={{ alignSelf: 'stretch' }}>
              <KCard tight borderColor={K.mint} lipColor={K.mint}>
                <Row gap={12}>
                  <RoomSubjectTile subject={subjectOk} />
                  <Col f1>
                    <T k="b" w="800" numberOfLines={1}>
                      {subjectName(room.subject)} · {topicLabel(t, room.topic)}
                    </T>
                    <T k="sm" color={p.sub} numberOfLines={1}>
                      {[t('qr.nQuestions', { n: room.questionCount }), t('qr.secondsEach', { s: room.timePerQuestion }), difficultyLabel(t, room.difficulty)].join(' · ')}
                    </T>
                  </Col>
                </Row>
              </KCard>
            </Pop>
          ) : (
            <Note icon="lightbulb" style={{ alignSelf: 'stretch' }}>
              {t('qr.noMatchYet')}
            </Note>
          )}
        </Col>
        <Foot style={{ paddingBottom: insets.bottom + 8 }}>{found && room ? <Btn tone="mint" label={t('qr.goToLobby')} onPress={() => router.replace(`/study-tools/rooms/${room.id}` as never)} /> : <Btn tone="ghost" label={t('qr.cancel')} onPress={cancel} />}</Foot>
      </View>
    );
  }

  return (
    <ToolScreen
      title={t('qr.quick')}
      tool="room"
      fallback="/study-tools/rooms"
      footer={
        <Foot>
          <Btn icon="bolt" label={t('qr.findMatch')} tone={subjectOk ? 'primary' : 'off'} disabled={!subjectOk} onPress={find} />
        </Foot>
      }
    >
      <Col gap={10} style={{ paddingHorizontal: 16, paddingBottom: 24 }}>
        <OllieLine text={t('qr.quickIntro')} />
        <T k="lbl">{t('qr.level')}</T>
        <Chips options={LEVELS.map((l) => ({ id: l, label: levelLabel(l) }))} value={level} onChange={setLevel} label={t('qr.level')} />
        <T k="lbl">{t('qr.subject')}</T>
        {subjects.length ? (
          <Chips options={subjects.map((x) => ({ id: x.id, label: x.name }))} value={subjectOk} onChange={setSubject} label={t('qr.subject')} />
        ) : (
          <T k="sm" color={p.sub}>
            {t('qr.noOfficialLevel')}
          </T>
        )}
        {topics.length ? (
          <>
            <T k="lbl">{t('qr.topic')}</T>
            <Chips options={[{ id: '', label: t('qr.anyTopic') }, ...topics.map((x) => ({ id: x, label: x }))]} value={topicOk} onChange={setTopic} label={t('qr.topic')} />
          </>
        ) : null}
        <T k="lbl">{t('qr.difficulty')}</T>
        <Seg items={DIFFICULTIES.map((d) => ({ key: d, label: difficultyLabel(t, d) }))} value={difficulty} onChange={setDifficulty} accessibilityLabel={t('qr.difficulty')} />
        <T k="lbl">{t('qr.language')}</T>
        <Seg items={ROOM_LANGUAGES.map((l) => ({ key: l, label: languageLabel(t, l) }))} value={language} onChange={setLanguage} accessibilityLabel={t('qr.language')} />
        {stage.kind === 'error' ? (
          <View accessibilityRole="alert" style={{ borderRadius: 16, padding: 12, backgroundColor: p.roseBg }}>
            <T k="sm" w="700" color={p.roseInk}>
              {stage.message}
            </T>
          </View>
        ) : null}
      </Col>
    </ToolScreen>
  );
}

const SPOTS = [
  { left: 44, top: 58 },
  { left: 212, top: 86 },
  { left: 150, top: 222 },
];

/** The radar: the student in the middle, a beam sweeping round while searching (still with Reduce Motion), and the students found. */
function Radar({ busy, me, others, label }: { busy: boolean; me: string | null; others: (string | null)[]; label: string }) {
  const p = kp();
  const calm = useReducedMotion();
  const turn = useSharedValue(0);
  useEffect(() => {
    if (!calm && busy) turn.value = withRepeat(withTiming(1, { duration: 2400, easing: Easing.linear }), -1, false);
    else turn.value = 0;
  }, [calm, busy, turn]);
  const sweep = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value * 360}deg` }] }));
  const ring = (d: number) => <View style={{ position: 'absolute', left: (284 - d) / 2, top: (284 - d) / 2, width: d, height: d, borderRadius: d / 2, borderWidth: 2, borderColor: p.tintEdge }} />;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ width: 288, height: 288, borderRadius: 144, backgroundColor: p.tint, borderWidth: 2, borderColor: p.tintEdge, overflow: 'hidden' }}>
      {ring(200)}
      {ring(112)}
      {busy ? (
        <Animated.View style={[{ position: 'absolute', left: 0, top: 0, width: 284, height: 284 }, sweep]}>
          <View style={{ position: 'absolute', left: 142, top: 0, width: 142, height: 142, borderTopRightRadius: 142, backgroundColor: 'rgba(61,90,254,0.2)' }} />
        </Animated.View>
      ) : null}
      {others.map((id, i) => (
        <Pop key={i} delay={80 * (i + 1)} style={{ position: 'absolute', ...SPOTS[i], borderWidth: 3, borderColor: '#fff', borderRadius: 999 }}>
          <StudentAvatar id={id} size={32} />
        </Pop>
      ))}
      <View style={{ position: 'absolute', left: 106, top: 106, borderWidth: 4, borderColor: K.blue, borderRadius: 999 }}>
        <StudentAvatar id={me} size={64} />
      </View>
    </View>
  );
}
