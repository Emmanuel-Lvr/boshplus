import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';

import { Card, Chips, CopyButton, ErrorNote, Field, IconButton, ToolScreen, useToolUsed } from '@/components/studytools/parts';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { haptic } from '@/lib/haptics';
import { formatNumber } from '@/studytools/math/format';
import { recordLab, useLabStore } from '@/studytools/game/store';
import { useStudyToolsStore } from '@/studytools/store';
import { UNIT_CATEGORIES, type Quantity, type Unit } from '@/studytools/units/data';
import { convert, findQuantity, formulaLine, getCategory, getUnit, parseQuantity, resultText, sameConversion, type ConversionRecord } from '@/studytools/units/convert';
import { colors, game } from '@/theme';

const unitLabel = (u: Unit) => `${u.symbol}${u.note ? ` (${u.note})` : ''}`;

function UnitPicker({ label, quantity, value, onChange }: { label: string; quantity: Quantity; value: string; onChange: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const unit = getUnit(quantity, value) ?? quantity.units[0];
  return (
    <View className="gap-2">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${unit.name}${unit.note ? ` (${unit.note})` : ''}. Tap to change.`}
        accessibilityState={{ expanded: open }}
        onPress={() => {
          haptic.tap();
          setOpen((v) => !v);
        }}
        className="min-h-[56px] flex-row items-center justify-between gap-2 rounded-2xl bg-surface-container-lowest px-3 py-2"
        style={{ boxShadow: `0 2px 0 0 ${open ? colors.primary : colors['outline-variant']}` }}
      >
        <View className="min-w-0 flex-1">
          <Text variant="label-sm" weight="800" className="uppercase tracking-wider text-on-surface-variant">
            {label}
          </Text>
          <Text variant="body-md" weight="800" numberOfLines={1}>
            {unit.name}
            {unit.note ? ` (${unit.note})` : ''} · {unit.symbol}
          </Text>
        </View>
        <Icon name={open ? 'expand_less' : 'expand_more'} size={24} color={colors['on-surface-variant']} />
      </Pressable>
      {open ? (
        <View className="flex-row flex-wrap gap-2 rounded-xl bg-surface-container-low p-2">
          {quantity.units.map((u) => {
            const selected = u.id === value;
            return (
              <Pressable
                key={u.id}
                accessibilityRole="button"
                accessibilityLabel={`${u.name}${u.note ? ` (${u.note})` : ''}`}
                accessibilityState={{ selected }}
                onPress={() => {
                  haptic.select();
                  onChange(u.id);
                  setOpen(false);
                }}
                className="min-h-[40px] items-center justify-center rounded-full px-3"
                style={{ backgroundColor: selected ? colors['primary-container'] : colors['surface-container-lowest'] }}
              >
                <Text variant="label-md" weight="800" style={{ color: selected ? colors['on-primary'] : colors['on-surface'] }}>
                  {unitLabel(u)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

export default function UnitConverterScreen() {
  useToolUsed('unit-converter');
  const params = useLocalSearchParams<{ category?: string }>();
  const initial = getCategory(params.category ?? '')?.id ?? 'length';

  // The units that read best for each category (km to miles, kg to pounds…), else its first two.
  const defaultsFor = (id: string) => {
    const c = getCategory(id)!;
    const q = c.quantities[0];
    const preferred: Record<string, [string, string]> = { length: ['km', 'mi'], mass: ['kg', 'lb'], temperature: ['c', 'f'], volume: ['l', 'galus'], speed: ['kmh', 'mph'] };
    const pair = preferred[id];
    return { quantity: q.id, from: pair?.[0] ?? q.units[0].id, to: pair?.[1] ?? q.units[1]?.id ?? q.units[0].id };
  };

  const [start] = useState(() => defaultsFor(initial));
  const [categoryId, setCategoryId] = useState(initial);
  const category = getCategory(categoryId)!;
  const [quantityId, setQuantityId] = useState(start.quantity);
  const quantity = findQuantity(category, quantityId);
  const [from, setFrom] = useState(start.from);
  const [to, setTo] = useState(start.to);
  const [input, setInput] = useState('1');

  const recents = useStudyToolsStore((s) => s.recentConversions);
  const favorites = useStudyToolsStore((s) => s.favoriteConversions);
  const addRecent = useStudyToolsStore((s) => s.addRecentConversion);
  const toggleFavorite = useStudyToolsStore((s) => s.toggleFavoriteConversion);
  const tried = useLabStore((s) => s.convertedCategories);

  // Choosing another category picks sensible units for it.
  const chooseCategory = (id: string) => {
    const d = defaultsFor(id);
    setCategoryId(id);
    setQuantityId(d.quantity);
    setFrom(d.from);
    setTo(d.to);
  };
  const chooseQuantity = (id: string) => {
    const q = findQuantity(category, id);
    setQuantityId(id);
    setFrom(q.units[0].id);
    setTo(q.units[1]?.id ?? q.units[0].id);
  };

  const parsed = parseQuantity(input);
  const converted = parsed.ok ? convert(quantity, from, to, parsed.value) : null;
  const fromUnit = getUnit(quantity, from) ?? quantity.units[0];
  const toUnit = getUnit(quantity, to) ?? quantity.units[0];

  const record: ConversionRecord = { category: categoryId, quantity: quantity.id, from, to, input: input.trim() };
  const isFavorite = favorites.some((f) => sameConversion(f, record));

  // Saved to "recent" once the student stops typing, not on every key.
  useEffect(() => {
    if (!parsed.ok || !converted?.ok || input.trim() === '') return;
    const id = setTimeout(() => {
      addRecent(record);
      // Only a conversion the student set up counts for the Lab, not the 1 km → mi the screen opens with.
      const changed = input.trim() !== '1' || categoryId !== initial || from !== start.from || to !== start.to || quantity.id !== start.quantity;
      if (changed) recordLab('convert', `${categoryId}:${quantity.id}:${from}:${to}:${input.trim()}`, categoryId);
    }, 900);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [input, from, to, categoryId, quantity.id, parsed.ok, converted?.ok]);

  const swap = () => {
    haptic.tap();
    setFrom(to);
    setTo(from);
    // The result becomes the new input, so swapping reads naturally ("5 km = 3.1 mi" → "3.1 mi = 5 km").
    if (converted?.ok) setInput(formatNumber(converted.value, 10));
  };

  const apply = (r: ConversionRecord) => {
    const c = getCategory(r.category);
    if (!c) return;
    setCategoryId(c.id);
    setQuantityId(r.quantity);
    setFrom(r.from);
    setTo(r.to);
    if (r.input !== '') setInput(r.input);
  };
  const describe = (r: ConversionRecord) => {
    const q = findQuantity(getCategory(r.category)!, r.quantity);
    return `${getUnit(q, r.from)?.symbol ?? r.from} → ${getUnit(q, r.to)?.symbol ?? r.to}`;
  };

  const out = converted?.ok ? resultText(converted.value, toUnit) : '';
  const copyText = converted?.ok ? `${input.trim()} ${fromUnit.symbol} = ${out}` : '';

  return (
    <ToolScreen tool="unit-converter" title="Unit Converter" subtitle="Scientific and everyday units">
      <View className="gap-space-md px-gutter">
        <Chips label="Conversion categories" value={categoryId} onChange={chooseCategory} options={UNIT_CATEGORIES.map((c) => ({ id: c.id, label: `${tried.includes(c.id) ? '✓ ' : ''}${c.name}` }))} />

        {category.quantities.length > 1 ? <Chips label="Electrical quantity" value={quantity.id} onChange={chooseQuantity} options={category.quantities.map((q) => ({ id: q.id, label: q.name }))} /> : null}

        <Field
          label={`Value in ${fromUnit.name}`}
          value={input}
          onChangeText={(v) => setInput(v.replace(/[^0-9eE.,+\-\s]/g, ''))}
          placeholder="Enter a value"
          keyboardType={Platform.OS === 'ios' ? 'numbers-and-punctuation' : 'decimal-pad'}
          error={input.trim() !== '' && !parsed.ok}
          fontSize={22}
          suffix={
            input.length > 0 ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Clear the value" onPress={() => setInput('')} hitSlop={8} className="h-9 w-9 items-center justify-center rounded-full">
                <Icon name="cancel" size={20} color={colors['on-surface-variant']} />
              </Pressable>
            ) : undefined
          }
        />
        {input.trim() !== '' && !parsed.ok ? <ErrorNote>{parsed.error}</ErrorNote> : null}
        {input.trim() === '' ? (
          <Text variant="body-sm" className="text-on-surface-variant">
            Enter a number to convert.
          </Text>
        ) : null}

        <View className="gap-2">
          <UnitPicker label="From" quantity={quantity} value={from} onChange={setFrom} />
          <View className="items-center">
            <IconButton icon="swap_vert" label="Swap the two units" onPress={swap} active />
          </View>
          <UnitPicker label="To" quantity={quantity} value={to} onChange={setTo} />
        </View>

        <Card className="gap-space-xs">
          {converted && !converted.ok ? (
            <ErrorNote>{converted.error}</ErrorNote>
          ) : (
            <>
              <Text variant="label-sm" weight="800" className="uppercase tracking-wider text-on-surface-variant">
                Result
              </Text>
              <Text variant="display-hero" weight="900" numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.5} accessibilityLiveRegion="polite" style={{ fontSize: 34, lineHeight: 42, color: converted?.ok ? colors.primary : colors.outline }}>
                {converted?.ok ? out : '—'}
              </Text>
              {converted?.ok ? (
                <Text variant="body-sm" className="text-on-surface-variant">
                  {input.trim()} {fromUnit.symbol} = {out}
                </Text>
              ) : null}
              <View className="mt-1 rounded-lg bg-surface-container-low p-2">
                <Text variant="label-md" weight="700" className="text-on-surface-variant">
                  {formulaLine(quantity, from, to) || ' '}
                </Text>
              </View>
              <View className="mt-1 flex-row items-center gap-2">
                <CopyButton text={copyText} label="Copy result" disabled={!converted?.ok} />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={isFavorite ? 'Remove this conversion from saved' : 'Save this conversion'}
                  accessibilityState={{ selected: isFavorite }}
                  onPress={() => {
                    haptic.select();
                    toggleFavorite(record);
                  }}
                  className="min-h-[40px] flex-row items-center gap-1.5 rounded-full bg-surface-container px-3"
                >
                  <Icon name={'star'} size={18} color={isFavorite ? game.yellow : colors['on-surface-variant']} />
                  <Text variant="label-md" weight="700" className="text-on-surface-variant">
                    {isFavorite ? 'Saved' : 'Save'}
                  </Text>
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel="Clear the value" onPress={() => setInput('')} className="min-h-[40px] flex-row items-center gap-1.5 rounded-full bg-surface-container px-3">
                  <Icon name="backspace" size={18} color={colors['on-surface-variant']} />
                  <Text variant="label-md" weight="700" className="text-on-surface-variant">
                    Clear
                  </Text>
                </Pressable>
              </View>
            </>
          )}
        </Card>

        {favorites.length > 0 ? (
          <View className="gap-space-xs">
            <Text variant="label-md" weight="800" className="uppercase tracking-wider text-on-surface-variant">
              Saved conversions
            </Text>
            <View className="flex-row flex-wrap gap-2">
              {favorites.map((f, i) => (
                <Pressable key={`${f.category}-${f.quantity}-${f.from}-${f.to}-${i}`} accessibilityRole="button" accessibilityLabel={`Use saved conversion ${describe(f)}`} onPress={() => apply(f)} className="min-h-[40px] flex-row items-center gap-1.5 rounded-full bg-surface-container-lowest px-3" style={{ boxShadow: `0 2px 0 0 ${colors['outline-variant']}` }}>
                  <Icon name="star" size={16} color={game.yellow} />
                  <Text variant="label-md" weight="800">
                    {describe(f)}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : null}

        {recents.length > 0 ? (
          <View className="gap-space-xs">
            <Text variant="label-md" weight="800" className="uppercase tracking-wider text-on-surface-variant">
              Recent
            </Text>
            {recents.slice(0, 5).map((r, i) => (
              <Pressable key={`${r.category}-${r.from}-${r.to}-${r.input}-${i}`} accessibilityRole="button" accessibilityLabel={`Use recent conversion ${r.input} ${describe(r)}`} onPress={() => apply(r)} className="min-h-[48px] flex-row items-center justify-between rounded-xl bg-surface-container-lowest px-3">
                <Text variant="body-md" weight="700">
                  {r.input} {describe(r)}
                </Text>
                <Icon name="north_west" size={18} color={colors['on-surface-variant']} />
              </Pressable>
            ))}
          </View>
        ) : null}
      </View>
    </ToolScreen>
  );
}
