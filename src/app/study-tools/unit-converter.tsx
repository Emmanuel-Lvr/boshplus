import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, Pressable, TextInput, View } from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';

import { images } from '@/assets';
import { ListenButton } from '@/components/game/ListenButton';
import { Chips, CopyButton, ErrorNote, ToolScreen, useToolUsed } from '@/components/studytools/parts';
import { Icon } from '@/components/ui/Icon';
import { Pulse } from '@/components/ui/motion';
import { Text } from '@/components/ui/Text';
import { useListen } from '@/hooks/use-listen';
import { haptic } from '@/lib/haptics';
import { dayKey } from '@/lib/progress';
import { openTutorWith } from '@/lib/tutor-handoff';
import { ACTION_XP, DAILY_ACTION_XP_CAP, dayFor, questCount, questsFor } from '@/studytools/game/lab';
import { labStateOf, recordLab, useLabStore } from '@/studytools/game/store';
import { formatNumber } from '@/studytools/math/format';
import { useStudyToolsStore } from '@/studytools/store';
import { UNIT_CATEGORIES, type Quantity, type Unit } from '@/studytools/units/data';
import { convert, findQuantity, formulaLine, getCategory, getUnit, parseQuantity, resultText, sameConversion, type ConversionRecord } from '@/studytools/units/convert';
import { colors, FONT_SCALE_CAP, game } from '@/theme';

const unitLabel = (u: Unit) => `${u.symbol}${u.note ? ` (${u.note})` : ''}`;
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const unitTitle = (u: Unit) => `${capital(u.name)}${u.note ? ` (${u.note})` : ''} (${u.symbol})`;

/** A ring that fills as a quest or a collection does. */
function ProgressRing({ pct, size = 44 }: { pct: number; size?: number }) {
  const r = 14;
  const circumference = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, pct));
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }} accessible accessibilityLabel={`${Math.round(clamped)} percent`}>
      <Svg width={size} height={size} viewBox="0 0 36 36">
        <G rotation="-90" origin="18, 18">
          <Circle cx={18} cy={18} r={r} stroke={colors['surface-container-high']} strokeWidth={3.5} fill="none" />
          <Circle cx={18} cy={18} r={r} stroke={game.yellow} strokeWidth={3.5} fill="none" strokeLinecap="round" strokeDasharray={`${circumference}`} strokeDashoffset={circumference * (1 - clamped / 100)} />
        </G>
      </Svg>
      <View style={{ position: 'absolute' }}>
        <Text variant="label-sm" weight="900" style={{ fontSize: 10.5 }}>
          {Math.round(clamped)}%
        </Text>
      </View>
    </View>
  );
}

/** The small "Kilometre (km)" button above a value: it opens the list of units to pick from. */
function UnitButton({ label, unit, open, onPress }: { label: string; unit: Unit; open: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${unit.name}${unit.note ? ` (${unit.note})` : ''}. Tap to change.`}
      accessibilityState={{ expanded: open }}
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      className="min-h-[34px] max-w-[62%] flex-row items-center gap-1 rounded-lg px-2.5 py-1"
      style={{ backgroundColor: colors['surface-container'], boxShadow: `0 2px 0 0 ${open ? colors.primary : colors['outline-variant']}` }}
    >
      <Text variant="label-sm" weight="900" numberOfLines={1} className="shrink">
        {unitTitle(unit)}
      </Text>
      <Icon name={open ? 'expand_less' : 'expand_more'} size={16} color={colors['on-surface-variant']} />
    </Pressable>
  );
}

/** The list of units of a quantity, shown under the row that asked for it. */
function UnitChoices({ quantity, value, onChange }: { quantity: Quantity; value: string; onChange: (id: string) => void }) {
  return (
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
  );
}

function SectionHeader({ icon, title, right, onRight }: { icon?: string; title: string; right?: string; onRight?: () => void }) {
  return (
    <View className="flex-row items-center justify-between px-1">
      <View className="flex-row items-center gap-1">
        {icon ? <Icon name={icon} size={16} color={colors['on-surface-variant']} /> : null}
        <Text variant="label-sm" weight="800" accessibilityRole="header" className="uppercase tracking-wider text-on-surface-variant">
          {title}
        </Text>
      </View>
      {right ? (
        onRight ? (
          <Pressable accessibilityRole="button" accessibilityLabel={right} onPress={onRight} hitSlop={8}>
            <Text variant="label-sm" weight="800" className="text-on-surface-variant">
              {right}
            </Text>
          </Pressable>
        ) : (
          <Text variant="label-sm" weight="800" className="text-primary">
            {right}
          </Text>
        )
      ) : null}
    </View>
  );
}

export default function UnitConverterScreen() {
  useToolUsed('unit-converter');
  const router = useRouter();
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
  const [picker, setPicker] = useState<'from' | 'to' | null>(null);

  const recents = useStudyToolsStore((s) => s.recentConversions);
  const favorites = useStudyToolsStore((s) => s.favoriteConversions);
  const addRecent = useStudyToolsStore((s) => s.addRecentConversion);
  const clearRecents = useStudyToolsStore((s) => s.clearRecentConversions);
  const toggleFavorite = useStudyToolsStore((s) => s.toggleFavoriteConversion);
  const labStore = useLabStore();
  const lab = labStateOf(labStore);
  const tried = lab.convertedCategories;
  const listen = useListen('unit-converter');

  // Choosing another category picks sensible units for it.
  const chooseCategory = (id: string) => {
    const d = defaultsFor(id);
    setCategoryId(id);
    setQuantityId(d.quantity);
    setFrom(d.from);
    setTo(d.to);
    setPicker(null);
  };
  const chooseQuantity = (id: string) => {
    const q = findQuantity(category, id);
    setQuantityId(id);
    setFrom(q.units[0].id);
    setTo(q.units[1]?.id ?? q.units[0].id);
    setPicker(null);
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
    setPicker(null);
    if (r.input !== '') setInput(r.input);
  };
  const unitsOf = (r: ConversionRecord) => {
    const q = findQuantity(getCategory(r.category)!, r.quantity);
    return { q, from: getUnit(q, r.from), to: getUnit(q, r.to) };
  };
  const describe = (r: ConversionRecord) => {
    const u = unitsOf(r);
    return `${u.from?.symbol ?? r.from} → ${u.to?.symbol ?? r.to}`;
  };
  /** "50 kg = 110.2311 lb" for a saved or recent conversion, worked out again so it is always exact. */
  const sentence = (r: ConversionRecord) => {
    const u = unitsOf(r);
    const n = parseQuantity(r.input);
    const res = n.ok && u.from && u.to ? convert(u.q, r.from, r.to, n.value) : null;
    return res?.ok && u.to ? `${r.input} ${u.from!.symbol} = ${resultText(res.value, u.to)}` : `${r.input} ${describe(r)}`;
  };

  const out = converted?.ok ? resultText(converted.value, toUnit) : '';
  const copyText = converted?.ok ? `${input.trim()} ${fromUnit.symbol} = ${out}` : '';
  const resultNumber = converted?.ok ? formatNumber(converted.value, 10) : '—';

  // The same value in up to four other units of the quantity: tap one to make it the "To" unit.
  const others = parsed.ok
    ? quantity.units
        .filter((u) => u.id !== from && u.id !== to)
        .slice(0, 4)
        .flatMap((u) => {
          const r = convert(quantity, from, u.id, parsed.value);
          return r.ok ? [{ unit: u, text: resultText(r.value, u) }] : [];
        })
    : [];

  // The banner: today's conversion quest if there is one, else how many unit types have been tried.
  const today = dayKey();
  const day = dayFor(lab, today);
  const quest = questsFor(today).find((q) => q.id === 'convert');
  const questNow = quest ? questCount(day, quest) : 0;
  const bannerPct = quest ? (questNow / quest.target) * 100 : (tried.length / UNIT_CATEGORIES.length) * 100;
  const xpLeft = day.xp < DAILY_ACTION_XP_CAP;

  const pickerFor = (which: 'from' | 'to') => (picker === which ? null : which);

  return (
    <ToolScreen tool="unit-converter" title="Unit Converter" subtitle="Scientific and everyday units">
      <View className="gap-space-md px-gutter">
        {/* The quest, as the design's banner: Ollie, what is asked, and a ring that fills */}
        <View className="flex-row items-center justify-between gap-3 rounded-2xl bg-surface-container-low p-3" style={{ boxShadow: `0 3px 0 0 ${colors['outline-variant']}` }}>
          <View className="min-w-0 flex-1 flex-row items-center gap-3">
            <View className="h-12 w-12 items-center justify-center overflow-hidden rounded-xl bg-surface-container">
              <Image source={images.mascotAvatar} contentFit="contain" style={{ width: 44, height: 44 }} accessibilityLabel="Ollie" />
            </View>
            <View className="min-w-0 flex-1">
              <View className="flex-row flex-wrap items-center gap-1.5">
                <View className="rounded-full px-2 py-0.5" style={{ backgroundColor: game.yellow }}>
                  <Text variant="label-sm" weight="900" className="uppercase tracking-wider" style={{ color: game.ink, fontSize: 10 }}>
                    {quest ? "Today's quest" : 'Collection'}
                  </Text>
                </View>
                <Text variant="label-sm" weight="900" className="text-primary">
                  {xpLeft ? `+${ACTION_XP.convert} XP each` : 'XP maxed today'}
                </Text>
              </View>
              <Text variant="body-sm" weight="600" numberOfLines={1} className="mt-0.5">
                {quest ? (
                  <>
                    {quest.title} <Text variant="body-sm" weight="800" className="text-primary">({questNow}/{quest.target} done)</Text>
                  </>
                ) : (
                  <>
                    {tried.length} of {UNIT_CATEGORIES.length} unit types tried
                  </>
                )}
              </Text>
            </View>
          </View>
          <ProgressRing pct={bannerPct} />
        </View>

        {/* Categories */}
        <View className="gap-1">
          <SectionHeader title="Unit types" right={`${UNIT_CATEGORIES.length} categories`} />
          <Chips label="Conversion categories" value={categoryId} onChange={chooseCategory} options={UNIT_CATEGORIES.map((c) => ({ id: c.id, label: `${tried.includes(c.id) ? '✓ ' : ''}${c.name}` }))} />
        </View>

        {category.quantities.length > 1 ? <Chips label="Electrical quantity" value={quantity.id} onChange={chooseQuantity} options={category.quantities.map((q) => ({ id: q.id, label: q.name }))} /> : null}

        {/* The big conversion card */}
        <View className="gap-2 rounded-2xl bg-surface-container-lowest p-4" style={{ boxShadow: `0 4px 0 0 ${colors['outline-variant']}` }}>
          <View className="flex-row items-center justify-between gap-2">
            <View className="flex-row items-center gap-1">
              <View className="h-2 w-2 rounded-full bg-primary" />
              <Text variant="label-sm" weight="900" className="uppercase tracking-wider text-on-surface-variant">
                From
              </Text>
            </View>
            <UnitButton label="From" unit={fromUnit} open={picker === 'from'} onPress={() => setPicker(pickerFor('from'))} />
          </View>
          {picker === 'from' ? <UnitChoices quantity={quantity} value={from} onChange={(id) => { setFrom(id); setPicker(null); }} /> : null}

          <View className="flex-row items-center gap-2 rounded-xl bg-surface-container-low px-3.5 py-2">
            <TextInput maxFontSizeMultiplier={FONT_SCALE_CAP.input}
              value={input}
              onChangeText={(v) => setInput(v.replace(/[^0-9eE.,+\-\s]/g, ''))}
              placeholder="0"
              placeholderTextColor={colors.outline}
              accessibilityLabel={`Value in ${fromUnit.name}`}
              keyboardType={Platform.OS === 'ios' ? 'numbers-and-punctuation' : 'decimal-pad'}
              autoCorrect={false}
              spellCheck={false}
              maxLength={40}
              className="min-w-0 flex-1 py-1 text-on-surface"
              style={{ fontFamily: 'NunitoSans_900Black', fontSize: 38, lineHeight: 46 }}
            />
            {input.length > 0 ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Clear the value" onPress={() => setInput('')} hitSlop={8} className="h-9 w-9 items-center justify-center rounded-lg" style={{ backgroundColor: colors['surface-container-highest'] }}>
                <Icon name="backspace" size={18} color={colors['on-surface-variant']} />
              </Pressable>
            ) : null}
          </View>
          {input.trim() !== '' && !parsed.ok ? <ErrorNote>{parsed.error}</ErrorNote> : null}
          {input.trim() === '' ? (
            <Text variant="body-sm" className="text-on-surface-variant">
              Enter a number to convert.
            </Text>
          ) : null}

          {/* The swap button sits on a line between the two halves, with the XP it pays beside it */}
          <View className="my-1 items-center justify-center py-1">
            <View className="absolute h-0.5 w-full" style={{ backgroundColor: colors['surface-container-high'] }} />
            <View className="flex-row items-center gap-2">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Swap the two units"
                onPress={swap}
                className="h-12 w-12 items-center justify-center rounded-full"
                style={{ backgroundColor: colors['primary-container'], boxShadow: `0 4px 0 0 ${colors.primary}` }}
              >
                <Icon name="swap_vert" size={26} color="#ffffff" />
              </Pressable>
              {xpLeft ? (
                <Pulse>
                  <View className="rounded-full px-2.5 py-1" style={{ backgroundColor: game.yellow, boxShadow: `0 2px 0 0 ${game['yellow-edge']}` }}>
                    <Text variant="label-sm" weight="900" style={{ color: game.ink }}>
                      +{ACTION_XP.convert} XP
                    </Text>
                  </View>
                </Pulse>
              ) : null}
            </View>
          </View>

          <View className="flex-row items-center justify-between gap-2">
            <View className="flex-row items-center gap-1">
              <View className="h-2 w-2 rounded-full" style={{ backgroundColor: game.yellow }} />
              <Text variant="label-sm" weight="900" className="uppercase tracking-wider text-on-surface-variant">
                To (result)
              </Text>
            </View>
            <UnitButton label="To" unit={toUnit} open={picker === 'to'} onPress={() => setPicker(pickerFor('to'))} />
          </View>
          {picker === 'to' ? <UnitChoices quantity={quantity} value={to} onChange={(id) => { setTo(id); setPicker(null); }} /> : null}

          {converted && !converted.ok ? (
            <ErrorNote>{converted.error}</ErrorNote>
          ) : (
            <>
              <View className="flex-row items-center justify-between gap-2 rounded-xl bg-surface-container-low px-3.5 py-2.5">
                <Text variant="display-hero" weight="900" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} accessibilityLiveRegion="polite" selectable className="min-w-0 flex-1" style={{ fontSize: 38, lineHeight: 46, color: converted?.ok ? colors.primary : colors.outline }}>
                  {resultNumber}
                </Text>
                {/* The leading space keeps "74.5645 mi" reading as one result for screen readers and copy */}
                <Text variant="headline-sm" weight="800" className="text-on-surface-variant">
                  {converted?.ok ? ` ${toUnit.symbol}` : ''}
                </Text>
              </View>
              <View className="flex-row items-center gap-2 rounded-xl bg-surface-container p-2.5">
                <Text variant="label-md" weight="900" className="text-primary">
                  ƒx
                </Text>
                <Text variant="body-sm" numberOfLines={2} className="min-w-0 flex-1 text-on-surface-variant">
                  {formulaLine(quantity, from, to) || ' '}
                </Text>
              </View>
            </>
          )}

          <View className="mt-2 flex-row items-center gap-2">
            <View className="flex-1">
              <CopyButton text={copyText} label="Copy result" disabled={!converted?.ok} />
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={isFavorite ? 'Remove this conversion from saved' : 'Save this conversion'}
              accessibilityState={{ selected: isFavorite }}
              onPress={() => {
                haptic.select();
                toggleFavorite(record);
              }}
              className="min-h-[40px] flex-1 flex-row items-center justify-center gap-1.5 rounded-full bg-surface-container"
            >
              <Icon name="star" size={18} color={isFavorite ? game.yellow : colors['on-surface-variant']} />
              <Text variant="label-md" weight="800">
                {isFavorite ? 'Pinned' : 'Pin'}
              </Text>
            </Pressable>
            <ListenButton
              state={listen.state}
              size={40}
              onPress={() => converted?.ok && listen.toggle(`${input.trim()} ${fromUnit.name} is ${resultNumber} ${toUnit.name}`)}
            />
          </View>
        </View>

        {/* Quick target units */}
        {converted?.ok && others.length > 0 ? (
          <View className="gap-2">
            <SectionHeader title="Quick target units" right="Tap to switch" />
            <View className="flex-row flex-wrap gap-2.5">
              {others.map((o) => (
                <Pressable
                  key={o.unit.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Convert to ${o.unit.name}: ${o.text}`}
                  onPress={() => {
                    haptic.select();
                    setTo(o.unit.id);
                  }}
                  className="gap-0.5 rounded-xl bg-surface-container-lowest p-3"
                  style={{ width: '48.4%', boxShadow: `0 3px 0 0 ${colors['outline-variant']}` }}
                >
                  <Text variant="label-md" weight="900" numberOfLines={1}>
                    {capital(o.unit.name)} ({o.unit.symbol})
                  </Text>
                  <Text variant="headline-sm" weight="800" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} className="text-primary">
                    {o.text}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : null}

        {/* Pinned conversions */}
        {favorites.length > 0 ? (
          <View className="gap-2">
            <SectionHeader icon="bookmark" title="Pinned exam conversions" right={`${favorites.length} saved`} />
            <View className="gap-2.5 rounded-2xl bg-surface-container-lowest p-3" style={{ boxShadow: `0 3px 0 0 ${colors['outline-variant']}` }}>
              {favorites.map((f, i) => {
                const u = unitsOf(f);
                const cat = getCategory(f.category);
                return (
                  <View key={`${f.category}-${f.quantity}-${f.from}-${f.to}-${i}`} className="flex-row items-center justify-between gap-2 rounded-xl bg-surface-container-low p-2">
                    <View className="min-w-0 flex-1 flex-row items-center gap-2.5">
                      <View className="h-8 w-8 items-center justify-center rounded-lg bg-surface-container">
                        <Icon name={cat?.icon ?? 'swap_horiz'} size={18} color={colors.primary} />
                      </View>
                      <View className="min-w-0 flex-1">
                        <Text variant="label-md" weight="800" numberOfLines={1}>
                          {u.from ? capital(u.from.name) : f.from} → {u.to ? capital(u.to.name) : f.to}
                        </Text>
                        <Text variant="body-sm" numberOfLines={1} className="text-on-surface-variant">
                          {formulaLine(u.q, f.from, f.to)}
                        </Text>
                      </View>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Use saved conversion ${describe(f)}`}
                      onPress={() => apply(f)}
                      className="h-8 items-center justify-center rounded-lg px-3"
                      style={{ backgroundColor: colors['surface-container'], boxShadow: `0 2px 0 0 ${colors['outline-variant']}` }}
                    >
                      <Text variant="label-sm" weight="900" className="text-primary">
                        Load
                      </Text>
                    </Pressable>
                  </View>
                );
              })}
            </View>
          </View>
        ) : null}

        {/* Recent conversions */}
        {recents.length > 0 ? (
          <View className="gap-2">
            <SectionHeader icon="history" title="Recent conversions" right="Clear" onRight={clearRecents} />
            <View className="gap-2 rounded-2xl bg-surface-container-lowest p-3" style={{ boxShadow: `0 3px 0 0 ${colors['outline-variant']}` }}>
              {recents.slice(0, 5).map((r, i) => (
                <View key={`${r.category}-${r.from}-${r.to}-${r.input}-${i}`} className="flex-row items-center justify-between gap-2 rounded-xl bg-surface-container-low p-2">
                  <View className="min-w-0 flex-1">
                    <Text variant="label-md" weight="900" numberOfLines={1}>
                      {sentence(r)}
                    </Text>
                    <Text variant="body-sm" numberOfLines={1} className="text-on-surface-variant">
                      {getCategory(r.category)?.name ?? r.category}
                    </Text>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Use recent conversion ${r.input} ${describe(r)}`}
                    onPress={() => apply(r)}
                    className="h-8 items-center justify-center rounded-lg px-3"
                    style={{ backgroundColor: colors['primary-container'], boxShadow: `0 2px 0 0 ${colors.primary}` }}
                  >
                    <Text variant="label-sm" weight="900" style={{ color: colors['on-primary'] }}>
                      Reuse
                    </Text>
                  </Pressable>
                </View>
              ))}
            </View>
          </View>
        ) : null}

        {/* Practice and the tutor */}
        <View className="gap-2.5">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Practice unit conversions"
            onPress={() => router.push({ pathname: '/study-tools/trial', params: { units: '1' } })}
            className="h-14 flex-row items-center justify-center gap-2 rounded-2xl"
            style={{ backgroundColor: colors['primary-container'], boxShadow: `0 4px 0 0 ${colors.primary}` }}
          >
            <Icon name="bolt" size={22} color="#ffffff" />
            <Text variant="label-lg" weight="900" style={{ color: '#ffffff' }}>
              Practice unit conversions
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Ask Ollie why units matter in physics exams"
            onPress={() => openTutorWith('Why do units matter in physics exams? Explain briefly, with one example of a mark lost by a wrong unit.')}
            className="flex-row items-center justify-between rounded-2xl bg-surface-container-lowest p-3.5"
            style={{ boxShadow: `0 3px 0 0 ${colors['outline-variant']}` }}
          >
            <View className="min-w-0 flex-1 flex-row items-center gap-2.5">
              <View className="h-9 w-9 items-center justify-center overflow-hidden rounded-full" style={{ backgroundColor: game.yellow }}>
                <Image source={images.mascotAvatar} contentFit="contain" style={{ width: 32, height: 32 }} accessibilityLabel="Ollie" />
              </View>
              <View className="min-w-0 flex-1">
                <Text variant="label-md" weight="900">
                  Ask Ollie Tutor
                </Text>
                <Text variant="body-sm" numberOfLines={1} className="text-on-surface-variant">
                  Why do units matter in physics exams?
                </Text>
              </View>
            </View>
            <Icon name="chevron_right" size={22} color={colors.primary} />
          </Pressable>
        </View>
      </View>
    </ToolScreen>
  );
}
