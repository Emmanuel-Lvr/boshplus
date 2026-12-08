import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, TextInput } from 'react-native';

import { images } from '@/assets';
import { ListenButton } from '@/components/game/ListenButton';
import { Btn, Chip, Col, Grid, IconBtn, Ico, K, KCard, KPill, LinkBtn, List, Ms, Note, Row, RowI, Sect, T, kp } from '@/components/kit';
import { Chips, CopyButton, ErrorNote, ToolScreen, useToolUsed } from '@/components/studytools/parts';
import { ArtIcon } from '@/components/ui/ArtIcon';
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
import { FONT_SCALE_CAP } from '@/theme';

const unitLabel = (u: Unit) => `${u.symbol}${u.note ? ` (${u.note})` : ''}`;
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const unitTitle = (u: Unit) => `${capital(u.name)}${u.note ? ` (${u.note})` : ''} (${u.symbol})`;

/** The units of a quantity to choose from, shown under the unit button that opened them. */
function UnitChoices({ quantity, value, onChange }: { quantity: Quantity; value: string; onChange: (id: string) => void }) {
  return (
    <Row gap={8} wrap>
      {quantity.units.map((u) => (
        <Chip
          key={u.id}
          label={unitLabel(u)}
          on={u.id === value}
          accessibilityLabel={unitTitle(u)}
          onPress={() => {
            haptic.select();
            onChange(u.id);
          }}
        />
      ))}
    </Row>
  );
}

/** The unit beside a value: a chip that opens the list of units. */
function UnitButton({ label, unit, open, onPress }: { label: string; unit: Unit; open: boolean; onPress: () => void }) {
  return <Chip label={unit.symbol} icon={open ? 'expand_less' : 'expand_more'} iconFill={false} on={open} onPress={onPress} accessibilityLabel={`${label} unit: ${unit.name}. Change`} />;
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
  const xpLeft = day.xp < DAILY_ACTION_XP_CAP;

  const pickerFor = (which: 'from' | 'to') => (picker === which ? null : which);

  const p = kp();
  const questDoneNow = quest ? questNow >= quest.target : false;
  const big = { fontWeight: '900' as const, fontSize: 32, lineHeight: 38 };
  return (
    <ToolScreen tool="unit-converter" title="Unit Converter" subtitle="Scientific and everyday units">
      <Col gap={16} style={{ paddingHorizontal: 16, paddingBottom: 32 }}>
        <KCard tight bg={p.goldBg} borderColor={K.gold} lipColor="#E0A800">
          <Row gap={12}>
            {quest ? <ArtIcon name="ui-flag" size={44} /> : <Ico icon="collections_bookmark" fill="gold" />}
            <Col f1>
              <T k="tag" color={p.goldInk}>
                {quest ? `Today’s quest${questDoneNow ? ' · done' : ` · ${questNow} of ${quest.target}`}` : 'Collection'}
              </T>
              <T k="b" w="800" numberOfLines={1}>
                {quest ? quest.title : `${tried.length} of ${UNIT_CATEGORIES.length} unit types tried`}
              </T>
            </Col>
            {xpLeft ? <KPill xp label={`+${ACTION_XP.convert} XP`} /> : <KPill tone="grey" label="XP maxed" />}
          </Row>
        </KCard>

        <Col gap={8}>
          <T k="lbl">Unit types</T>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingBottom: 4 }} accessibilityRole="toolbar" accessibilityLabel="Unit types">
            {UNIT_CATEGORIES.map((c) => (
              <Chip key={c.id} label={c.name} icon={tried.includes(c.id) && c.id !== categoryId ? 'check' : c.icon} iconFill={false} on={c.id === categoryId} onPress={() => chooseCategory(c.id)} />
            ))}
          </ScrollView>
          {category.quantities.length > 1 ? <Chips label="Electrical quantity" value={quantity.id} onChange={chooseQuantity} options={category.quantities.map((q) => ({ id: q.id, label: q.name }))} /> : null}
        </Col>

        <Col>
          <KCard style={{ gap: 8 }}>
            <T k="tag" color={p.sub}>
              From
            </T>
            <Row gap={12}>
              <TextInput
                maxFontSizeMultiplier={FONT_SCALE_CAP.input}
                value={input}
                onChangeText={(v) => setInput(v.replace(/[^0-9eE.,+\-\s]/g, ''))}
                placeholder="0"
                placeholderTextColor={p.mute}
                accessibilityLabel={`Value in ${fromUnit.name}`}
                keyboardType={Platform.OS === 'ios' ? 'numbers-and-punctuation' : 'decimal-pad'}
                autoCorrect={false}
                spellCheck={false}
                maxLength={40}
                style={[big, { flex: 1, minWidth: 0, color: p.text, padding: 0, fontFamily: 'NunitoSans_900Black' }]}
              />
              {input.length > 0 ? <IconBtn icon="backspace" label="Clear the value" color={p.mute} onPress={() => setInput('')} /> : null}
              <UnitButton label="From" unit={fromUnit} open={picker === 'from'} onPress={() => setPicker(pickerFor('from'))} />
            </Row>
            <T k="sm" color={p.sub}>
              {fromUnit.name}
              {fromUnit.note ? ` (${fromUnit.note})` : ''}
            </T>
            {picker === 'from' ? (
              <UnitChoices
                quantity={quantity}
                value={from}
                onChange={(id) => {
                  setFrom(id);
                  setPicker(null);
                }}
              />
            ) : null}
            {input.trim() !== '' && !parsed.ok ? <ErrorNote>{parsed.error}</ErrorNote> : null}
            {input.trim() === '' ? (
              <T k="sm" color={p.sub}>
                Enter a number to convert.
              </T>
            ) : null}
          </KCard>

          <Pressable accessibilityRole="button" accessibilityLabel="Swap the two units" onPress={swap} style={{ alignSelf: 'center', width: 44, height: 44, borderRadius: 999, marginVertical: -10, zIndex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: K.blue, boxShadow: `0 3px 0 0 ${K.blueEdge}` }}>
            <Ms name="swap_vert" color="#fff" />
          </Pressable>

          <KCard sel style={{ gap: 8 }}>
            <T k="tag" color={p.primary}>
              To
            </T>
            {converted && !converted.ok ? (
              <ErrorNote>{converted.error}</ErrorNote>
            ) : (
              <Row gap={12}>
                <T numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} accessibilityLiveRegion="polite" selectable color={converted?.ok ? p.primary : p.mute} style={[big, { flex: 1, minWidth: 0 }]}>
                  {resultNumber}
                </T>
                <UnitButton label="To" unit={toUnit} open={picker === 'to'} onPress={() => setPicker(pickerFor('to'))} />
              </Row>
            )}
            <Row gap={8} between>
              <T k="sm" color={p.sub} style={{ flex: 1 }}>
                {toUnit.name}
                {toUnit.note ? ` (${toUnit.note})` : ''}
              </T>
              <CopyButton text={copyText} label="Copy result" disabled={!converted?.ok} />
            </Row>
            {picker === 'to' ? (
              <UnitChoices
                quantity={quantity}
                value={to}
                onChange={(id) => {
                  setTo(id);
                  setPicker(null);
                }}
              />
            ) : null}
          </KCard>
        </Col>

        {converted?.ok && formulaLine(quantity, from, to) ? (
          <Note icon="lightbulb">
            <T k="sm" color={p.sub}>
              <T k="sm" w="800" color={p.sub}>
                How:{' '}
              </T>
              {formulaLine(quantity, from, to)}
            </T>
          </Note>
        ) : null}

        <Row gap={8}>
          <Btn
            sm
            flex
            tone={isFavorite ? 'gold' : 'soft'}
            icon="push_pin"
            label={isFavorite ? 'Pinned' : 'Pin'}
            onPress={() => {
              haptic.select();
              toggleFavorite(record);
            }}
            accessibilityLabel={isFavorite ? 'Remove this conversion from saved' : 'Save this conversion'}
          />
          <ListenButton state={listen.state} size={44} onPress={() => converted?.ok && listen.toggle(`${input.trim()} ${fromUnit.name} is ${resultNumber} ${toUnit.name}`)} />
        </Row>

        {converted?.ok && others.length > 0 ? (
          <Col gap={8}>
            <T k="lbl">Quick target units</T>
            <Grid cols={3}>
              {[{ unit: toUnit, text: out }, ...others.slice(0, 2)].map((o) => (
                <KCard
                  key={o.unit.id}
                  tight
                  sel={o.unit.id === to}
                  onPress={() => {
                    haptic.select();
                    setTo(o.unit.id);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`Convert to ${o.unit.name}: ${o.text}`}
                  style={{ alignItems: 'center' }}
                >
                  <T k="b" w="800" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
                    {o.text.replace(new RegExp(`\\s*${o.unit.symbol.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`), '')}
                  </T>
                  <T k="tag" color={p.sub} numberOfLines={1} style={{ textTransform: 'none' }}>
                    {o.unit.symbol}
                  </T>
                </KCard>
              ))}
            </Grid>
          </Col>
        ) : null}

        {favorites.length > 0 ? (
          <Col gap={8}>
            <Sect title="Pinned Exam Conversions" right={<Ms name="push_pin" fill color={p.goldInk} />} />
            <List>
              {favorites.map((f, i) => {
                const u = unitsOf(f);
                const cat = getCategory(f.category);
                return (
                  <RowI key={`${f.category}-${f.quantity}-${f.from}-${f.to}-${i}`} last={i === favorites.length - 1} onPress={() => apply(f)} accessibilityRole="button" accessibilityLabel={`Use pinned conversion ${describe(f)}`}>
                    <Ico size="sm" icon={cat?.icon ?? 'swap_horiz'} tone="violet" iconFill={false} />
                    <Col f1>
                      <T k="b" w="800" numberOfLines={1}>
                        {u.from?.symbol ?? f.from} to {u.to?.symbol ?? f.to}
                      </T>
                      <T k="sm" color={p.sub} numberOfLines={1}>
                        {formulaLine(u.q, f.from, f.to)}
                      </T>
                    </Col>
                    <Ms name="chevron_right" color={p.mute} />
                  </RowI>
                );
              })}
            </List>
          </Col>
        ) : null}

        {recents.length > 0 ? (
          <Col gap={8}>
            <Sect title="Recent Conversions" right={<LinkBtn label="Clear" onPress={clearRecents} />} />
            <List>
              {recents.slice(0, 5).map((r, i, list) => {
                const pinned = favorites.some((f) => sameConversion(f, r));
                return (
                  <RowI key={`${r.category}-${r.from}-${r.to}-${r.input}-${i}`} last={i === list.length - 1}>
                    <Pressable accessibilityRole="button" accessibilityLabel={`Use recent conversion ${sentence(r)}`} onPress={() => apply(r)} style={{ flex: 1, minHeight: 44, justifyContent: 'center' }}>
                      <T k="b" w="800" numberOfLines={1}>
                        {sentence(r)}
                      </T>
                      <T k="sm" color={p.sub} numberOfLines={1}>
                        {getCategory(r.category)?.name ?? r.category}
                      </T>
                    </Pressable>
                    <IconBtn
                      icon="push_pin"
                      fill={pinned}
                      color={pinned ? p.goldInk : p.mute}
                      label={pinned ? 'Unpin this conversion' : 'Pin this conversion'}
                      onPress={() => {
                        haptic.select();
                        toggleFavorite(r);
                      }}
                    />
                  </RowI>
                );
              })}
            </List>
          </Col>
        ) : null}

        <Btn tone="soft" icon="bolt" label="Practice unit conversions" onPress={() => router.push({ pathname: '/study-tools/trial', params: { units: '1' } })} />

        <KCard tight bg={p.violetBg} borderColor={K.violet} lipColor={K.violet} onPress={() => openTutorWith('Why do units matter in physics exams? Explain briefly, with one example of a mark lost by a wrong unit.')} accessibilityRole="button" accessibilityLabel="Ask Ollie why units matter in physics exams">
          <Row gap={12}>
            <Image source={images.tutorAvatar} contentFit="contain" style={{ width: 44, height: 44 }} accessibilityIgnoresInvertColors />
            <Col f1>
              <T k="b" w="800" color={p.violetInk}>
                Ask Ollie Tutor
              </T>
              <T k="sm" color={p.sub}>
                Why do units matter in physics exams?
              </T>
            </Col>
            <Ms name="arrow_forward" color={p.violetInk} />
          </Row>
        </KCard>
      </Col>
    </ToolScreen>
  );
}
