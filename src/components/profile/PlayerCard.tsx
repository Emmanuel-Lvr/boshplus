import { Image } from 'expo-image';
import { useRef, useState, type ReactNode } from 'react';
import { Pressable, View, type LayoutChangeEvent } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { images } from '@/assets';
import { Col, Grid, K, Ms, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { Moves } from '@/components/onboarding/introMotion';
import { StudentAvatar } from '@/components/profile/StudentAvatar';
import { ArtIcon, type ArtName } from '@/components/ui/ArtIcon';
import { LEVEL_TITLES, levelTitle } from '@/data/home';
import { useT, type StringKey } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { xpAtLevel } from '@/lib/progress';
import { RANK_ART, rankArt, type RankTitle } from '@/ranks';

/**
 * The student's player card (canvas "BoshPlus Practice + Profile redesign"): the card built in setup, now filled in. The
 * front has the picture, name, rank, exam and the way to the next level; a tap turns it over to the lifetime numbers and
 * the rank ladder. With Reduce Motion on it simply changes sides.
 */

export interface PlayerCardProps {
  name: string;
  avatar: string | null;
  level: number;
  /** XP inside this level, and how much the level takes. */
  xp: number;
  xpForNextLevel: number;
  totalXp: number;
  longestStreak: number;
  lessonsDone: number;
  badges: { earned: number; total: number };
  /** The exam and its date, as chips. */
  chips: string[];
  premium: boolean;
  /** Five friends invited in one month: the picture wears a gold frame. */
  gold?: boolean;
  /** The header colour: the student's exam family, as in setup. */
  color: string;
  onPicture: () => void;
  onPremium: () => void;
}

const num = (n: number) => n.toLocaleString('en-US');
const TURN_IN = 170;
const TURN_OUT = 330;

/** Set through a function, so the React Compiler does not read it as a captured value being changed. */
function setValue<V>(shared: { value: V }, next: V) {
  'worklet';
  shared.value = next;
}

export function PlayerCard(props: PlayerCardProps) {
  const calm = useReducedMotion();
  const [back, setBack] = useState(false);
  const angle = useSharedValue(0);
  const height = useSharedValue(0);
  const measured = useRef(false);
  const busy = useRef(false);

  const swap = () => {
    setBack((b) => !b);
    // The other side comes in from edge-on.
    setValue(angle, -90);
    setValue(angle, withTiming(0, { duration: TURN_OUT, easing: Easing.out(Easing.cubic) }));
    busy.current = false;
  };
  const turn = () => {
    haptic.tap();
    if (calm) {
      setBack((b) => !b);
      return;
    }
    if (busy.current) return;
    busy.current = true;
    setValue(
      angle,
      withTiming(90, { duration: TURN_IN, easing: Easing.in(Easing.quad) }, () => {
        'worklet';
        scheduleOnRN(swap);
      }),
    );
  };
  // The back is taller than the front: what is under the card slides down with it instead of jumping.
  const onLayout = (e: LayoutChangeEvent) => {
    const h = e.nativeEvent.layout.height;
    setValue(height, measured.current && !calm ? withTiming(h, { duration: TURN_OUT, easing: Easing.out(Easing.cubic) }) : h);
    measured.current = true;
  };

  const box = useAnimatedStyle(() => (height.value > 0 ? { height: height.value } : {}));
  // Flat at rest: a 3D transform left on makes iOS redraw the text, and it looks blurry.
  const face = useAnimatedStyle(() => ({ transform: angle.value === 0 ? [] : [{ perspective: 900 }, { rotateY: `${angle.value}deg` }] }));

  return (
    <Col gap={18}>
      <Moves frames={{ rotateX: [18, 0], y: [24, 0], opacity: [0, 1] }} duration={700} perspective={900}>
        <Animated.View style={box}>
          <Animated.View style={face} onLayout={onLayout}>
            {/* The whole card turns on a tap; for a screen reader the button is the line at the bottom. */}
            <Pressable accessible={false} accessibilityRole="none" onPress={turn} style={{ paddingBottom: 6 }}>
              {back ? <Back {...props} onTurn={turn} /> : <Front {...props} onTurn={turn} />}
            </Pressable>
          </Animated.View>
        </Animated.View>
      </Moves>
      {back ? <NextRank level={props.level} totalXp={props.totalXp} /> : null}
    </Col>
  );
}

/** The dashed line at the bottom of each side. */
function TurnLine({ label, color, line, onTurn }: { label: string; color: string; line: string; onTurn: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onTurn} hitSlop={{ top: 4, bottom: 6 }} style={{ height: 38, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
      <View style={{ position: 'absolute', left: 0, right: 0, top: -1, height: 2, overflow: 'hidden' }}>
        <View style={{ height: 4, borderWidth: 1, borderStyle: 'dashed', borderColor: line }} />
      </View>
      <Ms name="sync" size={16} color={color} />
      <T k="lbl" size={12} color={color}>
        {label}
      </T>
    </Pressable>
  );
}

function Chip({ label, gold, onPress }: { label: string; gold?: boolean; onPress?: () => void }) {
  const p = kp();
  const s = soft();
  const body = (
    <View style={{ minHeight: 26, justifyContent: 'center', paddingVertical: 3, paddingHorizontal: 9, borderRadius: 999, backgroundColor: gold ? p.goldBg : s.wash }}>
      <T k="lbl" size={12} color={gold ? p.goldInk : s.ink} numberOfLines={1}>
        {label}
      </T>
    </View>
  );
  if (!onPress) return <View style={{ maxWidth: '100%' }}>{body}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={9}>
      {body}
    </Pressable>
  );
}

function Front({ name, avatar, level, xp, xpForNextLevel, chips, premium, gold, color, onPicture, onPremium, onTurn }: PlayerCardProps & { onTurn: () => void }) {
  const t = useT();
  const p = kp();
  const s = soft();
  const rank = levelTitle(level).title as RankTitle;
  return (
    <View style={{ borderRadius: 24, backgroundColor: p.card, overflow: 'hidden', boxShadow: `0 6px 0 0 ${s.bigLip}` }}>
      <Row between style={{ height: 46, paddingHorizontal: 16, backgroundColor: color }}>
        <T k="tag" size={12} lh={16} w="900" color="#ffffff" style={{ letterSpacing: 2 }}>
          {t('setup.card.title')}
        </T>
        <T k="tag" size={12} lh={16} w="900" color="#ffffff" style={{ letterSpacing: 1.4 }}>
          {t('pf.level', { n: level })}
        </T>
      </Row>
      <Row gap={16} style={{ padding: 16 }}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('avatar.change')} onPress={onPicture} hitSlop={6}>
          <View accessible={gold || undefined} accessibilityLabel={gold ? t('invite.goldFrame') : undefined} style={[{ borderRadius: 999, borderWidth: 4, borderColor: gold ? '#FFC93C' : s.track }, gold ? { boxShadow: '0 0 0 2px #d9a313, 0 4px 0 1px #d9a313' } : null]}>
            <StudentAvatar id={avatar} size={84} />
          </View>
          {gold ? (
            <View style={{ position: 'absolute', left: 0, right: 0, top: -17, alignItems: 'center' }}>
              <ArtIcon name="ui-crown" size={30} />
            </View>
          ) : null}
          <View style={{ position: 'absolute', left: -2, bottom: -2, width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: K.gold, borderWidth: 2, borderColor: p.card }}>
            <Ms name="edit" size={14} color={K.ink} />
          </View>
          <Image source={rankArt(level)} contentFit="contain" style={{ position: 'absolute', right: -8, bottom: -5, width: 38, height: 38 }} accessible={false} accessibilityIgnoresInvertColors />
        </Pressable>
        <Col f1>
          <T k="h2" lh={27} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
            {name}
          </T>
          <T k="sm" w="800" color={s.ink}>
            {t('pf.rank', { title: t(`rank.${rank}` as StringKey) })}
          </T>
          <Row gap={6} wrap style={{ marginTop: 8 }}>
            {chips.map((c) => (
              <Chip key={c} label={c} />
            ))}
            <Chip gold label={premium ? t('profile.premium') : t('profile.freeShort')} onPress={onPremium} />
          </Row>
        </Col>
      </Row>
      <Col gap={6} style={{ paddingHorizontal: 16, paddingBottom: 16 }}>
        <Row between gap={8}>
          <T k="lbl" size={12} color={p.sub}>{`${num(xp)} / ${num(xpForNextLevel)} XP`}</T>
          <T k="lbl" size={12} color={p.sub} style={{ flexShrink: 1 }} numberOfLines={1}>
            {t('profile.xpToLevel', { n: num(Math.max(0, xpForNextLevel - xp)), level: level + 1 })}
          </T>
        </Row>
        <FillBar value={(xp / xpForNextLevel) * 100} height={12} color={K.gold} edge={K.goldEdge} />
      </Col>
      <TurnLine label={t('pf.turnOver')} color={s.ink} line={s.bigLip} onTurn={onTurn} />
    </View>
  );
}

/** A bar that fills from the left when it appears. `value` is 0 to 100. */
export function FillBar({ value, height, color, edge }: { value: number; height: number; color: string; edge?: string }) {
  const pct = Math.max(0, Math.min(100, value));
  return (
    <View style={{ height, borderRadius: 999, backgroundColor: soft().track, overflow: 'hidden' }}>
      <Moves frames={{ scaleX: [0, 1] }} duration={900} delay={400} origin="left" style={{ width: `${pct}%`, height: '100%' }}>
        <View style={[{ flex: 1, borderRadius: 999, backgroundColor: color }, edge ? { boxShadow: `inset 0 -3px 0 0 ${edge}` } : null]} />
      </Moves>
    </View>
  );
}

const PILLS = 4;

function Back({ name, level, totalXp, longestStreak, lessonsDone, badges, onTurn }: PlayerCardProps & { onTurn: () => void }) {
  const t = useT();
  const p = kp();
  const now = LEVEL_TITLES.findIndex((x) => x.title === levelTitle(level).title);
  // Four ranks at a time, with the student's own among them, and how many come after.
  const from = Math.max(0, Math.min(now - 2, LEVEL_TITLES.length - PILLS));
  const more = LEVEL_TITLES.length - PILLS - from;
  const quiet = { backgroundColor: 'rgba(255,255,255,0.12)' };
  return (
    <View style={{ borderRadius: 24, backgroundColor: p.hero, overflow: 'hidden', boxShadow: `0 6px 0 0 ${p.heroEdge}` }}>
      <Row between gap={12} style={{ height: 46, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.14)' }}>
        <T k="tag" size={12} lh={16} w="900" color="#ffffff" numberOfLines={1} style={{ letterSpacing: 1.6, flexShrink: 1 }}>
          {`${name} · ${t('pf.allTime')}`}
        </T>
        <T k="tag" size={12} lh={16} w="900" color={K.gold} style={{ letterSpacing: 1.4 }}>
          {t('pf.level', { n: level })}
        </T>
      </Row>
      <Grid cols={2} gap={10} style={{ padding: 16 }}>
        <Fact art="ui-xp" value={num(totalXp)} label={t('pf.totalXp')} />
        <Fact art="ui-streak" value={t(longestStreak === 1 ? 'pf.day' : 'pf.days', { n: longestStreak })} label={t('pf.bestStreak')} />
        <Fact art="ui-done" value={num(lessonsDone)} label={t('pf.lessonsDone')} />
        <Fact art="ui-trophy" value={t('pf.nOf', { n: badges.earned, total: badges.total })} label={t('pf.badges')} />
      </Grid>
      <Col gap={8} style={{ paddingHorizontal: 16, paddingBottom: 18 }}>
        <T k="tag" color={p.heroSub} style={{ letterSpacing: 1.2 }}>
          {t('pf.ladder')}
        </T>
        <Row gap={4}>
          {LEVEL_TITLES.slice(from, from + PILLS).map((r, i) => {
            const at = from + i;
            const title = t(`rank.${r.title}` as StringKey);
            if (at === now)
              return (
                <Pill key={r.title} style={{ flex: 1.55, height: 36, backgroundColor: '#ffffff', borderWidth: 3, borderColor: K.gold }} color="#2f3a85" label={title} size={12} accessibilityLabel={t('pf.rank', { title })}>
                  <Image source={RANK_ART[r.title as RankTitle]} contentFit="contain" style={{ width: 20, height: 20 }} accessible={false} />
                </Pill>
              );
            return <Pill key={r.title} style={at < now ? { backgroundColor: K.gold } : quiet} color={at < now ? '#3a2b00' : p.heroSub} label={title} />;
          })}
          {more > 0 ? <Pill style={quiet} color={p.heroSub} label={t('pf.moreRanks', { n: more })} /> : null}
        </Row>
      </Col>
      <TurnLine label={t('pf.turnBack')} color={p.heroSub} line="rgba(255,255,255,0.28)" onTurn={onTurn} />
    </View>
  );
}

function Pill({ label, color, style, size = 11, children, accessibilityLabel }: { label: string; color: string; style?: object; size?: number; children?: ReactNode; accessibilityLabel?: string }) {
  return (
    <View accessible accessibilityLabel={accessibilityLabel ?? label} style={[{ flex: 1, minWidth: 0, height: 30, borderRadius: 999, paddingHorizontal: 5, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 3 }, style]}>
      {children}
      <T k="lbl" w="900" size={size} lh={15} color={color} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={1} style={{ flexShrink: 1 }}>
        {label}
      </T>
    </View>
  );
}

function Fact({ art, value, label }: { art: ArtName; value: string; label: string }) {
  return (
    <View accessible accessibilityLabel={`${label}: ${value}`} style={{ borderRadius: 16, padding: 12, gap: 2, backgroundColor: 'rgba(255,255,255,0.08)' }}>
      <ArtIcon name={art} size={30} />
      <T k="num" size={24} lh={30} color="#ffffff" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
        {value}
      </T>
      <T k="tag" color={kp().heroSub}>
        {label}
      </T>
    </View>
  );
}

/** Shown while the card is turned over: Ollie says what the next rank takes. */
function NextRank({ level, totalXp }: { level: number; totalXp: number }) {
  const t = useT();
  const p = kp();
  const next = LEVEL_TITLES.find((r) => r.from > level);
  return (
    <Row gap={12}>
      <Moves frames={{ scale: [0.6, 1.08, 1], opacity: [0, 1, 1] }} duration={420} delay={200} origin="bottom">
        <Image source={images.trophy} contentFit="contain" style={{ width: 84, height: 84 }} accessible={false} />
      </Moves>
      <View style={{ flex: 1, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 18, borderBottomLeftRadius: 4, backgroundColor: p.card, marginBottom: 4, boxShadow: `0 4px 0 0 ${soft().lip}` }}>
        <T size={14} lh={19} w="700" color={p.sub}>
          {next ? t('pf.nextRank', { rank: t(`rank.${next.title}` as StringKey), level: next.from, xp: num(xpAtLevel(next.from) - totalXp) }) : t('pf.topRank')}
        </T>
      </View>
    </Row>
  );
}
