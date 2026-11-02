import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { images } from '@/assets';
import { Chips, ToolScreen } from '@/components/studytools/parts';
import { OllieLine, SectionTitle, difficultyLabel, languageLabel, levelLabel, topicLabel } from '@/components/rooms/RoomUi';
import { Icon } from '@/components/ui/Icon';
import { PopIn } from '@/components/ui/motion';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { roomSubjects, roomTopics, subjectName } from '@/rooms/quiz/bank';
import { quizRoomApi, QuizRoomError, type StateAnswer } from '@/rooms/quiz/api';
import { DIFFICULTIES, LEVELS, ROOM_LANGUAGES, type Difficulty, type RoomLanguage, type RoomLevel } from '@/rooms/quiz/rules';
import { sharedCountry, useQuizRoomPrefs } from '@/rooms/quiz/store';
import { useAcademicStore } from '@/store/academic';
import { useSettingsStore } from '@/store/settings';
import { colors, game } from '@/theme';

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

  if (stage.kind === 'finding' || stage.kind === 'found') {
    const found = stage.kind === 'found' ? stage.answer : null;
    const tier = found?.match?.tier ?? null;
    const created = found?.match?.created === true;
    const room = found?.state.room;
    return (
      <View className="flex-1 px-gutter" style={{ backgroundColor: colors.hero, paddingTop: insets.top + 16, paddingBottom: insets.bottom + 24 }}>
        <Text variant="label-md" weight="900" className="uppercase tracking-widest" style={{ color: 'rgba(255,255,255,0.85)' }}>
          {t('qr.quick')}
        </Text>
        <Radar busy={!found} />
        <View className="items-center gap-1" accessibilityLiveRegion="polite">
          <Text variant="headline-md" weight="900" className="text-center" style={{ color: colors['on-primary'] }} accessibilityRole="header">
            {found ? (created ? t('qr.roomMadeTitle') : t('qr.matchFound')) : t('qr.finding')}
          </Text>
          <Text variant="body-md" className="text-center" style={{ color: 'rgba(255,255,255,0.88)' }}>
            {found ? (created ? t('qr.roomMadeBody') : tier && tier > 1 ? t(`qr.broadened${Math.min(tier, 4)}` as 'qr.broadened2') : t('qr.exactMatch')) : elapsed >= 6 ? t('qr.stillLooking') : t('qr.findingBody')}
          </Text>
        </View>
        <View className="mt-space-md flex-row flex-wrap justify-center gap-2">
          <Pill icon="school" text={levelLabel(level)} />
          <Pill icon="menu_book" text={subjectName(subjectOk)} />
          <Pill icon="translate" text={languageLabel(t, language)} />
        </View>
        <View className="flex-1" />
        {found && room ? (
          <PopIn>
            <View className="gap-space-sm rounded-3xl bg-surface-container-lowest p-space-md" style={{ boxShadow: `0 5px 0 0 ${colors['hero-edge']}` }}>
              <Text variant="headline-sm" weight="900">
                {room.name}
              </Text>
              <Text variant="label-md" className="text-on-surface-variant">
                {[topicLabel(t, room.topic), difficultyLabel(t, room.difficulty), t('qr.playersOf', { n: found.state.players.filter((p) => p.role !== 'spectator').length, max: room.maxPlayers })].join(' · ')}
              </Text>
              <TactileButton label={t('qr.goToLobby')} trailingIcon="arrow_forward" onPress={() => router.replace(`/study-tools/rooms/${room.id}` as never)} />
            </View>
          </PopIn>
        ) : null}
        <View className="mt-space-sm">
          <TactileButton label={t('qr.cancel')} tone="outline" size="md" onPress={found ? () => { void quizRoomApi.leave(found.state.room.id).catch(() => {}); router.back(); } : cancel} />
        </View>
      </View>
    );
  }

  return (
    <ToolScreen title={t('qr.quick')} tool="room" fallback="/study-tools/rooms">
      <View className="gap-space-md px-gutter pb-space-xl">
        <OllieLine text={t('qr.quickIntro')} />
        <SectionTitle>{t('qr.level')}</SectionTitle>
        <Chips options={LEVELS.map((l) => ({ id: l, label: levelLabel(l) }))} value={level} onChange={setLevel} label={t('qr.level')} />
        <SectionTitle>{t('qr.subject')}</SectionTitle>
        {subjects.length ? (
          <Chips options={subjects.map((s) => ({ id: s.id, label: s.name }))} value={subjectOk} onChange={setSubject} label={t('qr.subject')} />
        ) : (
          <Text variant="body-sm" className="text-on-surface-variant">
            {t('qr.noOfficialLevel')}
          </Text>
        )}
        {topics.length ? (
          <>
            <SectionTitle>{t('qr.topic')}</SectionTitle>
            <Chips options={[{ id: '', label: t('qr.anyTopic') }, ...topics.map((x) => ({ id: x, label: x }))]} value={topicOk} onChange={setTopic} label={t('qr.topic')} />
          </>
        ) : null}
        <SectionTitle>{t('qr.difficulty')}</SectionTitle>
        <Chips options={DIFFICULTIES.map((d) => ({ id: d, label: difficultyLabel(t, d) }))} value={difficulty} onChange={setDifficulty} label={t('qr.difficulty')} />
        <SectionTitle>{t('qr.language')}</SectionTitle>
        <Chips options={ROOM_LANGUAGES.map((l) => ({ id: l, label: languageLabel(t, l) }))} value={language} onChange={setLanguage} label={t('qr.language')} />
        {stage.kind === 'error' ? (
          <View accessibilityRole="alert" className="rounded-2xl p-space-sm" style={{ backgroundColor: colors['error-container'] }}>
            <Text variant="body-sm" weight="700" style={{ color: colors['on-error-container'] }}>
              {stage.message}
            </Text>
          </View>
        ) : null}
        <TactileButton label={t('qr.findMatch')} leadingIcon="bolt" disabled={!subjectOk} onPress={find} />
      </View>
    </ToolScreen>
  );
}

function Pill({ icon, text }: { icon: string; text: string }) {
  return (
    <View className="flex-row items-center gap-1 rounded-full px-2.5 py-1.5" style={{ backgroundColor: 'rgba(255,255,255,0.14)' }}>
      <Icon name={icon} size={16} color={colors['on-primary']} />
      <Text variant="label-md" weight="800" style={{ color: colors['on-primary'] }}>
        {text}
      </Text>
    </View>
  );
}

/** Ollie in the middle of rings that pulse outwards while searching (still with Reduce Motion). */
function Radar({ busy }: { busy: boolean }) {
  const calm = useReducedMotion();
  const pulse = useSharedValue(0);
  useEffect(() => {
    if (!calm && busy) pulse.value = withRepeat(withTiming(1, { duration: 1600 }), -1, false);
    else pulse.value = 0;
  }, [calm, busy, pulse]);
  const ring = useAnimatedStyle(() => ({ transform: [{ scale: 0.6 + pulse.value * 0.6 }], opacity: 0.5 - pulse.value * 0.45 }));
  return (
    <View className="my-space-lg h-56 items-center justify-center" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View style={[{ position: 'absolute', width: 220, height: 220, borderRadius: 110, borderWidth: 3, borderColor: 'rgba(255,255,255,0.6)' }, ring]} />
      <View style={{ position: 'absolute', width: 150, height: 150, borderRadius: 75, borderWidth: 2, borderColor: 'rgba(255,255,255,0.2)' }} />
      <View className="h-24 w-24 items-center justify-center rounded-full" style={{ backgroundColor: 'rgba(255,255,255,0.12)' }}>
        <Image source={images.tutorAvatar} style={{ width: 72, height: 72, borderRadius: 36 }} />
      </View>
      {!busy ? (
        <View className="absolute right-20 top-6 h-10 w-10 items-center justify-center rounded-full" style={{ backgroundColor: game.mint }}>
          <Icon name="check" size={26} color={colors['on-primary']} />
        </View>
      ) : null}
    </View>
  );
}
