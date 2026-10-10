import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';

import { CATEGORY_FILL, ELEMENT_INK } from '@/components/studytools/elementColors';
import { NewBadge } from '@/components/studytools/lab';
import { Card, CopyButton, EmptyState, Field, Note, ToolScreen, useToolUsed } from '@/components/studytools/parts';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { recordLab, useLabStore } from '@/studytools/game/store';
import { CATEGORY_SINGULAR, ELEMENT_NOTES, ELEMENTS, getElement, type ChemicalElement, type EstimatedProperty } from '@/studytools/chemistry/elements';
import { oxidationText, prettyConfiguration } from '@/studytools/chemistry/search';
import { formatNumber } from '@/studytools/math/format';
import { colors } from '@/theme';

const STATE_LABEL = { solid: 'Solid', liquid: 'Liquid', gas: 'Gas', unknown: 'Not known' } as const;

function Row({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <View className="flex-row items-start justify-between gap-3 border-b border-outline-variant py-2.5">
      <Text variant="body-sm" weight="700" className="w-[42%] text-on-surface-variant">
        {label}
      </Text>
      <View className="min-w-0 flex-1 items-end">
        <Text variant="body-md" weight="700" className="text-right">
          {value}
        </Text>
        {note ? (
          <Text variant="label-sm" className="text-right text-on-surface-variant">
            {note}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

/** A property's text, with "(estimated)" when the literature only gives an estimate, and "Not known" when it has none. */
function property(e: ChemicalElement, key: EstimatedProperty, value: string | null): { value: string; note?: string } {
  if (value === null) return { value: 'Not known', note: e.number > 103 ? 'Too few atoms have been made to measure it.' : undefined };
  return e.estimated.includes(key) ? { value, note: 'Estimated or predicted' } : { value };
}

export default function ElementScreen() {
  const { number } = useLocalSearchParams<{ number?: string }>();
  const router = useRouter();
  useToolUsed('periodic-table');
  const z = Number.parseInt(number ?? '', 10);
  const element = getElement(z);
  const [isotope, setIsotope] = useState('');

  // New or not is decided before the visit is recorded, so the "New" pop shows on the first look only.
  const isNew = useMemo(() => element !== undefined && !useLabStore.getState().seenElements.includes(element.number), [element]);
  useEffect(() => {
    if (element) recordLab('element', `e${element.number}`, element.number);
  }, [element]);

  if (!element) {
    return (
      <ToolScreen tool="periodic-table" title="Element" fallback="/study-tools/periodic-table">
        <View className="px-gutter">
          <EmptyState icon="help" title="Element not found" body="Open an element from the periodic table." action={<TactileButton label="Open the table" size="sm" onPress={() => router.replace('/study-tools/periodic-table')} />} />
        </View>
      </ToolScreen>
    );
  }

  const e = element;
  const massLabel = e.massKind === 'standard' ? `${e.mass} u` : `[${e.mass}] u`;
  const massNote = e.massKind === 'standard' ? 'Standard atomic weight (abridged)' : 'Mass number of the longest-lived isotope. This element has no standard atomic weight.';
  const state = property(e, 'state', e.state === 'unknown' ? null : STATE_LABEL[e.state]);
  const density = property(e, 'density', e.density === null ? null : `${formatNumber(e.density, 6)} ${e.densityUnit}`);
  const melting = property(e, 'meltingPoint', e.meltingPoint === null ? null : `${formatNumber(e.meltingPoint, 6)} °C`);
  const boiling = property(e, 'boilingPoint', e.boilingPoint === null ? null : `${formatNumber(e.boilingPoint, 6)} °C`);
  const config = property(e, 'electronConfiguration', prettyConfiguration(e.electronConfiguration));
  const notes = ELEMENT_NOTES[e.number] ?? [];

  const mass = Number(isotope.trim());
  const entered = isotope.trim() !== '';
  const validIsotope = entered && Number.isInteger(mass) && mass >= e.number && mass <= 400;
  const prev = ELEMENTS.find((x) => x.number === e.number - 1);
  const next = ELEMENTS.find((x) => x.number === e.number + 1);

  return (
    <ToolScreen tool="periodic-table" title={e.name} subtitle={`${CATEGORY_SINGULAR[e.category]} · No. ${e.number}`} fallback="/study-tools/periodic-table">
      <View className="gap-space-md px-gutter">
        {isNew ? <NewBadge label="New element discovered!" /> : null}
        <View className="flex-row items-center gap-space-md rounded-2xl p-space-md" style={{ backgroundColor: CATEGORY_FILL[e.category] }}>
          <View className="h-24 w-24 items-center justify-center rounded-2xl" style={{ backgroundColor: 'rgba(255,255,255,0.55)' }}>
            <Text weight="900" style={{ fontSize: 44, lineHeight: 50, color: ELEMENT_INK }} accessibilityLabel={`Symbol ${e.symbol}`}>
              {e.symbol}
            </Text>
          </View>
          <View className="min-w-0 flex-1">
            <Text variant="headline-md" weight="900" style={{ color: ELEMENT_INK }}>
              {e.name}
            </Text>
            <Text variant="body-md" weight="700" style={{ color: ELEMENT_INK }}>
              Atomic number {e.number}
            </Text>
            <Text variant="body-sm" weight="600" style={{ color: ELEMENT_INK }}>
              {e.massKind === 'standard' ? 'Atomic weight' : 'Mass number'} {massLabel}
            </Text>
          </View>
        </View>

        <Text variant="body-md" className="text-on-surface-variant">
          {e.description}
        </Text>

        <Card>
          <Row label="Standard atomic weight" value={massLabel} note={massNote} />
          <Row label="Group" value={e.group === null ? 'None (f-block series)' : String(e.group)} />
          <Row label="Period" value={String(e.period)} />
          <Row label="Block" value={`${e.block}-block`} />
          <Row label="Category" value={CATEGORY_SINGULAR[e.category]} />
          <Row label="Electron configuration" value={config.value} note={config.note} />
          <Row label="Common oxidation states" value={oxidationText(e.oxidationStates)} note={e.number > 108 ? 'Not established' : undefined} />
          <Row label="State at standard conditions" value={state.value} note={state.note} />
          <Row label="Density" value={density.value} note={density.note ?? (e.density !== null ? (e.densityUnit === 'g/L' ? 'Gas at 0 °C and 1 atm' : 'At about 20 °C') : density.note)} />
          <Row label="Melting point" value={melting.value} note={melting.note} />
          <Row label="Boiling point" value={boiling.value} note={boiling.note} />
        </Card>

        {notes.map((n) => (
          <Note key={n}>{n}</Note>
        ))}

        <Card className="gap-space-sm">
          <Text variant="headline-sm">Neutrons in an isotope</Text>
          <Text variant="body-sm" className="text-on-surface-variant">
            The number of neutrons depends on the isotope, so it is only worked out when you give a mass number: neutrons = mass number − atomic number.
          </Text>
          <Field label="Mass number of the isotope" value={isotope} onChangeText={(v) => setIsotope(v.replace(/[^0-9]/g, ''))} placeholder={`e.g. ${Math.max(e.number, Math.round(e.mass))}`} keyboardType="number-pad" maxLength={3} error={entered && !validIsotope} />
          {entered && !validIsotope ? (
            <Text variant="body-sm" className="text-error" accessibilityRole="alert">
              The mass number must be a whole number of at least {e.number} (the atomic number).
            </Text>
          ) : null}
          {validIsotope ? (
            <View accessibilityLiveRegion="polite" className="rounded-xl bg-primary-fixed p-space-sm">
              <Text variant="body-md" weight="800" className="text-primary">
                {e.symbol}-{mass}: {e.number} protons, {mass - e.number} neutrons, {e.number} electrons (neutral atom)
              </Text>
              <Text variant="body-sm" className="text-on-surface-variant">
                {mass} − {e.number} = {mass - e.number}
              </Text>
            </View>
          ) : null}
        </Card>

        <View className="flex-row flex-wrap items-center gap-2">
          <CopyButton
            label="Copy summary"
            text={`${e.name} (${e.symbol}), atomic number ${e.number}, ${e.massKind === 'standard' ? 'atomic weight' : 'mass number'} ${massLabel}, group ${e.group ?? '—'}, period ${e.period}, ${e.electronConfiguration}`}
          />
          <TactileButton label={`Molar mass of ${e.symbol}`} tone="soft" size="sm" onPress={() => router.push({ pathname: '/study-tools/chemistry', params: { formula: e.symbol } })} />
        </View>

        <View className="flex-row gap-space-sm">
          <View className="flex-1">
            <TactileButton label={prev ? `‹ ${prev.symbol}` : '—'} tone="outline" size="md" disabled={!prev} onPress={() => prev && router.replace({ pathname: '/study-tools/element', params: { number: String(prev.number) } })} />
          </View>
          <View className="flex-1">
            <TactileButton label={next ? `${next.symbol} ›` : '—'} tone="outline" size="md" disabled={!next} onPress={() => next && router.replace({ pathname: '/study-tools/element', params: { number: String(next.number) } })} />
          </View>
        </View>
        <Text variant="label-sm" className="text-center" style={{ color: colors['on-surface-variant'] }}>
          Reference values are rounded, commonly tabulated figures. Boiling and melting points are at 1 atm.
        </Text>
      </View>
    </ToolScreen>
  );
}
