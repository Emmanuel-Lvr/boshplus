import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';

import { CATEGORY_FILL, ELEMENT_INK } from '@/components/studytools/elementColors';
import { PeriodicTable } from '@/components/studytools/PeriodicTable';
import { EmptyState, SearchField, ToolScreen, useAfterFirstPaint, useToolUsed } from '@/components/studytools/parts';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { CATEGORY_LABEL, CATEGORY_ORDER, ELEMENTS, type ChemicalElement, type ElementCategory } from '@/studytools/chemistry/elements';
import { searchElements } from '@/studytools/chemistry/search';
import { useLabStore } from '@/studytools/game/store';
import { colors } from '@/theme';

export default function PeriodicTableScreen() {
  useToolUsed('periodic-table');
  const router = useRouter();
  const ready = useAfterFirstPaint();
  const seen = useLabStore((s) => s.seenElements);
  const discovered = useMemo(() => new Set(seen), [seen]);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<ElementCategory | 'all'>('all');

  const open = (e: ChemicalElement) => router.push({ pathname: '/study-tools/element', params: { number: String(e.number) } });

  const results = useMemo(() => searchElements(query).filter((e) => category === 'all' || e.category === category), [query, category]);
  const filtering = query.trim() !== '' || category !== 'all';
  const matches = useMemo(() => (filtering ? new Set(results.map((e) => e.number)) : null), [filtering, results]);
  const counts = useMemo(() => {
    const c = new Map<ElementCategory, number>();
    for (const e of ELEMENTS) c.set(e.category, (c.get(e.category) ?? 0) + 1);
    return c;
  }, []);

  return (
    <ToolScreen tool="periodic-table" title="Periodic Table" subtitle="All 118 elements. Tap one for details.">
      <View className="gap-space-md">
        <View className="gap-space-sm px-gutter">
          <SearchField value={query} onChangeText={setQuery} placeholder="Search by name, symbol or number" label="Search elements" />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityLabel="Element categories. Tap one to filter the table." contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingBottom: 4 }} style={{ marginHorizontal: -16 }}>
            {CATEGORY_ORDER.map((c) => {
              const selected = category === c;
              return (
                <Pressable
                  key={c}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`${CATEGORY_LABEL[c]}, ${counts.get(c)} elements${selected ? ', selected' : ''}`}
                  onPress={() => setCategory(selected ? 'all' : c)}
                  className="min-h-[36px] flex-row items-center gap-1.5 rounded-full px-3"
                  style={{ backgroundColor: selected ? colors['primary-container'] : colors['surface-container-lowest'], boxShadow: selected ? undefined : `0 2px 0 0 ${colors['outline-variant']}` }}
                >
                  <View className="h-3.5 w-3.5 rounded-full" style={{ backgroundColor: CATEGORY_FILL[c], borderWidth: 1, borderColor: 'rgba(0,0,0,0.15)' }} />
                  <Text variant="label-sm" weight="800" style={{ color: selected ? colors['on-primary'] : colors['on-surface'] }}>
                    {CATEGORY_LABEL[c]}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
          <View className="gap-1" accessible accessibilityLabel={`${seen.length} of ${ELEMENTS.length} elements discovered`}>
            <View className="flex-row items-center justify-between">
              <Text variant="label-md" weight="800" className="text-on-surface-variant">
                {seen.length === 0 ? 'Open an element to start your collection' : 'Elements discovered'}
              </Text>
              <Text variant="label-md" weight="900" className="text-on-surface-variant">
                {seen.length}/{ELEMENTS.length}
              </Text>
            </View>
            <ProgressBar value={(seen.length / ELEMENTS.length) * 100} height={8} />
          </View>
          {filtering ? (
            <View className="flex-row items-center justify-between">
              <Text variant="label-md" weight="800" accessibilityLiveRegion="polite" className="text-on-surface-variant">
                {results.length} {results.length === 1 ? 'element matches' : 'elements match'}
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setQuery('');
                  setCategory('all');
                }}
                hitSlop={8}
              >
                <Text variant="label-md" weight="800" className="text-primary">
                  Show all
                </Text>
              </Pressable>
            </View>
          ) : null}
        </View>

        {query.trim() !== '' && results.length > 0 ? (
          <View className="gap-1.5 px-gutter">
            {results.slice(0, 6).map((e) => (
              <Pressable
                key={e.number}
                accessibilityRole="button"
                accessibilityLabel={`${e.name}, ${e.symbol}, atomic number ${e.number}`}
                onPress={() => open(e)}
                className="min-h-[56px] flex-row items-center gap-3 rounded-xl bg-surface-container-lowest p-2"
              >
                <View className="h-11 w-11 items-center justify-center rounded-lg" style={{ backgroundColor: CATEGORY_FILL[e.category] }}>
                  <Text weight="900" style={{ color: ELEMENT_INK, fontSize: 17 }}>
                    {e.symbol}
                  </Text>
                </View>
                <View className="min-w-0 flex-1">
                  <Text variant="label-md" weight="800">
                    {e.name}
                  </Text>
                  <Text variant="body-sm" className="text-on-surface-variant">
                    No. {e.number} · {CATEGORY_LABEL[e.category]}
                  </Text>
                </View>
              </Pressable>
            ))}
          </View>
        ) : null}

        {filtering && results.length === 0 ? (
          <View className="px-gutter">
            <EmptyState
              icon="search_off"
              title="No element found"
              body={`Nothing matches "${query.trim()}". Try a name like "iron", a symbol like "Fe", or an atomic number from 1 to 118.`}
              action={<TactileButton label="Show all elements" tone="soft" size="sm" onPress={() => { setQuery(''); setCategory('all'); }} />}
            />
          </View>
        ) : null}

        {ready ? (
          <PeriodicTable
            matches={matches}
            discovered={discovered}
            onSelect={open}
            onPickSeries={(c) => setCategory(c)}
          />
        ) : (
          <View className="h-72 items-center justify-center gap-2" accessibilityLabel="Loading the periodic table">
            <ActivityIndicator color={colors.primary} />
            <Text variant="body-sm" className="text-on-surface-variant">
              Loading the table…
            </Text>
          </View>
        )}
        <Text variant="label-sm" className="px-gutter text-center text-on-surface-variant">
          Scroll the table sideways. Masses in [brackets] are the mass number of the longest-lived isotope: these elements have no standard atomic weight.
        </Text>
      </View>
    </ToolScreen>
  );
}
