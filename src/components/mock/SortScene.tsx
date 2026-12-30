import { View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import type { Run } from '@/components/invite/run';
import { T } from '@/components/kit';
import { EASE, kf } from '@/components/moments/kit';
import { useT } from '@/i18n';
import { isDark } from '@/theme';

/** Every wrong answer hops in the air for a moment, then drops into the box of its topic. */
export const SORT_MS = 3200;
const COLOURS = ['#7c4dff', '#0b6a9c', '#11803c', '#b3560b'];
/** More crosses than this would only be a red heap. */
const MOST = 20;
const BOX_TOP = 128;

export function SortScene({ boxes, run, width, title }: { boxes: { topic: string | null; wrong: number }[]; run: Run; width: number; title: string }) {
  const t = useT();
  const gap = 6;
  const w = Math.min(110, (width - 20 - gap * (boxes.length - 1)) / boxes.length);
  const left = (width - (w * boxes.length + gap * (boxes.length - 1))) / 2;
  const total = boxes.reduce((n, b) => n + b.wrong, 0);
  // With many mistakes each box shows its share of the crosses; the number on the box is always the true one.
  const share = Math.min(1, MOST / total);
  const marks = boxes.flatMap((b, j) => Array.from({ length: Math.max(1, Math.round(b.wrong * share)) }, (_, m) => ({ j, m, of: Math.max(1, Math.round(b.wrong * share)) })));
  return (
    <View style={{ height: 204, borderRadius: 24, backgroundColor: isDark() ? '#2c2452' : '#e4dcff', overflow: 'hidden' }}>
      <T size={21} lh={28} w="900" center color={isDark() ? '#ffffff' : '#191930'} accessibilityLiveRegion="polite" maxFontSizeMultiplier={1.15} style={{ marginTop: 14 }}>
        {title}
      </T>
      {marks.map((x, i) => {
        const cols = Math.min(x.of, 4);
        const ex = left + x.j * (w + gap) + w / 2 + ((x.m % cols) - (cols - 1) / 2) * 17 - 13;
        const ey = BOX_TOP - 13 - Math.floor(x.m / cols) * 6;
        const spread = (width - 60) / Math.max(1, marks.length - 1);
        return <Cross key={i} i={i} n={marks.length} run={run} ex={ex} ey={ey} sx={17 + i * spread} sy={54 + (i % 3) * 16} />;
      })}
      {boxes.map((b, j) => (
        <Box key={j} j={j} run={run} left={left + j * (w + gap)} width={w} topic={b.topic ?? t('mock.others')} words={b.wrong === 1 ? t('mock.wrong1') : t('mock.wrongN', { n: b.wrong })} />
      ))}
    </View>
  );
}

function Cross({ i, n, run, ex, ey, sx, sy }: { i: number; n: number; run: Run; ex: number; ey: number; sx: number; sy: number }) {
  const at = 34 + (i / Math.max(1, n)) * 32;
  const tilt = i % 2 ? -18 : 18;
  const style = useAnimatedStyle(() => {
    const v = run.t.value;
    const hop = kf(v, SORT_MS, [[4 + (i % 4) * 3, 0], [12 + (i % 4) * 3, -8], [20 + (i % 4) * 3, 0]], EASE.inOut);
    return {
      transform: [
        { translateX: kf(v, SORT_MS, [[at, sx], [at + 18, ex]], EASE.inOut) },
        { translateY: hop + kf(v, SORT_MS, [[at, sy], [at + 6, sy - 14], [at + 18, ey]], EASE.in) },
        { rotate: `${kf(v, SORT_MS, [[at, tilt], [at + 18, 0]])}deg` },
        { scale: kf(v, SORT_MS, [[0, 0], [6, 1]], EASE.back) },
      ],
    };
  });
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, top: 0, width: 26, height: 26, borderRadius: 13, backgroundColor: '#e11d48' }, style]}>
      <Svg width={26} height={26}>
        <Path d="M9 9l8 8M17 9l-8 8" stroke="#ffffff" strokeWidth={3.5} strokeLinecap="round" />
      </Svg>
    </Animated.View>
  );
}

function Box({ j, run, left, width, topic, words }: { j: number; run: Run; left: number; width: number; topic: string; words: string }) {
  const style = useAnimatedStyle(() => {
    const v = run.t.value;
    const bump = kf(v, SORT_MS, [[52, 0], [56, 1], [60, 0], [64, 1], [68, 0], [80, 1], [86, 0]]);
    return { transform: [{ scaleX: 1 + bump * 0.05 }, { scaleY: 1 - bump * 0.08 }] };
  });
  return (
    <Animated.View style={[{ position: 'absolute', left, top: BOX_TOP, width, height: 64, borderTopLeftRadius: 8, borderTopRightRadius: 8, borderBottomLeftRadius: 18, borderBottomRightRadius: 18, backgroundColor: COLOURS[j % COLOURS.length], alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, transformOrigin: '50% 100%' }, style]}>
      <T size={13} lh={16} w="900" color="#ffffff" center numberOfLines={/\s/.test(topic) ? 2 : 1} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={1.05}>
        {topic}
      </T>
      <T size={13} lh={17} w="800" color="#ffffff" center numberOfLines={1} maxFontSizeMultiplier={1.05}>
        {words}
      </T>
    </Animated.View>
  );
}
