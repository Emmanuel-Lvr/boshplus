import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, View, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';

import { images } from '@/assets';
import { subjectArt } from '@/academic/subject-art';
import { getSubject } from '@/academic/subjects';
import { ArtIcon, type ArtName } from '@/components/ui/ArtIcon';
import { GameIcon } from '@/components/ui/GameIcon';
import { Icon } from '@/components/ui/Icon';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Text } from '@/components/ui/Text';
import type { Recommendation } from '@/data/home';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { weekBars, weekFlames } from '@/lib/home-week';
import { dayKey } from '@/lib/progress';
import { heldFreezes } from '@/lib/streak-freeze';
import { formatDuration, goalPercent, weekMinutes } from '@/lib/study-time';
import { nudgeFor } from '@/league/format';
import { useBoard } from '@/league/useBoard';
import { useAcademicProfile } from '@/store/academic';
import { useSettingsStore } from '@/store/settings';
import { minutesByDay, useStudyLog } from '@/store/studyLog';
import { useTopicPractice } from '@/store/topicPractice';
import { useTutorStore } from '@/store/tutor';
import { useUserStore } from '@/store/user';
import { dayFor } from '@/studytools/game/lab';
import { labStateOf, useLabStore } from '@/studytools/game/store';
import { subjectCards } from '@/tutor/home';
import { subjects as subjectColors } from '@/theme';

import { FillIcon } from './FillIcon';
import { Bob, Pop } from './HomeFx';
import { RingBurst, useAnchor } from './Moments';
import { useTimeLeft } from './QuestsCard';
import { HOME, hp, shade } from './palette';

const cardStyle = (radius: number): ViewStyle => {
  const p = hp();
  return { borderRadius: radius, backgroundColor: p.card, borderWidth: 1.5, borderColor: p.line, boxShadow: `0 4px 0 0 ${p.line}` };
};

/** A card that sinks by its 4 px lip while pressed. */
function PressCard({ children, style, label, onPress }: { children: ReactNode; style: ViewStyle; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPressIn={() => haptic.tap()} onPress={onPress}>
      {({ pressed }) => <View style={[style, pressed ? { transform: [{ translateY: 4 }], boxShadow: 'none' } : null]}>{children}</View>}
    </Pressable>
  );
}

function SectionTitle({ title, action }: { title: string; action?: { label: string; onPress: () => void } }) {
  const p = hp();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <Text variant="headline-sm" weight="800" accessibilityRole="header" style={{ fontSize: 18, lineHeight: 24, color: p.text }}>
        {title}
      </Text>
      {action ? (
        <Pressable accessibilityRole="link" onPress={action.onPress} hitSlop={10} style={{ minHeight: 44, marginVertical: -10, flexDirection: 'row', alignItems: 'center', gap: 2 }}>
          <Text variant="label-md" weight="900" style={{ fontSize: 13, lineHeight: 16, color: p.primary }}>
            {action.label}
          </Text>
          <Icon name="chevron_right" size={18} color={p.primary} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** The gap between one day's flame lighting and the next. */
const DAY_GAP = 170;

/** A day's flame catching light: a grey flame, then the orange one pops in over it as the circle warms. */
function LightingFlame({ at, today }: { at: number | null; today: boolean }) {
  const p = hp();
  const v = useSharedValue(0);
  const flick = useSharedValue(0);
  useEffect(() => {
    v.value = 0;
    if (at === null) return;
    v.value = withDelay(at, withSequence(withTiming(today ? 1.55 : 1.35, { duration: 200, easing: Easing.out(Easing.quad) }), withTiming(0.92, { duration: 120 }), withTiming(1, { duration: 140 })));
    if (today) flick.value = withDelay(at + 460, withRepeat(withTiming(1, { duration: 440, easing: Easing.inOut(Easing.sin) }), 12, true));
  }, [at, today, v, flick]);
  const warm = useAnimatedStyle(() => ({ opacity: Math.min(1, v.value) }));
  const fire = useAnimatedStyle(() => ({ opacity: Math.min(1, v.value), transform: [{ scale: Math.max(0.7, v.value) }, { scaleY: 1 + 0.07 * flick.value }, { skewX: `${-3 * flick.value}deg` }] }));
  const grey = useAnimatedStyle(() => ({ opacity: 0.45 * (1 - Math.min(1, v.value)) }));
  return (
    <View style={{ width: 36, height: 36, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: p.track, borderWidth: today ? 2 : 0, borderColor: p.primary }}>
      <Animated.View style={[{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderRadius: 999, backgroundColor: p.flameBg }, warm]} />
      <Animated.View style={[{ position: 'absolute' }, grey]}>
        <FillIcon name="local_fire_department" size={22} color={p.sub} />
      </Animated.View>
      <Animated.View style={fire}>
        <FillIcon name="local_fire_department" size={22} color={HOME.orange} />
      </Animated.View>
      {today && at !== null ? <RingBurst at={at} size={44} color={HOME.orange} /> : null}
    </View>
  );
}

/** A frozen day: the ice cube drops in with a squash and a ring of frost spreads round it. */
function DroppingIce({ at }: { at: number | null }) {
  const p = hp();
  const v = useSharedValue(0);
  useEffect(() => {
    v.value = 0;
    if (at === null) return;
    v.value = withDelay(at, withSequence(withTiming(1, { duration: 220, easing: Easing.in(Easing.quad) }), withTiming(1.15, { duration: 90 }), withTiming(1, { duration: 140 })));
  }, [at, v]);
  const ice = useAnimatedStyle(() => ({ opacity: Math.min(1, v.value * 2), transform: [{ translateY: -34 * (1 - Math.min(1, v.value)) }, { rotate: `${-30 * (1 - Math.min(1, v.value))}deg` }, { scaleX: Math.max(1, v.value) }, { scaleY: 2 - Math.max(1, v.value) }] }));
  return (
    <View style={{ width: 36, height: 36, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: p.tertBg }}>
      <Animated.View style={ice}>
        <GameIcon name="ac_unit" size={20} />
      </Animated.View>
      {at !== null ? <RingBurst at={at + 220} size={40} color="#8fd3ff" /> : null}
    </View>
  );
}

/**
 * This week: minutes against the weekly goal, a flame for each day studied (with its minutes), freezes held, and the pace to
 * the goal. Once a day, when the card first comes on screen (`light`, ms from now), the flames light from Monday like a fuse,
 * a frozen day's ice drops in, and the bar steps up with each day. Until then (`waiting`) the flames stand unlit.
 */
export function ThisWeekCard({ light, waiting }: { light?: number | null; waiting?: boolean } = {}) {
  const router = useRouter();
  const t = useT();
  const p = hp();
  const calm = useReducedMotion();
  const anchor = useAnchor('week');
  const playing = light !== null && light !== undefined && !calm;
  const unlit = !!waiting && !calm && !playing;
  const days = useStudyLog((s) => s.days);
  const goal = useStudyLog((s) => s.weeklyGoal);
  const daily = useUserStore((s) => s.daily);
  const frozenDays = useUserStore((s) => s.frozenDays);
  const freezes = useUserStore((s) => heldFreezes(s.freezesEarned, s.frozenDays));
  const language = useSettingsStore((s) => s.language);
  const today = dayKey();
  const perDay = useMemo(() => minutesByDay(days), [days]);
  const done = weekMinutes(today, perDay);
  const left = Math.max(0, goal - done);
  const flames = weekFlames(today, daily, frozenDays);
  const bars = weekBars(today, perDay);
  const todayIndex = Math.max(0, bars.findIndex((b) => b.isToday));
  const daysLeft = 7 - todayIndex;
  const pace = left === 0 ? t('home.week.goalMet') : t(daysLeft <= 1 ? 'hx.week.paceToday' : 'hx.week.pace', { n: Math.ceil(left / daysLeft) });
  const letters = language === 'fr' ? ['L', 'M', 'M', 'J', 'V', 'S', 'D'] : ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
  // While the flames light, the bar steps up by each day's minutes as that day lights.
  const [lightedDays, setLightedDays] = useState(0);
  const [forLight, setForLight] = useState(light);
  if (forLight !== light) {
    setForLight(light);
    setLightedDays(0);
  }
  useEffect(() => {
    if (!playing) return;
    const ids = Array.from({ length: 7 }, (_, i) => setTimeout(() => setLightedDays(i + 1), (light ?? 0) + i * DAY_GAP));
    return () => ids.forEach(clearTimeout);
  }, [playing, light]);
  const barMinutes = playing && lightedDays < 7 ? bars.slice(0, lightedDays).reduce((sum, b) => sum + (b.future ? 0 : b.minutes), 0) : done;
  const barValue = unlit ? 0 : goalPercent(Math.min(barMinutes, done), goal);
  return (
    <View ref={anchor} style={[cardStyle(24), { padding: 16, gap: 12 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <View style={{ minWidth: 0, flexShrink: 1, gap: 2 }}>
          <Text variant="headline-sm" weight="800" accessibilityRole="header" style={{ fontSize: 18, lineHeight: 24, color: p.text }}>
            {t('hx.week.title')}
          </Text>
          <Text variant="label-md" weight="700" style={{ fontSize: 13, lineHeight: 16, color: p.sub }}>
            {t('hx.week.of', { done: formatDuration(done), goal: formatDuration(goal) })}
          </Text>
        </View>
        {freezes > 0 ? (
          <View accessible accessibilityLabel={t('hx.week.freezesA11y', { n: freezes })} style={{ flexDirection: 'row', alignItems: 'center', gap: 3, paddingVertical: 6, paddingLeft: 7, paddingRight: 10, borderRadius: 999, backgroundColor: p.tertBg }}>
            <GameIcon name="ac_unit" size={16} />
            <Text variant="label-md" weight="900" style={{ fontSize: 13, lineHeight: 16, color: p.tertiary }}>
              {freezes === 1 ? t('hx.week.freeze') : t('hx.week.freezes', { n: freezes })}
            </Text>
          </View>
        ) : null}
      </View>
      <ProgressBar value={barValue} height={10} trackColor={p.track} color={HOME.blue} gradient={[HOME.blue, '#5c53fe', HOME.purple]} />
      <View style={{ flexDirection: 'row', gap: 4 }}>
        {bars.map((b, i) => {
          const state = flames[i]?.state ?? 'future';
          const lit = state === 'done';
          const isToday = b.isToday;
          const minutes = !b.future && b.minutes > 0 ? `${b.minutes} m` : ' ';
          const ink = isToday ? p.primary : p.sub;
          const circle: ViewStyle = { width: 36, height: 36, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: lit ? p.flameBg : state === 'frozen' ? p.tertBg : p.track, borderWidth: isToday ? 2 : 0, borderColor: p.primary };
          return (
            <View key={b.day} accessible accessibilityLabel={`${letters[i]}, ${lit ? formatDuration(b.minutes) : state === 'frozen' ? t('hx.week.frozen') : t('hx.week.none')}`} style={{ flex: 1, alignItems: 'center', gap: 5 }}>
              <Text variant="label-sm" weight={isToday ? '900' : '800'} style={{ fontSize: 11, lineHeight: 14, color: ink, letterSpacing: 0 }}>
                {letters[i]}
              </Text>
              {lit && (playing || unlit) ? (
                <LightingFlame at={playing ? (light ?? 0) + i * DAY_GAP : null} today={isToday} />
              ) : state === 'frozen' && (playing || unlit) ? (
                <DroppingIce at={playing ? (light ?? 0) + i * DAY_GAP : null} />
              ) : lit ? (
                <Pop delay={200 + i * 80}>
                  <View style={circle}>
                    <FillIcon name="local_fire_department" size={22} color={HOME.orange} />
                  </View>
                </Pop>
              ) : (
                <View style={circle}>{state === 'frozen' ? <GameIcon name="ac_unit" size={20} /> : null}</View>
              )}
              <Text variant="label-sm" weight={isToday ? '900' : '800'} style={{ fontSize: 11, lineHeight: 14, color: ink, letterSpacing: 0, textTransform: 'none' }}>
                {minutes}
              </Text>
            </View>
          );
        })}
      </View>
      <Pressable accessibilityRole="link" accessibilityLabel={pace} onPress={() => router.push('/study-time' as never)} style={{ minHeight: 44, marginBottom: -8, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Icon name={left === 0 ? 'trophy' : 'flag'} size={18} color={p.primary} />
        <Text variant="label-md" weight="700" style={{ minWidth: 0, flex: 1, fontSize: 13, lineHeight: 18, color: p.sub }}>
          {pace}
        </Text>
        <Icon name="chevron_right" size={20} color={p.sub} />
      </Pressable>
    </View>
  );
}

function CountPill({ label, bg, fg, small }: { label: string; bg: string; fg: string; small?: boolean }) {
  return (
    <View style={{ paddingVertical: 4, paddingHorizontal: 9, borderRadius: 999, backgroundColor: bg }}>
      <Text variant="label-md" weight="900" style={{ fontSize: small ? 11 : 13, lineHeight: 16, letterSpacing: small ? 0.66 : 0, color: fg, textTransform: small ? 'uppercase' : 'none' }}>
        {label}
      </Text>
    </View>
  );
}

/** One quick-win tile: an icon tile and a count, a title and a line. The whole tile is the button. */
function WinTile({ icon, art, tile, ink, count, title, line, onPress }: { icon: string; art?: ArtName; tile: string; ink: string; count: { label: string; small?: boolean }; title: string; line: string; onPress: () => void }) {
  const p = hp();
  return (
    <View style={{ width: '48%', flexGrow: 1 }}>
      <PressCard label={`${title}. ${line}`} onPress={onPress} style={{ ...cardStyle(18), padding: 12, gap: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          {art ? (
            <ArtIcon name={art} size={48} />
          ) : (
            <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: tile, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name={icon} size={22} color={ink} />
            </View>
          )}
          <CountPill label={count.label} bg={tile} fg={ink} small={count.small} />
        </View>
        <View>
          <Text variant="body-md" weight="800" numberOfLines={1} style={{ fontSize: 15, lineHeight: 20, color: p.text }}>
            {title}
          </Text>
          <Text variant="label-md" weight="700" numberOfLines={2} style={{ fontSize: 12, lineHeight: 16, color: p.sub }}>
            {line}
          </Text>
        </View>
      </PressCard>
    </View>
  );
}

function BossTile({ xp, onPress }: { xp: number; onPress: () => void }) {
  const t = useT();
  const p = hp();
  const left = useTimeLeft();
  return (
    <View style={{ width: '48%', flexGrow: 1 }}>
      <PressCard
        label={`${t('hx.wins.boss')}. ${t('hx.wins.bossLeft', { time: left })}. ${t('hx.wins.bossXp', { xp })}`}
        onPress={onPress}
        style={{ borderRadius: 18, backgroundColor: p.tertBg, borderWidth: 1.5, borderColor: p.tertLine, boxShadow: `0 4px 0 0 ${p.tertLine}`, padding: 12, gap: 8 }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Bob>
            <Image source={images.boss} contentFit="contain" style={{ width: 40, height: 40 }} accessibilityIgnoresInvertColors />
          </Bob>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, paddingVertical: 4, paddingLeft: 6, paddingRight: 9, borderRadius: 999, backgroundColor: p.card }}>
            <Icon name="timer" size={15} color={p.tertiary} />
            <Text variant="label-md" weight="900" style={{ fontSize: 12, lineHeight: 16, color: p.tertiary }}>
              {t('hx.wins.bossLeft', { time: left })}
            </Text>
          </View>
        </View>
        <View>
          <Text variant="body-md" weight="800" numberOfLines={1} style={{ fontSize: 15, lineHeight: 20, color: p.onTert }}>
            {t('hx.wins.boss')}
          </Text>
          <Text variant="label-md" weight="800" numberOfLines={1} style={{ fontSize: 12, lineHeight: 16, color: p.tertiary }}>
            {t('hx.wins.bossXp', { xp })}
          </Text>
        </View>
      </PressCard>
    </View>
  );
}

const ordinal = (n: number, language: string) => (language === 'fr' ? (n === 1 ? '1er' : `${n}e`) : `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`);

/** The Weekly League as one wide row: only for a student who joined, and only once the board has put them on it. */
function LeagueRow() {
  const router = useRouter();
  const t = useT();
  const p = hp();
  const profile = useAcademicProfile();
  const language = useSettingsStore((s) => s.language);
  const { board } = useBoard(profile.path);
  const you = board?.you;
  if (!you || you.rank === null) return null;
  const title = t('hx.league.rank', { rank: ordinal(you.rank, language) });
  const line = nudgeFor(you);
  return (
    <View style={{ width: '100%' }}>
      <PressCard label={`${title}. ${line}`} onPress={() => router.push('/(tabs)/community' as never)} style={{ ...cardStyle(18), minHeight: 64, paddingVertical: 10, paddingLeft: 12, paddingRight: 8, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: p.goldBg, alignItems: 'center', justifyContent: 'center' }}>
          <FillIcon name="trophy" size={22} color={p.goldInk} />
        </View>
        <View style={{ minWidth: 0, flex: 1 }}>
          <Text variant="body-md" weight="800" numberOfLines={1} style={{ fontSize: 15, lineHeight: 20, color: p.text }}>
            {title}
          </Text>
          <Text variant="label-md" weight="700" numberOfLines={2} style={{ fontSize: 12, lineHeight: 16, color: p.sub }}>
            {line}
          </Text>
        </View>
        <Icon name="chevron_right" size={22} color={p.sub} />
      </PressCard>
    </View>
  );
}

/**
 * Quick Wins: review cards due and mistakes to fix (each only when there are some), the Daily Trial, the boss quiz (until the
 * day is done, when it moves up as the bonus round), and the Weekly League for students who joined it.
 */
export function QuickWins({ due, mistakes, bossXp, showBoss }: { due: number; mistakes: number; bossXp: number; showBoss: boolean }) {
  const router = useRouter();
  const t = useT();
  const p = hp();
  const trialDone = useLabStore((s) => dayFor(labStateOf(s), dayKey()).trialDone);
  const joined = useSettingsStore((s) => s.leagueJoined);
  return (
    <View style={{ gap: 10 }}>
      <SectionTitle title={t('hx.wins.title')} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingBottom: 4 }}>
        {due > 0 ? (
          <WinTile icon="event_repeat" art="review-cards" tile={p.blueTint} ink={p.onBlueTint} count={{ label: String(due) }} title={t('hx.wins.review')} line={t('hx.wins.reviewLine', { n: due })} onPress={() => router.push('/revise' as never)} />
        ) : null}
        {mistakes > 0 ? (
          <WinTile
            icon="fact_check"
            art="mistakes"
            tile={p.roseBg}
            ink={p.roseInk}
            count={{ label: String(mistakes) }}
            title={t('hx.wins.mistakes')}
            line={mistakes === 1 ? t('hx.wins.mistakeLine1') : t('hx.wins.mistakesLine', { n: mistakes })}
            onPress={() => router.push('/mistakes' as never)}
          />
        ) : null}
        <WinTile
          icon="science"
          art="daily-trial"
          tile={p.mintBg}
          ink={p.mintInk}
          count={trialDone ? { label: t('hx.quest.done'), small: true } : { label: t('hx.wins.new'), small: true }}
          title={t('home.trial.title')}
          line={trialDone ? t('hx.wins.trialDone') : t('hx.wins.trialReady')}
          onPress={() => router.push('/study-tools/trial' as never)}
        />
        {showBoss ? <BossTile xp={bossXp} onPress={() => router.push('/quiz')} /> : null}
        {joined ? <LeagueRow /> : null}
      </View>
    </View>
  );
}

/** The student's subjects: the subject's picture, the last topic and the progress; a tap opens Ollie on that subject. */
export function SubjectCards() {
  const router = useRouter();
  const t = useT();
  const p = hp();
  const profile = useAcademicProfile();
  const history = useTopicPractice((s) => s.history);
  const cards = useMemo(() => subjectCards(profile, Object.values(history)), [profile, history]);
  if (cards.length === 0) return null;
  const open = (id: string) => {
    useTutorStore.getState().setOptions(profile.path, { subject: id });
    router.push('/tutor' as never);
  };
  return (
    <View style={{ gap: 10 }}>
      <SectionTitle title={t('hx.subjects.title')} action={{ label: t('hx.subjects.all'), onPress: () => router.navigate('/(tabs)/learn' as never) }} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 4, gap: 12 }}>
        {cards.map((c) => {
          const color = (c.key && (subjectColors as Record<string, { color: string }>)[c.key]?.color) || HOME.blue;
          const name = getSubject(c.id)?.name ?? c.name;
          const line = c.lastTopic ?? t('home.subjects.new');
          const art = subjectArt(c.id);
          return (
            <PressCard key={c.id} label={`${name}, ${line}`} onPress={() => open(c.id)} style={{ ...cardStyle(20), width: 152, padding: 10, gap: 10 }}>
              {/* The subject's picture, large, on the card itself. */}
              <View style={{ height: 88, alignItems: 'center', justifyContent: 'center' }}>
                {art ? (
                  <Image source={art} contentFit="contain" style={{ width: 72, height: 72 }} accessibilityIgnoresInvertColors />
                ) : (
                  <View style={{ width: 52, height: 52, borderRadius: 16, backgroundColor: color, boxShadow: `0 3px 0 0 ${shade(color)}`, alignItems: 'center', justifyContent: 'center' }}>
                    <Icon name={c.icon ?? 'menu_book'} size={28} color="#ffffff" />
                  </View>
                )}
              </View>
              <View style={{ gap: 2, paddingHorizontal: 2 }}>
                {/* Two lines for long names ("Pure Mathematics with Mechanics"), kept on every card so the cards line up. */}
                <Text variant="body-md" weight="800" numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.75} style={{ fontSize: 16, lineHeight: 21, minHeight: 42, color: p.text, textAlign: 'center' }}>
                  {c.name}
                </Text>
                {/* Two lines kept for every card, so the bars line up whatever each subject says. */}
                <Text variant="label-md" weight="700" numberOfLines={2} style={{ fontSize: 12, lineHeight: 16, minHeight: 32, color: p.sub, textAlign: 'center' }}>
                  {line}
                </Text>
              </View>
              <View style={{ paddingHorizontal: 2, paddingBottom: 2 }}>
                <ProgressBar value={c.progress !== null ? Math.round(c.progress * 100) : 0} height={6} trackColor={p.track} color={color} />
              </View>
            </PressCard>
          );
        })}
      </ScrollView>
    </View>
  );
}

/** Quick Power-Ups: short things to do next, each with its subject, what it pays and how long it takes. */
export function PowerUps({ items, onOpen }: { items: Recommendation[]; onOpen: (r: Recommendation) => void }) {
  const t = useT();
  const p = hp();
  if (items.length === 0) return null;
  return (
    <View style={{ gap: 10 }}>
      <SectionTitle title={t('home.powerUps')} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 4, gap: 12 }}>
        {items.map((r) => (
          <PressCard
            key={r.id}
            label={t('home.recA11y', { subject: r.subject, title: r.title, n: r.minutes, extra: r.xp ? t('home.recUpTo', { xp: r.xp }) : r.tag })}
            onPress={() => onOpen(r)}
            style={{ ...cardStyle(18), width: 210, padding: 12, gap: 8 }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <Text variant="label-sm" weight="800" numberOfLines={1} style={{ flexShrink: 1, fontSize: 11, lineHeight: 14, letterSpacing: 0.88, color: r.fg, textTransform: 'uppercase' }}>
                {r.subject}
              </Text>
              {r.xp ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 1, paddingVertical: 3, paddingLeft: 4, paddingRight: 8, borderRadius: 999, backgroundColor: HOME.gold }}>
                  <Icon name="bolt" size={15} color={HOME.onGold} />
                  <Text variant="label-md" weight="900" style={{ fontSize: 12, lineHeight: 16, color: HOME.onGold }}>{`+${r.xp} XP`}</Text>
                </View>
              ) : (
                <View style={{ paddingVertical: 3, paddingHorizontal: 8, borderRadius: 999, backgroundColor: p.roseBg }}>
                  <Text variant="label-md" weight="900" numberOfLines={1} style={{ fontSize: 12, lineHeight: 16, color: p.roseInk }}>
                    {r.tag}
                  </Text>
                </View>
              )}
            </View>
            <Text variant="body-md" weight="800" numberOfLines={2} style={{ fontSize: 15, lineHeight: 20, color: p.text }}>
              {r.title}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Icon name="schedule" size={16} color={p.sub} />
              <Text variant="label-md" weight="700" style={{ fontSize: 12, lineHeight: 16, color: p.sub }}>{`${r.minutes} min`}</Text>
            </View>
          </PressCard>
        ))}
      </ScrollView>
    </View>
  );
}

/** Professor Ollie as a round button floating above the tab bar: one tap to the tutor. */
export function AskOllieFab() {
  const router = useRouter();
  const t = useT();
  const p = hp();
  return (
    <View pointerEvents="box-none" style={{ alignItems: 'flex-end', paddingRight: 16, paddingBottom: 12 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={t('hx.ask')} onPressIn={() => haptic.tap()} onPress={() => router.push('/tutor' as never)} hitSlop={6}>
        {({ pressed }) => (
          <View style={{ width: 60, height: 60, borderRadius: 999, borderWidth: 3, borderColor: p.card, backgroundColor: p.tertBg, overflow: 'hidden', boxShadow: pressed ? 'none' : `0 4px 0 0 ${p.tertLine}`, transform: [{ translateY: pressed ? 4 : 0 }] }}>
            <Image source={images.tutorAvatar} contentFit="cover" style={{ width: '100%', height: '100%' }} accessibilityIgnoresInvertColors />
          </View>
        )}
      </Pressable>
    </View>
  );
}
