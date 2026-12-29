import { memo } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import Svg, { Circle, Ellipse, G, Path } from 'react-native-svg';

import type { Run } from '@/components/invite/run';
import { T } from '@/components/kit';
import { bez, EASE, kf } from '@/components/moments/kit';
import { Float, Pulse } from '@/components/ui/motion';
import { useT } from '@/i18n';

import { Plane, TickDot } from './MockArt';

/** The sheet folds into a plane, loops once round the hills past the mast, and the receipt lands: 3.4 seconds. */
export const SEND_MS = 3400;
/** When the receipt is down. */
export const LANDED = 0.82;

const Cloud = memo(function Cloud({ w }: { w: number }) {
  return (
    <Svg width={w} height={w * 0.5} viewBox="0 0 80 40">
      <G fill="#ffffff" opacity={0.9}>
        <Ellipse cx={34} cy={26} rx={34} ry={13} />
        <Ellipse cx={52} cy={17} rx={24} ry={16} />
      </G>
    </Svg>
  );
});

export function SendScene({ run, waiting, received, answers, time, line, width }: { run: Run; /** Still looking for signal. */ waiting: boolean; received: boolean; answers: number; time: string; line: string; width: number }) {
  const t = useT();
  const cx = width / 2;
  // The sheet lies down and shrinks as it folds.
  const sheet = useAnimatedStyle(() => {
    const v = run.t.value;
    const lie = kf(v, SEND_MS, [[0, 0], [16, 58]], EASE.cubic);
    return { opacity: kf(v, SEND_MS, [[9, 1], [16, 0]]), transform: lie === 0 ? [] : [{ perspective: 500 }, { rotateX: `${lie}deg` }, { rotateZ: `${kf(v, SEND_MS, [[0, 0], [16, -18]])}deg` }, { scale: kf(v, SEND_MS, [[0, 1], [16, 0.5]], EASE.cubic) }] };
  });
  const plane = useAnimatedStyle(() => {
    const v = run.t.value;
    // Away from the hand, once round, then off past the mast.
    const a = kf(v, SEND_MS, [[26, 0], [52, 1]], EASE.inOut);
    const b = kf(v, SEND_MS, [[52, 0], [74, 1]], EASE.in);
    const x = b > 0 ? bez(b, 0, 40, 110, 260) : bez(a, 0, 90, -170, 0);
    const y = b > 0 ? bez(b, -20, -40, -90, -190) : bez(a, 0, 100, 70, -20);
    return { opacity: kf(v, SEND_MS, [[12, 0], [15, 1], [70, 1], [75, 0]]), transform: [{ translateX: x }, { translateY: y }, { rotate: `${kf(v, SEND_MS, [[12, 30], [24, 0], [30, 40], [38, 150], [45, 290], [52, 360]])}deg` }, { scale: kf(v, SEND_MS, [[12, 0.3], [24, 1], [52, 0.85], [74, 0.45]], EASE.inOut) }] };
  });
  const receipt = useAnimatedStyle(() => {
    const v = run.t.value;
    return { opacity: kf(v, SEND_MS, [[76, 0], [80, 1]]), transform: [{ scale: kf(v, SEND_MS, [[76, 1.9], [84, 0.94], [90, 1]], EASE.in) }, { rotate: `${kf(v, SEND_MS, [[76, -10], [84, 2], [90, 0]])}deg` }] };
  });
  const tick = useAnimatedStyle(() => ({ transform: [{ scale: kf(run.t.value, SEND_MS, [[86, 0], [97, 1]], EASE.back) }] }));
  return (
    <View style={{ height: 330, borderRadius: 26, backgroundColor: '#bfe3ff', marginBottom: 5, boxShadow: '0 5px 0 0 #8fc4ea', overflow: 'hidden' }}>
      <Float amplitude={0} tilt={0} style={{ position: 'absolute', left: 24, top: 40 }}>
        <Cloud w={84} />
      </Float>
      <Float amplitude={5} tilt={0} duration={5200} style={{ position: 'absolute', right: 70, top: 88 }}>
        <Cloud w={70} />
      </Float>
      <Svg width={width} height={330} viewBox="0 0 358 330" preserveAspectRatio="none" style={{ position: 'absolute' }}>
        <Path d="M0 250c70-40 140-34 200-10s110 16 158-12v102H0z" fill="#22a35a" />
        <Path d="M0 286c80-24 170-20 240-4s90 6 118-4v52H0z" fill="#11803c" />
      </Svg>
      <View style={{ position: 'absolute', right: 32, top: 118 }}>
        <Svg width={56} height={134} viewBox="-28 -14 56 134">
          <Path d="M-14 116L0 0l14 116M-10 84h20M-7 56H7M-4 30h8" stroke="#4b4b66" strokeWidth={5} fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <Circle cx={0} cy={-4} r={7} fill="#e11d48" />
        </Svg>
        {waiting ? null : (
          <Pulse style={{ position: 'absolute', left: -26, top: -26 }}>
            <Svg width={108} height={72} viewBox="-54 -36 108 72">
              <Path d="M-14-14a18 18 0 0 0 0 28M-26-24a34 34 0 0 0 0 48M14-14a18 18 0 0 1 0 28M26-24a34 34 0 0 1 0 48" fill="none" stroke="#11803c" strokeWidth={5} strokeLinecap="round" />
            </Svg>
          </Pulse>
        )}
      </View>
      <Animated.View style={[{ position: 'absolute', left: cx - 58, top: 106 }, sheet]}>
        <Float amplitude={waiting ? 6 : 0} tilt={0}>
          <View style={{ width: 116, height: 146, borderRadius: 12, backgroundColor: '#ffffff', paddingHorizontal: 12, paddingTop: 12, boxShadow: '0 5px 0 0 #cfd6e6' }}>
            <T size={14} lh={17} w="900" color="#191930" numberOfLines={1} maxFontSizeMultiplier={1}>
              {t('mock.nAnswers', { n: answers })}
            </T>
            <View style={{ marginTop: 9, flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 3 }}>
              {Array.from({ length: 50 }, (_, i) => (
                <View key={i} style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: i < answers ? '#7c4dff' : '#e2dfff' }} />
              ))}
            </View>
          </View>
        </Float>
      </Animated.View>
      <Animated.View style={[{ position: 'absolute', left: cx - 60, top: 130 }, plane]}>
        <Plane size={120} />
      </Animated.View>
      <Animated.View accessibilityElementsHidden={!received} importantForAccessibility={received ? 'auto' : 'no-hide-descendants'} style={[{ position: 'absolute', left: cx - 122, top: 92, width: 244, paddingTop: 18, paddingBottom: 14, borderRadius: 20, backgroundColor: '#ffffff', alignItems: 'center', boxShadow: '0 5px 0 0 #cfd6e6' }, receipt]}>
        <Animated.View style={tick}>
          <TickDot size={66} />
        </Animated.View>
        <T size={21} lh={28} w="900" color="#191930" center style={{ marginTop: 6 }}>
          {t('mock.received', { time })}
        </T>
        <T size={15} lh={20} w="700" color="#4b4b66" center>
          {line}
        </T>
      </Animated.View>
    </View>
  );
}
