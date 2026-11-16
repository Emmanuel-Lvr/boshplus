import { memo } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { K, T, kp, tint } from '@/components/kit';
import { ELEMENTS, tablePosition, type ChemicalElement, type ElementCategory } from '@/studytools/chemistry/elements';
import { ELEMENT_TONE } from './elementColors';

// The board's grid: 44 pt square tiles on a 3 pt gap, the two detached series a little lower.
export const CELL_W = 44;
export const CELL_H = 44;
const GAP = 3;
const LEFT = 0;
const TOP = 0;
/** Extra space between the main table and the two detached rows. */
const SERIES_GAP = 6;

const x = (column: number) => LEFT + (column - 1) * (CELL_W + GAP);
const y = (row: number) => TOP + (row - 1) * (CELL_H + GAP) + (row >= 8 ? SERIES_GAP : 0);

export const TABLE_WIDTH = LEFT + 18 * (CELL_W + GAP);
export const TABLE_HEIGHT = TOP + 9 * (CELL_H + GAP) + SERIES_GAP;

const Cell = memo(function Cell({ element, dimmed, selected, found, onPress }: { element: ChemicalElement; dimmed: boolean; selected: boolean; found: boolean; onPress: (e: ChemicalElement) => void }) {
  const { row, column } = tablePosition(element);
  const c = tint(ELEMENT_TONE[element.category]);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${element.name}, symbol ${element.symbol}, atomic number ${element.number}${found ? ', unlocked' : ''}`}
      accessibilityState={{ selected }}
      onPress={() => onPress(element)}
      style={{
        position: 'absolute',
        left: x(column),
        top: y(row),
        width: CELL_W,
        height: CELL_H,
        borderRadius: 9,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: c.bg,
        opacity: dimmed ? 0.22 : 1,
        borderWidth: selected ? 3 : 0,
        borderColor: K.blue,
        zIndex: selected ? 5 : 0,
      }}
    >
      <T allowFontScaling={false} w="800" size={9} lh={10} color={c.fg}>
        {element.number}
      </T>
      <T allowFontScaling={false} w="900" size={14} lh={16} color={c.fg}>
        {element.symbol}
      </T>
      {found ? <View pointerEvents="none" style={{ position: 'absolute', right: 3, top: 3, width: 8, height: 8, borderRadius: 4, backgroundColor: K.gold, borderWidth: 1.5, borderColor: '#5c4500' }} /> : null}
    </Pressable>
  );
});

/** The stand-in for a whole series in group 3 ("57–71"): tapping it picks that series. */
function SeriesMarker({ label, category, row, onPress, dimmed }: { label: string; category: ElementCategory; row: number; onPress: (c: ElementCategory) => void; dimmed: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Elements ${label}, ${category === 'lanthanide' ? 'lanthanides' : 'actinides'}. Shown in the row below the table.`}
      onPress={() => onPress(category)}
      style={{ position: 'absolute', left: x(3), top: y(row), width: CELL_W, height: CELL_H, alignItems: 'center', justifyContent: 'center', opacity: dimmed ? 0.3 : 1 }}
    >
      <T allowFontScaling={false} w="800" size={9} lh={10} color={kp().sub} center>
        {label}
      </T>
    </Pressable>
  );
}

export interface PeriodicTableProps {
  /** Elements that match the search and filter; the others are dimmed. `null` means everything matches. */
  matches: ReadonlySet<number> | null;
  selected?: number | null;
  /** Atomic numbers the student has opened; each gets a gold dot. */
  discovered?: ReadonlySet<number>;
  onSelect: (element: ChemicalElement) => void;
  onPickSeries: (category: ElementCategory) => void;
}

/** The conventional table, scrolled sideways. */
export function PeriodicTable({ matches, selected = null, discovered, onSelect, onPickSeries }: PeriodicTableProps) {
  const dimmed = (e: ChemicalElement) => matches !== null && !matches.has(e.number);
  const seriesDimmed = (c: ElementCategory) => matches !== null && !ELEMENTS.some((e) => e.category === c && matches.has(e.number));
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityLabel="Periodic table, scroll sideways" style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, paddingVertical: 4 }}>
      <View style={{ width: TABLE_WIDTH, height: TABLE_HEIGHT }}>
        {ELEMENTS.map((e) => (
          <Cell key={e.number} element={e} dimmed={dimmed(e)} selected={selected === e.number} found={discovered?.has(e.number) ?? false} onPress={onSelect} />
        ))}
        <SeriesMarker label="57–71" category="lanthanide" row={6} onPress={onPickSeries} dimmed={seriesDimmed('lanthanide')} />
        <SeriesMarker label="89–103" category="actinide" row={7} onPress={onPickSeries} dimmed={seriesDimmed('actinide')} />
      </View>
    </ScrollView>
  );
}
