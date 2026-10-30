import * as Haptics from 'expo-haptics';
import { memo, useMemo, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { getSpecializations, type AcademicPath, type Specialization } from '@/academic';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { useT } from '@/i18n';
import { colors, FONT_SCALE_CAP } from '@/theme';

/** Lower-case, accent-free text so "genie" finds "Génie". */
const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const Row = memo(function Row({ item, selected, onSelect }: { item: Specialization; selected: boolean; onSelect: (id: string) => void }) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={item.title}
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        onSelect(item.id);
      }}
      className={selected ? 'flex-row items-center gap-3 rounded-xl bg-surface-container-low px-4 py-3' : 'flex-row items-center gap-3 rounded-xl bg-surface-container-lowest px-4 py-3'}
      style={{ boxShadow: `0 ${selected ? 3 : 2}px 0 0 ${selected ? colors.primary : colors['outline-variant']}` }}
    >
      <View className="min-w-0 flex-1">
        <Text variant="label-lg" weight="700">
          {item.title}
        </Text>
      </View>
      {selected ? <Icon name="check_circle" size={22} color={colors.primary} /> : null}
    </Pressable>
  );
});

/**
 * Searchable list of the official HND / BTS specialties, grouped by the ministry's fields of study.
 * 100+ entries, so it filters as you type instead of scrolling a long list of cards.
 */
export function SpecialtyPicker({ path, selected, onSelect }: { path: AcademicPath; selected: string | null | undefined; onSelect: (id: string) => void }) {
  const t = useT();
  const [query, setQuery] = useState('');
  const all = useMemo(() => getSpecializations(path), [path]);

  const groups = useMemo(() => {
    const q = fold(query.trim());
    const hits = q ? all.filter((s) => fold(`${s.title} ${s.blurb}`).includes(q)) : all;
    const byField = new Map<string, Specialization[]>();
    for (const s of hits) byField.set(s.blurb, [...(byField.get(s.blurb) ?? []), s]);
    return { hits: hits.length, fields: [...byField.entries()] };
  }, [all, query]);

  return (
    <View className="gap-space-md">
      <View className="h-12 flex-row items-center gap-3 rounded-2xl bg-surface-container-lowest px-4" style={{ borderWidth: 2, borderColor: colors['surface-container-high'] }}>
        <Icon name="search" size={22} color={colors['on-surface-variant']} />
        <TextInput maxFontSizeMultiplier={FONT_SCALE_CAP.input}
          value={query}
          onChangeText={setQuery}
          placeholder={t('picker.search', { n: all.length })}
          placeholderTextColor={colors.outline}
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
          accessibilityLabel="Search programmes"
          style={{ flex: 1, fontFamily: 'NunitoSans_600SemiBold', fontSize: 15, color: colors['on-surface'] }}
        />
        {query ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => setQuery('')} hitSlop={8}>
            <Icon name="close" size={20} color={colors['on-surface-variant']} />
          </Pressable>
        ) : null}
      </View>

      {groups.hits === 0 ? (
        <Text variant="body-md" className="py-space-md text-center text-on-surface-variant">
          {t('picker.none', { q: query.trim() })}
        </Text>
      ) : (
        <View accessibilityRole="radiogroup" className="gap-space-md">
          {groups.fields.map(([field, items]) => (
            <View key={field} className="gap-2">
              <Text variant="label-sm" weight="800" className="uppercase tracking-wider text-on-surface-variant">
                {field}
              </Text>
              {items.map((item) => (
                <Row key={item.id} item={item} selected={selected === item.id} onSelect={onSelect} />
              ))}
            </View>
          ))}
        </View>
      )}
    </View>
  );
}
