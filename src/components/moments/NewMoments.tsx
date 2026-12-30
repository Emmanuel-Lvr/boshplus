import { Image, type ImageProps } from 'expo-image';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import Animated, { interpolateColor, type SharedValue } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { images } from '@/assets';
import { K, T, kp } from '@/components/kit';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { useT } from '@/i18n';

import { BurstBits, EASE, MomentOverlay, Part, StepRoll, kf, popIn, useDraw, useMayPlay, useMomentClock } from './kit';

/*
 * The canvas "BoshPlus new animation moments" (boards 1–8). Like every app moment they play once, show only real data (the
 * numbers come from the student's own logs), skip on a tap and are skipped under Reduce Motion. Buttons drawn on the boards
 * are left out: the screen underneath has the real ones.
 */

const AnimatedPath = Animated.createAnimatedComponent(Path);
const NAVY = '#2f3a85';
const NAVY_EDGE = '#1f2660';

/** Steps for a counter that climbs to `to`: a few values on the way, never repeating one. */
export function climbSteps(to: number, from = 0, count = 4): number[] {
  const out: number[] = [];
  for (let i = 0; i <= count; i++) {
    const v = Math.round(from + ((to - from) * i) / count);
    if (out[out.length - 1] !== v) out.push(v);
  }
  return out;
}

/** The roll percents for `values` (all but the first) spread evenly between `from` % and `to` %. */
const rollAt = (values: readonly number[], from: number, to: number) => values.slice(1).map((_, i, all) => from + ((to - from) * (i + 1)) / all.length);

function Num({ values, t, length, from, to, size, color }: { values: readonly number[]; t: SharedValue<number>; length: number; from: number; to: number; size: number; color: string }) {
  const height = Math.round(size * 1.15);
  return (
    <StepRoll t={t} length={length} at={rollAt(values, from, to)} height={height}>
      {values.map((v) => (
        <T key={v} size={size} lh={height} w="900" color={color} style={{ textAlign: 'right' }}>
          {v.toLocaleString('en-US')}
        </T>
      ))}
    </StepRoll>
  );
}

function Ollie({ t, length, at, source, size, style, label }: { t: SharedValue<number>; length: number; at: number; source: ImageProps['source']; size: number; style: object; label: string }) {
  return (
    <Part
      t={t}
      style={[{ position: 'absolute' }, style]}
      anim={(v) => {
        'worklet';
        return {
          opacity: kf(v, length, [[at, 0], [at + 6, 1]]),
          transform: [{ translateY: kf(v, length, [[at, 40], [at + 6, -6], [at + 9, 0]], EASE.back) }, { scale: kf(v, length, [[at, 0.6], [at + 6, 1.06], [at + 9, 1]], EASE.back) }],
        };
      }}
    >
      <Image source={source} contentFit="contain" style={{ width: size, height: size }} accessibilityLabel={label} />
    </Part>
  );
}

/** A card that rises into place between `from` % and `to` %. */
function Rise({ t, length, from, to, style, children }: { t: SharedValue<number>; length: number; from: number; to: number; style?: object; children: ReactNode }) {
  return (
    <Part
      t={t}
      style={style}
      anim={(v) => {
        'worklet';
        return { opacity: kf(v, length, [[from, 0], [to, 1]]), transform: [{ translateY: kf(v, length, [[from, 24], [to, 0]], EASE.back) }] };
      }}
    >
      {children}
    </Part>
  );
}

/* ------------------------------------------------------------------ 1 · streak freeze used */

export interface FreezeDay {
  label: string;
  state: 'done' | 'saved' | 'today' | 'future' | 'missed' | 'frozen';
}

const LF = 6000;

/**
 * Streak freeze used (board 1): the ice cube on the day a freeze covered wobbles, cracks and bursts, and the flame under it is
 * still lit; the freezes you hold count down by one, and a card says which day was saved.
 */
export function FreezeSavedMoment({ week, streak, heldBefore, heldAfter, dayName, onDone }: { week: FreezeDay[]; streak: number; heldBefore: number; heldAfter: number; dayName: string; onDone: () => void }) {
  const t = useT();
  const p = kp();
  const L = LF;
  return (
    <MomentOverlay length={L} onDone={onDone} label={t('nm.freeze.title', { day: dayName })}>
      {(c) => (
        <>
          <Rise t={c} length={L} from={2} to={10} style={{ position: 'absolute', left: 18, right: 18, top: 40, padding: 16, borderRadius: 18, backgroundColor: p.card, boxShadow: `0 4px 0 0 ${p.line}`, gap: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <ArtIcon name="ui-streak" size={26} />
                <T size={16} w="900">
                  {t('nm.freeze.streak', { n: streak })}
                </T>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 4, paddingLeft: 4, paddingRight: 10, borderRadius: 999, backgroundColor: p.cyanBg }}>
                <ArtIcon name="ui-freeze" size={22} />
                <T size={12} w="900" color={p.cyanInk}>
                  {t('nm.freeze.left')}
                </T>
                {heldBefore !== heldAfter ? (
                  <Num values={[heldBefore, heldAfter]} t={c} length={L} from={42} to={48} size={12} color={p.cyanInk} />
                ) : (
                  <T size={12} w="900" color={p.cyanInk}>
                    {String(heldAfter)}
                  </T>
                )}
              </View>
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              {week.map((d, i) => (
                <View key={i} style={{ alignItems: 'center', gap: 4 }}>
                  {d.state === 'saved' ? <SavedBead t={c} /> : <Bead state={d.state} />}
                  <T size={11} w={d.state === 'today' ? '900' : '800'} color={d.state === 'today' ? p.primary : d.state === 'saved' ? p.cyanInk : d.state === 'done' || d.state === 'frozen' ? p.sub : p.mute}>
                    {d.label}
                  </T>
                </View>
              ))}
            </View>
          </Rise>
          <Rise t={c} length={L} from={48} to={54} style={{ position: 'absolute', left: 18, right: 18, top: 220, padding: 18, borderRadius: 18, backgroundColor: NAVY, boxShadow: `0 5px 0 0 ${NAVY_EDGE}`, gap: 6 }}>
            <T size={11} w="900" color="#c9ceff" style={{ letterSpacing: 0.8 }}>
              {t('nm.freeze.tag')}
            </T>
            <T size={22} lh={28} w="900" color="#ffffff" style={{ maxWidth: 220 }}>
              {t('nm.freeze.title', { day: dayName })}
            </T>
            <T size={14} lh={20} color="#dee0ff" style={{ maxWidth: 210 }}>
              {t('nm.freeze.body', { n: streak })}
            </T>
          </Rise>
          <Ollie t={c} length={L} at={50} source={images.streak} size={120} style={{ right: 8, top: 268 }} label={t('nm.ollie')} />
        </>
      )}
    </MomentOverlay>
  );
}

function Bead({ state }: { state: FreezeDay['state'] }) {
  const p = kp();
  const lit = state === 'done';
  const ice = state === 'frozen';
  return (
    <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: lit ? K.gold : ice ? p.cyanBg : state === 'today' ? p.card : p.track, borderWidth: state === 'today' ? 2 : 0, borderColor: p.primary }}>
      {lit ? <ArtIcon name="ui-streak" size={24} /> : ice ? <ArtIcon name="ui-freeze" size={26} /> : null}
    </View>
  );
}

/** The day the freeze saved: the ice wobbles, cracks and bursts, and the flame is lit underneath. */
function SavedBead({ t }: { t: SharedValue<number> }) {
  const p = kp();
  const L = LF;
  const crack = useDraw(t, L, 20, 27, 40);
  const shards: [number, number, number][] = [
    [-34, -40, -90],
    [36, -34, 80],
    [-28, 30, 120],
    [32, 28, -120],
  ];
  return (
    <View style={{ width: 36, height: 36 }}>
      <Part
        t={t}
        style={{ position: 'absolute', left: 0, top: 0, width: 36, height: 36, borderRadius: 18, borderWidth: 3, borderColor: '#7fdcf0' }}
        anim={(v) => {
          'worklet';
          return { opacity: kf(v, L, [[31, 0], [34, 0.9], [42, 0]]), transform: [{ scale: kf(v, L, [[31, 0.6], [42, 2.1]], EASE.out) }] };
        }}
      />
      <Part
        t={t}
        style={{ position: 'absolute', left: 0, top: 0, width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' }}
        anim={(v) => {
          'worklet';
          const on = kf(v, L, [[28, 0], [33, 1]]);
          return { backgroundColor: interpolateColor(on, [0, 1], [p.cyanBg, K.gold]), transform: [{ scale: kf(v, L, [[28, 0.8], [33, 1.25], [38, 1]], EASE.back) }] };
        }}
      >
        <Part
          t={t}
          anim={(v) => {
            'worklet';
            return { opacity: kf(v, L, [[28, 0], [33, 1]]), transform: [{ scale: kf(v, L, [[28, 0.3], [33, 1.3], [38, 1]], EASE.back) }] };
          }}
        >
          <ArtIcon name="ui-streak" size={24} />
        </Part>
      </Part>
      <Part
        t={t}
        style={{ position: 'absolute', left: -6, top: -6 }}
        anim={(v) => {
          'worklet';
          const wob = kf(v, L, [[12, 0], [14, -8], [16, 7], [18, -5], [20, 0]]);
          return { opacity: kf(v, L, [[27, 1], [29, 0]]), transform: [{ rotate: `${wob}deg` }, { scale: kf(v, L, [[20, 1], [27, 1.08], [29, 1.3]]) }] };
        }}
      >
        <ArtIcon name="ui-freeze" size={48} />
        <View style={{ position: 'absolute', left: 0, top: 0 }}>
          <Svg width={48} height={48} viewBox="0 0 48 48">
            <AnimatedPath d="M 24 6 L 20 18 L 28 24 L 22 34 L 26 42 M 28 24 L 38 20 M 20 18 L 10 22" fill="none" stroke="#ffffff" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" strokeDasharray="40 40" animatedProps={crack} />
          </Svg>
        </View>
      </Part>
      {shards.map(([x, y, r], i) => (
        <Part
          key={i}
          t={t}
          style={{ position: 'absolute', left: 12, top: 12, width: 12, height: 10, borderRadius: 3, backgroundColor: i % 2 ? '#9fe4f5' : '#bdeefa' }}
          anim={(v) => {
            'worklet';
            const f = kf(v, L, [[27, 0], [36, 1]], EASE.out);
            return { opacity: kf(v, L, [[27, 0], [29, 1], [36, 0]]), transform: [{ translateX: x * f }, { translateY: y * f }, { rotate: `${r * f}deg` }] };
          }}
        />
      ))}
    </View>
  );
}

/* ------------------------------------------------------------------ 2 · welcome back */

const LW = 6400;

/**
 * Welcome back (board 2): after a few days away Ollie waves in, a spark from him lights a fresh flame, and your best streak
 * drops in as the gold target, joined by a dotted road. Nothing says what was lost.
 */
export function WelcomeBackMoment({ best, onDone }: { best: number; onDone: () => void }) {
  const t = useT();
  return (
    <MomentOverlay length={LW} onDone={onDone} label={t('nm.back.title')}>
      {(c) => <WelcomeBoard t={c} best={best} />}
    </MomentOverlay>
  );
}

function WelcomeBoard({ t: c, best }: { t: SharedValue<number>; best: number }) {
  const t = useT();
  const p = kp();
  const L = LW;
  const road = useDraw(c, L, 48, 60, 300);
  return (
    <>
      <Part
        t={c}
        style={{ position: 'absolute', left: 0, right: 0, top: 34, alignItems: 'center', gap: 8 }}
        anim={(v) => {
          'worklet';
          return popIn(v, L, 12, 17, 20);
        }}
      >
        <T size={30} lh={36} w="900" center>
          {t('nm.back.title')}
        </T>
        <T size={15} lh={21} color={p.sub} center style={{ maxWidth: 320 }}>
          {t('nm.back.body')}
        </T>
      </Part>
      <View style={{ position: 'absolute', left: 0, top: 120 }}>
        <Svg width={390} height={240} viewBox="0 0 390 240">
          <AnimatedPath d="M 86 120 C 150 40, 230 200, 300 96" fill="none" stroke={K.goldEdge} strokeWidth={4} strokeLinecap="round" strokeDasharray="300 300" animatedProps={road} />
        </Svg>
      </View>
      {/* the new flame: a cold dashed outline that a spark lights */}
      <View style={{ position: 'absolute', left: 50, top: 202, width: 72, height: 72 }}>
        <Part
          t={c}
          style={{ position: 'absolute', left: -8, top: -8, width: 88, height: 88, borderRadius: 44, backgroundColor: 'rgba(255,201,60,0.45)' }}
          anim={(v) => {
            'worklet';
            return { opacity: kf(v, L, [[31, 0], [36, 0.8], [44, 0]]), transform: [{ scale: kf(v, L, [[31, 0.5], [36, 1], [44, 1.8]]) }] };
          }}
        />
        <Part
          t={c}
          style={{ position: 'absolute', left: 0, top: 0 }}
          anim={(v) => {
            'worklet';
            return { opacity: kf(v, L, [[30, 1], [34, 0]]) };
          }}
        >
          <Svg width={72} height={72} viewBox="0 0 72 72">
            <Path d="M 36 8 C 44 22 58 30 54 48 C 51 60 42 66 36 66 C 26 66 18 58 18 46 C 18 34 28 30 30 18 C 33 24 36 26 36 8 Z" fill="none" stroke={p.field} strokeWidth={3} strokeDasharray="5 5" strokeLinejoin="round" />
          </Svg>
        </Part>
        <Part
          t={c}
          style={{ position: 'absolute', left: 6, top: 6 }}
          anim={(v) => {
            'worklet';
            return { opacity: kf(v, L, [[30, 0], [35, 1]]), transform: [{ scale: kf(v, L, [[30, 0.2], [35, 1.25], [38, 1]], EASE.back) }] };
          }}
        >
          <ArtIcon name="ui-streak" size={60} />
        </Part>
        <T size={12} w="900" color={p.orangeInk} center style={{ position: 'absolute', left: -20, right: -20, top: 78 }}>
          {t('nm.back.day1')}
        </T>
      </View>
      {/* your best, as the target */}
      <Part
        t={c}
        style={{ position: 'absolute', left: 252, top: 166, width: 100, alignItems: 'center', gap: 6 }}
        anim={(v) => {
          'worklet';
          return { opacity: kf(v, L, [[38, 0], [44, 1]]), transform: [{ translateY: kf(v, L, [[38, -60], [44, 4], [48, 0]], EASE.back) }, { scale: kf(v, L, [[38, 0.7], [44, 1.06], [48, 1]], EASE.back) }] };
        }}
      >
        <View style={{ width: 84, height: 84, borderRadius: 42, backgroundColor: p.goldBg, borderWidth: 4, borderColor: K.gold, alignItems: 'center', justifyContent: 'center' }}>
          <Part
            t={c}
            style={{ position: 'absolute', left: -10, top: -10, width: 96, height: 96, borderRadius: 48, borderWidth: 3, borderColor: K.gold }}
            anim={(v) => {
              'worklet';
              return { opacity: kf(v, L, [[43, 0], [45, 0.9], [54, 0]]), transform: [{ scale: kf(v, L, [[43, 0.6], [54, 1.9]], EASE.out) }] };
            }}
          />
          <ArtIcon name="ui-trophy" size={30} />
          <T size={18} lh={20} w="900" color={p.goldInk}>
            {String(best)}
          </T>
        </View>
        <T size={12} w="900" color={p.goldInk} style={{ letterSpacing: 0.4 }}>
          {t('nm.back.best')}
        </T>
      </Part>
      <Rise t={c} length={L} from={58} to={65} style={{ position: 'absolute', left: 18, right: 150, top: 330 }}>
        <T size={17} lh={23} w="900">
          {t('nm.back.beat', { n: best + 1 })}
        </T>
      </Rise>
      {/* Ollie, and the spark that jumps from him to the flame */}
      <Part
        t={c}
        style={{ position: 'absolute', right: 6, top: 300, width: 130, height: 130 }}
        anim={(v) => {
          'worklet';
          return { opacity: kf(v, L, [[4, 0], [12, 1]]), transform: [{ translateX: kf(v, L, [[4, 70], [12, -6], [15, 0]], EASE.back) }, { rotate: `${kf(v, L, [[4, 10], [12, -3], [15, 0]])}deg` }] };
        }}
      >
        <Image source={images.wave} contentFit="contain" style={{ width: 130, height: 130 }} accessibilityLabel={t('nm.ollie')} />
      </Part>
      <Part
        t={c}
        style={{ position: 'absolute', left: 266, top: 320, width: 14, height: 14, borderRadius: 7, backgroundColor: K.gold, boxShadow: '0 0 12px 4px rgba(255,143,31,0.7)' }}
        anim={(v) => {
          'worklet';
          const f = kf(v, L, [[24, 0], [31, 1]], EASE.inOut);
          // An arc from Ollie's wing to the flame.
          return { opacity: kf(v, L, [[22, 0], [24, 1], [31, 1], [33, 0]]), transform: [{ translateX: -186 * f }, { translateY: -80 * f + -60 * Math.sin(f * Math.PI) }, { scale: 1 - 0.4 * f }] };
        }}
      />
    </>
  );
}

/* ------------------------------------------------------------------ 3 · perfect quiz */

const LP = 6000;

/**
 * Perfect quiz (board 3): one dot per question ticks green in turn while the score rolls up, a gold rim lights round the card
 * and the FLAWLESS stamp slams down with a ring and sparks; Ollie rises with the trophy. No extra XP: the stamp is the reward.
 */
export function PerfectQuizMoment({ total, title, onDone }: { total: number; title: string; onDone: () => void }) {
  const t = useT();
  const p = kp();
  const L = LP;
  const dots = Math.min(total, 12);
  const values = climbSteps(total);
  return (
    <MomentOverlay length={L} onDone={onDone} label={t('nm.perfect.a11y', { n: total })}>
      {(c) => (
        <>
          <Rise t={c} length={L} from={2} to={10} style={{ position: 'absolute', left: 18, right: 18, top: 40, height: 260 }}>
            <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderRadius: 22, backgroundColor: p.card, boxShadow: `0 5px 0 0 ${p.line}`, padding: 20, alignItems: 'center', gap: 12 }}>
              <T size={11} w="900" color={p.sub} numberOfLines={1} style={{ letterSpacing: 0.8 }}>
                {title.toUpperCase()}
              </T>
              <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6 }}>
                <Num values={values} t={c} length={L} from={10} to={32} size={56} color={p.mintInk} />
                <T size={28} lh={50} w="900" color={p.sub}>
                  {`/ ${total}`}
                </T>
              </View>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {Array.from({ length: dots }, (_, i) => {
                  const at = 10 + (22 * (i + 1)) / dots;
                  return (
                    <Part
                      key={i}
                      t={c}
                      style={{ width: 20, height: 20, borderRadius: 10 }}
                      anim={(v) => {
                        'worklet';
                        const on = kf(v, L, [[at - 1, 0], [at, 1]]);
                        return { backgroundColor: interpolateColor(on, [0, 1], [p.track, K.mint]), transform: [{ scale: kf(v, L, [[at - 1, 1], [at, 1.3], [at + 2, 1]], EASE.back) }] };
                      }}
                    />
                  );
                })}
              </View>
              <T size={15} lh={21} color={p.sub} center>
                {t('nm.perfect.body')}
              </T>
            </View>
            {/* the gold rim */}
            <Part
              t={c}
              style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderRadius: 22, borderWidth: 4, borderColor: K.gold }}
              anim={(v) => {
                'worklet';
                return { opacity: kf(v, L, [[32, 0], [40, 1]]) };
              }}
            />
            {/* the stamp */}
            <View style={{ position: 'absolute', right: 8, top: 184, width: 150, height: 60 }}>
              <Part
                t={c}
                style={{ position: 'absolute', left: 15, top: -30, width: 120, height: 120, borderRadius: 60, borderWidth: 4, borderColor: K.gold }}
                anim={(v) => {
                  'worklet';
                  return { opacity: kf(v, L, [[43, 0], [45, 0.9], [54, 0]]), transform: [{ scale: kf(v, L, [[43, 0.5], [54, 2]], EASE.out) }] };
                }}
              />
              <View style={{ position: 'absolute', left: 75, top: 30 }}>
                <BurstBits t={c} length={L} at={44} end={56} distance={80} />
              </View>
              <Part
                t={c}
                style={{ position: 'absolute', left: 0, top: 0, width: 150, height: 60, alignItems: 'center', justifyContent: 'center', borderRadius: 12, borderWidth: 4, borderColor: K.goldEdge, backgroundColor: 'rgba(255,241,201,0.94)' }}
                anim={(v) => {
                  'worklet';
                  const sx = kf(v, L, [[40, 2.4], [44, 0.9], [46, 1.06], [48, 1]]);
                  const sy = kf(v, L, [[40, 2.4], [44, 1.1], [46, 0.94], [48, 1]]);
                  return { opacity: kf(v, L, [[40, 0], [44, 1]]), transform: [{ rotate: '-14deg' }, { scaleX: sx }, { scaleY: sy }] };
                }}
              >
                <T size={24} w="900" color="#6b4a00" numberOfLines={1} adjustsFontSizeToFit style={{ letterSpacing: 2, width: 130, textAlign: 'center' }}>
                  {t('nm.perfect.stamp')}
                </T>
              </Part>
            </View>
          </Rise>
          <Ollie t={c} length={L} at={50} source={images.trophy} size={150} style={{ left: 120, top: 314 }} label={t('nm.ollie')} />
        </>
      )}
    </MomentOverlay>
  );
}

/* ------------------------------------------------------------------ 4 · exam countdown milestone */

const LC = 6400;

/**
 * Exam countdown milestone (board 4): the calendar's page tears off from yesterday's number to today's, which lands with a
 * squash; the "N DAYS TO GO" ribbon unrolls, and the plan's daily pace and focus subjects rise. Ollie joins in his exam pose.
 */
export function CountdownMoment({ exam, days, pace, focus, onDone }: { exam: string; days: number; pace: number; focus: string[]; onDone: () => void }) {
  const t = useT();
  const p = kp();
  const L = LC;
  const left = t(days === 1 ? 'nm.count.one' : 'nm.count.many', { n: days });
  return (
    <MomentOverlay length={L} onDone={onDone} label={left}>
      {(c) => (
        <>
          <Part
            t={c}
            style={{ position: 'absolute', left: 105, top: 40, width: 180, height: 190 }}
            anim={(v) => {
              'worklet';
              return popIn(v, L, 6, 12, 16, 0.4);
            }}
          >
            <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderRadius: 22, backgroundColor: p.card, boxShadow: `0 6px 0 0 ${p.line}`, overflow: 'hidden' }}>
              <View style={{ height: 44, backgroundColor: NAVY, alignItems: 'center', justifyContent: 'center' }}>
                <T size={12} w="900" color="#ffffff" numberOfLines={1} style={{ letterSpacing: 1 }}>
                  {t('nm.count.head', { exam }).toUpperCase()}
                </T>
              </View>
              <Part
                t={c}
                style={{ position: 'absolute', left: 0, right: 0, top: 44, bottom: 0, alignItems: 'center', justifyContent: 'center' }}
                anim={(v) => {
                  'worklet';
                  return { transform: [{ scaleX: kf(v, L, [[26, 1], [30, 1.1], [33, 0.96], [36, 1]]) }, { scaleY: kf(v, L, [[26, 1], [30, 0.9], [33, 1.04], [36, 1]]) }] };
                }}
              >
                <T size={88} lh={100} w="900" color={p.primary}>
                  {String(days)}
                </T>
              </Part>
              {/* yesterday's page tears away */}
              <Part
                t={c}
                style={{ position: 'absolute', left: 0, right: 0, top: 44, bottom: 0, backgroundColor: p.card, borderTopWidth: 2, borderStyle: 'dashed', borderColor: p.tintEdge, alignItems: 'center', justifyContent: 'center' }}
                anim={(v) => {
                  'worklet';
                  return { opacity: kf(v, L, [[29, 1], [30, 0]]), transform: [{ translateX: kf(v, L, [[18, 0], [22, -4], [30, -90]], EASE.in) }, { translateY: kf(v, L, [[18, 0], [22, 4], [30, 240]], EASE.in) }, { rotate: `${kf(v, L, [[18, 0], [22, -6], [30, -38]])}deg` }] };
                }}
              >
                <T size={88} lh={100} w="900" color={p.mute}>
                  {String(days + 1)}
                </T>
              </Part>
            </View>
          </Part>
          <Part
            t={c}
            style={{ position: 'absolute', left: 60, right: 60, top: 246, paddingVertical: 8, borderRadius: 12, backgroundColor: K.gold, boxShadow: `0 4px 0 0 ${K.goldEdge}`, alignItems: 'center' }}
            anim={(v) => {
              'worklet';
              return { opacity: kf(v, L, [[36, 0], [38, 1]]), transform: [{ scaleX: kf(v, L, [[36, 0.1], [44, 1]], EASE.cubic) }] };
            }}
          >
            <T size={17} w="900" color={K.ink} style={{ letterSpacing: 1 }}>
              {left.toUpperCase()}
            </T>
          </Part>
          <Rise t={c} length={L} from={44} to={49} style={{ position: 'absolute', left: 18, top: 306, maxWidth: 230 }}>
            <T size={16} lh={22} w="900">
              {t('nm.count.pace', { n: pace })}
            </T>
          </Rise>
          {focus.length > 0 ? (
            <Rise t={c} length={L} from={50} to={56} style={{ position: 'absolute', left: 18, top: 356, maxWidth: 240, gap: 8 }}>
              <T size={13} lh={18} color={p.sub}>
                {t('nm.count.focus')}
              </T>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {focus.slice(0, 3).map((f) => (
                  <View key={f} style={{ paddingVertical: 5, paddingHorizontal: 10, borderRadius: 999, backgroundColor: p.tint }}>
                    <T size={12} w="900" color={p.onTint}>
                      {f}
                    </T>
                  </View>
                ))}
              </View>
            </Rise>
          ) : null}
          <Ollie t={c} length={L} at={54} source={images.exam} size={124} style={{ right: 4, top: 300 }} label={t('nm.ollie')} />
        </>
      )}
    </MomentOverlay>
  );
}

/* ------------------------------------------------------------------ 5 · Sunday recap */

const LR = 9000;

export interface RecapView {
  range: string;
  minutes: number;
  days: { label: string; minutes: number }[];
  best: number | null;
  bestName: string;
  lessons: number;
  questions: number;
  streak: number;
  goal: string;
}

/**
 * The Sunday recap (board 5): a three-page story on a navy card. Your minutes count up, then the day bars grow and the best day
 * turns gold under a crown, then lessons, questions and streak pop in with next week's goal. Tapping skips it, like a story.
 */
export function WeekRecapMoment({ recap, onDone }: { recap: RecapView; onDone: () => void }) {
  const t = useT();
  return (
    <MomentOverlay length={LR} onDone={onDone} label={t('nm.recap.title')}>
      {(c) => <RecapBoard t={c} r={recap} />}
    </MomentOverlay>
  );
}

function Page({ t, from, to, children }: { t: SharedValue<number>; from: number; to: number; children: ReactNode }) {
  const L = LR;
  return (
    <Part
      t={t}
      style={{ position: 'absolute', left: 0, right: 0, top: 40, bottom: 0, padding: 22 }}
      anim={(v) => {
        'worklet';
        return {
          opacity: kf(v, L, [[from, 0], [from + 3, 1], [to - 2, 1], [to + 1, 0]]),
          transform: [{ translateX: kf(v, L, [[from, 30], [from + 3, 0], [to - 2, 0], [to + 1, -30]]) }],
        };
      }}
    >
      {children}
    </Part>
  );
}

function RecapBoard({ t: c, r }: { t: SharedValue<number>; r: RecapView }) {
  const t = useT();
  const L = LR;
  const tallest = Math.max(1, ...r.days.map((d) => d.minutes));
  const segs: [number, number][] = [
    [0, 30],
    [30, 62],
    [62, 92],
  ];
  return (
    <View style={{ position: 'absolute', left: 18, right: 18, top: 20, height: 500, borderRadius: 24, backgroundColor: NAVY, boxShadow: `0 6px 0 0 ${NAVY_EDGE}`, overflow: 'hidden' }}>
      <View style={{ position: 'absolute', left: 16, right: 16, top: 14, flexDirection: 'row', gap: 6 }}>
        {segs.map(([a, b], i) => (
          <View key={i} style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.25)', overflow: 'hidden' }}>
            <Part
              t={c}
              style={{ height: 5, width: '100%', backgroundColor: '#ffffff', transformOrigin: 'left' }}
              anim={(v) => {
                'worklet';
                return { transform: [{ scaleX: kf(v, L, [[a, 0], [b, 1]]) }] };
              }}
            />
          </View>
        ))}
      </View>

      <Page t={c} from={0} to={30}>
        <View style={{ alignItems: 'center', gap: 8 }}>
          <T size={12} w="900" color="#c9ceff" style={{ letterSpacing: 1 }}>
            {r.range.toUpperCase()}
          </T>
          <T size={26} lh={32} w="900" color="#ffffff">
            {t('nm.recap.title')}
          </T>
          <View style={{ marginTop: 26 }}>
            <Num values={climbSteps(r.minutes, 0, 5)} t={c} length={L} from={5} to={22} size={72} color={K.gold} />
          </View>
          <T size={16} w="900" color="#ffffff">
            {t('nm.recap.minutes')}
          </T>
          <Image source={images.reading} contentFit="contain" style={{ marginTop: 22, width: 120, height: 120 }} accessibilityLabel={t('nm.ollie')} />
        </View>
      </Page>

      <Page t={c} from={30} to={62}>
        <T size={24} lh={30} w="900" color="#ffffff">
          {r.best === null ? t('nm.recap.noTime') : t('nm.recap.best', { day: r.bestName })}
        </T>
        {r.best !== null ? (
          <T size={14} color="#c9ceff">
            {t('nm.recap.bestMinutes', { n: r.days[r.best].minutes })}
          </T>
        ) : null}
        <View style={{ marginTop: 40, height: 190, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
          {r.days.map((d, i) => {
            const h = Math.max(6, Math.round((150 * d.minutes) / tallest));
            const top = i === r.best;
            return (
              <View key={i} style={{ alignItems: 'center', gap: 6 }}>
                {top ? (
                  <Part
                    t={c}
                    anim={(v) => {
                      'worklet';
                      return { opacity: kf(v, L, [[48, 0], [52, 1]]), transform: [{ translateY: kf(v, L, [[48, -30], [52, 3], [55, 0]], EASE.back) }, { scale: kf(v, L, [[48, 0.6], [52, 1.1], [55, 1]], EASE.back) }] };
                    }}
                  >
                    <ArtIcon name="ui-crown" size={30} />
                  </Part>
                ) : null}
                <Part
                  t={c}
                  style={{ width: 30, height: h, borderRadius: 8, transformOrigin: 'bottom' }}
                  anim={(v) => {
                    'worklet';
                    const gold = top ? kf(v, L, [[46, 0], [50, 1]]) : 0;
                    return { backgroundColor: interpolateColor(gold, [0, 1], ['#5f6bc4', K.gold]), transform: [{ scaleY: kf(v, L, [[34, 0], [44, 1]], EASE.back) }] };
                  }}
                />
                <T size={11} w={top ? '900' : '800'} color={top ? '#ffffff' : '#c9ceff'}>
                  {d.label}
                </T>
              </View>
            );
          })}
        </View>
      </Page>

      <Page t={c} from={62} to={98}>
        <T size={26} lh={32} w="900" color="#ffffff">
          {t('nm.recap.did')}
        </T>
        <View style={{ marginTop: 14, flexDirection: 'row', gap: 8 }}>
          {[
            { icon: 'ui-done' as const, n: r.lessons, label: t('nm.recap.lessons'), at: 66 },
            { icon: 'icon-xp' as const, n: r.questions, label: t('nm.recap.questions'), at: 69 },
            { icon: 'ui-streak' as const, n: r.streak, label: t('nm.recap.streak'), at: 72 },
          ].map((tile) => (
            <Part
              key={tile.label}
              t={c}
              style={{ flex: 1, paddingVertical: 12, paddingHorizontal: 6, borderRadius: 16, backgroundColor: '#ffffff', alignItems: 'center', gap: 2 }}
              anim={(v) => {
                'worklet';
                return popIn(v, L, tile.at, tile.at + 4, tile.at + 6, 0.6);
              }}
            >
              <ArtIcon name={tile.icon} size={28} />
              <T size={22} w="900" color={K.ink}>
                {tile.n.toLocaleString('en-US')}
              </T>
              <T size={11} w="800" color="#444656" numberOfLines={1} style={{ letterSpacing: 0.4 }}>
                {tile.label}
              </T>
            </Part>
          ))}
        </View>
        <Rise t={c} length={L} from={78} to={83} style={{ marginTop: 22 }}>
          <T size={16} lh={22} w="900" color="#ffffff">
            {r.goal}
          </T>
        </Rise>
      </Page>
    </View>
  );
}

/* ------------------------------------------------------------------ 6 · League result */

const LL = 6400;

/**
 * League week result (board 6): on the first League visit of a new week, last week's final place rolls in and lands, with
 * the XP that earned it; a top-3 place gets the crown. Then a fresh board slides up with every bar back to zero.
 */
export function LeagueResultMoment({ rank, total, xp, course, ordinal, onDone }: { rank: number; total: number; xp: number; course: string; ordinal: string; onDone: () => void }) {
  const t = useT();
  const p = kp();
  const L = LL;
  const start = Math.min(total, rank + 8);
  const values = start > rank ? climbSteps(rank, start, Math.min(4, start - rank)) : [rank];
  const podium = rank <= 3;
  return (
    <MomentOverlay length={L} onDone={onDone} label={t('nm.league.a11y', { place: ordinal, total })}>
      {(c) => (
        <>
          <Part
            t={c}
            style={{ position: 'absolute', left: 18, right: 18, top: 34 }}
            anim={(v) => {
              'worklet';
              return {
                opacity: kf(v, L, [[2, 0], [10, 1]]),
                transform: [{ translateY: kf(v, L, [[2, -60], [10, 4], [12, 0], [44, 0], [52, -14]], EASE.back) }, { scale: kf(v, L, [[44, 1], [52, 0.94]], EASE.cubic) }],
              };
            }}
          >
            <View style={{ borderRadius: 22, backgroundColor: NAVY, boxShadow: `0 6px 0 0 ${NAVY_EDGE}`, padding: 20, alignItems: 'center', gap: 6 }}>
              <T size={12} w="900" color="#c9ceff" numberOfLines={1} style={{ letterSpacing: 1 }}>
                {t('nm.league.head', { course }).toUpperCase()}
              </T>
              <T size={18} w="900" color="#ffffff">
                {t('nm.league.finished')}
              </T>
              <Part
                t={c}
                style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 2 }}
                anim={(v) => {
                  'worklet';
                  return { transform: [{ scaleX: kf(v, L, [[29, 1], [31, 1.18], [34, 0.95], [37, 1]]) }, { scaleY: kf(v, L, [[29, 1], [31, 0.86], [34, 1.05], [37, 1]]) }] };
                }}
              >
                {podium ? <ArtIcon name="ui-crown" size={40} style={{ marginBottom: 18 }} /> : null}
                <Num values={values} t={c} length={L} from={12} to={30} size={76} color={K.gold} />
                <T size={28} lh={64} w="900" color={K.gold}>
                  {ordinal.replace(/^\d+/, '')}
                </T>
              </Part>
              <Part
                t={c}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6, paddingLeft: 6, paddingRight: 14, borderRadius: 999, backgroundColor: K.gold, boxShadow: `0 3px 0 0 ${K.goldEdge}` }}
                anim={(v) => {
                  'worklet';
                  return popIn(v, L, 30, 35, 38, 0.6);
                }}
              >
                <ArtIcon name="ui-trophy" size={24} />
                <T size={14} w="900" color={K.ink}>
                  {podium ? t('nm.league.podium') : t('nm.league.xp', { n: xp.toLocaleString('en-US') })}
                </T>
              </Part>
              <T size={14} color="#dee0ff">
                {t('nm.league.of', { n: total })}
              </T>
            </View>
          </Part>
          <Part
            t={c}
            style={{ position: 'absolute', left: 18, right: 18, top: 316, padding: 16, borderRadius: 18, backgroundColor: p.card, boxShadow: `0 4px 0 0 ${p.line}`, gap: 10 }}
            anim={(v) => {
              'worklet';
              return { opacity: kf(v, L, [[44, 0], [52, 1]]), transform: [{ translateY: kf(v, L, [[44, 80], [52, -4], [56, 0]], EASE.back) }] };
            }}
          >
            <T size={16} w="900">
              {t('nm.league.newWeek')}
            </T>
            <T size={13} lh={18} color={p.sub} style={{ maxWidth: 200 }}>
              {t('nm.league.zero')}
            </T>
            <View style={{ gap: 6, maxWidth: 200 }}>
              {[0.9, 0.7, 0.55].map((w, i) => (
                <View key={i} style={{ height: 8, borderRadius: 4, backgroundColor: p.track, overflow: 'hidden' }}>
                  <Part
                    t={c}
                    style={{ height: 8, width: `${w * 100}%`, backgroundColor: i === 2 ? K.gold : K.blue, transformOrigin: 'left' }}
                    anim={(v) => {
                      'worklet';
                      return { transform: [{ scaleX: kf(v, L, [[52, 1], [58, 0]], EASE.cubic) }] };
                    }}
                  />
                </View>
              ))}
            </View>
          </Part>
          <Ollie t={c} length={L} at={54} source={images.celebrate} size={120} style={{ right: 8, top: 330 }} label={t('nm.ollie')} />
        </>
      )}
    </MomentOverlay>
  );
}

/* ------------------------------------------------------------------ 7 · titration end point */

const LE = 7000;
const DROP_AT = [8, 20, 32, 45] as const;

/**
 * The titration end point (board 7): drops fall from the burette one at a time; each of the first ones flashes the end-point
 * colour where it lands and swirls back, until the last turns the whole flask for good. The END POINT tag pops and the reading
 * card rises. `from` is the flask's colour before, `to` after (this trainer: pink to colourless). Without a `reading` (the full
 * titration, where reading the burette is the student's job) the card asks them to read it instead of giving it away.
 */
export function EndPointMoment({ reading, from, to, onDone }: { reading: string | null; from: string; to: string; onDone: () => void }) {
  const t = useT();
  const p = kp();
  const L = LE;
  return (
    <MomentOverlay length={L} onDone={onDone} label={reading ? t('nm.end.a11y', { reading }) : t('nm.end.tag')}>
      {(c) => (
        <>
          <View style={{ position: 'absolute', left: 0, top: 10 }}>
            <Svg width={390} height={300} viewBox="0 0 390 300">
              <Path d="M 230 30 h 8 v 260 h -8 Z M 198 70 h 40 v 8 h -40 Z" fill={p.field} />
              <Path d="M 186 10 h 18 v 190 h -18 Z" fill="#ffffff" stroke="#9aa0c8" strokeWidth={2} />
              <Path d="M 188 48 h 14 v 150 h -14 Z" fill="#dbe6ff" />
              <Path d="M 186 30 h 8 M 186 50 h 8 M 186 70 h 8 M 186 90 h 8 M 186 110 h 8 M 186 130 h 8 M 186 150 h 8 M 186 170 h 8" stroke="#9aa0c8" strokeWidth={1.5} />
              <Path d="M 180 200 h 30 v 9 h -30 Z" fill={K.blue} />
              <Path d="M 192 209 L 192 226 L 195 232 L 198 226 L 198 209 Z" fill="#ffffff" stroke="#9aa0c8" strokeWidth={2} />
            </Svg>
          </View>
          {DROP_AT.map((at) => (
            <Part
              key={at}
              t={c}
              style={{ position: 'absolute', left: 191, top: 244, width: 8, height: 10, borderRadius: 4, backgroundColor: '#9ec5ff' }}
              anim={(v) => {
                'worklet';
                return { opacity: kf(v, L, [[at, 0], [at + 1, 1], [at + 4, 1], [at + 4.1, 0]]), transform: [{ translateY: kf(v, L, [[at, 0], [at + 4, 118]], EASE.in) }] };
              }}
            />
          ))}
          <View style={{ position: 'absolute', left: 120, top: 422, width: 150, height: 14, borderRadius: 4, backgroundColor: '#ffffff', boxShadow: `0 3px 0 0 ${p.line}` }} />
          <Part
            t={c}
            style={{ position: 'absolute', left: 125, top: 274, width: 140, height: 150, transformOrigin: 'bottom' }}
            anim={(v) => {
              'worklet';
              const sw = kf(v, L, [[10, 0], [14, -4], [18, 4], [22, 0], [26, -4], [30, 4], [34, 0], [38, -4], [42, 4], [46, 0]]);
              return { transform: [{ rotate: `${sw}deg` }] };
            }}
          >
            <Part
              t={c}
              style={{ position: 'absolute', left: 0, top: 46, width: 140, height: 110, borderRadius: 70, borderWidth: 3, borderColor: '#ff6fae' }}
              anim={(v) => {
                'worklet';
                return { opacity: kf(v, L, [[53, 0], [55, 0.9], [63, 0]]), transform: [{ scale: kf(v, L, [[53, 0.7], [63, 1.5]], EASE.out) }] };
              }}
            />
            <Flask t={c} from={from} to={to} />
          </Part>
          <Part
            t={c}
            style={{ position: 'absolute', left: 24, top: 350, paddingVertical: 6, paddingHorizontal: 12, borderRadius: 999, backgroundColor: p.pinkBg }}
            anim={(v) => {
              'worklet';
              return popIn(v, L, 57, 60, 62);
            }}
          >
            <T size={12} w="900" color={p.pinkInk} style={{ letterSpacing: 0.6 }}>
              {t('nm.end.tag')}
            </T>
          </Part>
          <Rise t={c} length={L} from={62} to={68} style={{ position: 'absolute', left: 18, top: 40, width: 150, padding: 12, borderRadius: 16, backgroundColor: p.card, boxShadow: `0 4px 0 0 ${p.line}`, gap: 2 }}>
            {reading ? (
              <>
                <T size={11} w="900" color={p.sub} style={{ letterSpacing: 0.6 }}>
                  {t('nm.end.reading')}
                </T>
                <T size={22} w="900" color={p.primary}>
                  {`${reading} cm³`}
                </T>
                <T size={12} lh={16} color={p.sub}>
                  {t('nm.end.body')}
                </T>
              </>
            ) : (
              <T size={14} lh={19} w="900">
                {t('nm.end.readNow')}
              </T>
            )}
          </Rise>
          <Ollie t={c} length={L} at={66} source={images.labCheer} size={110} style={{ right: 6, top: 310 }} label={t('nm.ollie')} />
        </>
      )}
    </MomentOverlay>
  );
}

function Flask({ t, from, to }: { t: SharedValue<number>; from: string; to: string }) {
  const L = LE;
  const liquid = 'M 38 92 L 102 92 L 124 136 Q 127 143 120 143 L 20 143 Q 13 143 16 136 Z';
  return (
    <View style={{ position: 'absolute', left: 0, top: 0, width: 140, height: 150 }}>
      <Svg width={140} height={150} viewBox="0 0 140 150" style={{ position: 'absolute', left: 0, top: 0 }}>
        <Path d="M 58 4 L 82 4 L 82 50 L 126 136 Q 130 146 120 146 L 20 146 Q 10 146 14 136 L 58 50 Z" fill="#ffffff" stroke="#9aa0c8" strokeWidth={3} strokeLinejoin="round" />
        <Path d={liquid} fill={from} />
      </Svg>
      {/* the flask's new colour, for good after the last drop */}
      <Part
        t={t}
        style={{ position: 'absolute', left: 0, top: 0 }}
        anim={(v) => {
          'worklet';
          return { opacity: kf(v, L, [[49, 0], [56, 1]]) };
        }}
      >
        <Svg width={140} height={150} viewBox="0 0 140 150">
          <Path d={liquid} fill={to} />
        </Svg>
      </Part>
      {/* where each earlier drop lands: a flash of the new colour that swirls away */}
      {DROP_AT.slice(0, 3).map((at, i) => (
        <Part
          key={at}
          t={t}
          style={{ position: 'absolute', left: 52 - i * 2, top: 96, width: 36 + i * 4, height: 16 + i * 2, borderRadius: 20, backgroundColor: to, borderWidth: 1, borderColor: 'rgba(154,160,200,0.35)' }}
          anim={(v) => {
            'worklet';
            const s = at + 4;
            return { opacity: kf(v, L, [[s, 0], [s + 2, 0.95], [s + 8, 0]]), transform: [{ scale: kf(v, L, [[s, 0.3], [s + 2, 1], [s + 8, 1.8]]) }] };
          }}
        />
      ))}
    </View>
  );
}

/* ------------------------------------------------------------------ 8 · microscope focus (inline) */

const LS = 1800;

/**
 * The microscope snapping into focus (board 8), drawn over the eyepiece view rather than the whole screen, since the student is
 * still at work: a white flash ring and the IN FOCUS tag pop each time `play` changes to a new number. Nothing under Reduce
 * Motion (the "Sharp" label beside the knob already says so).
 */
export function FocusSnap({ play, label }: { play: number; label: string }) {
  const mayPlay = useMayPlay();
  if (!mayPlay || play === 0) return null;
  return <FocusSnapRun key={play} label={label} />;
}

function FocusSnapRun({ label }: { label: string }) {
  const c = useMomentClock(LS, true);
  const L = LS;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
      <Part
        t={c}
        style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, borderRadius: 999, borderWidth: 4, borderColor: '#ffffff', boxShadow: '0 0 18px 4px rgba(255,255,255,0.8)' }}
        anim={(v) => {
          'worklet';
          return { opacity: kf(v, L, [[0, 0], [8, 0.9], [40, 0]]), transform: [{ scale: kf(v, L, [[0, 0.95], [40, 1.12]], EASE.out) }] };
        }}
      />
      <Part
        t={c}
        style={{ position: 'absolute', bottom: 6, paddingVertical: 6, paddingHorizontal: 14, borderRadius: 999, backgroundColor: K.mint, boxShadow: `0 3px 0 0 ${K.mintEdge}` }}
        anim={(v) => {
          'worklet';
          return { opacity: kf(v, L, [[10, 0], [20, 1], [80, 1], [100, 0]]), transform: [{ scale: kf(v, L, [[10, 0.5], [20, 1.1], [26, 1]], EASE.back) }] };
        }}
      >
        <T size={12} w="900" color="#052e16" style={{ letterSpacing: 0.6 }}>
          {label}
        </T>
      </Part>
    </View>
  );
}
