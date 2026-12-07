import { Image } from 'expo-image';
import { useEffect } from 'react';
import { View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { Easing, interpolateColor, useAnimatedStyle, useSharedValue, withRepeat, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { K, T, kp } from '@/components/kit';
import { GameIcon } from '@/components/ui/GameIcon';
import { levelTitle } from '@/data/home';
import { useT, type StringKey } from '@/i18n';
import { xpAtLevel, xpToNext } from '@/lib/progress';
import { rankArt } from '@/ranks';
import type { Reward } from '@/store/user';

import { EASE, MomentOverlay, Part, Rays, bez, kf, type Stop } from './kit';

const L = 6000;
const COIN_PATH = [300, 76, 340, 150, 250, 150, 195, 212] as const;
/** When each of the four coins leaves the pill (%). */
const COINS = [10, 18, 26, 34] as const;

/** Where the jar's gold stands before and after (0–1 of this level), and what the line under it says at each coin. */
export function jarPlan(reward: Pick<Reward, 'xp' | 'totalXp' | 'fromLevel' | 'toLevel'>) {
  const before = reward.totalXp - reward.xp;
  const span = (level: number) => Math.max(1, xpToNext(level));
  const start = Math.min(1, Math.max(0, (before - xpAtLevel(reward.fromLevel)) / span(reward.fromLevel)));
  const leveledUp = reward.toLevel > reward.fromLevel;
  const end = leveledUp ? 1 : Math.min(1, Math.max(0, (reward.totalXp - xpAtLevel(reward.toLevel)) / span(reward.toLevel)));
  const fills = [0, 1, 2, 3, 4].map((i) => start + ((end - start) * i) / 4);
  const leftAt = (i: number) => Math.max(0, Math.round(xpAtLevel(reward.fromLevel + 1) - (before + (reward.xp * i) / 4)));
  const left = [0, 1, 2, 3, 4].map(leftAt);
  return { start, end, fills, left, leveledUp };
}

const WAVE = 'M 0 10 Q 15 0 30 10 T 60 10 T 90 10 T 120 10 T 150 10 T 180 10 T 210 10 T 240 10 T 270 10 T 300 10 V 16 H 0 Z';

function bubbleLook(v: number) {
  'worklet';
  return { opacity: v < 0.2 ? v * 4 : 0.8 * (1 - (v - 0.2) / 0.8), transform: [{ translateY: -70 * v }] };
}

/** The gold inside the jar: its wavy top runs on its own, with two bubbles rising. */
function Gold({ t, fills, leveledUp }: { t: SharedValue<number>; fills: number[]; leveledUp: boolean }) {
  const wave = useSharedValue(0);
  const bubble = useSharedValue(0);
  useEffect(() => {
    wave.value = withRepeat(withTiming(1, { duration: 1400, easing: Easing.linear }), -1, false);
    bubble.value = withRepeat(withTiming(1, { duration: 2200, easing: Easing.in(Easing.quad) }), -1, false);
  }, [wave, bubble]);
  const waveStyle = useAnimatedStyle(() => ({ transform: [{ translateX: -120 * wave.value }] }));
  const b1 = useAnimatedStyle(() => bubbleLook(bubble.value));
  const b2 = useAnimatedStyle(() => bubbleLook((bubble.value + 0.64) % 1));
  const stops: Stop[] = [
    [16, fills[0]],
    [19, fills[1]],
    [24, fills[1]],
    [27, fills[2]],
    [32, fills[2]],
    [35, fills[3]],
    [40, fills[3]],
    [43, leveledUp ? 1 : fills[4]],
  ];
  // The body's inside is 204 points tall (214 less the 5-point glass on each side).
  return (
    <Part
      t={t}
      style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }}
      anim={(v) => {
        'worklet';
        return { height: 164 * kf(v, L, stops, EASE.back) };
      }}
    >
      <LinearGradient colors={['#FFD34D', '#F0A800']} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} />
      <Animated.View style={[{ position: 'absolute', left: 0, top: -12 }, waveStyle]}>
        <Svg width={300} height={16} viewBox="0 0 300 16">
          <Path d={WAVE} fill="#FFD34D" />
        </Svg>
      </Animated.View>
      <GameIcon name="bolt" size={23} style={{ position: 'absolute', left: 20, bottom: 10, opacity: 0.55, transform: [{ rotate: '-20deg' }] }} />
      <GameIcon name="bolt" size={25} style={{ position: 'absolute', left: 60, bottom: 4, opacity: 0.55, transform: [{ rotate: '14deg' }] }} />
      <GameIcon name="bolt" size={22} style={{ position: 'absolute', right: 18, bottom: 14, opacity: 0.55 }} />
      <Animated.View style={[{ position: 'absolute', left: 40, bottom: 30, width: 8, height: 8, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.8)' }, b1]} />
      <Animated.View style={[{ position: 'absolute', left: 92, bottom: 20, width: 6, height: 6, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.8)' }, b2]} />
    </Part>
  );
}

/**
 * Quiz reward (canvas "BoshPlus app animations", board 3): the score dots fill, the XP earned arcs out of the pill as four
 * coins into a glass jar whose gold rises while "XP to Level N" ticks down. With a new level the jar wobbles, the cork pops,
 * light opens behind it, the rank badge spins out and the level chip rolls on. Without one, the coins just fill the jar.
 */
export function QuizRewardMoment({ reward, onDone }: { reward: Reward; onDone: () => void }) {
  const t = useT();
  const p = kp();
  const plan = jarPlan(reward);
  const { leveledUp } = plan;
  const newRank = levelTitle(reward.fromLevel).title !== levelTitle(reward.toLevel).title;
  const ribbon = newRank ? t('hx.moment.newRank', { rank: t(`rank.${levelTitle(reward.toLevel).title}` as StringKey) }) : t('hx.moment.levelUp');
  const next = reward.fromLevel + 1;
  const dots = reward.answered > 0 && reward.answered <= 12 ? Array.from({ length: reward.answered }, (_, i) => i < reward.correct) : [];
  const leftRows = [...plan.left.slice(0, 4).map((n) => t('mo.quiz.left', { n, level: next })), leveledUp ? t('hx.moment.levelUp') : t('mo.quiz.left', { n: plan.left[4], level: next })];

  return (
    <MomentOverlay length={L} onDone={onDone} label={t('mo.quiz.a11y', { xp: reward.xp })}>
      {(c) => (
        <>
          {/* the score and the XP earned */}
          <View style={{ position: 'absolute', left: 18, right: 18, top: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View style={{ gap: 6 }}>
              <T size={22} lh={26} w="900">
                {reward.answered > 0 ? t('mo.quiz.score', { c: reward.correct, n: reward.answered }) : t('mo.quiz.earned')}
              </T>
              {dots.length ? (
                <View style={{ flexDirection: 'row', gap: 4 }}>
                  {dots.map((ok, i) => (
                    <Part
                      key={i}
                      t={c}
                      style={{ width: 14, height: 14, borderRadius: 999, backgroundColor: ok ? K.mint : '#FF8FA3' }}
                      anim={(v) => {
                        'worklet';
                        const at = 2 + (8 * i) / dots.length;
                        return { opacity: kf(v, L, [[at, 0], [at + 0.6, 1]]) };
                      }}
                    />
                  ))}
                </View>
              ) : null}
            </View>
            <Part
              t={c}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 2, paddingVertical: 7, paddingLeft: 6, paddingRight: 12, borderRadius: 999, backgroundColor: K.xp, boxShadow: `0 3px 0 0 ${K.goldEdge}` }}
              anim={(v) => {
                'worklet';
                return { transform: [{ scale: kf(v, L, [[9, 1], [10, 1.12], [12, 1], [17, 1], [18, 1.12], [20, 1], [25, 1], [26, 1.12], [28, 1], [33, 1], [34, 1.12], [36, 1]], EASE.out) }] };
              }}
            >
              <GameIcon name="bolt" size={20} />
              <T size={16} w="900" color="#6f5400">{`+${reward.xp} XP`}</T>
            </Part>
          </View>

          {/* the level chip */}
          <Part
            t={c}
            style={{ position: 'absolute', left: 18, top: 250, alignItems: 'center', paddingVertical: 8, paddingHorizontal: 10, borderRadius: 16 }}
            anim={(v) => {
              'worklet';
              const g = leveledUp ? kf(v, L, [[62, 0], [65, 1]]) : 0;
              return { backgroundColor: interpolateColor(g, [0, 1], [p.tint, p.goldBg]), transform: [{ scale: leveledUp ? kf(v, L, [[62, 1], [65, 1.2], [69, 1]], EASE.back) : 1 }] };
            }}
          >
            <T size={10} w="900" color={p.sub} style={{ letterSpacing: 0.6 }}>
              {t('mo.quiz.level')}
            </T>
            <View style={{ height: 30, overflow: 'hidden' }}>
              <Part
                t={c}
                style={{ alignItems: 'center' }}
                anim={(v) => {
                  'worklet';
                  return { transform: [{ translateY: leveledUp ? kf(v, L, [[62, 0], [66, -30]], EASE.cubic) : 0 }] };
                }}
              >
                <T size={26} lh={30} w="900" color={p.primary}>
                  {String(leveledUp ? reward.fromLevel : reward.toLevel)}
                </T>
                <T size={26} lh={30} w="900" color={p.primary}>
                  {String(reward.toLevel)}
                </T>
              </Part>
            </View>
          </Part>

          {leveledUp ? (
            <>
              {/* light rays and the rank badge behind and above the mouth */}
              <Part
                t={c}
                style={{ position: 'absolute', left: 35, top: 30, width: 320, height: 320 }}
                anim={(v) => {
                  'worklet';
                  return { opacity: kf(v, L, [[54, 0], [62, 1], [82, 1], [90, 0]], EASE.out), transform: [{ scale: kf(v, L, [[54, 0.3], [62, 1]], EASE.out) }, { rotate: `${kf(v, L, [[54, 0], [62, 40], [82, 110], [90, 130]], EASE.out)}deg` }] };
                }}
              >
                <Rays size={320} />
              </Part>
              <Part
                t={c}
                style={{ position: 'absolute', left: 143, top: 120, width: 104, height: 104 }}
                anim={(v) => {
                  'worklet';
                  return {
                    opacity: kf(v, L, [[54, 0], [62, 1]], EASE.soft),
                    transform: [{ perspective: 400 }, { translateY: kf(v, L, [[54, 60], [62, -62], [66, -50]], EASE.soft) }, { rotateY: `${kf(v, L, [[54, 0], [62, 540], [66, 720]], EASE.soft)}deg` }, { scale: kf(v, L, [[54, 0.3], [62, 1.18], [66, 1]], EASE.soft) }],
                  };
                }}
              >
                <Image source={rankArt(reward.toLevel)} contentFit="contain" style={{ width: 104, height: 104 }} accessible={false} />
              </Part>
            </>
          ) : null}

          {/* the jar */}
          <Part
            t={c}
            style={{ position: 'absolute', left: 120, top: 196, width: 150, height: 214, transformOrigin: '50% 100%' }}
            anim={(v) => {
              'worklet';
              if (!leveledUp) return {};
              return {
                transform: [
                  { rotate: `${kf(v, L, [[42, 0], [44, -5], [46, 5], [48, -4], [50, 3], [52, 0]], EASE.out)}deg` },
                  { scaleX: kf(v, L, [[46, 1], [48, 1.03], [50, 1.04], [52, 1.06], [55, 1]], EASE.out) },
                  { scaleY: kf(v, L, [[46, 1], [48, 1.03], [50, 1.04], [52, 0.95], [55, 1]], EASE.out) },
                ],
              };
            }}
          >
            {leveledUp ? (
              <Part
                t={c}
                style={{ position: 'absolute', left: -30, right: -30, top: 10, bottom: -20, borderRadius: 60, backgroundColor: 'rgba(255,201,60,0.35)', boxShadow: '0 0 30px 16px rgba(255,201,60,0.35)' }}
                anim={(v) => {
                  'worklet';
                  return { opacity: kf(v, L, [[42, 0], [50, 1], [64, 1], [80, 0]], EASE.out) };
                }}
              />
            ) : null}
            {/* neck and rim */}
            <View style={{ position: 'absolute', left: 34, right: 34, top: 14, height: 30, borderLeftWidth: 5, borderRightWidth: 5, borderColor: p.tintEdge, backgroundColor: 'rgba(255,255,255,0.6)' }} />
            <View style={{ position: 'absolute', left: 26, right: 26, top: 8, height: 12, borderRadius: 8, backgroundColor: p.tintEdge }} />
            {/* cork */}
            <Part
              t={c}
              style={{ position: 'absolute', left: 40, top: -14, width: 70, height: 26, borderTopLeftRadius: 8, borderTopRightRadius: 8, borderBottomLeftRadius: 6, borderBottomRightRadius: 6, backgroundColor: '#C98A4B', boxShadow: 'inset 0 -5px 0 0 #A86C33' }}
              anim={(v) => {
                'worklet';
                if (!leveledUp) return {};
                return {
                  opacity: kf(v, L, [[58, 1], [66, 0]]),
                  transform: [{ translateX: kf(v, L, [[52, 0], [58, 70], [66, 120]], EASE.pop) }, { translateY: kf(v, L, [[52, 0], [58, -110], [66, 40]], EASE.pop) }, { rotate: `${kf(v, L, [[52, 0], [58, 260], [66, 420]], EASE.pop)}deg` }],
                };
              }}
            />
            {/* body */}
            <View style={{ position: 'absolute', left: 0, right: 0, top: 40, bottom: 0, borderTopLeftRadius: 44, borderTopRightRadius: 44, borderBottomLeftRadius: 40, borderBottomRightRadius: 40, borderWidth: 5, borderColor: p.tintEdge, backgroundColor: 'rgba(255,255,255,0.78)', overflow: 'hidden' }}>
              <Gold t={c} fills={plan.fills} leveledUp={leveledUp} />
              <View style={{ position: 'absolute', left: 14, top: 16, width: 10, height: 80, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.75)' }} />
            </View>
          </Part>

          {/* splashes at the mouth, one per coin */}
          {COINS.map((at, i) => (
            <Part
              key={`s${i}`}
              t={c}
              style={{ position: 'absolute', left: 165, top: 204, width: 60, height: 20, borderRadius: 999, borderWidth: 3, borderColor: K.gold }}
              anim={(v) => {
                'worklet';
                return { opacity: kf(v, L, [[at + 5, 0], [at + 6, 0.9], [at + 11, 0]], EASE.out), transform: [{ scale: kf(v, L, [[at + 5, 0.4], [at + 11, 1.8]], EASE.out) }] };
              }}
            />
          ))}

          {/* the coins flying from the pill into the jar */}
          {COINS.map((at, i) => (
            <Part
              key={`c${i}`}
              t={c}
              style={{ position: 'absolute', left: 0, top: 0, width: 28, height: 28, alignItems: 'center', justifyContent: 'center' }}
              anim={(v) => {
                'worklet';
                const d = kf(v, L, [[at, 0], [at + 6, 1]], EASE.inOut);
                return {
                  opacity: kf(v, L, [[at, 0], [at + 1, 1], [at + 6, 1], [at + 7, 0]]),
                  transform: [
                    { translateX: bez(d, COIN_PATH[0], COIN_PATH[2], COIN_PATH[4], COIN_PATH[6]) - 14 },
                    { translateY: bez(d, COIN_PATH[1], COIN_PATH[3], COIN_PATH[5], COIN_PATH[7]) - 14 },
                    { perspective: 300 },
                    { rotateY: `${720 * d}deg` },
                    { scale: kf(v, L, [[at, 0.5], [at + 1, 1], [at + 6, 0.8]], EASE.inOut) },
                  ],
                };
              }}
            >
              <GameIcon name="bolt" size={23} />
            </Part>
          ))}

          {/* under the jar */}
          <View style={{ position: 'absolute', left: 18, right: 18, top: 420, alignItems: 'center', gap: 8 }}>
            <View style={{ height: 20, overflow: 'hidden' }}>
              <Part
                t={c}
                style={{ alignItems: 'center' }}
                anim={(v) => {
                  'worklet';
                  return { transform: [{ translateY: kf(v, L, [[16, 0], [18, -20], [24, -20], [26, -40], [32, -40], [34, -60], [40, -60], [42, -80]], EASE.cubic) }] };
                }}
              >
                {leftRows.map((row, i) => (
                  <T key={i} size={15} lh={20} w="900" color={i === 4 && leveledUp ? p.primary : p.sub}>
                    {row}
                  </T>
                ))}
              </Part>
            </View>
            {leveledUp ? (
              <Part
                t={c}
                style={{ paddingVertical: 7, paddingHorizontal: 16, borderRadius: 999, backgroundColor: p.hero, boxShadow: `0 3px 0 0 ${p.heroEdge}` }}
                anim={(v) => {
                  'worklet';
                  return { opacity: kf(v, L, [[64, 0], [69, 1]]), transform: [{ translateY: kf(v, L, [[64, 12], [69, -3], [72, 0]], EASE.back) }, { scale: kf(v, L, [[64, 0.6], [69, 1.08], [72, 1]], EASE.back) }] };
                }}
              >
                <T size={14} w="900" color="#ffffff" style={{ letterSpacing: 0.4 }}>
                  {ribbon.toUpperCase()}
                </T>
              </Part>
            ) : null}
          </View>
        </>
      )}
    </MomentOverlay>
  );
}
