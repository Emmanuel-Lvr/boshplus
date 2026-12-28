import { useRouter } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { Alert, Pressable, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Polygon, Stop } from 'react-native-svg';

import { pathInfo } from '@/academic';
import { isLoginExpired } from '@/auth/reauth';
import { images } from '@/assets';
import { Btn, K, Rise, T, Toggle, kp } from '@/components/kit';
import { Pop } from '@/components/home/HomeFx';
import { Fly, Roll } from '@/components/home/Moments';
import { Screen } from '@/components/layout/Screen';
import { MascotImage } from '@/components/ollie/MascotImage';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { GameIcon } from '@/components/ui/GameIcon';
import { ALL_COURSES, leagueApi, type LeagueBoard, type LeagueRow } from '@/league/api';
import { xpText } from '@/league/format';
import { useBoard } from '@/league/useBoard';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { leagueResultKey } from '@/lib/new-moments';
import { addDays, dayKey } from '@/lib/progress';
import { showMoment } from '@/components/moments/host';
import { useAppMoments } from '@/store/appMoments';
import { syncNow, waitForSync } from '@/sync';
import { useAcademicPath } from '@/store/academic';
import { useCommunityMoments } from '@/store/communityMoments';
import { useSettingsStore } from '@/store/settings';

import { freshAt } from './CommunityMoments';
import { type CommunityTab } from './CommunitySwitch';
import { PostSkeleton, useReauth } from './parts';
import { Face, SquareHeader, SquareTabs } from './Square';
import { OfflinePanel, SignedOutPanel } from './SquareStates';

const ordinal = (n: number) => {
  if (useSettingsStore.getState().language === 'fr') return n === 1 ? '1er' : `${n}e`;
  return `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'}`;
};

/** "1–7 Dec" or "29 Nov–5 Dec" for the board's week (its first and last day keys). */
export function weekDates(from: string, to: string, language: string): string {
  const locale = language === 'fr' ? 'fr-FR' : 'en-GB';
  const a = new Date(`${from}T12:00:00`);
  const b = new Date(`${to}T12:00:00`);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return '';
  const month = (d: Date) => d.toLocaleDateString(locale, { month: 'short' }).replace('.', '');
  return a.getMonth() === b.getMonth() ? `${a.getDate()}–${b.getDate()} ${month(b)}` : `${a.getDate()} ${month(a)}–${b.getDate()} ${month(b)}`;
}

/** The small caps line above a board: the course and the week's dates. */
function WeekTag({ cohort, board, color }: { cohort: string; board: LeagueBoard; color: string }) {
  const t = useT();
  const language = useSettingsStore((s) => s.language);
  return (
    <T w="800" size={11} lh={14} color={color} style={{ letterSpacing: 0.8, textTransform: 'uppercase' }}>
      {t('sq.leagueTag', { course: cohort, dates: weekDates(board.week.from, board.week.to, language) })}
    </T>
  );
}

/* ------------------------------------------------------------------ board F: the podium's moment */

/** Board F's timings, in ms after the moment starts: each block rises, then its student drops on, then the crown. */
const RISE_AT: Record<1 | 2 | 3, number> = { 3: 0, 2: 150, 1: 300 };
const CROWN_AT = 1300;

/** A block that rises from the floor with an overshoot (`at` ms from now), or just stands there. `drop`: falls in from above. */
function Rising({ at, children, drop }: { at: number | null; children: ReactNode; drop?: boolean }) {
  const v = useSharedValue(at === null ? 1 : 0);
  useEffect(() => {
    if (at === null) return;
    v.value = 0;
    v.value = withDelay(at, withSequence(withTiming(1.1, { duration: 300, easing: Easing.out(Easing.quad) }), withTiming(0.96, { duration: 110 }), withTiming(1, { duration: 120 })));
  }, [at, v]);
  const anim = useAnimatedStyle(() =>
    drop
      ? { opacity: Math.min(1, v.value * 2), transform: [{ translateY: -60 * (1 - Math.min(1, v.value)) }, { scaleX: Math.max(1, v.value) }, { scaleY: 2 - Math.max(1, v.value) }] }
      : { transform: [{ scaleY: Math.max(0.001, v.value) }] },
  );
  return <Animated.View style={[{ alignSelf: 'stretch', alignItems: 'center', transformOrigin: 'bottom' }, anim]}>{children}</Animated.View>;
}

const CONFETTI = [0, 45, 90, 135, 180, 225, 270, 315].map((a, i) => ({ a, d: [90, 80, 96, 70, 60, 76, 96, 82][i], color: [K.gold, K.blue, K.mint, '#ff5c9e', K.gold, K.violet, K.mint, '#ff5c9e'][i] }));

/** The crown drops on to first place from above and lands with a squash, with a burst of confetti. */
function CrownDrop({ at }: { at: number | null }) {
  const v = useSharedValue(at === null ? 1 : 0);
  useEffect(() => {
    if (at === null) return;
    v.value = 0;
    v.value = withDelay(at, withSequence(withTiming(1, { duration: 320, easing: Easing.in(Easing.quad) }), withTiming(1.22, { duration: 90 }), withTiming(0.94, { duration: 110 }), withTiming(1, { duration: 120 })));
  }, [at, v]);
  const anim = useAnimatedStyle(() => {
    const x = v.value;
    if (x <= 1) return { opacity: x === 0 ? 0 : 1, transform: [{ translateY: -200 * (1 - x) }, { rotate: `${-22 * (1 - x)}deg` }] };
    return { opacity: 1, transform: [{ scaleX: x }, { scaleY: 2 - x }] };
  });
  return (
    <View style={{ height: 24, marginBottom: -6, alignItems: 'center', zIndex: 1 }}>
      <Animated.View style={[{ transformOrigin: 'bottom' }, anim]}>
        <ArtIcon name="ui-crown" size={30} />
      </Animated.View>
      {at !== null ? (
        <View pointerEvents="none" style={{ position: 'absolute', left: '50%', top: 22, width: 0, height: 0 }}>
          {CONFETTI.map((c, i) => (
            <Fly key={i} at={at + 380} dx={Math.sin((c.a * Math.PI) / 180) * c.d} dy={-Math.cos((c.a * Math.PI) / 180) * c.d} spin={200} duration={700}>
              <View style={{ width: 8, height: 14, borderRadius: 3, backgroundColor: c.color }} />
            </Fly>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** A shine that runs once across the gold block. */
function Glint({ at }: { at: number }) {
  const v = useSharedValue(0);
  useEffect(() => {
    v.value = 0;
    v.value = withDelay(at, withTiming(1, { duration: 650, easing: Easing.inOut(Easing.quad) }));
  }, [at, v]);
  const anim = useAnimatedStyle(() => ({ opacity: v.value > 0 && v.value < 1 ? 1 : 0, transform: [{ translateX: -40 + 200 * v.value }, { skewX: '-20deg' }] }));
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: 0, bottom: 0, left: 0, width: 24, backgroundColor: 'rgba(255,255,255,0.55)' }, anim]} />;
}

/** A spotlight from above that swings across the podium and settles on first place. */
function Spotlight({ at }: { at: number }) {
  const r = useSharedValue(-38);
  const o = useSharedValue(0);
  useEffect(() => {
    r.value = -38;
    r.value = withDelay(at, withSequence(withTiming(30, { duration: 380, easing: Easing.inOut(Easing.quad) }), withTiming(0, { duration: 380, easing: Easing.out(Easing.quad) })));
    o.value = 0;
    o.value = withDelay(at, withSequence(withTiming(1, { duration: 200 }), withTiming(1, { duration: 2000 }), withTiming(0, { duration: 600 })));
  }, [at, r, o]);
  const anim = useAnimatedStyle(() => ({ opacity: o.value, transform: [{ rotate: `${r.value}deg` }] }));
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: '50%', top: -40, width: 240, height: 320, marginLeft: -120, transformOrigin: 'top' }, anim]}>
      <Svg width={240} height={320}>
        <Defs>
          <LinearGradient id="spot" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#FFC93C" stopOpacity={0.55} />
            <Stop offset="1" stopColor="#FFC93C" stopOpacity={0.04} />
          </LinearGradient>
        </Defs>
        <Polygon points="110,0 130,0 240,320 0,320" fill="url(#spot)" />
      </Svg>
    </Animated.View>
  );
}

/* ------------------------------------------------------------------ board 5: the podium */

/** One of the top three: picture, name, then a block as high as the place with the rank and XP on it. First wears the crown. */
function PodiumColumn({ row, place, at }: { row: LeagueRow | undefined; place: 1 | 2 | 3; at: number | null }) {
  const t = useT();
  const p = kp();
  const first = place === 1;
  const height = first ? 80 : place === 2 ? 58 : 44;
  return (
    <View accessible accessibilityLabel={row ? `${ordinal(place)}: ${row.name}, ${xpText(row.xp)}` : `${ordinal(place)}: ${t('league.openSpot')}`} style={{ flex: 1, minWidth: 0, alignItems: 'center', gap: 4, opacity: row ? 1 : 0.5 }}>
      {first ? <CrownDrop at={at === null ? null : at + CROWN_AT} /> : null}
      <Rising at={at === null ? null : at + RISE_AT[place] + 330} drop>
        <View style={{ alignItems: 'center', gap: 4 }}>
          {row ? (
            <Face name={row.name} avatar={row.avatar} size={first ? 58 : 50} ring={first ? K.gold : p.heroSub} />
          ) : (
            <View style={{ width: first ? 58 : 50, height: first ? 58 : 50, borderRadius: 999, borderWidth: 3, borderColor: p.heroSub, backgroundColor: 'rgba(255,255,255,0.16)' }} />
          )}
          <T w="900" size={13} lh={17} color="#ffffff" numberOfLines={1}>
            {row ? row.name : t('league.openSpot')}
          </T>
        </View>
      </Rising>
      <Rising at={at === null ? null : at + RISE_AT[place]}>
        <View style={{ alignSelf: 'stretch', height, borderTopLeftRadius: 12, borderTopRightRadius: 12, backgroundColor: first ? K.gold : 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
          <T w="900" size={first ? 22 : place === 2 ? 20 : 18} lh={first ? 26 : 24} color={first ? K.ink : '#ffffff'}>
            {String(place)}
          </T>
          {row ? (
            <T w={first ? '900' : '800'} size={11} lh={14} color={first ? K.ink : p.heroSub}>
              {xpText(row.xp)}
            </T>
          ) : null}
          {first && at !== null ? <Glint at={at + CROWN_AT + 500} /> : null}
        </View>
      </Rising>
    </View>
  );
}

function Podium({ rows, board, cohort, at }: { rows: LeagueRow[]; board: LeagueBoard; cohort: string; at: number | null }) {
  const t = useT();
  const p = kp();
  return (
    <View accessibilityLabel={t('league.thisWeek')} style={{ paddingTop: 14, paddingHorizontal: 14, gap: 10, borderRadius: 22, backgroundColor: p.hero, boxShadow: `0 5px 0 0 ${p.heroEdge}`, overflow: 'hidden' }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
        <WeekTag cohort={cohort} board={board} color={K.gold} />
        <T w="800" size={12} lh={16} color={p.heroSub}>
          {t('sq.endsSunday')}
        </T>
      </View>
      <View accessibilityRole="list" style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
        {at !== null ? <Spotlight at={at + 650} /> : null}
        <PodiumColumn row={rows[1]} place={2} at={at} />
        <PodiumColumn row={rows[0]} place={1} at={at} />
        <PodiumColumn row={rows[2]} place={3} at={at} />
      </View>
    </View>
  );
}

/* ------------------------------------------------------------------ board 5: you, and the rest of the board */

/** Where you stand: your rank, face and XP, a bar to the student ahead and what it takes to pass them. Board E's flag pops here. */
function YouCard({ board, climb }: { board: LeagueBoard; climb: { from: number; to: number; at: number } | null }) {
  const t = useT();
  const p = kp();
  const you = board.you;
  if (!you) return null;
  const above = you.above;
  const gap = above ? above.xp - you.xp + 1 : 0;
  const pct = above && above.xp > 0 ? Math.min(100, Math.round((you.xp / above.xp) * 100)) : 100;
  return (
    <View accessible accessibilityLabel={you.rank ? t('sq.youA11y', { rank: you.rank, xp: you.xp }) : t('sq.notRanked')} style={{ gap: 8, padding: 14, borderRadius: 20, backgroundColor: p.card, borderWidth: 2, borderColor: K.blue, boxShadow: '0 4px 0 0 #bbc3ff' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: p.tint, alignItems: 'center', justifyContent: 'center' }}>
          <Roll
            from={String(climb?.from ?? you.rank ?? '–')}
            to={String(you.rank ?? '–')}
            at={climb ? climb.at + 300 : null}
            height={22}
            render={(v) => (
              <T w="900" size={16} lh={22} color={p.primary}>
                {v}
              </T>
            )}
          />
        </View>
        <Face name={you.name} avatar={you.avatar} size={36} />
        <T w="900" size={15} lh={20} style={{ flex: 1 }}>
          {t('sq.you')}
        </T>
        {climb ? (
          <Pop delay={climb.at + 760}>
            <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 4, paddingLeft: 4, paddingRight: 10, borderRadius: 999, backgroundColor: K.mint, boxShadow: `0 3px 0 0 ${K.mintEdge}` }}>
              <ArtIcon name="ui-flag" size={20} />
              <T w="900" size={11} lh={14} color="#052e16" style={{ textTransform: 'uppercase', letterSpacing: 0.4 }}>
                {climb.from - climb.to === 1 ? t('lg.moment.up1') : t('lg.moment.up', { n: climb.from - climb.to })}
              </T>
            </View>
          </Pop>
        ) : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <GameIcon name="bolt" size={22} />
          <T w="900" size={15} lh={20}>
            {you.xp.toLocaleString('en-US')}
          </T>
        </View>
      </View>
      {above ? (
        <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: pct }} style={{ height: 10, borderRadius: 999, backgroundColor: p.halo, overflow: 'hidden' }}>
          <View style={{ width: `${pct}%`, height: '100%', borderRadius: 999, backgroundColor: K.gold }} />
        </View>
      ) : null}
      <T w={above ? '900' : '700'} size={13} lh={18} color={above ? p.text : p.sub}>
        {above ? t('sq.toPass', { gap, name: above.name }) : you.rank === 1 ? t('sq.topOfBoard') : t('sq.notRanked')}
      </T>
    </View>
  );
}

/** One student further down: rank, face, name and level, XP. */
function BoardRow({ row, crown }: { row: LeagueRow; crown?: boolean }) {
  const t = useT();
  const p = kp();
  return (
    <View accessible accessibilityLabel={`${row.rank}. ${row.name}, ${row.course ? `${pathInfo(row.course).short}, ` : ''}${t('league.level', { n: row.level })}, ${xpText(row.xp)}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 14, backgroundColor: p.card }}>
      {crown ? (
        <ArtIcon name="ui-crown" size={24} />
      ) : (
        <T w="900" size={14} lh={18} color={p.sub} center style={{ width: 24 }}>
          {String(row.rank)}
        </T>
      )}
      <Face name={row.name} avatar={row.avatar} size={32} />
      <T w="800" size={14} lh={19} numberOfLines={1} style={{ flex: 1 }}>
        {row.name}
        {crown ? '' : <T size={11} lh={14} color={p.sub}>{`  ${row.course ? `${pathInfo(row.course).short} · ` : ''}LV ${row.level}`}</T>}
      </T>
      <T w="900" size={14} lh={19}>
        {crown ? xpText(row.xp) : row.xp.toLocaleString('en-US')}
      </T>
    </View>
  );
}

/* ------------------------------------------------------------------ boards 6 and 8 */

/** Board 6: not in the League yet. What it is, and the button to join. */
function JoinCard({ board, cohort, busy, onJoin }: { board: LeagueBoard; cohort: string; busy: boolean; onJoin: () => void }) {
  const t = useT();
  const p = kp();
  const bullets = [
    { icon: <GameIcon name="bolt" size={26} />, text: t('sq.race1') },
    { icon: <ArtIcon name="ui-flag" size={26} />, text: t('sq.race2') },
    { icon: <ArtIcon name="icon-safe" size={26} />, text: t('sq.race3') },
  ];
  return (
    <View style={{ alignItems: 'center', gap: 8, paddingVertical: 18, paddingHorizontal: 16, borderRadius: 24, backgroundColor: p.card, boxShadow: `0 4px 0 0 ${p.line}` }}>
      <MascotImage source={images.trophy} contentFit="contain" style={{ width: 140, height: 140 }} accessibilityLabel="Professor Ollie holding a trophy" />
      <WeekTag cohort={cohort} board={board} color={p.primary} />
      <T w="900" size={24} lh={30} center accessibilityRole="header">
        {t('sq.raceTitle')}
      </T>
      <View style={{ alignSelf: 'stretch', gap: 8 }}>
        {bullets.map((b) => (
          <View key={b.text} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            {b.icon}
            <T size={14} lh={20} style={{ flex: 1 }}>
              {b.text}
            </T>
          </View>
        ))}
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={busy ? t('league.joining') : t('sq.join')} disabled={busy} onPressIn={() => haptic.tap()} onPress={onJoin} style={{ alignSelf: 'stretch', marginTop: 6 }}>
        {({ pressed }) => (
          <View style={{ height: 56, borderRadius: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: K.gold, opacity: busy ? 0.6 : 1, boxShadow: pressed ? 'none' : `0 5px 0 0 ${K.goldEdge}`, transform: [{ translateY: pressed ? 5 : 0 }] }}>
            <ArtIcon name="alert-league" size={26} />
            <T w="900" size={16} lh={20} color={K.ink}>
              {busy ? t('league.joining') : t('sq.join')}
            </T>
          </View>
        )}
      </Pressable>
    </View>
  );
}

/** Board 8: a new week, nobody on the board yet. */
function NewWeekCard({ board, cohort, onStart }: { board: LeagueBoard; cohort: string; onStart: () => void }) {
  const t = useT();
  const p = kp();
  const dashed = (h: number, gold?: boolean, label?: string) => (
    <View style={{ flex: 1, height: h, borderTopLeftRadius: 12, borderTopRightRadius: 12, borderWidth: 2, borderStyle: 'dashed', borderColor: gold ? K.gold : p.field, backgroundColor: gold ? '#fff8e6' : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
      {gold ? (
        <ArtIcon name="ui-crown" size={34} />
      ) : (
        <T w="900" size={18} lh={22} color={p.mute}>
          {label}
        </T>
      )}
    </View>
  );
  return (
    <View style={{ alignItems: 'center', gap: 10, paddingVertical: 22, paddingHorizontal: 18, borderRadius: 24, backgroundColor: p.card, boxShadow: `0 4px 0 0 ${p.line}` }}>
      <View style={{ width: 220, flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
        {dashed(54, false, '2')}
        {dashed(80, true)}
        {dashed(42, false, '3')}
      </View>
      <WeekTag cohort={cohort} board={board} color={p.primary} />
      <T w="900" size={24} lh={30} center accessibilityRole="header">
        {t('sq.newWeek')}
      </T>
      <T size={15} lh={22} color={p.sub} center>
        {t('sq.newWeekBody')}
      </T>
      <View style={{ alignSelf: 'stretch', marginTop: 6 }}>
        <Btn label={t('sq.startLesson')} trailingIcon="arrow_forward" onPress={onStart} />
      </View>
    </View>
  );
}

/* ------------------------------------------------------------------ which board */

/** Two pills over the board: your own course, or every course together. */
function ScopeSwitch({ scope, cohort, onChange }: { scope: 'course' | 'all'; cohort: string; onChange: (next: 'course' | 'all') => void }) {
  const t = useT();
  const p = kp();
  const pills = [
    { key: 'course' as const, label: cohort, icon: 'alert-league' as const },
    { key: 'all' as const, label: t('lg.scope.all'), icon: 'explore-world' as const },
  ];
  return (
    <View accessibilityLabel={t('lg.scope.a11y')} style={{ flexDirection: 'row', gap: 8, padding: 4, borderRadius: 999, backgroundColor: p.halo }}>
      {pills.map((pill) => {
        const on = scope === pill.key;
        return (
          <Pressable
            key={pill.key}
            accessibilityRole="button"
            accessibilityLabel={pill.label}
            accessibilityState={{ selected: on }}
            onPressIn={() => haptic.tap()}
            onPress={() => onChange(pill.key)}
            style={{ flex: 1, height: 40, borderRadius: 999, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: on ? p.card : 'transparent', boxShadow: on ? `0 2px 0 0 ${p.line}` : 'none' }}
          >
            <ArtIcon name={pill.icon} size={22} />
            <T w="900" size={14} lh={18} color={on ? p.text : p.sub}>
              {pill.label}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}

/* ------------------------------------------------------------------ the tab */

export function LeagueView({ onSwitch }: { onSwitch: (v: CommunityTab) => void }) {
  const router = useRouter();
  const t = useT();
  const p = kp();
  const path = useAcademicPath();
  // Your course's board, or every course together (handy while each course has only a few students).
  const [scope, setScope] = useState<'course' | 'all'>('course');
  const cohort = scope === 'all' ? t('lg.scope.all') : pathInfo(path).short;
  const joined = useSettingsStore((s) => s.leagueJoined);
  const setJoined = useSettingsStore((s) => s.setLeagueJoined);
  const { status, board, error, refresh, reload } = useBoard(scope === 'all' ? ALL_COURSES : path);
  const [busy, setBusy] = useState(false);
  const reauth = useReauth();

  /** Joins or leaves, then waits for the account to hear about it so the board is right when it reloads. */
  async function choose(next: boolean) {
    setBusy(true);
    setJoined(next);
    syncNow();
    await waitForSync(8000);
    refresh();
    setBusy(false);
  }

  function confirmLeave() {
    Alert.alert(t('league.leaveTitle'), t('league.leaveBody'), [
      { text: t('league.stay'), style: 'cancel' },
      { text: t('league.leave'), style: 'destructive', onPress: () => void choose(false) },
    ]);
  }

  const rows = board?.rows ?? [];
  const signedOut = status === 'error' && !!error && isLoginExpired(error);

  // Board E: you passed someone since you last looked at this week's board. Board F: the podium's crown moment, once a day.
  const calm = useReducedMotion();
  const today = dayKey();
  const ready = status === 'ready' && !!board;
  const weekKey = board ? `${scope === 'all' ? ALL_COURSES : path}:${board.week.number}` : null;
  const myRank = joined ? (board?.you?.rank ?? null) : null;
  const seenRank = useCommunityMoments((s) => (weekKey ? s.ranks[weekKey] : undefined));
  const podiumDay = useCommunityMoments((s) => s.podiumDay);
  const climbKey = ready && weekKey && myRank ? `${weekKey}:${myRank}` : null;
  const [climbFor, setClimbFor] = useState<string | null>(null);
  const [climb, setClimb] = useState<{ from: number; to: number; at: number } | null>(null);
  if (climbKey !== climbFor) {
    setClimbFor(climbKey);
    setClimb(climbKey && myRank && seenRank !== undefined && myRank < seenRank && !calm ? { from: seenRank, to: myRank, at: freshAt(600) } : null);
  }
  const podiumKey = ready && rows.length > 0 ? today : null;
  const [crownFor, setCrownFor] = useState<string | null>(null);
  const [crown, setCrown] = useState<number | null>(null);
  if (podiumKey !== crownFor) {
    setCrownFor(podiumKey);
    setCrown(podiumKey && podiumDay !== today && !calm ? freshAt(350) : null);
  }
  useEffect(() => {
    const moments = useCommunityMoments.getState();
    if (weekKey && myRank && seenRank !== myRank) moments.setRank(weekKey, myRank);
    if (podiumKey && podiumDay !== podiumKey) moments.setPodiumDay(podiumKey);
  }, [weekKey, myRank, seenRank, podiumKey, podiumDay]);

  // Last week's final place (canvas "BoshPlus new animation moments", board 6): once, on the first visit of a new week, for a
  // student on the board. The server works it out from the same daily XP the board uses (kept 30 days).
  const language = useSettingsStore((s) => s.language);
  const lastWeekFrom = ready && joined && board ? addDays(board.week.from, -7) : null;
  useEffect(() => {
    if (!lastWeekFrom) return;
    const key = leagueResultKey(path, lastWeekFrom);
    if (useAppMoments.getState().seen.includes(key)) return;
    let live = true;
    leagueApi
      .board(path, 'last')
      .then((last) => {
        if (!live) return;
        useAppMoments.getState().markSeen(key);
        const rank = last.you?.rank;
        if (!last.you || !rank) return;
        showMoment({ kind: 'league', props: { rank, total: last.total, xp: last.you.xp, course: cohort, ordinal: ordinal(rank) } });
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [lastWeekFrom, path, cohort, language]);

  const others = rows.slice(3).filter((r) => !r.mine);

  return (
    <Screen tabBar={false} bottomPad={40}>
      <View style={{ paddingHorizontal: 16, paddingTop: 14, gap: 12 }}>
        <SquareHeader title={t('fo.title')} onBack={() => (router.canGoBack() ? router.back() : router.replace('/profile'))} />
        {signedOut ? null : <SquareTabs active="league" onChange={onSwitch} />}
        {signedOut ? null : <ScopeSwitch scope={scope} cohort={pathInfo(path).short} onChange={setScope} />}

        {status === 'loading' ? (
          <>
            <PostSkeleton />
            <PostSkeleton />
          </>
        ) : null}

        {signedOut ? <SignedOutPanel onSignIn={reauth} /> : null}
        {status === 'error' && error && !signedOut ? <OfflinePanel offline={error.status === 0} message={error.message} onRetry={reload} /> : null}

        {ready && board && rows.length === 0 ? (
          joined ? (
            <>
              <NewWeekCard board={board} cohort={cohort} onStart={() => router.push('/learn')} />
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 18, backgroundColor: p.card, boxShadow: `0 3px 0 0 ${p.line}` }}>
                <GameIcon name="local_fire_department" size={36} />
                <T size={14} lh={20} color={p.sub} style={{ flex: 1 }}>
                  <T w="900" size={14} lh={20}>
                    {t('sq.xpTipBold')}
                  </T>
                  {t('sq.xpTipRest')}
                </T>
              </View>
            </>
          ) : (
            <JoinCard board={board} cohort={cohort} busy={busy} onJoin={() => void choose(true)} />
          )
        ) : null}

        {ready && board && rows.length > 0 && !joined ? (
          <>
            <JoinCard board={board} cohort={cohort} busy={busy} onJoin={() => void choose(true)} />
            <T w="800" size={11} lh={14} color={p.sub} style={{ letterSpacing: 0.8, textTransform: 'uppercase' }}>
              {board.total === 1 ? t('sq.boardSoFarOne') : t('sq.boardSoFar', { n: board.total })}
            </T>
            <View style={{ gap: 6 }}>
              {rows.slice(0, 5).map((r, i) => (
                <BoardRow key={`${r.rank}-${r.name}-${i}`} row={r} crown={i === 0} />
              ))}
            </View>
          </>
        ) : null}

        {ready && board && rows.length > 0 && joined ? (
          <>
            <Rise>
              <Podium rows={rows} board={board} cohort={cohort} at={crown} />
            </Rise>
            <YouCard board={board} climb={climb} />
            {others.length > 0 ? (
              <View accessibilityLabel={t('league.thisWeek')} style={{ gap: 6 }}>
                {others.map((r, i) => (
                  <BoardRow key={`${r.rank}-${r.name}-${i}`} row={r} />
                ))}
              </View>
            ) : null}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 16, backgroundColor: p.halo }}>
              <ArtIcon name="icon-safe" size={28} />
              <T size={13} lh={18} color={p.sub} style={{ flex: 1 }}>
                <T w="900" size={13} lh={18}>
                  {t('sq.showMe')}
                </T>
                {` ${t('sq.showMeBody')}`}
              </T>
              <Toggle on={joined} disabled={busy} label={t('league.visibleA11y')} onChange={(next) => (next ? void choose(true) : confirmLeave())} />
            </View>
          </>
        ) : null}
      </View>
    </Screen>
  );
}
