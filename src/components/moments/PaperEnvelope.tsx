import { Image } from 'expo-image';
import { View } from 'react-native';
import Animated, { useAnimatedProps, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, Defs, Path, RadialGradient, Stop as SvgStop } from 'react-native-svg';

import { images } from '@/assets';
import { K, T, kp } from '@/components/kit';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { useT } from '@/i18n';

import { EASE, MomentOverlay, Part, kf } from './kit';

const L = 6400;
const RING = 2 * Math.PI * 56;
const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const ENV_CURVE = EASE.back;

/** Confetti and stars for a strong result: [dx, dy, spin, kind]. */
const BITS = [
  { x: -140, y: -80, r: 160, star: 26 },
  { x: 140, y: -90, r: -140, star: 22 },
  { x: -150, y: 40, r: 120, star: 18 },
  { x: -100, y: -150, r: 300, color: K.blue },
  { x: 90, y: -160, r: -260, color: K.mint },
  { x: 160, y: 10, r: 220, color: '#FF5C9E', round: true },
  { x: -40, y: -170, r: 180, color: K.gold },
  { x: 40, y: -175, r: -200, color: K.violet, round: true },
] as const;

function envelope(v: number) {
  'worklet';
  return {
    opacity: kf(v, L, [[40, 1], [50, 0]]),
    transform: [{ translateY: kf(v, L, [[1, -260], [7, 8], [10, -3], [13, 0], [40, 0], [50, 320]], ENV_CURVE) }, { rotate: `${kf(v, L, [[1, -10], [7, 3], [10, -1], [13, 0], [40, 0], [50, 10]], ENV_CURVE)}deg` }],
  };
}

/**
 * Paper results (canvas "BoshPlus app animations", board 4): an envelope drops in, its seal pops, the flap opens and the result
 * card slides out of the pocket; the envelope falls away, the card flips, the ring fills as the score counts up and the verdict
 * stamps on. Confetti, stars and trophy Ollie come only for a strong result.
 */
export function PaperEnvelopeMoment({ paper, pct, correct, total, verdict, strong, tone, onDone }: { paper: string; pct: number; correct: number; total: number; verdict: string; strong: boolean; tone: 'good' | 'fair' | 'low'; onDone: () => void }) {
  const t = useT();
  const p = kp();
  const ink = tone === 'good' ? K.mintEdge : tone === 'fair' ? K.blue : '#C2410C';
  const steps = Array.from({ length: 9 }, (_, i) => (i === 8 ? pct : Math.round((pct * i) / 8)));
  return (
    <MomentOverlay length={L} onDone={onDone} label={t('mo.paper.a11y', { pct })}>
      {(c) => (
        <>
          {/* soft gold glow behind the card once it is out */}
          <Part
            t={c}
            style={{ position: 'absolute', left: 25, top: 52, width: 340, height: 340 }}
            anim={(v) => {
              'worklet';
              return { opacity: kf(v, L, [[46, 0], [56, 1], [88, 1], [95, 0]], EASE.out), transform: [{ scale: kf(v, L, [[46, 0.6], [56, 1]], EASE.out) }] };
            }}
          >
            <Svg width={340} height={340}>
              <Defs>
                <RadialGradient id="mo-env-glow" cx="50%" cy="50%" r="50%">
                  <SvgStop offset="0" stopColor="#FFC93C" stopOpacity={0.45} />
                  <SvgStop offset="0.4" stopColor="#FFC93C" stopOpacity={0.15} />
                  <SvgStop offset="0.7" stopColor="#FFC93C" stopOpacity={0} />
                </RadialGradient>
              </Defs>
              <Circle cx={170} cy={170} r={170} fill="url(#mo-env-glow)" />
            </Svg>
          </Part>

          {/* the envelope's back and its flap */}
          <Part t={c} style={{ position: 'absolute', left: 85, top: 250, width: 220, height: 150 }} anim={envelope}>
            <View style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, borderRadius: 14, backgroundColor: '#F2B81F', boxShadow: '0 6px 0 0 #C8901A' }} />
            <Part
              t={c}
              style={{ position: 'absolute', left: 0, top: 0, width: 220, height: 80, transformOrigin: '50% 0%' }}
              anim={(v) => {
                'worklet';
                return { transform: [{ perspective: 700 }, { rotateX: `${kf(v, L, [[15, 0], [24, 180]], EASE.inOut)}deg` }] };
              }}
            >
              <Svg width={220} height={80} viewBox="0 0 220 80">
                <Path d="M 6 0 H 214 Q 220 0 216 6 L 118 74 Q 110 80 102 74 L 4 6 Q 0 0 6 0 Z" fill="#FFD65C" stroke="#E8A91A" strokeWidth={2} />
              </Svg>
            </Part>
          </Part>

          {/* the result card: clipped at the pocket's edge while it is still inside */}
          <Part
            t={c}
            style={{ position: 'absolute', left: 0, top: 0, right: 0, overflow: 'hidden' }}
            anim={(v) => {
              'worklet';
              // Hidden in the pocket until the flap is open; then the pocket's edge (y 290) clips it until it is out.
              return { height: v < (24.5 / 100) * L ? 270 : v < (40.5 / 100) * L ? 290 : 560 };
            }}
          >
            <Part
              t={c}
              style={{ position: 'absolute', left: 105, top: 270, width: 180, height: 220 }}
              anim={(v) => {
                'worklet';
                return { transform: [{ translateY: kf(v, L, [[25, 0], [39, -150], [41, -150], [50, -136]], EASE.inOut) }, { scale: kf(v, L, [[41, 1], [50, 1.12]], EASE.inOut) }] };
              }}
            >
              {/* front */}
              <Part
                t={c}
                style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, borderRadius: 20, backgroundColor: p.hero, boxShadow: `0 5px 0 0 ${p.heroEdge}`, alignItems: 'center', justifyContent: 'center', gap: 10 }}
                anim={(v) => {
                  'worklet';
                  const r = kf(v, L, [[50, 0], [56, 196], [58, 180]], EASE.inOut);
                  return { opacity: r < 90 ? 1 : 0, transform: [{ perspective: 900 }, { rotateY: `${r}deg` }] };
                }}
              >
                <ArtIcon name="premium-papers" size={92} />
                <T size={12} w="900" color={K.gold} style={{ letterSpacing: 1 }}>
                  {t('mo.paper.yours').toUpperCase()}
                </T>
              </Part>
              {/* back: the score */}
              <Part
                t={c}
                style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, borderRadius: 20, backgroundColor: p.card, boxShadow: `0 5px 0 0 ${p.line}`, alignItems: 'center', gap: 4, paddingTop: 14, paddingHorizontal: 8 }}
                anim={(v) => {
                  'worklet';
                  const r = kf(v, L, [[50, 0], [56, 196], [58, 180]], EASE.inOut);
                  return { opacity: r < 90 ? 0 : 1, transform: [{ perspective: 900 }, { rotateY: `${r - 180}deg` }] };
                }}
              >
                <T size={10} w="900" color={p.sub} numberOfLines={1} style={{ letterSpacing: 0.8 }}>
                  {paper.toUpperCase()}
                </T>
                <View style={{ width: 128, height: 128, alignItems: 'center', justifyContent: 'center' }}>
                  <Svg width={128} height={128} style={{ position: 'absolute', left: 0, top: 0, transform: [{ rotate: '-90deg' }] }}>
                    <Circle cx={64} cy={64} r={56} fill="none" stroke={p.track} strokeWidth={11} />
                    <ScoreRing t={c} pct={pct} color={K.blue} />
                  </Svg>
                  <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
                    <View style={{ height: 44, overflow: 'hidden' }}>
                      <Part
                        t={c}
                        style={{ alignItems: 'flex-end' }}
                        anim={(v) => {
                          'worklet';
                          return { transform: [{ translateY: -44 * Math.min(8, Math.floor(kf(v, L, [[58, 0], [72, 8]]))) }] };
                        }}
                      >
                        {steps.map((n, i) => (
                          <T key={i} size={40} lh={44} w="900" color={p.primary}>
                            {String(n)}
                          </T>
                        ))}
                      </Part>
                    </View>
                    <T size={20} w="900" color={p.primary}>
                      %
                    </T>
                  </View>
                </View>
                <T size={12} w="800" color={p.sub}>
                  {t('mo.paper.marks', { c: correct, n: total })}
                </T>
                <View style={{ marginTop: 2, alignItems: 'center', justifyContent: 'center' }}>
                  <Part
                    t={c}
                    style={{ position: 'absolute', width: 110, height: 44, borderRadius: 14, borderWidth: 3, borderColor: ink, opacity: 0 }}
                    anim={(v) => {
                      'worklet';
                      return { opacity: kf(v, L, [[74, 0], [75, 0.5], [84, 0]], EASE.out), transform: [{ scale: kf(v, L, [[74, 0.5], [84, 1.8]], EASE.out) }] };
                    }}
                  />
                  <Part
                    t={c}
                    style={{ paddingVertical: 3, paddingHorizontal: 12, borderRadius: 10, borderWidth: 3, borderColor: ink }}
                    anim={(v) => {
                      'worklet';
                      return { opacity: kf(v, L, [[72, 0], [75, 1]]), transform: [{ scale: kf(v, L, [[72, 2.4], [75, 0.92], [77, 1]], EASE.back) }, { rotate: `${kf(v, L, [[72, -22], [75, -8]], EASE.back)}deg` }] };
                    }}
                  >
                    <T size={15} w="900" color={ink} numberOfLines={1} style={{ letterSpacing: 1 }}>
                      {verdict.toUpperCase()}
                    </T>
                  </Part>
                </View>
              </Part>
            </Part>
          </Part>

          {/* the pocket and seal, in front of the card */}
          <Part t={c} style={{ position: 'absolute', left: 85, top: 250, width: 220, height: 150 }} anim={envelope}>
            <Svg width={220} height={150} viewBox="0 0 220 150">
              <Path d="M 0 40 L 110 100 L 220 40 V 136 Q 220 150 206 150 H 14 Q 0 150 0 136 Z" fill="#FFC93C" />
              <Path d="M 0 40 L 96 92 L 0 150 Z" fill="#FFD65C" opacity={0.65} />
              <Path d="M 220 40 L 124 92 L 220 150 Z" fill="#FFD65C" opacity={0.65} />
              <Path d="M 0 40 L 110 100 L 220 40" fill="none" stroke="#E8A91A" strokeWidth={2} />
            </Svg>
            <Part
              t={c}
              style={{ position: 'absolute', left: 91, top: 55, width: 38, height: 38, borderRadius: 999, backgroundColor: '#E0443E', borderWidth: 4, borderColor: '#FF8A80', alignItems: 'center', justifyContent: 'center' }}
              anim={(v) => {
                'worklet';
                return {
                  opacity: kf(v, L, [[13, 1], [16, 0]], EASE.out),
                  transform: [{ translateY: kf(v, L, [[13, 0], [16, -80]], EASE.out) }, { rotate: `${kf(v, L, [[9, 0], [11, -12], [13, 12], [16, 200]], EASE.out)}deg` }, { scale: kf(v, L, [[9, 1], [11, 1.15], [13, 1.15], [16, 0.5]], EASE.out) }],
                };
              }}
            >
              <ArtIcon name="ui-star" size={18} />
            </Part>
          </Part>

          {strong ? (
            <>
              <View style={{ position: 'absolute', left: 195, top: 222, width: 0, height: 0 }}>
                {BITS.map((b, i) => (
                  <Part
                    key={i}
                    t={c}
                    style={'star' in b ? { position: 'absolute', width: b.star, height: b.star } : { position: 'absolute', width: 8, height: 'round' in b ? 8 : 14, borderRadius: 'round' in b ? 999 : 3, backgroundColor: b.color }}
                    anim={(v) => {
                      'worklet';
                      const d = kf(v, L, [[76, 0], [90, 1]], EASE.soft);
                      return { opacity: kf(v, L, [[76, 0], [78, 1], [90, 0]]), transform: [{ translateX: b.x * d }, { translateY: b.y * d }, { rotate: `${b.r * d}deg` }, { scale: 0.4 + 0.6 * d }] };
                    }}
                  >
                    {'star' in b ? <ArtIcon name="ui-star" size={b.star} /> : null}
                  </Part>
                ))}
              </View>
              <Part
                t={c}
                style={{ position: 'absolute', left: 270, top: 330, width: 104, height: 104 }}
                anim={(v) => {
                  'worklet';
                  return { opacity: kf(v, L, [[78, 0], [84, 1]]), transform: [{ translateY: kf(v, L, [[78, 50], [84, -8], [88, 0]], EASE.back) }, { scale: kf(v, L, [[78, 0.5], [84, 1.06], [88, 1]], EASE.back) }] };
                }}
              >
                <Image source={images.trophy} contentFit="contain" style={{ width: 104, height: 104 }} accessible={false} />
              </Part>
            </>
          ) : null}
        </>
      )}
    </MomentOverlay>
  );
}

/** The ring's stroke: it draws round between 58 % and 72 % to the score. */
function ScoreRing({ t, pct, color }: { t: SharedValue<number>; pct: number; color: string }) {
  const props = useAnimatedProps(() => ({ strokeDashoffset: RING * (1 - (pct / 100) * kf(t.value, L, [[58, 0], [72, 1]], EASE.soft)) }));
  return <AnimatedCircle cx={64} cy={64} r={56} fill="none" stroke={color} strokeWidth={11} strokeLinecap="round" strokeDasharray={`${RING} ${RING}`} animatedProps={props} />;
}
