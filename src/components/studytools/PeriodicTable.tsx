import { memo } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import Svg, { Polygon } from 'react-native-svg';

import { Pulse } from '@/components/ui/motion';
import { Text } from '@/components/ui/Text';
import { ELEMENTS, tablePosition, type ChemicalElement, type ElementCategory } from '@/studytools/chemistry/elements';
import { colors, game } from '@/theme';

import { ELEMENT_TINT } from './elementColors';

// The grid of the Stitch design: 40 x 56 tiles on a 4 pt gap, a 32 pt column for the period numbers.
export const CELL_W = 40;
export const CELL_H = 56;
const GAP = 4;
const LEFT = 32;
const TOP = 24;
/** Extra space between the main table and the two detached rows. */
const SERIES_GAP = 14;

const x = (column: number) => LEFT + (column - 1) * (CELL_W + GAP);
const y = (row: number) => TOP + (row - 1) * (CELL_H + GAP) + (row >= 8 ? SERIES_GAP : 0);

export const TABLE_WIDTH = LEFT + 18 * (CELL_W + GAP);
export const TABLE_HEIGHT = TOP + 9 * (CELL_H + GAP) + SERIES_GAP;

const massText = (e: ChemicalElement) => (e.massKind === 'mass-number' ? `[${e.mass}]` : String(Number(e.mass.toPrecision(5))));

const Cell = memo(function Cell({ element, dimmed, selected, found, onPress }: { element: ChemicalElement; dimmed: boolean; selected: boolean; found: boolean; onPress: (e: ChemicalElement) => void }) {
  const { row, column } = tablePosition(element);
  const tint = ELEMENT_TINT[element.category];
  const frame = { position: 'absolute' as const, left: x(column), top: y(row), width: CELL_W, height: CELL_H, zIndex: selected ? 5 : 0 };
  const tile = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${element.name}, symbol ${element.symbol}, atomic number ${element.number}${found ? ', discovered' : ''}`}
      accessibilityState={{ selected }}
      onPress={() => onPress(element)}
      style={{
        width: CELL_W,
        height: CELL_H,
        borderRadius: 12,
        padding: 4,
        justifyContent: 'space-between',
        // The picked element turns violet, lifts and rings; the rest sit on a lip of their own hue, and those not opened yet are a
        // little quieter, so the table fills in with colour as the student explores it.
        backgroundColor: selected ? colors['tertiary-container'] : tint.bg,
        opacity: dimmed ? 0.22 : found || selected ? 1 : 0.75,
        borderWidth: selected ? 3 : 0,
        borderColor: colors['tertiary-fixed'],
        // Always an array: the phone's style processor throws on an undefined transform.
        transform: [{ scale: selected ? 1.05 : 1 }],
        boxShadow: `0 ${selected ? 4 : 3}px 0 0 ${selected ? '#4f00d0' : tint.lip}`,
      }}
    >
      <Text weight={selected ? '900' : '700'} allowFontScaling={false} style={{ fontSize: 10, lineHeight: 12, color: selected ? colors['tertiary-fixed'] : tint.num }}>
        {element.number}
      </Text>
      {found ? (
        <View pointerEvents="none" style={{ position: 'absolute', top: 3, right: 3 }}>
          <Svg width={11} height={11} viewBox="0 0 24 24">
            <Polygon points="12,2 15.09,8.26 22,9.27 17,14.14 18.18,21.02 12,17.77 5.82,21.02 7,14.14 2,9.27 8.91,8.26" fill={game.yellow} stroke="#775a00" strokeWidth={2} strokeLinejoin="round" />
          </Svg>
        </View>
      ) : null}
      <Text weight="900" allowFontScaling={false} style={{ fontSize: selected ? 16 : 15, lineHeight: 17, color: selected ? colors['on-tertiary-container'] : tint.sym }}>
        {element.symbol}
      </Text>
      <Text weight="700" allowFontScaling={false} numberOfLines={1} style={{ fontSize: 8, lineHeight: 10, color: selected ? colors['tertiary-fixed-dim'] : tint.mass }}>
        {massText(element)}
      </Text>
    </Pressable>
  );
  return selected ? <Pulse style={frame}>{tile}</Pulse> : <View style={frame}>{tile}</View>;
});

/** The stand-in for a whole series in group 3 ("57–71"): tapping it picks that series. */
function SeriesMarker({ label, category, row, onPress, dimmed }: { label: string; category: ElementCategory; row: number; onPress: (c: ElementCategory) => void; dimmed: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Elements ${label}, ${category === 'lanthanide' ? 'lanthanides' : 'actinides'}. Shown in the row below the table.`}
      onPress={() => onPress(category)}
      style={{
        position: 'absolute',
        left: x(3),
        top: y(row),
        width: CELL_W,
        height: CELL_H,
        borderRadius: 12,
        backgroundColor: colors['surface-container'],
        alignItems: 'center',
        justifyContent: 'center',
        opacity: dimmed ? 0.3 : 1,
      }}
    >
      <Text weight="800" allowFontScaling={false} style={{ fontSize: 9, color: colors['on-surface-variant'], textAlign: 'center' }}>
        {label}
      </Text>
    </Pressable>
  );
}

export interface PeriodicTableProps {
  /** Elements that match the search and filter; the others are dimmed. `null` means everything matches. */
  matches: ReadonlySet<number> | null;
  selected?: number | null;
  /** Atomic numbers the student has opened; each gets a gold star. */
  discovered?: ReadonlySet<number>;
  onSelect: (element: ChemicalElement) => void;
  onPickSeries: (category: ElementCategory) => void;
}

/** The conventional table, scrolled sideways, with group numbers across the top and period numbers down the side. */
export function PeriodicTable({ matches, selected = null, discovered, onSelect, onPickSeries }: PeriodicTableProps) {
  const dimmed = (e: ChemicalElement) => matches !== null && !matches.has(e.number);
  const seriesDimmed = (c: ElementCategory) => matches !== null && !ELEMENTS.some((e) => e.category === c && matches.has(e.number));
  const ink = colors.outline;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityLabel="Periodic table, scroll sideways" contentContainerStyle={{ width: TABLE_WIDTH + 8 }}>
      <View style={{ width: TABLE_WIDTH, height: TABLE_HEIGHT }}>
        <Text weight="800" allowFontScaling={false} style={{ position: 'absolute', left: 0, top: 4, width: LEFT, textAlign: 'center', fontSize: 10, color: ink }}>
          GRP
        </Text>
        {Array.from({ length: 18 }, (_, i) => (
          <Text key={`g${i}`} weight="800" allowFontScaling={false} style={{ position: 'absolute', left: x(i + 1), top: 3, width: CELL_W, textAlign: 'center', fontSize: 11, color: ink }}>
            {i + 1}
          </Text>
        ))}
        {Array.from({ length: 7 }, (_, i) => (
          <Text key={`p${i}`} weight="900" allowFontScaling={false} style={{ position: 'absolute', left: 0, top: y(i + 1) + CELL_H / 2 - 7, width: LEFT - 4, textAlign: 'center', fontSize: 11, color: colors['on-surface-variant'] }}>
            {i + 1}
          </Text>
        ))}
        {ELEMENTS.map((e) => (
          <Cell key={e.number} element={e} dimmed={dimmed(e)} selected={selected === e.number} found={discovered?.has(e.number) ?? false} onPress={onSelect} />
        ))}
        <SeriesMarker label="57–71" category="lanthanide" row={6} onPress={onPickSeries} dimmed={seriesDimmed('lanthanide')} />
        <SeriesMarker label="89–103" category="actinide" row={7} onPress={onPickSeries} dimmed={seriesDimmed('actinide')} />
      </View>
    </ScrollView>
  );
}
