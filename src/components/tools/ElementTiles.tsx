import { memo, useEffect, useRef, useState } from 'react';
import { PanResponder, Pressable, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import Svg, { Rect } from 'react-native-svg';

import { T } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { useT } from '@/i18n';
import { useSettingsStore } from '@/store/settings';
import { ELEMENTS, tablePosition, type ChemicalElement, type ElementCategory } from '@/studytools/chemistry/elements';
import { elementName } from '@/studytools/words';
import { isDark } from '@/theme';

/** One deep colour for each family; white text reads on all of them, in both themes. */
export const FAMILY_COLOUR: Record<ElementCategory, string> = {
  'alkali-metal': '#c2183f',
  'alkaline-earth-metal': '#b83a0a',
  'transition-metal': '#2f5fd0',
  'post-transition-metal': '#0f766e',
  metalloid: '#5b3fd0',
  nonmetal: '#157a3c',
  halogen: '#9a3412',
  'noble-gas': '#7a2fc0',
  lanthanide: '#a21c6b',
  actinide: '#6b4a1e',
};

export const COLUMNS = 6;
const PLACED = ELEMENTS.map((e) => ({ e, ...tablePosition(e) }));
/** The rows of lanthanides and actinides stand a little apart. */
const GAP = 0.35;
const rowAt = (row: number) => row - 1 + (row > 7 ? GAP : 0);

/** The whole table, small, with a gold frame to slide over the part shown below it. */
export function MiniTable({ width, start, onStart, matches, onTouch, label, text }: { width: number; start: number; onStart: (column: number) => void; matches: ReadonlySet<number> | null; onTouch: (on: boolean) => void; label: string; text: string }) {
  const calm = useReducedMotion();
  const cell = width / 18;
  const rh = Math.min(14, cell * 0.72);
  const height = rh * (9 + GAP);
  const x = useSharedValue((start - 1) * cell);
  useEffect(() => {
    x.value = calm ? (start - 1) * cell : withTiming((start - 1) * cell, { duration: 220, easing: Easing.out(Easing.quad) });
  }, [calm, cell, start, x]);
  const frame = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const live = useRef({ cell, start, onStart, onTouch });
  const from = useRef(start);
  useEffect(() => {
    live.current = { cell, start, onStart, onTouch };
  });
  // The refs are only read inside the touch handlers, never while rendering.
  // eslint-disable-next-line react-hooks/refs
  const [pan] = useState(() => {
    const to = (column: number) => {
      const next = Math.max(1, Math.min(19 - COLUMNS, Math.round(column)));
      if (next !== live.current.start) live.current.onStart(next);
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        const now = live.current;
        now.onTouch(true);
        const column = e.nativeEvent.locationX / now.cell + 1;
        // A touch outside the frame brings the frame there; inside, it is picked up where it is.
        from.current = column >= now.start && column <= now.start + COLUMNS ? now.start : Math.max(1, Math.min(19 - COLUMNS, column - COLUMNS / 2));
        to(from.current);
      },
      onPanResponderMove: (_e, g) => to(from.current + g.dx / live.current.cell),
      onPanResponderRelease: () => live.current.onTouch(false),
      onPanResponderTerminate: () => live.current.onTouch(false),
    });
  });
  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => onStart(Math.max(1, Math.min(19 - COLUMNS, start + (e.nativeEvent.actionName === 'increment' ? 3 : -3))))}
      style={{ width, height: height + 8, justifyContent: 'center' }}
      {...pan.panHandlers}
    >
      <Svg width={width} height={height} pointerEvents="none">
        {PLACED.map(({ e, row, column }) => (
          <Rect key={e.number} x={(column - 1) * cell + 1} y={rowAt(row) * rh + 1} width={cell - 2.2} height={rh - 2} rx={2.5} fill={FAMILY_COLOUR[e.category]} opacity={matches && !matches.has(e.number) ? 0.18 : 1} />
        ))}
      </Svg>
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: -4, top: -2, width: COLUMNS * cell + 7, height: height + 12, borderRadius: 10, borderWidth: 4, borderColor: '#FFC93C', boxShadow: '0 0 0 2px #3f2f00' }, frame]} />
    </View>
  );
}

const Tile = memo(function Tile({ e, size, x, y, delay, dim, seen, onOpen }: { e: ChemicalElement; size: number; x: number; y: number; /** Milliseconds before it turns over, or null when it is already face up. */ delay: number | null; dim: boolean; seen: boolean; onOpen: (e: ChemicalElement) => void }) {
  const t = useT();
  const lang = useSettingsStore((s) => s.language);
  const calm = useReducedMotion();
  const turns = delay !== null && !calm;
  const v = useSharedValue(turns ? 0 : 1);
  useEffect(() => {
    if (turns) v.value = withDelay(350 + delay, withTiming(1, { duration: 480, easing: Easing.out(Easing.back(1.1)) }));
  }, [delay, turns, v]);
  const front = useAnimatedStyle(() => ({ opacity: v.value > 0.5 ? 1 : 0, transform: [{ perspective: 900 }, { rotateY: `${(1 - v.value) * 180}deg` }] }));
  const back = useAnimatedStyle(() => ({ opacity: v.value > 0.5 ? 0 : 1, transform: [{ perspective: 900 }, { rotateY: `${v.value * -180}deg` }] }));
  const s = soft();
  const name = elementName(e, lang);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${t('tl.pt.tile', { name, symbol: e.symbol, n: e.number })}${seen ? `, ${t('tl.pt.opened')}` : ''}`}
      onPress={() => onOpen(e)}
      style={{ position: 'absolute', left: x, top: y, width: size, height: size + 3, opacity: dim ? 0.28 : 1 }}
    >
      {({ pressed }) => (
        <>
          {turns ? <Animated.View style={[{ position: 'absolute', left: 0, right: 0, top: 0, height: size, borderRadius: 12, backgroundColor: s.track, borderWidth: 2, borderColor: s.lip }, back]} /> : null}
          <Animated.View style={[{ height: size, borderRadius: 12, backgroundColor: FAMILY_COLOUR[e.category], boxShadow: pressed ? undefined : '0 3px 0 0 rgba(0,0,0,.25)', top: pressed ? 3 : 0 }, front]}>
            <T size={14} lh={17} w="800" color="#ffffff" maxFontSizeMultiplier={1} style={{ position: 'absolute', left: 6, top: 3 }}>
              {e.number}
            </T>
            <T size={21} lh={26} w="900" center color="#ffffff" maxFontSizeMultiplier={1} style={{ position: 'absolute', left: 0, right: 0, bottom: 4 }}>
              {e.symbol}
            </T>
            {seen ? <View style={{ position: 'absolute', right: 6, top: 7, width: 9, height: 9, borderRadius: 5, backgroundColor: '#FFC93C' }} /> : null}
          </Animated.View>
        </>
      )}
    </Pressable>
  );
});

/** Six columns of the table with tiles large enough to read and touch. */
export function TileBoard({ width, start, matches, seen, wave, onOpen, children }: { width: number; start: number; matches: ReadonlySet<number> | null; seen: ReadonlySet<number>; /** The tiles turn over one after the other. */ wave: boolean; onOpen: (e: ChemicalElement) => void; /** Stands in the empty places of the first row. */ children?: (space: { left: number; width: number; height: number }) => React.ReactNode }) {
  const pitch = (width + 4) / COLUMNS;
  const size = pitch - 4;
  const first = PLACED.filter((p) => p.row === 1 && p.column >= start && p.column < start + COLUMNS).map((p) => p.column - start);
  // The first row holds only hydrogen and helium: the rest of it is free.
  const left = first.includes(0) ? pitch : 0;
  const right = first.some((c) => c > 0) ? Math.min(...first.filter((c) => c > 0)) * pitch : width;
  return (
    <View style={{ width, height: rowAt(9) * pitch + pitch }}>
      {PLACED.filter((p) => p.column >= start && p.column < start + COLUMNS).map(({ e, row, column }) => (
        <Tile key={e.number} e={e} size={size} x={(column - start) * pitch} y={rowAt(row) * pitch} delay={wave ? (column - start) * 70 + (row - 1) * 70 : null} dim={matches !== null && !matches.has(e.number)} seen={seen.has(e.number)} onOpen={onOpen} />
      ))}
      {children && right - left > pitch * 3 ? <View style={{ position: 'absolute', left, top: 0, width: right - left - 6, height: size }}>{children({ left, width: right - left, height: size })}</View> : null}
    </View>
  );
}

/** One element as a small square, for a list. */
export const ElementBadge = ({ e, size = 46 }: { e: ChemicalElement; size?: number }) => (
  <View style={{ width: size, height: size, borderRadius: size * 0.28, alignItems: 'center', justifyContent: 'center', backgroundColor: FAMILY_COLOUR[e.category], borderWidth: isDark() ? 1.5 : 0, borderColor: 'rgba(255,255,255,.25)' }}>
    <T size={size * 0.46} lh={size * 0.6} w="900" color="#ffffff" maxFontSizeMultiplier={1}>
      {e.symbol}
    </T>
  </View>
);
