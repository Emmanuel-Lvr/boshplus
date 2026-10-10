import { memo } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { Text } from '@/components/ui/Text';
import { ELEMENTS, tablePosition, type ChemicalElement, type ElementCategory } from '@/studytools/chemistry/elements';
import { colors } from '@/theme';

import { CATEGORY_FILL, ELEMENT_INK } from './elementColors';

export const CELL_W = 54;
export const CELL_H = 62;
const GAP = 3;
const LEFT = 24;
const TOP = 22;
/** Extra space between the main table and the two detached rows. */
const SERIES_GAP = 18;

const x = (column: number) => LEFT + (column - 1) * (CELL_W + GAP);
const y = (row: number) => TOP + (row - 1) * (CELL_H + GAP) + (row >= 8 ? SERIES_GAP : 0);

export const TABLE_WIDTH = LEFT + 18 * (CELL_W + GAP);
export const TABLE_HEIGHT = TOP + 9 * (CELL_H + GAP) + SERIES_GAP;

const Cell = memo(function Cell({ element, dimmed, selected, found, onPress }: { element: ChemicalElement; dimmed: boolean; selected: boolean; found: boolean; onPress: (e: ChemicalElement) => void }) {
  const { row, column } = tablePosition(element);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${element.name}, symbol ${element.symbol}, atomic number ${element.number}${found ? ', discovered' : ''}`}
      accessibilityState={{ selected }}
      onPress={() => onPress(element)}
      style={{
        position: 'absolute',
        left: x(column),
        top: y(row),
        width: CELL_W,
        height: CELL_H,
        borderRadius: 8,
        backgroundColor: CATEGORY_FILL[element.category],
        opacity: dimmed ? 0.22 : 1,
        padding: 3,
        justifyContent: 'space-between',
        borderWidth: selected ? 2.5 : 0,
        borderColor: colors.primary,
      }}
    >
      <Text weight="700" allowFontScaling={false} style={{ fontSize: 10, lineHeight: 12, color: ELEMENT_INK }}>
        {element.number}
      </Text>
      {/* A small tick for an element the student has opened: the table fills in as they explore it. */}
      {found ? <View pointerEvents="none" style={{ position: 'absolute', top: 4, right: 4, width: 8, height: 8, borderRadius: 4, backgroundColor: ELEMENT_INK, opacity: 0.6 }} /> : null}
      <Text weight="900" allowFontScaling={false} style={{ fontSize: 19, lineHeight: 21, color: ELEMENT_INK, textAlign: 'center' }}>
        {element.symbol}
      </Text>
      <Text weight="600" allowFontScaling={false} numberOfLines={1} style={{ fontSize: 9, lineHeight: 11, color: ELEMENT_INK, textAlign: 'center' }}>
        {element.massKind === 'mass-number' ? `[${element.mass}]` : String(element.mass)}
      </Text>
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
      style={{
        position: 'absolute',
        left: x(3),
        top: y(row),
        width: CELL_W,
        height: CELL_H,
        borderRadius: 8,
        borderWidth: 2,
        borderStyle: 'dashed',
        borderColor: CATEGORY_FILL[category],
        alignItems: 'center',
        justifyContent: 'center',
        opacity: dimmed ? 0.3 : 1,
      }}
    >
      <Text weight="800" allowFontScaling={false} style={{ fontSize: 12, color: colors['on-surface'] }}>
        {label}
      </Text>
    </Pressable>
  );
}

export interface PeriodicTableProps {
  /** Elements that match the search and filter; the others are dimmed. `null` means everything matches. */
  matches: ReadonlySet<number> | null;
  selected?: number | null;
  /** Atomic numbers the student has opened; each gets a small tick. */
  discovered?: ReadonlySet<number>;
  onSelect: (element: ChemicalElement) => void;
  onPickSeries: (category: ElementCategory) => void;
}

/** The conventional table, drawn at a readable size and scrolled sideways, with group and period numbers. */
export function PeriodicTable({ matches, selected = null, discovered, onSelect, onPickSeries }: PeriodicTableProps) {
  const dimmed = (e: ChemicalElement) => matches !== null && !matches.has(e.number);
  const seriesDimmed = (c: ElementCategory) => matches !== null && !ELEMENTS.some((e) => e.category === c && matches.has(e.number));
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator accessibilityLabel="Periodic table, scroll sideways" contentContainerStyle={{ width: TABLE_WIDTH + 8 }}>
      <View style={{ width: TABLE_WIDTH, height: TABLE_HEIGHT }}>
        {Array.from({ length: 18 }, (_, i) => (
          <Text key={`g${i}`} weight="800" allowFontScaling={false} style={{ position: 'absolute', left: x(i + 1), top: 2, width: CELL_W, textAlign: 'center', fontSize: 11, color: colors['on-surface-variant'] }}>
            {i + 1}
          </Text>
        ))}
        {Array.from({ length: 7 }, (_, i) => (
          <Text key={`p${i}`} weight="800" allowFontScaling={false} style={{ position: 'absolute', left: 4, top: y(i + 1) + CELL_H / 2 - 7, width: 16, textAlign: 'center', fontSize: 11, color: colors['on-surface-variant'] }}>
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
