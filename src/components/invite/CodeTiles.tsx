import { View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import { T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { EASE, kf } from '@/components/moments/kit';
import { cleanCode, CODE_LENGTH, withDash } from '@/invite/code';
import { isDark } from '@/theme';

import type { Run } from './run';

const FLIP_MS = 420;
const FLIP_STEP = 70;
export const TILES_IN = FLIP_MS + FLIP_STEP * CODE_LENGTH;
const HOP_MS = 360;
const HOP_STEP = 45;
export const TILES_HOP = HOP_MS + HOP_STEP * CODE_LENGTH;

const Dash = () => <View style={{ width: 9, height: 4, borderRadius: 2, backgroundColor: isDark() ? '#4a4080' : '#cfc6f5' }} />;

/** The student's own code on seven tiles: they flip in one after another, and hop when the code is copied. */
export function CodeTiles({ code, enter, hop }: { code: string; enter: Run; hop: Run }) {
  const letters = cleanCode(code).padEnd(CODE_LENGTH).split('');
  return (
    <View accessible accessibilityLabel={withDash(cleanCode(code)).split('').join(' ')} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 52 }}>
      {letters.map((ch, i) => [i === 3 ? <Dash key="dash" /> : null, <Tile key={i} i={i} ch={ch} enter={enter.t} hop={hop.t} />])}
    </View>
  );
}

function Tile({ i, ch, enter, hop }: { i: number; ch: string; enter: SharedValue<number>; hop: SharedValue<number> }) {
  const s = soft();
  const style = useAnimatedStyle(() => {
    const e = enter.value - i * FLIP_STEP;
    const h = hop.value - i * HOP_STEP;
    const turn = kf(e, FLIP_MS, [[0, -100], [70, 12], [100, 0]], EASE.out);
    const up = kf(h, HOP_MS, [[0, 0], [40, -11], [100, 0]], EASE.inOut);
    // Flat at rest: a 3D turn left on blurs the letter on an iPhone.
    return { opacity: e <= 0 ? 0 : 1, transform: turn === 0 ? [{ translateY: up }] : [{ perspective: 500 }, { rotateX: `${turn}deg` }, { translateY: up }] };
  });
  return (
    <Animated.View style={[{ flex: 1, maxWidth: 44, height: 50, marginHorizontal: 2, borderRadius: 12, backgroundColor: s.wash, alignItems: 'center', justifyContent: 'center' }, style]}>
      <T w="900" size={27} lh={34} color={s.ink} maxFontSizeMultiplier={1}>
        {ch}
      </T>
    </Animated.View>
  );
}

export type EntryState = 'typing' | 'good' | 'bad';

/** The seven tiles a friend types into. */
export function EntryTiles({ value, state, flip, focused, style }: { value: string; state: EntryState; flip: Run; focused: boolean; style?: StyleProp<ViewStyle> }) {
  return (
    <View pointerEvents="none" style={[{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 60 }, style]}>
      {Array.from({ length: CODE_LENGTH }, (_, i) => [i === 3 ? <Dash key="dash" /> : null, <EntryTile key={i} i={i} ch={value[i] ?? ''} here={focused && i === value.length} state={state} flip={flip.t} />])}
    </View>
  );
}

function EntryTile({ i, ch, here, state, flip }: { i: number; ch: string; here: boolean; state: EntryState; flip: SharedValue<number> }) {
  const p = kp();
  const s = soft();
  const dark = isDark();
  const style = useAnimatedStyle(() => {
    const e = flip.value - i * 60;
    const turn = kf(e, 500, [[0, 0], [50, 90], [100, 0]], EASE.inOut);
    return { transform: turn === 0 ? [] : [{ perspective: 600 }, { rotateX: `${turn}deg` }] };
  });
  const [line, bg, fg] =
    state === 'good' ? ['#11803c', dark ? p.mintBg : '#dcf7e6', dark ? p.mintInk : '#0a5c2a'] : state === 'bad' ? ['#c2183f', dark ? p.roseBg : '#ffe4e9', dark ? p.roseInk : '#8f0f2d'] : [here ? '#7c4dff' : ch ? (dark ? '#4a4080' : '#cfc6f5') : s.lip, p.card, p.text];
  return (
    <Animated.View style={[{ flex: 1, maxWidth: 46, height: 58, marginHorizontal: 2, borderRadius: 13, borderWidth: 3, borderColor: line, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }, style]}>
      <T w="900" size={27} lh={34} color={fg} maxFontSizeMultiplier={1}>
        {ch}
      </T>
    </Animated.View>
  );
}
