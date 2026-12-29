import { View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { useRun, type Run } from '@/components/invite/run';
import { T } from '@/components/kit';
import { EASE, kf } from '@/components/moments/kit';
import { StudentAvatar } from '@/components/profile/StudentAvatar';
import { useCountUp } from '@/components/ui/motion';
import { useT } from '@/i18n';
import { useSettingsStore } from '@/store/settings';

import { Burst } from './Bits';
import { placeSuffix } from './words';

const STAIRS = 8;
const LEFT = 12;
const HEIGHT = 300;
/** The stairs rise, the student climbs to the one their place gives them, the flag goes up. */
export const CLIMB_MS = 5200;
const START = 600;
const STEP = 400;
/** Also called while a frame is drawn, off the main thread: without the word below the app would close. */
const pct = (ms: number) => {
  'worklet';
  return (ms / CLIMB_MS) * 100;
};
const rise = (i: number) => 24 + i * 19;

/** Which stair a rank stands on: the last one for the students at the very top. */
export const stairOf = (betterThan: number) => Math.min(STAIRS - 1, Math.floor((betterThan / 100) * STAIRS));

export function ClimbHero({ width, rank, students, betterThan, score, max, avatar }: { width: number; rank: number; students: number; betterThan: number; score: number; max: number; avatar: string | null }) {
  const t = useT();
  const language = useSettingsStore((s) => s.language);
  const run = useRun(CLIMB_MS, { auto: true });
  const top = stairOf(betterThan);
  const arrive = START + (top + 1) * STEP;
  const w = (width - LEFT * 2) / STAIRS;
  // On the last stairs there is no room on the right: the flag flies the other way.
  const back = top >= STAIRS - 2;
  const x = (i: number) => LEFT + i * w + w / 2 - 20;
  // The place counts down from the last one while the student climbs.
  const place = students - useCountUp(students - rank, arrive);

  const xs: [number, number][] = [[0, -50], [pct(START), -50]];
  const ys: [number, number][] = [[0, -rise(0)], [pct(START), -rise(0)]];
  for (let i = 0; i <= top; i++) {
    const at = START + i * STEP;
    xs.push([pct(at + STEP * 0.75), x(i)], [pct(at + STEP), x(i)]);
    ys.push([pct(at + STEP * 0.4), -rise(i) - 26], [pct(at + STEP * 0.75), -rise(i)], [pct(at + STEP), -rise(i)]);
  }
  ys.push([pct(arrive + 200), -rise(top) - 22], [pct(arrive + 400), -rise(top)], [pct(arrive + 560), -rise(top) - 12], [pct(arrive + 740), -rise(top)]);
  const climb = useAnimatedStyle(() => ({ transform: [{ translateX: kf(run.t.value, CLIMB_MS, xs) }, { translateY: kf(run.t.value, CLIMB_MS, ys, EASE.inOut) }] }));
  const flag = useAnimatedStyle(() => ({ transform: [{ scaleY: kf(run.t.value, CLIMB_MS, [[pct(arrive), 0], [pct(arrive + 450), 1]], EASE.back) }] }));
  const wave = useAnimatedStyle(() => ({ transform: [{ scaleX: kf(run.t.value, CLIMB_MS, [[pct(arrive + 450), 1], [pct(arrive + 750), 0.8], [pct(arrive + 1050), 1], [pct(arrive + 1350), 0.86], [100, 1]], EASE.inOut) }] }));

  return (
    <View style={{ height: HEIGHT, borderRadius: 26, backgroundColor: '#4a2bd1', marginBottom: 5, boxShadow: '0 5px 0 0 #2f1a99', overflow: 'hidden' }}>
      <View accessible accessibilityLabel={`${t('mock.youCame')} ${rank}${placeSuffix(rank, language)} ${t('mock.ofStudents', { n: students })}. ${t('mock.scoreOnly', { score, max })}`} style={{ position: 'absolute', left: 18, top: 16, gap: 1 }}>
        <T size={15} lh={20} w="800" color="#ffffff" maxFontSizeMultiplier={1.1}>
          {t('mock.youCame')}
        </T>
        <T size={54} lh={62} w="900" color="#ffffff" maxFontSizeMultiplier={1} style={{ fontVariant: ['tabular-nums'] }}>
          {place}
          <T size={27} lh={62} w="900" color="#ffffff" maxFontSizeMultiplier={1}>
            {placeSuffix(place, language)}
          </T>
        </T>
        <T size={16} lh={22} w="800" color="#ffffff" maxFontSizeMultiplier={1.1}>
          {t('mock.ofStudents', { n: students })}
        </T>
        <View style={{ alignSelf: 'flex-start', marginTop: 7, height: 34, paddingHorizontal: 13, borderRadius: 12, backgroundColor: '#ffffff', justifyContent: 'center' }}>
          <T size={18} lh={24} w="900" color="#c2183f" maxFontSizeMultiplier={1}>
            {score}/{max}
          </T>
        </View>
      </View>
      {Array.from({ length: STAIRS }, (_, i) => (
        <Stair key={i} i={i} run={run} left={LEFT + i * w} width={w} mine={i === top} />
      ))}
      <Animated.View style={[{ position: 'absolute', left: back ? x(top) + 2 : x(top) + 34, bottom: rise(top), transformOrigin: '10% 100%' }, flag]}>
        <Svg width={7} height={56}>
          <Path d="M3.5 56V3" stroke="#ffffff" strokeWidth={5} strokeLinecap="round" />
        </Svg>
        <Animated.View style={[{ position: 'absolute', left: back ? -25 : 6, top: 3, transformOrigin: back ? '100% 50%' : '0% 50%' }, wave]}>
          <Svg width={26} height={18}>
            <Path d={back ? 'M26 0H0l7 9-7 9h26z' : 'M0 0h26l-7 9 7 9H0z'} fill="#FFC93C" />
          </Svg>
        </Animated.View>
      </Animated.View>
      <Animated.View style={[{ position: 'absolute', left: 0, bottom: 0, borderRadius: 23, borderWidth: 3, borderColor: '#FFC93C' }, climb]}>
        <StudentAvatar id={avatar} size={36} />
      </Animated.View>
      <Burst run={run} n={18} x={x(top) + 16} y={HEIGHT - rise(top) - 40} reach={120} from={arrive} to={arrive + 1500} fall={90} />
    </View>
  );
}

function Stair({ i, run, left, width, mine }: { i: number; run: Run; left: number; width: number; mine: boolean }) {
  const h = rise(i);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: kf(run.t.value, CLIMB_MS, [[pct(i * 55), h + 6], [pct(i * 55 + 360), 0]], EASE.soft) }] }));
  return <Animated.View style={[{ position: 'absolute', left, bottom: 0, width: width + 0.5, height: h, backgroundColor: mine ? '#a68bff' : '#8f66ff', borderTopWidth: 6, borderTopColor: mine ? '#FFC93C' : '#b79dff' }, style]} />;
}
