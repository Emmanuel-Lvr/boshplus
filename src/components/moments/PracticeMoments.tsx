import { Image } from 'expo-image';
import { View } from 'react-native';
import Animated, { interpolateColor, useAnimatedProps, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, Ellipse, Line, Path } from 'react-native-svg';

import { images } from '@/assets';
import { K, T, kp } from '@/components/kit';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { GameIcon } from '@/components/ui/GameIcon';
import { useT } from '@/i18n';

import { BurstBits, EASE, MomentOverlay, Part, RollText, StepRoll, kf, useDraw, type Stop } from './kit';

/*
 * The practice moments of the canvas "BoshPlus more app moments" (boards 1–6). Each plays once over its screen, shows only the
 * student's real data, can be skipped with a tap and is skipped under Reduce Motion.
 */

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedEllipse = Animated.createAnimatedComponent(Ellipse);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const AnimatedLine = Animated.createAnimatedComponent(Line);
const MONO = 'Menlo';
const RED = '#E0443E';

function popAt(v: number, L: number, a: number, b: number, c: number) {
  'worklet';
  return { opacity: kf(v, L, [[a, 0], [b, 1]]), transform: [{ scale: kf(v, L, [[a, 0.4], [b, 1.2], [c, 1]], EASE.back) }] };
}

/* ------------------------------------------------------------------ 1 · mock exam marked */

export interface ExamRow {
  /** Marks got and marks possible for the question. */
  got: number;
  max: number;
  right: boolean;
}

const LE = 6000;
/** When the pen draws each row's mark (%). */
const ROW_AT = [14, 24, 34, 44] as const;

function Mark({ t, i, right }: { t: SharedValue<number>; i: number; right: boolean }) {
  const y = 70 * i;
  const props = useDraw(t, LE, ROW_AT[i], ROW_AT[i] + 5, 60);
  const d = right ? `M 186 ${66 + y} l 10 12 l 22 -26` : `M 188 ${52 + y} l 24 24 M 212 ${52 + y} l -24 24`;
  return <AnimatedPath d={d} fill="none" stroke={RED} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" strokeDasharray="60 60" animatedProps={props} />;
}

function TotalRing({ t }: { t: SharedValue<number> }) {
  const props = useDraw(t, LE, 60, 68, 240);
  return <AnimatedEllipse cx={55} cy={28} rx={50} ry={24} fill="none" stroke={RED} strokeWidth={4} strokeDasharray="240 240" animatedProps={props} />;
}

/**
 * Mock exam marked (board 1): a red pen goes down the first answers ticking and crossing them, the marks pop in the margin,
 * the total rolls up and gets ringed, and Ollie peeks in with the result.
 */
export function ExamMarkedMoment({ paper, rows, more, score, max, pct, verdict, onDone }: { paper: string; rows: ExamRow[]; more: number; score: number; max: number; pct: number; verdict: string; onDone: () => void }) {
  const t = useT();
  const p = kp();
  const L = LE;
  const shown = rows.slice(0, 4);
  // The total rolls up row by row, landing on the real score.
  const running = shown.reduce<number[]>((acc, r) => [...acc, (acc.at(-1) ?? 0) + r.got], []);
  const totals = [0, ...running.slice(0, -1), score];
  const rollAt = totals.slice(1).map((_, i) => (i === totals.length - 2 ? 60 : ROW_AT[i] + 7));
  return (
    <MomentOverlay length={L} onDone={onDone} label={t('mo.exam.a11y', { score, max })}>
      {(c) => (
        <>
          <Part
            t={c}
            style={{ position: 'absolute', left: 24, top: 60, width: 282, height: 380, borderRadius: 14, backgroundColor: '#ffffff', boxShadow: '0 8px 24px -10px rgba(25,25,48,0.35)', overflow: 'hidden' }}
            anim={(v) => {
              'worklet';
              return { opacity: kf(v, L, [[2, 0], [10, 1]]), transform: [{ translateY: kf(v, L, [[2, 60], [10, 0]], EASE.back) }] };
            }}
          >
            <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 6, backgroundColor: '#FF8FA3' }} />
            <T size={10} w="900" color="#444656" numberOfLines={1} style={{ position: 'absolute', left: 20, right: 16, top: 14, letterSpacing: 0.8 }}>
              {paper.toUpperCase()}
            </T>
            {shown.map((r, i) => (
              <View key={i} style={{ position: 'absolute', left: 20, top: 44 + 70 * i, gap: 6 }}>
                <T size={13} w="900" color="#191930">
                  {t('mo.exam.q', { n: i + 1 })}
                </T>
                <View style={{ height: 6, width: 150 - 20 * (i % 2), borderRadius: 4, backgroundColor: '#e8e5ff' }} />
                <View style={{ height: 6, width: 110 + 15 * (i % 3), borderRadius: 4, backgroundColor: '#e8e5ff' }} />
              </View>
            ))}
            {more > 0 ? (
              <T size={12} w="800" color="#6b6c80" style={{ position: 'absolute', left: 20, top: Math.min(300, 44 + 70 * shown.length) }}>
                {t('mo.exam.more', { n: more })}
              </T>
            ) : null}
            <Svg width={282} height={380} style={{ position: 'absolute', left: 0, top: 0 }}>
              {shown.map((r, i) => (
                <Mark key={i} t={c} i={i} right={r.right} />
              ))}
            </Svg>
            {shown.map((r, i) => (
              <Part
                key={`m${i}`}
                t={c}
                style={{ position: 'absolute', left: 228, top: 58 + 70 * i }}
                anim={(v) => {
                  'worklet';
                  return popAt(v, L, ROW_AT[i] + 4, ROW_AT[i] + 7, ROW_AT[i] + 9);
                }}
              >
                <T size={15} w="900" color={RED}>{`${r.got}/${r.max}`}</T>
              </Part>
            ))}
            <View style={{ position: 'absolute', left: 20, right: 16, top: 326, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <T size={13} w="900" color="#444656">
                {t('mo.exam.total')}
              </T>
              <View style={{ width: 110, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                <Svg width={110} height={56} style={{ position: 'absolute', left: 0, top: -6 }}>
                  <TotalRing t={c} />
                </Svg>
                <StepRoll t={c} length={L} at={rollAt} height={28}>
                  {totals.map((n, i) => (
                    <T key={i} size={22} lh={28} w="900" color={RED} center>{`${n}/${max}`}</T>
                  ))}
                </StepRoll>
              </View>
            </View>
          </Part>

          {/* the red pen */}
          <Part
            t={c}
            style={{ position: 'absolute', left: 224, top: 28 }}
            anim={(v) => {
              'worklet';
              const ys: Stop[] = [[10, -40], [13, 0], [20, 0], [24, 70], [30, 70], [34, 140], [40, 140], [44, 210], [50, 210], [56, 290], [66, 290], [74, 330]];
              return {
                opacity: kf(v, L, [[10, 0], [13, 1], [66, 1], [74, 0]]),
                transform: [{ translateX: kf(v, L, [[10, 120], [13, 0], [50, 0], [56, -10], [66, -10], [74, 120]], EASE.inOut) }, { translateY: kf(v, L, ys, EASE.inOut) }, { rotate: `${kf(v, L, [[10, 20], [13, 0], [66, 0], [74, 20]])}deg` }],
              };
            }}
          >
            <Svg width={70} height={70} viewBox="0 0 70 70">
              <Path d="M 6 64 L 12 48 L 52 8 Q 58 2 64 8 Q 70 14 62 20 L 22 60 Z" fill={RED} stroke="#9C1C1C" strokeWidth={2.5} strokeLinejoin="round" />
              <Path d="M 6 64 L 12 48 L 22 60 Z" fill="#FFE3E8" stroke="#9C1C1C" strokeWidth={2.5} strokeLinejoin="round" />
              <Path d="M 44 16 L 54 26" stroke="#ffffff" strokeWidth={3} strokeLinecap="round" opacity={0.6} />
            </Svg>
          </Part>

          <Part
            t={c}
            style={{ position: 'absolute', right: -4, top: 330 }}
            anim={(v) => {
              'worklet';
              return { opacity: kf(v, L, [[68, 0], [74, 1]]), transform: [{ translateX: kf(v, L, [[68, 60], [74, -6], [78, 0]], EASE.back) }, { rotate: `${kf(v, L, [[68, 12], [74, -3], [78, 0]], EASE.back)}deg` }] };
            }}
          >
            <Image source={images.reading} contentFit="contain" style={{ width: 120, height: 120 }} accessible={false} />
          </Part>
          <Part
            t={c}
            style={{ position: 'absolute', left: 24, top: 452, flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8, paddingLeft: 8, paddingRight: 14, borderRadius: 999, backgroundColor: p.hero, boxShadow: `0 3px 0 0 ${p.heroEdge}` }}
            anim={(v) => {
              'worklet';
              return popAt(v, L, 72, 76, 79);
            }}
          >
            <ArtIcon name="ui-sparkles" size={24} />
            <T size={14} w="900" color="#ffffff">{`${pct}% · ${verdict}`}</T>
          </Part>
        </>
      )}
    </MomentOverlay>
  );
}

/* ------------------------------------------------------------------ 2 · mistake fixed */

export interface MistakeLine {
  subject: string;
  question: string;
  was: string;
}

const LM = 5200;

/**
 * Mistake fixed (board 2): the right answer writes itself in beside the old one, the red cross flips into a green tick, the
 * card glows, crumples and drops off the list, the rest slide up and the count goes down.
 */
export function MistakeFixedMoment({ fixed, now, rest, before, after, onDone }: { fixed: MistakeLine; now: string; rest: MistakeLine[]; before: number; after: number; onDone: () => void }) {
  const t = useT();
  const p = kp();
  const L = LM;
  const card = (m: MistakeLine) => (
    <>
      <T size={11} w="900" color={p.mintInk} numberOfLines={1} style={{ letterSpacing: 0.6 }}>
        {m.subject.toUpperCase()}
      </T>
      <T size={16} lh={22} w="800" numberOfLines={2}>
        {m.question}
      </T>
    </>
  );
  return (
    <MomentOverlay length={L} onDone={onDone} label={t('mo.mistake.a11y', { n: after })}>
      {(c) => (
        <>
          <View style={{ position: 'absolute', left: 18, right: 18, top: 52, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Part
              t={c}
              anim={(v) => {
                'worklet';
                return { transform: [{ scale: kf(v, L, [[49, 1], [52, 1.18], [55, 0.95], [58, 1]], EASE.back) }, { rotate: `${kf(v, L, [[49, 0], [52, -8], [55, 4], [58, 0]], EASE.back)}deg` }] };
              }}
            >
              <ArtIcon name="mistakes" size={52} />
            </Part>
            <View style={{ flex: 1 }}>
              <T size={20} w="900">
                {t('mo.mistake.title')}
              </T>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <StepRoll t={c} length={L} at={[54]} height={19} step={6}>
                  <T size={14} lh={19} w="800" color={p.roseInk}>
                    {String(before)}
                  </T>
                  <T size={14} lh={19} w="800" color={p.roseInk}>
                    {String(after)}
                  </T>
                </StepRoll>
                <T size={14} w="800" color={p.sub}>
                  {t('mo.mistake.left')}
                </T>
              </View>
            </View>
          </View>

          {/* the rest of the list, sliding up */}
          <Part
            t={c}
            style={{ position: 'absolute', left: 18, right: 18, top: 304, gap: 12 }}
            anim={(v) => {
              'worklet';
              return { transform: [{ translateY: kf(v, L, [[44, 0], [52, -178], [55, -172], [58, -176]], EASE.back) }] };
            }}
          >
            {rest.slice(0, 2).map((m, i) => (
              <View key={i} style={{ padding: 16, borderRadius: 20, backgroundColor: p.card, borderWidth: 2, borderColor: p.roseBg, boxShadow: `0 4px 0 0 ${p.line}`, gap: 10 }}>
                {card(m)}
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <ArtIcon name="ui-wrong" size={28} />
                  <T size={14} w="800" color={p.roseInk} numberOfLines={1} style={{ flexShrink: 1 }}>
                    {m.was}
                  </T>
                </View>
              </View>
            ))}
          </Part>

          {/* the mistake being fixed */}
          <Part
            t={c}
            style={{ position: 'absolute', left: 18, right: 18, top: 128, padding: 16, borderRadius: 20, backgroundColor: p.card, borderWidth: 2, gap: 10, transformOrigin: '50% 0%', boxShadow: `0 4px 0 0 ${p.line}` }}
            anim={(v) => {
              'worklet';
              const g = kf(v, L, [[24, 0], [28, 1]]);
              return {
                borderColor: interpolateColor(g, [0, 1], [p.roseBg, K.mint]),
                opacity: kf(v, L, [[38, 1], [48, 0]], EASE.in),
                transform: [
                  { translateX: kf(v, L, [[38, 0], [48, 30]], EASE.in) },
                  { translateY: kf(v, L, [[34, 0], [38, -8], [48, 340]], EASE.in) },
                  { rotate: `${kf(v, L, [[34, 0], [38, -3], [48, 24]], EASE.in)}deg` },
                  { scaleX: kf(v, L, [[34, 1], [38, 0.96], [48, 0.6]], EASE.in) },
                  { scaleY: kf(v, L, [[34, 1], [38, 0.9], [48, 0.6]], EASE.in) },
                ],
              };
            }}
          >
            {card(fixed)}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View style={{ width: 28, height: 28 }}>
                <Part
                  t={c}
                  style={{ position: 'absolute' }}
                  anim={(v) => {
                    'worklet';
                    return { opacity: kf(v, L, [[18, 1], [22, 0]]), transform: [{ scaleX: kf(v, L, [[18, 1], [22, 0.02]], EASE.in) }] };
                  }}
                >
                  <ArtIcon name="ui-wrong" size={28} />
                </Part>
                <Part
                  t={c}
                  style={{ position: 'absolute' }}
                  anim={(v) => {
                    'worklet';
                    return { opacity: kf(v, L, [[22, 0], [23, 1]]), transform: [{ scaleX: kf(v, L, [[22, 0.02], [26, 1]], EASE.back) }, { scale: kf(v, L, [[22, 1], [26, 1.25], [29, 1]], EASE.back) }] };
                  }}
                >
                  <ArtIcon name="ui-done" size={28} />
                </Part>
              </View>
              <View>
                <T size={14} w="800" color={p.roseInk} numberOfLines={1}>
                  {fixed.was}
                </T>
                <Part
                  t={c}
                  style={{ position: 'absolute', left: 0, top: 9, height: 2, backgroundColor: p.roseInk }}
                  anim={(v) => {
                    'worklet';
                    return { width: `${100 * kf(v, L, [[9, 0], [12, 1]], EASE.out)}%` };
                  }}
                />
              </View>
              <Part
                t={c}
                style={{ overflow: 'hidden', flexShrink: 1 }}
                anim={(v) => {
                  'worklet';
                  return { maxWidth: 170 * kf(v, L, [[10, 0], [18, 1]]) };
                }}
              >
                <T size={14} w="900" color={p.mintInk} numberOfLines={1}>{`→ ${now}`}</T>
              </Part>
            </View>
            <Part
              t={c}
              style={{ position: 'absolute', right: 14, top: 12, paddingVertical: 4, paddingHorizontal: 12, borderRadius: 999, backgroundColor: K.mint, boxShadow: `0 3px 0 0 ${K.mintEdge}` }}
              anim={(v) => {
                'worklet';
                return { opacity: kf(v, L, [[24, 0], [28, 1], [36, 1], [40, 0]]), transform: [{ scale: kf(v, L, [[24, 0.4], [28, 1.15], [31, 1], [40, 0.8]], EASE.back) }, { rotate: '-6deg' }] };
              }}
            >
              <T size={14} w="900" color="#052e16">
                {t('mo.mistake.fixed')}
              </T>
            </Part>
          </Part>
        </>
      )}
    </MomentOverlay>
  );
}

/* ------------------------------------------------------------------ 3 · code challenge passed */

const LC = 5600;
const CHECK_AT = [16, 22, 28, 34] as const;

/**
 * Code challenge passed (board 3): each check lights up green in turn beside a filling bar, PASSED stamps across the code and
 * the XP pops when there was any.
 */
export function CodePassedMoment({ title, language, code, checks, xp, onDone }: { title: string; language: string; code: string[]; checks: string[]; xp: number; onDone: () => void }) {
  const t = useT();
  const p = kp();
  const L = LC;
  const shown = checks.slice(0, 4);
  const at = (i: number) => CHECK_AT[Math.min(3, Math.round((i * 3) / Math.max(1, shown.length - 1)))] ?? CHECK_AT[0];
  return (
    <MomentOverlay length={L} onDone={onDone} label={t('mo.code.a11y', { title })}>
      {(c) => (
        <>
          <View style={{ position: 'absolute', left: 18, right: 18, top: 50, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <ArtIcon name="code" size={44} />
            <View style={{ flex: 1 }}>
              <T size={17} w="900" numberOfLines={1}>
                {title}
              </T>
              <T size={12} w="800" color={p.sub}>
                {language}
              </T>
            </View>
            {xp > 0 ? (
              <Part
                t={c}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 2, paddingVertical: 6, paddingLeft: 6, paddingRight: 12, borderRadius: 999, backgroundColor: K.xp, boxShadow: `0 3px 0 0 ${K.goldEdge}` }}
                anim={(v) => {
                  'worklet';
                  return { opacity: kf(v, L, [[50, 0], [54, 1]]), transform: [{ translateY: kf(v, L, [[50, 14], [54, -3], [57, 0]], EASE.back) }, { scale: kf(v, L, [[50, 0.6], [54, 1.1], [57, 1]], EASE.back) }] };
                }}
              >
                <GameIcon name="bolt" size={18} />
                <T size={15} w="900" color="#6f5400">{`+${xp} XP`}</T>
              </Part>
            ) : null}
          </View>

          <View style={{ position: 'absolute', left: 18, right: 18, top: 108, height: 150, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 18, backgroundColor: '#14142B', overflow: 'hidden' }}>
            {code.slice(0, 5).map((line, i) => (
              <T key={i} size={13} lh={22} color="#E8E6FF" numberOfLines={1} style={{ fontFamily: MONO }}>
                {line || ' '}
              </T>
            ))}
            <Part
              t={c}
              style={{ position: 'absolute', alignSelf: 'center', top: 44, width: 170, height: 60, borderRadius: 16, borderWidth: 3, borderColor: 'rgba(34,197,94,0.7)' }}
              anim={(v) => {
                'worklet';
                return { opacity: kf(v, L, [[44, 0], [45, 0.6], [56, 0]], EASE.out), transform: [{ scale: kf(v, L, [[44, 0.6], [56, 1.7]], EASE.out) }] };
              }}
            />
            <Part
              t={c}
              style={{ position: 'absolute', alignSelf: 'center', top: 50, paddingVertical: 4, paddingHorizontal: 16, borderRadius: 12, borderWidth: 4, borderColor: K.mint, backgroundColor: 'rgba(20,20,43,0.7)' }}
              anim={(v) => {
                'worklet';
                return { opacity: kf(v, L, [[42, 0], [45, 1]]), transform: [{ scale: kf(v, L, [[42, 2.4], [45, 0.92], [48, 1]], EASE.back) }, { rotate: `${kf(v, L, [[42, -22], [45, -10]], EASE.back)}deg` }] };
              }}
            >
              <T size={26} w="900" color={K.mint} style={{ letterSpacing: 2 }}>
                {t('mo.code.passed')}
              </T>
            </Part>
          </View>

          <View style={{ position: 'absolute', left: 18, right: 18, top: 272, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 18, backgroundColor: p.card, boxShadow: `0 4px 0 0 ${p.line}`, gap: 10 }}>
            <T size={14} w="900">
              {t('mo.code.checks')}
            </T>
            <View style={{ height: 8, borderRadius: 999, backgroundColor: p.track, overflow: 'hidden' }}>
              <Part
                t={c}
                style={{ height: 8, borderRadius: 999, backgroundColor: K.mint }}
                anim={(v) => {
                  'worklet';
                  return { width: `${100 * kf(v, L, [[14, 0], [36, 1]], EASE.out)}%` };
                }}
              />
            </View>
            {shown.map((label, i) => {
              const a = at(i);
              return (
                <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Part
                    t={c}
                    style={{ width: 24, height: 24, borderRadius: 999, alignItems: 'center', justifyContent: 'center' }}
                    anim={(v) => {
                      'worklet';
                      return { backgroundColor: interpolateColor(kf(v, L, [[a, 0], [a + 2, 1]]), [0, 1], [p.track, K.mint]), transform: [{ scale: kf(v, L, [[a, 1], [a + 2, 1.25], [a + 4, 1]], EASE.back) }] };
                    }}
                  >
                    <Part
                      t={c}
                      anim={(v) => {
                        'worklet';
                        return { opacity: kf(v, L, [[a + 1, 0], [a + 2, 1]]) };
                      }}
                    >
                      <Svg width={14} height={14} viewBox="0 0 24 24">
                        <Path d="M5 12l5 5 9-10" fill="none" stroke="#ffffff" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
                      </Svg>
                    </Part>
                  </Part>
                  <T size={13} numberOfLines={1} style={{ flex: 1, fontFamily: MONO }}>
                    {label}
                  </T>
                </View>
              );
            })}
          </View>

          <View style={{ position: 'absolute', left: 195, top: 183 }}>
            <BurstBits t={c} length={L} at={44} end={58} distance={120} />
          </View>
        </>
      )}
    </MomentOverlay>
  );
}

/* ------------------------------------------------------------------ 4 · daily question */

const LD = 5600;

/** One day on the Daily Question week strip: its short name, whether it was answered, and whether it is today. */
export interface DailySlot {
  label: string;
  on: boolean;
  today: boolean;
}

/**
 * Daily question answered (board 4): the card turns over to show whether the answer was right and why, then today's dot on the
 * week strip fills with a flame, the count of days in a row rolls on (`runBefore` → `runAfter`) and Ollie pops up. A day counts
 * for answering, right or wrong; the week is Monday to Sunday.
 */
export function DailyQuestionMoment({ subject, question, options, picked, correct, why, week, runBefore, runAfter, onDone }: { subject: string; question: string; options: string[]; picked: number; correct: number; why: string; week: DailySlot[]; runBefore: number; runAfter: number; onDone: () => void }) {
  const t = useT();
  const p = kp();
  const L = LD;
  const right = picked === correct;
  const LET = 'ABCD';
  return (
    <MomentOverlay length={L} onDone={onDone} label={right ? t('mo.daily.right') : t('mo.daily.notQuite')}>
      {(c) => (
        <>
          <View style={{ position: 'absolute', left: 18, right: 18, top: 52, height: 290 }}>
            {/* front */}
            <Part
              t={c}
              style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, borderRadius: 22, backgroundColor: p.card, boxShadow: `0 4px 0 0 ${p.line}`, padding: 16, gap: 10 }}
              anim={(v) => {
                'worklet';
                const r = kf(v, L, [[16, 0], [24, 192], [26, 180]], EASE.inOut);
                return { opacity: r < 90 ? 1 : 0, transform: [{ perspective: 1000 }, { rotateY: `${r}deg` }] };
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <ArtIcon name="daily-trial" size={26} />
                <T size={11} w="900" color={p.violetInk} numberOfLines={1} style={{ letterSpacing: 0.6 }}>
                  {`${t('mo.daily.tag')} · ${subject}`.toUpperCase()}
                </T>
              </View>
              <T size={17} lh={23} w="900" numberOfLines={3}>
                {question}
              </T>
              {options.slice(0, 4).map((o, i) => (
                <Part
                  key={i}
                  t={c}
                  style={{ paddingVertical: 10, paddingHorizontal: 12, borderRadius: 14, borderWidth: 2 }}
                  anim={(v) => {
                    'worklet';
                    const on = i === picked ? kf(v, L, [[11, 0], [14, 1]]) : 0;
                    return { borderColor: interpolateColor(on, [0, 1], [p.line, K.violet]), backgroundColor: interpolateColor(on, [0, 1], [p.card, p.violetBg]), transform: [{ scale: i === picked ? kf(v, L, [[11, 1], [12, 0.97], [14, 1]]) : 1 }] };
                  }}
                >
                  <T size={14} w="800" numberOfLines={1}>{`${LET[i]} · ${o}`}</T>
                </Part>
              ))}
            </Part>
            {/* back */}
            <Part
              t={c}
              style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, borderRadius: 22, backgroundColor: p.card, borderWidth: 3, borderColor: right ? K.mint : K.orange, boxShadow: `0 4px 0 0 ${right ? K.mintEdge : '#C2410C'}`, padding: 18, gap: 10, alignItems: 'flex-start' }}
              anim={(v) => {
                'worklet';
                const r = kf(v, L, [[16, 0], [24, 192], [26, 180]], EASE.inOut);
                return { opacity: r < 90 ? 0 : 1, transform: [{ perspective: 1000 }, { rotateY: `${r - 180}deg` }] };
              }}
            >
              <Part
                t={c}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6, paddingLeft: 6, paddingRight: 14, borderRadius: 999, backgroundColor: right ? K.mint : p.orangeBg }}
                anim={(v) => {
                  'worklet';
                  return popAt(v, L, 26, 30, 33);
                }}
              >
                <ArtIcon name={right ? 'ui-done' : 'ui-hint'} size={26} />
                <T size={16} w="900" color={right ? '#052e16' : p.orangeInk}>
                  {right ? t('mo.daily.right') : t('mo.daily.notQuite')}
                </T>
              </Part>
              <T size={20} lh={26} w="900" numberOfLines={2}>{`${LET[correct]} · ${options[correct] ?? ''}`}</T>
              {why ? (
                <Part
                  t={c}
                  anim={(v) => {
                    'worklet';
                    return { opacity: kf(v, L, [[28, 0], [34, 1]]), transform: [{ translateY: kf(v, L, [[28, 8], [34, 0]], EASE.out) }] };
                  }}
                >
                  <T size={14} lh={20} color={p.sub} numberOfLines={5}>
                    {why}
                  </T>
                </Part>
              ) : null}
            </Part>
          </View>

          {/* the week: today's dot fills with a flame and the run of days rolls on */}
          <View style={{ position: 'absolute', left: 18, right: 18, top: 362, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 18, backgroundColor: p.card, boxShadow: `0 4px 0 0 ${p.line}`, gap: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <T size={14} w="900">
                {t('mo.daily.run')}
              </T>
              {runAfter !== runBefore ? (
                <RollText t={c} length={L} from={42} to={48} height={19}>
                  <T size={14} w="900" color={p.orangeInk}>
                    {String(runBefore)}
                  </T>
                  <T size={14} w="900" color={p.orangeInk}>
                    {String(runAfter)}
                  </T>
                </RollText>
              ) : (
                <T size={14} w="900" color={p.orangeInk}>
                  {String(runAfter)}
                </T>
              )}
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              {week.map((d, i) => (
                <View key={i} style={{ alignItems: 'center', gap: 4 }}>
                  {d.today && !d.on ? (
                    <Part
                      t={c}
                      style={{ width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' }}
                      anim={(v) => {
                        'worklet';
                        const fill = kf(v, L, [[36, 0], [40, 1]]);
                        return { backgroundColor: interpolateColor(fill, [0, 1], [p.track, K.gold]), transform: [{ scale: kf(v, L, [[36, 1], [40, 1.35], [44, 1]], EASE.back) }] };
                      }}
                    >
                      <Part
                        t={c}
                        anim={(v) => {
                          'worklet';
                          return { opacity: kf(v, L, [[37, 0], [41, 1]]), transform: [{ scale: kf(v, L, [[37, 0.2], [41, 1.3], [44, 1]], EASE.back) }, { translateY: kf(v, L, [[37, 6], [41, -2], [44, 0]]) }] };
                        }}
                      >
                        <ArtIcon name="ui-streak" size={22} />
                      </Part>
                    </Part>
                  ) : (
                    <View style={{ width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: d.on ? K.gold : p.track }}>
                      {d.on ? <ArtIcon name="ui-streak" size={22} /> : null}
                    </View>
                  )}
                  <T size={11} w={d.today ? '900' : '800'} color={d.today ? p.primary : d.on ? p.sub : p.mute}>
                    {d.label}
                  </T>
                </View>
              ))}
            </View>
          </View>

          <Part
            t={c}
            style={{ position: 'absolute', right: 10, top: 268 }}
            anim={(v) => {
              'worklet';
              return { opacity: kf(v, L, [[46, 0], [52, 1]]), transform: [{ translateY: kf(v, L, [[46, 40], [52, -6], [56, 0]], EASE.back) }, { scale: kf(v, L, [[46, 0.6], [52, 1.06], [56, 1]], EASE.back) }] };
            }}
          >
            <Image source={right ? images.done : images.thinking} contentFit="contain" style={{ width: 92, height: 92 }} accessible={false} />
          </Part>
        </>
      )}
    </MomentOverlay>
  );
}

/* ------------------------------------------------------------------ 5 · study plan ticket */

export interface PlanSlot {
  label: string;
  state: 'done' | 'today' | 'todo';
}

const LP = 6000;
const STAR = 'M12 2l2.9 6.5 7.1.7-5.4 4.7 1.6 7L12 17.3 5.8 21l1.6-7L2 9.2l7.1-.7z';

function Star({ size, color, stroke }: { size: number; color: string; stroke?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d={STAR} fill={color} stroke={stroke} strokeWidth={stroke ? 1.2 : 0} />
    </Svg>
  );
}

function Perforation({ t }: { t: SharedValue<number> }) {
  const quiet = kp().tintEdge;
  // Quiet, then gold as it tears, then mint.
  const props = useAnimatedProps(() => {
    const a = kf(t.value, LP, [[28, 0], [30, 1]]);
    const b = kf(t.value, LP, [[34, 0], [36, 1]]);
    return { stroke: b > 0.5 ? K.mint : a > 0.5 ? K.gold : quiet };
  });
  return <AnimatedLine x1={4} y1={10} x2={4} y2={82} strokeWidth={3} strokeDasharray="4 5" strokeLinecap="round" animatedProps={props} />;
}

/**
 * Study plan day done (board 5): a conductor's punch stamps a star into today's ticket, which turns mint; its stub tears off and
 * flies up into today's slot on the week strip, the day count rolls on and tomorrow lights up as next.
 */
export function PlanTicketMoment({ week, before, after, total, past, today, next, onDone }: { week: PlanSlot[]; before: number; after: number; total: number; past: { day: string; what: string }[]; today: { day: string; short: string; what: string; minutes: string }; next: { day: string; what: string } | null; onDone: () => void }) {
  const t = useT();
  const p = kp();
  const L = LP;
  const n = Math.max(1, week.length);
  const gap = 6;
  const slotW = Math.min(56, Math.floor((354 - gap * (n - 1)) / n));
  const stripW = slotW * n + gap * (n - 1);
  const stripLeft = (390 - stripW) / 2;
  const todayIndex = Math.max(0, week.findIndex((s) => s.state === 'today'));
  const slotCx = stripLeft + todayIndex * (slotW + gap) + slotW / 2;
  // The stub's left-middle starts at (288, 324); scaled to 0.36 its middle must land on the slot's middle (y 119).
  const dx = slotCx - 15 - 288;
  const dy = 119 - 324;
  const slot = (c0: SharedValue<number>, s: PlanSlot, i: number) => {
    const filled = s.state === 'done';
    if (s.state === 'today') {
      return (
        <Part
          key={i}
          t={c0}
          style={{ width: slotW, height: 30, borderRadius: 8, borderWidth: 2, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' }}
          anim={(v) => {
            'worklet';
            const f = kf(v, L, [[49, 0], [52, 1]]);
            return { borderColor: interpolateColor(f, [0, 1], [p.tintEdge, K.mint]), backgroundColor: interpolateColor(f, [0, 1], [p.card, K.mint]), transform: [{ scale: kf(v, L, [[49, 1], [52, 1.22], [55, 1]], EASE.back) }] };
          }}
        >
          <T size={10} w="900" color={p.mute} style={{ position: 'absolute' }}>
            {s.label}
          </T>
          <Part
            t={c0}
            style={{ position: 'absolute', left: -2, top: -2, right: -2, bottom: -2, borderRadius: 8, backgroundColor: K.mint, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 2 }}
            anim={(v) => {
              'worklet';
              return { opacity: kf(v, L, [[49, 0], [51, 1]]) };
            }}
          >
            <Star size={9} color="#052e16" />
            <T size={10} w="900" color="#052e16">
              {s.label}
            </T>
          </Part>
          <Part
            t={c0}
            style={{ position: 'absolute' }}
            anim={(v) => {
              'worklet';
              return { opacity: kf(v, L, [[49, 0], [52, 1], [58, 0]]), transform: [{ scale: kf(v, L, [[49, 0.3], [52, 1.15], [58, 0.7]], EASE.back) }] };
            }}
          >
            <ArtIcon name="ui-sparkles" size={58} />
          </Part>
        </Part>
      );
    }
    return (
      <View key={i} style={{ width: slotW, height: 30, borderRadius: 8, backgroundColor: filled ? K.mint : 'transparent', borderWidth: filled ? 0 : 2, borderStyle: 'dashed', borderColor: p.line, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 2 }}>
        {filled ? <Star size={9} color="#052e16" /> : null}
        <T size={10} w="900" color={filled ? '#052e16' : p.mute}>
          {s.label}
        </T>
      </View>
    );
  };
  return (
    <MomentOverlay length={L} onDone={onDone} label={t('mo.plan.a11y', { n: after, total })}>
      {(c) => {
        return (
          <>
            <View style={{ position: 'absolute', left: 18, right: 18, top: 46, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <ArtIcon name="study-plan" size={46} />
              <T size={18} w="900" style={{ flex: 1 }}>
                {t('mo.plan.title')}
              </T>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                <StepRoll t={c} length={L} at={[55]} height={18} step={6}>
                  <T size={13} lh={18} w="900" color={p.mintInk}>
                    {String(before)}
                  </T>
                  <T size={13} lh={18} w="900" color={p.mintInk}>
                    {String(after)}
                  </T>
                </StepRoll>
                <T size={13} w="900" color={p.mintInk}>
                  {t('mo.plan.ofDays', { n: total })}
                </T>
              </View>
            </View>

            <View style={{ position: 'absolute', left: stripLeft, top: 104, flexDirection: 'row', gap }}>{week.map((s, i) => slot(c, s, i))}</View>

            <View style={{ position: 'absolute', left: 18, width: 270, top: 156, gap: 10 }}>
              {past.slice(-2).map((d, i) => (
                <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, height: 50, paddingHorizontal: 14, borderTopLeftRadius: 14, borderBottomLeftRadius: 14, borderTopRightRadius: 4, borderBottomRightRadius: 4, backgroundColor: p.mintBg, opacity: 0.7 }}>
                  <ArtIcon name="ui-done" size={22} />
                  <View style={{ flex: 1 }}>
                    <T size={11} w="900" color={p.mintInk}>
                      {d.day.toUpperCase()}
                    </T>
                    <T size={14} w="800" numberOfLines={1}>
                      {d.what}
                    </T>
                  </View>
                </View>
              ))}
            </View>

            {/* today's ticket */}
            <Part
              t={c}
              style={{ position: 'absolute', left: 18, top: 278, width: 354, height: 92, borderRadius: 16 }}
              anim={(v) => {
                'worklet';
                return { transform: [{ translateY: kf(v, L, [[4, 0], [10, -4], [28, -4], [34, 0]], EASE.back) }] };
              }}
            >
              <Part
                t={c}
                style={{ position: 'absolute', left: 0, top: 0, width: 270, height: 92, borderWidth: 3, borderRightWidth: 0, borderTopLeftRadius: 16, borderBottomLeftRadius: 16, paddingVertical: 14, paddingLeft: 16, paddingRight: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}
                anim={(v) => {
                  'worklet';
                  const f = kf(v, L, [[20, 0], [26, 1]]);
                  return { backgroundColor: interpolateColor(f, [0, 1], [p.card, p.mintBg]), borderColor: interpolateColor(f, [0, 1], [p.tintEdge, K.mint]) };
                }}
              >
                <Part
                  t={c}
                  style={{ width: 30, height: 30, borderRadius: 9, borderWidth: 3, alignItems: 'center', justifyContent: 'center' }}
                  anim={(v) => {
                    'worklet';
                    const f = kf(v, L, [[21, 0], [24, 1]]);
                    return { backgroundColor: interpolateColor(f, [0, 1], [p.card, K.mint]), borderColor: interpolateColor(f, [0, 1], [p.field, K.mint]), transform: [{ scale: kf(v, L, [[21, 1], [24, 1.35], [27, 1]], EASE.back) }] };
                  }}
                >
                  <Part
                    t={c}
                    anim={(v) => {
                      'worklet';
                      return { opacity: kf(v, L, [[22, 0], [25, 1]]) };
                    }}
                  >
                    <Svg width={16} height={16} viewBox="0 0 24 24">
                      <Path d="M5 12l5 5 9-10" fill="none" stroke="#ffffff" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
                    </Svg>
                  </Part>
                </Part>
                <View style={{ flex: 1 }}>
                  <T size={11} w="900" color={p.primary} numberOfLines={1}>
                    {`${today.day} · ${t('mo.plan.today')}`.toUpperCase()}
                  </T>
                  <T size={16} w="900" numberOfLines={1}>
                    {today.what}
                  </T>
                  <T size={12} w="800" color={p.sub}>
                    {today.minutes}
                  </T>
                </View>
              </Part>
              <Svg width={8} height={92} style={{ position: 'absolute', left: 266, top: 0 }}>
                <Perforation t={c} />
              </Svg>
              <View style={{ position: 'absolute', left: 261, top: -9, width: 18, height: 18, borderRadius: 999, backgroundColor: p.bg }} />
              <View style={{ position: 'absolute', left: 261, bottom: -9, width: 18, height: 18, borderRadius: 999, backgroundColor: p.bg }} />

              {/* the stub */}
              <Part
                t={c}
                style={{ position: 'absolute', left: 270, top: 0, width: 84, height: 92, transformOrigin: '0% 50%' }}
                anim={(v) => {
                  'worklet';
                  return {
                    opacity: kf(v, L, [[50, 1], [51, 0]]),
                    transform: [
                      { translateX: kf(v, L, [[28, 0], [31, 4], [33, 2], [36, 14], [43, (dx + 14) * 0.45], [50, dx]], EASE.inOut) },
                      { translateY: kf(v, L, [[28, 0], [31, -2], [33, 0], [36, 4], [43, -150], [50, dy]], EASE.inOut) },
                      { rotate: `${kf(v, L, [[28, 0], [31, -4], [33, 3], [36, 10], [43, -14], [50, 0]], EASE.inOut)}deg` },
                      { scale: kf(v, L, [[36, 1], [43, 0.62], [50, 0.36]], EASE.inOut) },
                    ],
                  };
                }}
              >
                <Part
                  t={c}
                  style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, borderWidth: 3, borderLeftWidth: 0, borderTopRightRadius: 16, borderBottomRightRadius: 16, alignItems: 'center', justifyContent: 'center', gap: 6 }}
                  anim={(v) => {
                    'worklet';
                    const f = kf(v, L, [[20, 0], [26, 1]]);
                    return { backgroundColor: interpolateColor(f, [0, 1], [p.card, p.mintBg]), borderColor: interpolateColor(f, [0, 1], [p.tintEdge, K.mint]) };
                  }}
                >
                  <T size={12} w="900" color={p.primary} style={{ letterSpacing: 1 }}>
                    {today.short.toUpperCase()}
                  </T>
                  <Part
                    t={c}
                    anim={(v) => {
                      'worklet';
                      return { transform: [{ scale: kf(v, L, [[17, 0], [18.5, 1.2], [20, 1]], EASE.back) }] };
                    }}
                  >
                    <Star size={30} color={p.bg} stroke="#9AA1D9" />
                  </Part>
                </Part>
              </Part>
              {/* the punched-out star */}
              <Part
                t={c}
                style={{ position: 'absolute', left: 300, top: 51 }}
                anim={(v) => {
                  'worklet';
                  return { opacity: kf(v, L, [[17, 0], [18, 1], [34, 0]]), transform: [{ translateX: kf(v, L, [[17, 0], [34, 26]], EASE.in) }, { translateY: kf(v, L, [[17, 0], [34, 150]], EASE.in) }, { rotate: `${kf(v, L, [[17, 0], [34, 380]], EASE.in)}deg` }] };
                }}
              >
                <Star size={24} color={K.gold} stroke={K.goldEdge} />
              </Part>
              {/* the conductor's punch */}
              <Part
                t={c}
                style={{ position: 'absolute', left: 300, top: 24, width: 170, height: 80, transformOrigin: '7% 50%' }}
                anim={(v) => {
                  'worklet';
                  return {
                    opacity: kf(v, L, [[9, 0], [13, 1], [20, 1], [26, 0]]),
                    transform: [{ translateX: kf(v, L, [[9, 150], [16, 0], [20, 0], [26, 160]], EASE.inOut) }, { translateY: kf(v, L, [[9, 60], [16, 0], [20, 0], [26, -30]], EASE.inOut) }, { rotate: `${kf(v, L, [[9, 28], [16, 0], [20, 0], [26, -20]], EASE.inOut)}deg` }],
                  };
                }}
              >
                <Svg width={170} height={80} viewBox="0 0 170 80" style={{ overflow: 'visible' }}>
                  <Path d="M 58 44 L 160 62 Q 168 64 166 72 Q 163 78 155 76 L 52 54 Z" fill={K.blue} stroke={K.blueEdge} strokeWidth={3} strokeLinejoin="round" />
                  <Path d="M 4 40 Q 2 30 14 28 L 60 32 L 160 14 Q 168 12 168 20 Q 168 27 160 28 L 58 44 L 14 46 Q 4 46 4 40 Z" fill={K.violet} stroke={K.violetEdge} strokeWidth={3} strokeLinejoin="round" />
                  <Circle cx={58} cy={40} r={6} fill={K.gold} stroke={K.goldEdge} strokeWidth={2} />
                </Svg>
              </Part>
            </Part>

            {next ? (
              <Part
                t={c}
                style={{ position: 'absolute', left: 18, top: 388, width: 354, height: 56, borderWidth: 2, borderStyle: 'dashed', borderRadius: 14, backgroundColor: p.card, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14 }}
                anim={(v) => {
                  'worklet';
                  return { borderColor: interpolateColor(kf(v, L, [[52, 0], [56, 1]]), [0, 1], [p.line, K.blue]) };
                }}
              >
                <View style={{ width: 22, height: 22, borderRadius: 7, borderWidth: 3, borderColor: p.field }} />
                <View style={{ flex: 1 }}>
                  <T size={11} w="900" color={p.mute}>
                    {next.day.toUpperCase()}
                  </T>
                  <T size={14} w="800" numberOfLines={1}>
                    {next.what}
                  </T>
                </View>
                <Part
                  t={c}
                  style={{ paddingVertical: 3, paddingHorizontal: 10, borderRadius: 999, backgroundColor: K.blue }}
                  anim={(v) => {
                    'worklet';
                    return { opacity: kf(v, L, [[54, 0], [58, 1]]), transform: [{ translateX: kf(v, L, [[54, 12], [58, -2], [60, 0]], EASE.back) }] };
                  }}
                >
                  <T size={11} w="900" color="#ffffff" style={{ letterSpacing: 0.5 }}>
                    {t('mo.plan.next').toUpperCase()}
                  </T>
                </Part>
              </Part>
            ) : null}
          </>
        );
      }}
    </MomentOverlay>
  );
}

/* ------------------------------------------------------------------ 6 · study time goal */

const LT = 5600;
const R = 80;
const RING = 2 * Math.PI * R;
const HEAT = ['#e8e5ff', '#bbf7d0', '#4ade80', '#16a34a', '#166534'] as const;

function GoalRing({ t, from }: { t: SharedValue<number>; from: number }) {
  const props = useAnimatedProps(() => {
    'worklet';
    const f = kf(t.value, LT, [[6, from], [30, 1]], EASE.inOut);
    return { strokeDashoffset: RING * (1 - f), stroke: kf(t.value, LT, [[30, 0], [32, 1]]) > 0.5 ? K.mint : K.blue };
  });
  return <AnimatedCircle cx={95} cy={95} r={R} fill="none" strokeWidth={16} strokeLinecap="round" strokeDasharray={`${RING} ${RING}`} animatedProps={props} />;
}

/**
 * Weekly study goal reached (board 6): the time counts up as the ring closes, a spark runs once round it and "Goal met!" pops;
 * then today's square on the two-week heat map darkens step by step to its colour.
 */
export function TimeGoalMoment({ steps, goal, cells, todayLevel, onDone }: { steps: string[]; goal: string; cells: number[]; todayLevel: number; onDone: () => void }) {
  const t = useT();
  const p = kp();
  const L = LT;
  const rollAt = steps.slice(1).map((_, i) => 6 + ((i + 1) * 24) / (steps.length - 1));
  return (
    <MomentOverlay length={L} onDone={onDone} label={t('mo.goal.met')}>
      {(c) => (
        <>
          <View style={{ position: 'absolute', left: 18, right: 18, top: 50, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <ArtIcon name="ui-clock" size={40} />
            <View>
              <T size={18} w="900">
                {t('mo.goal.title')}
              </T>
              <T size={13} w="800" color={p.sub}>
                {t('mo.goal.weekly', { goal })}
              </T>
            </View>
          </View>

          <View style={{ position: 'absolute', left: 195, top: 210, width: 0, height: 0 }}>
            <Part
              t={c}
              style={{ position: 'absolute', left: -95, top: -95, width: 190, height: 190, borderRadius: 999, borderWidth: 6, borderColor: K.gold }}
              anim={(v) => {
                'worklet';
                return { opacity: kf(v, L, [[32, 0], [34, 0.9], [48, 0]], EASE.out), transform: [{ scale: kf(v, L, [[32, 0.9], [48, 1.5]], EASE.out) }] };
              }}
            />
            <Svg width={190} height={190} viewBox="0 0 190 190" style={{ position: 'absolute', left: -95, top: -95, transform: [{ rotate: '-90deg' }] }}>
              <Circle cx={95} cy={95} r={R} fill="none" stroke={p.track} strokeWidth={16} />
              <GoalRing t={c} from={0.84} />
            </Svg>
            <Part
              t={c}
              style={{ position: 'absolute', left: -95, top: -95, width: 190, height: 190 }}
              anim={(v) => {
                'worklet';
                return { opacity: kf(v, L, [[30, 0], [31, 1], [42, 1], [44, 0]]), transform: [{ rotate: `${kf(v, L, [[30, 0], [42, 360]], EASE.inOut)}deg` }] };
              }}
            >
              <View style={{ position: 'absolute', left: 86, top: 6, width: 18, height: 18, borderRadius: 999, backgroundColor: K.gold, boxShadow: '0 0 14px 6px rgba(255,201,60,0.7)' }} />
            </Part>
            <View style={{ position: 'absolute', left: -75, top: -50, width: 150, height: 100, alignItems: 'center', justifyContent: 'center' }}>
              <Part
                t={c}
                style={{ position: 'absolute', alignItems: 'center' }}
                anim={(v) => {
                  'worklet';
                  return { opacity: kf(v, L, [[33, 1], [36, 0]]), transform: [{ scale: kf(v, L, [[33, 1], [36, 0.6]]) }] };
                }}
              >
                <StepRoll t={c} length={L} at={rollAt} height={40} step={2}>
                  {steps.map((s, i) => (
                    <T key={i} size={32} lh={40} w="900" color={p.primary} center>
                      {s}
                    </T>
                  ))}
                </StepRoll>
                <T size={13} w="800" color={p.sub}>
                  {t('mo.goal.of', { goal })}
                </T>
              </Part>
              <Part
                t={c}
                style={{ position: 'absolute', alignItems: 'center', gap: 2 }}
                anim={(v) => {
                  'worklet';
                  return popAt(v, L, 34, 38, 41);
                }}
              >
                <ArtIcon name="ui-done" size={40} />
                <T size={20} w="900" color={p.mintInk}>
                  {t('mo.goal.met')}
                </T>
              </Part>
            </View>
          </View>

          <View style={{ position: 'absolute', left: 18, right: 18, top: 338, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 18, backgroundColor: p.card, boxShadow: `0 4px 0 0 ${p.line}`, gap: 10 }}>
            <T size={14} w="900">
              {t('mo.goal.twoWeeks')}
            </T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {cells.map((lvl, i) => {
                const isToday = i === cells.length - 1;
                const w = 40;
                if (!isToday) return <View key={i} style={{ width: w, height: 30, borderRadius: 8, backgroundColor: HEAT[Math.max(0, Math.min(4, lvl))] }} />;
                const stops: Stop[] = [[40, 0]];
                const bump: Stop[] = [[40, 1]];
                for (let k = 1; k <= todayLevel; k++) {
                  stops.push([40 + 4 * k, k]);
                  bump.push([38 + 4 * k, 1], [39 + 4 * k, 1.22], [40 + 4 * k, 1]);
                }
                return (
                  <Part
                    key={i}
                    t={c}
                    style={{ width: w, height: 30, borderRadius: 8, borderWidth: 2, borderColor: K.blue }}
                    anim={(v) => {
                      'worklet';
                      const lv = Math.round(kf(v, L, stops));
                      return { backgroundColor: HEAT[lv] ?? HEAT[0], transform: [{ scale: kf(v, L, bump, EASE.back) }] };
                    }}
                  />
                );
              })}
            </View>
            <T size={12} w="800" color={p.sub}>
              {t('mo.goal.todayEdge')}
            </T>
          </View>
        </>
      )}
    </MomentOverlay>
  );
}
