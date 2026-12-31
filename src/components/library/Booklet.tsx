import { Image } from 'expo-image';
import { useEffect, useRef, type ReactNode } from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';

import { images } from '@/assets';
import { SubjectPic, keepNumber } from '@/components/exam-centre/ExamParts';
import { K, Ms, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { useT, type StringKey } from '@/i18n';
import { haptic } from '@/lib/haptics';
import type { LibraryPaper } from '@/library/api';
import { coverOf, mix, OWN_COVER, PATH_LABEL, spineHeight, spineLabel, type Cover, type SpineLook } from '@/library/shelf';
import { isDark } from '@/theme';

/**
 * Exam booklets and the wooden shelf they stand on (canvas "BoshPlus Past Papers redesign"): a spine, a cover seen from the
 * front, a small cover, the finished stamp and the plank. The words on them are part of the drawing, so they keep their size.
 */

export function wood() {
  return isDark() ? { plank: '#a8692f', edge: '#7f4d20', back: '#1a1a2c' } : { plank: '#f0b06a', edge: '#d08a3e', back: '#e9e2ff' };
}

const OUT = Easing.out(Easing.cubic);

/* ------------------------------------------------------------------------------------------------ small drawings */

/** The gold ribbon of the paper being read. */
export const Ribbon = ({ width = 10, height = 26, style }: { width?: number; height?: number; style?: StyleProp<ViewStyle> }) => (
  <View pointerEvents="none" style={[{ width, height }, style]}>
    <Svg width={width} height={height} viewBox="0 0 10 26">
      <Path d="M0 0H10V26L5 19.8 0 26Z" fill="#FFC93C" />
    </Svg>
  </View>
);

export const TickDot = ({ size = 18, color = '#ffffff', ink = '#11803c' }: { size?: number; color?: string; ink?: string }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Circle cx={12} cy={12} r={11} fill={color} />
    <Path d="M7 12.5l3.5 3.5L17 9" fill="none" stroke={ink} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

const StarDot = () => (
  <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: '#4a3700', alignItems: 'center', justifyContent: 'center' }}>
    <Svg width={16} height={16} viewBox="0 0 24 24">
      <Path d="M12 2l3 6.5 7 .8-5.2 4.8 1.4 7L12 17.6 5.8 21.1l1.4-7L2 9.3l7-.8z" fill="#FFC93C" />
    </Svg>
  </View>
);

/** The gold stamp of a finished paper. */
export function Seal({ size = 64, label }: { size?: number; label?: string }) {
  return (
    <View accessible={!!label} accessibilityRole={label ? 'image' : undefined} accessibilityLabel={label} style={{ width: size, height: size, transform: [{ rotate: '-14deg' }] }}>
      <Svg width={size} height={size} viewBox="0 0 64 64">
        <Path d="M32 2l6 5 7.6-2 3.4 7 7.6 2-.4 8L62 28l-4 7 2 7.6-6.8 4L50 54l-8-.4L36 60l-7-4-7.6 2-4-6.8L10 47l.4-8L4 33l4-7-2-7.6 6.8-4L16 7l8 .4z" fill="#FFC93C" />
        <Circle cx={32} cy={32} r={21} fill="none" stroke="#4a3700" strokeWidth={2.5} />
        <Path d="M22 33l7 7 14-15" fill="none" stroke="#4a3700" strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
    </View>
  );
}

/* ------------------------------------------------------------------------------------------------ movement */

/** A booklet dropping onto its shelf, one after another. Only the first time the shelf is seen; still under Reduce Motion. */
export function DropBook({ index, play, children }: { index: number; play: boolean; children: ReactNode }) {
  const calm = useReducedMotion();
  const on = play && !calm;
  const v = useSharedValue(on ? 0 : 1);
  useEffect(() => {
    if (on) v.value = withDelay(260 + index * 70, withTiming(1, { duration: 700, easing: Easing.out(Easing.bounce) }));
  }, [index, on, v]);
  const style = useAnimatedStyle(() => ({ opacity: Math.min(1, v.value * 5), transform: [{ translateY: (v.value - 1) * 96 }] }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

/** One small thud each time `at` goes up: a booklet landing, a stamp hitting it. */
export function Thud({ at, children, style }: { at: number; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const calm = useReducedMotion();
  const v = useSharedValue(0);
  const was = useRef(at);
  useEffect(() => {
    if (at === was.current) return;
    was.current = at;
    if (!calm) v.value = withSequence(withTiming(1, { duration: 170, easing: OUT }), withTiming(-0.35, { duration: 170 }), withTiming(0, { duration: 160 }));
  }, [at, calm, v]);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: 1 + v.value * 0.05 }, { rotate: `${v.value * -2}deg` }] }));
  return <Animated.View style={[style, anim]}>{children}</Animated.View>;
}

/* ------------------------------------------------------------------------------------------------ the shelf */

const LOOK_LABEL: Record<SpineLook, StringKey> = {
  pale: 'shelf.look.pale',
  saving: 'shelf.look.saving',
  saved: 'shelf.look.saved',
  now: 'shelf.look.now',
  done: 'shelf.look.done',
  locked: 'shelf.look.locked',
  closed: 'shelf.look.closed',
};

/** A booklet standing on the shelf, its back to us. Full colour means it is on the phone. */
export function Spine({ paper, look, away, onPress, ghost }: { paper: LibraryPaper; look: SpineLook; /** Out of reach just now: not on the phone, and no connection. */ away?: boolean; onPress?: () => void; /** Only part of the picture: not a button. */ ghost?: boolean }) {
  const t = useT();
  const dark = isDark();
  const [c, edge] = coverOf(paper.subject);
  const full = look === 'saved' || look === 'now' || look === 'done' || look === 'closed';
  const base = dark ? '#1f1f33' : '#ffffff';
  const bg = away ? (dark ? '#2b2b3d' : '#dcdae6') : full ? c : mix(c, base, dark ? 0.34 : 0.17);
  const fg = away ? (dark ? '#a3a3ba' : '#55566a') : full ? '#ffffff' : dark ? mix(c, '#ffffff', 0.38) : edge;
  const band = away ? (dark ? '#3d3d54' : '#c2c0d1') : full ? 'rgba(255,255,255,0.8)' : mix(c, base, 0.5);
  const mark = look === 'saved' || look === 'now' ? <TickDot /> : look === 'done' ? <StarDot /> : <Ms name={look === 'saving' ? 'schedule' : look === 'locked' || look === 'closed' ? 'lock' : away ? 'cloud_off' : 'download'} size={19} color={fg} />;
  const body = (up: boolean) => (
    <View style={{ width: 46, height: spineHeight(paper.pages), borderTopLeftRadius: 6, borderTopRightRadius: 6, borderBottomLeftRadius: 2, borderBottomRightRadius: 2, backgroundColor: bg, transform: up ? [{ translateY: -10 }] : undefined }}>
      <View style={{ position: 'absolute', left: 0, right: 5, top: 9, height: 5, backgroundColor: band }} />
      <View style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: 5, borderTopRightRadius: 6, borderBottomRightRadius: 2, backgroundColor: full && !away ? edge : band }} />
      <T size={15} lh={20} w="900" center color={fg} maxFontSizeMultiplier={1} numberOfLines={1} style={{ position: 'absolute', left: 0, right: 5, top: 24 }}>
        {spineLabel(paper)}
      </T>
      <View style={{ position: 'absolute', left: 0, right: 5, bottom: 9, height: 22, alignItems: 'center', justifyContent: 'center' }}>{mark}</View>
      {look === 'now' ? <Ribbon style={{ position: 'absolute', right: 7, top: -9 }} /> : null}
    </View>
  );
  if (ghost || !onPress) return body(false);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${keepNumber(paper.title)}, ${t(LOOK_LABEL[look])}`}
      onPress={() => {
        haptic.tap();
        onPress();
      }}
    >
      {({ pressed }) => body(pressed)}
    </Pressable>
  );
}

/** The plank under a row of booklets. */
export const Plank = ({ square }: { square?: boolean }) => <View style={{ height: 12, borderBottomLeftRadius: square ? 0 : 6, borderBottomRightRadius: square ? 0 : 6, backgroundColor: wood().plank, marginBottom: 5, boxShadow: `0 5px 0 0 ${wood().edge}` }} />;

/** The back of a shelf, for whatever stands in it. */
export const ShelfBack = ({ children, style }: { children?: ReactNode; style?: StyleProp<ViewStyle> }) => <View style={[{ height: 112, borderTopLeftRadius: 14, borderTopRightRadius: 14, backgroundColor: wood().back, justifyContent: 'flex-end' }, style]}>{children}</View>;

/** Ollie reading at the end of the first shelf: he peeks up once the booklets have landed. */
export function ShelfOllie({ play }: { play: boolean }) {
  const calm = useReducedMotion();
  const on = play && !calm;
  const v = useSharedValue(on ? 0 : 1);
  useEffect(() => {
    if (on) v.value = withDelay(1100, withTiming(1, { duration: 500, easing: Easing.out(Easing.back(1.6)) }));
  }, [on, v]);
  const style = useAnimatedStyle(() => ({ opacity: Math.min(1, v.value * 2), transform: [{ translateY: (1 - v.value) * 30 }] }));
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', right: 12, bottom: -3 }, style]}>
      <Image source={images.reading} contentFit="contain" style={{ width: 78, height: 104 }} accessible={false} accessibilityIgnoresInvertColors />
    </Animated.View>
  );
}

/* ------------------------------------------------------------------------------------------------ covers */

export interface CoverProps {
  colour: Cover;
  /** The exam ("HND"), in small letters at the top. */
  exam: string;
  title: string;
  /** The large words at the foot: the year. */
  foot: string;
  subjectId?: string | null;
  subject?: string | null;
  /** Anything else in the white label than the subject's picture. */
  picture?: ReactNode;
  width?: number;
  height?: number;
  /** Not on the phone: the colour is faint. */
  faint?: boolean;
}

export const coverFor = (p: LibraryPaper): Pick<CoverProps, 'colour' | 'exam' | 'title' | 'foot' | 'subjectId' | 'subject'> => ({
  colour: coverOf(p.subject),
  exam: PATH_LABEL[p.academicPath],
  title: p.subject || p.title,
  foot: spineLabel(p),
  subjectId: p.subjectId,
  subject: p.subject,
});

/** An exam booklet seen from the front, with a sheet of its paper showing at the edge. */
export function BookCover({ colour, exam, title, foot, subjectId, subject, picture, width = 190, height = 240, faint }: CoverProps) {
  const dark = isDark();
  const [c, edge] = colour;
  const z = width / 190;
  const n = (v: number) => Math.round(v * z * 10) / 10;
  const bg = faint ? mix(c, dark ? '#1f1f33' : '#ffffff', dark ? 0.42 : 0.22) : c;
  const spine = faint ? mix(c, dark ? '#1f1f33' : '#ffffff', 0.5) : edge;
  const fg = faint && !dark ? edge : '#ffffff';
  const big = width > 150;
  const corners = { borderTopLeftRadius: n(5), borderBottomLeftRadius: n(5), borderTopRightRadius: n(12), borderBottomRightRadius: n(12) };
  const pic = n(big ? 62 : 92);
  return (
    <View style={{ width, height }}>
      <View style={[{ position: 'absolute', left: n(6), top: n(5), right: n(-6), bottom: n(-6), backgroundColor: '#ffffff', boxShadow: `0 0 0 1px ${soft().lip}` }, corners]} />
      <View style={[{ position: 'absolute', left: 0, top: 0, width, height, backgroundColor: bg, overflow: 'hidden' }, corners]}>
        <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: n(13), backgroundColor: spine }} />
        <T size={Math.max(12, n(14))} lh={Math.max(16, n(18))} w="900" center color={fg} maxFontSizeMultiplier={1} numberOfLines={1} style={{ position: 'absolute', left: n(13), right: 0, top: n(12) }}>
          {exam}
        </T>
        <View style={{ position: 'absolute', left: n(25), right: n(12), top: n(38), height: height - n(104), borderRadius: n(10), backgroundColor: '#ffffff', alignItems: 'center', justifyContent: 'center', gap: n(6), paddingHorizontal: n(8) }}>
          {picture ?? <SubjectPic subjectId={subjectId} name={subject} size={pic} />}
          {big ? (
            <T size={n(17)} lh={n(21)} w="900" center color="#191930" maxFontSizeMultiplier={1} numberOfLines={3}>
              {title}
            </T>
          ) : null}
        </View>
        <T size={n(foot.length > 6 ? 19 : 30)} lh={n(34)} w="900" center color={fg} maxFontSizeMultiplier={1} numberOfLines={1} style={{ position: 'absolute', left: n(13), right: 0, bottom: n(12) }}>
          {foot}
        </T>
      </View>
    </View>
  );
}

/** A booklet's cover filling with its colour from the bottom as the file arrives. `pct` is the real progress. */
export function SavingCover({ paper, pct, width = 190, height = 240 }: { paper: LibraryPaper; pct: number; width?: number; height?: number }) {
  const calm = useReducedMotion();
  const v = useSharedValue(pct);
  useEffect(() => {
    v.value = calm ? pct : withTiming(pct, { duration: 320, easing: Easing.linear });
  }, [calm, pct, v]);
  // The page's edge sticks out 6 px under the cover, so the fill covers that too.
  const over = 8;
  const fill = useAnimatedStyle(() => ({ height: ((height + over) * Math.max(0, Math.min(100, v.value))) / 100 }));
  const cover = coverFor(paper);
  return (
    <View style={{ width, height }}>
      <BookCover {...cover} width={width} height={height} faint />
      <Animated.View style={[{ position: 'absolute', left: 0, width: width + over, bottom: -over, overflow: 'hidden' }, fill]}>
        <View style={{ position: 'absolute', left: 0, bottom: over }}>
          <BookCover {...cover} width={width} height={height} />
        </View>
      </Animated.View>
    </View>
  );
}

/** A thumbnail of a booklet, for a row. */
export function MiniCover({ paper, faint, width = 52, height = 66 }: { paper?: LibraryPaper; faint?: boolean; width?: number; height?: number }) {
  return <SmallCover colour={paper ? coverOf(paper.subject) : OWN_COVER} foot={paper ? spineLabel(paper) : ''} subjectId={paper?.subjectId} subject={paper?.subject} faint={faint} width={width} height={height} />;
}

export function SmallCover({ colour, foot, subjectId, subject, picture, faint, width = 52, height = 66 }: { colour: Cover; foot: string; subjectId?: string | null; subject?: string | null; picture?: ReactNode; faint?: boolean; width?: number; height?: number }) {
  const [c, edge] = colour;
  const lip = soft().lip;
  const corners = { borderTopLeftRadius: 3, borderBottomLeftRadius: 3, borderTopRightRadius: 7, borderBottomRightRadius: 7 };
  return (
    <View style={{ width, height, marginRight: 3, marginBottom: 3 }}>
      <View style={[{ position: 'absolute', left: 3, top: 3, width, height, backgroundColor: '#ffffff', boxShadow: `0 0 0 1px ${lip}` }, corners]} />
      <View style={[{ width, height, backgroundColor: faint ? mix(c, isDark() ? '#1f1f33' : '#ffffff', 0.3) : c, overflow: 'hidden' }, corners]}>
        <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 5, backgroundColor: edge }} />
        <View style={{ position: 'absolute', left: 10, right: 5, top: 6, height: height - 30, borderRadius: 4, backgroundColor: '#ffffff', alignItems: 'center', justifyContent: 'center' }}>{picture ?? <SubjectPic subjectId={subjectId} name={subject} size={width - 22} />}</View>
        <T size={14} lh={18} w="900" center color={faint && !isDark() ? edge : '#ffffff'} maxFontSizeMultiplier={1} numberOfLines={1} style={{ position: 'absolute', left: 5, right: 0, bottom: 3 }}>
          {foot}
        </T>
      </View>
    </View>
  );
}

/* ------------------------------------------------------------------------------------------------ carry on */

/** An open exam paper whose page turns once as the shelf appears. */
function OpenPaper() {
  const calm = useReducedMotion();
  const v = useSharedValue(calm ? 1 : 0);
  useEffect(() => {
    if (!calm) v.value = withDelay(900, withTiming(1, { duration: 700, easing: Easing.inOut(Easing.ease) }));
  }, [calm, v]);
  const leaf = useAnimatedStyle(() => ({ opacity: v.value > 0.9 ? 0 : 1, transformOrigin: 'left', transform: [{ scaleX: 1 - v.value }] }));
  return (
    <View style={{ width: 116, height: 92 }}>
      <Svg width={116} height={92} viewBox="0 0 116 92">
        <Path d="M4 12C22 4 42 5 58 15v70C42 76 22 75 4 82Z" fill="#ffffff" />
        <Path d="M112 12C94 4 74 5 58 15v70c16-9 36-10 54-3Z" fill="#ffffff" />
        <Path d="M58 15v70" stroke="#cfc6f5" strokeWidth={3} />
        <Path d="M13 24c12-4 24-4 36 1M13 38c12-4 24-4 36 1M13 52c12-4 24-4 36 1M67 25c12-5 24-5 36-1M67 39c12-5 24-5 36-1" stroke="#b9a6f2" strokeWidth={4} strokeLinecap="round" fill="none" />
        <Path d="M84 6v32l6-6 6 6V7Z" fill="#FFC93C" />
      </Svg>
      <Animated.View style={[{ position: 'absolute', left: 58, top: 4, width: 54, height: 80 }, leaf]}>
        <Svg width={54} height={80} viewBox="0 0 54 80">
          <Path d="M54 8C36 0 16 1 0 11v70c16-9 36-10 54-3Z" fill="#efe9ff" />
        </Svg>
      </Animated.View>
    </View>
  );
}

/** The one big card of the shelf: the paper being read, and its page. */
export function CarryOnCard({ title, button, onPress }: { title: string; button: string; onPress: () => void }) {
  const t = useT();
  return (
    <View style={{ borderRadius: 24, backgroundColor: K.violet, marginBottom: 5, boxShadow: `0 5px 0 0 ${K.violetEdge}`, padding: 14, gap: 12 }}>
      <Row gap={8} top>
        <View style={{ flex: 1, minHeight: 92, gap: 2, paddingLeft: 2 }}>
          <T size={14} lh={19} w="800" color="#ffffff">
            {t('shelf.carryOn')}
          </T>
          <T size={20} lh={25} w="900" color="#ffffff" numberOfLines={3} accessibilityRole="header">
            {keepNumber(title)}
          </T>
        </View>
        <OpenPaper />
      </Row>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${t('shelf.carryOn')}: ${title}. ${button}`}
        onPress={() => {
          haptic.tap();
          onPress();
        }}
        style={{ marginBottom: 4 }}
      >
        {({ pressed }) => (
          <View style={[{ minHeight: 48, borderRadius: 15, backgroundColor: K.gold, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 14 }, pressed ? { transform: [{ translateY: 3 }] } : { boxShadow: `0 4px 0 0 ${K.goldEdge}` }]}>
            <T size={17} lh={22} w="900" color="#3f2f00">
              {button}
            </T>
            <Ms name="arrow_forward" size={20} color="#3f2f00" />
          </View>
        )}
      </Pressable>
    </View>
  );
}

/** Two big choices on a lilac page, the chosen one violet. */
export function BigSeg<V extends string>({ label, items, value, onChange }: { label: string; items: { key: V; label: string }[]; value: V; onChange: (v: V) => void }) {
  const p = kp();
  return (
    <View accessibilityRole="tablist" accessibilityLabel={label} style={{ flexDirection: 'row', gap: 4, padding: 4, borderRadius: 18, backgroundColor: p.card, marginBottom: 4, boxShadow: `0 4px 0 0 ${soft().lip}` }}>
      {items.map((it) => {
        const on = it.key === value;
        return (
          <Pressable
            key={it.key}
            accessibilityRole="tab"
            accessibilityLabel={it.label}
            accessibilityState={{ selected: on }}
            onPress={() => {
              if (on) return;
              haptic.select();
              onChange(it.key);
            }}
            style={{ flex: 1, minHeight: 44, borderRadius: 14, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? K.violet : 'transparent' }}
          >
            <T size={15} lh={20} w="900" center color={on ? '#ffffff' : p.sub} maxFontSizeMultiplier={1.2} numberOfLines={2}>
              {it.label}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}
