import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, Pressable, TextInput, View } from 'react-native';

import { ListenButton } from '@/components/game/ListenButton';
import { Btn, Col, Grid, Ms, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { SoftCard, SoftChip } from '@/components/kit/SoftParts';
import { useCopy, useToolUsed } from '@/components/studytools/parts';
import { Jugs, Rulers, Thermometers } from '@/components/tools/ConverterStage';
import { ChipRow, Head, Quiet, ToolPage, toolInk, useNum } from '@/components/tools/ToolKit';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { useListen } from '@/hooks/use-listen';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { openTutorWith } from '@/lib/tutor-handoff';
import { useSettingsStore } from '@/store/settings';
import { recordLab } from '@/studytools/game/store';
import { formatNumber } from '@/studytools/math/format';
import { useStudyToolsStore } from '@/studytools/store';
import { UNIT_CATEGORIES, type Quantity, type Unit } from '@/studytools/units/data';
import { convert, findQuantity, getCategory, getUnit, parseQuantity, sameConversion, type ConversionRecord } from '@/studytools/units/convert';
import { howTo } from '@/studytools/units/howto';
import { categoryName, unitName } from '@/studytools/words';
import { FONT_SCALE_CAP } from '@/theme';

/** The kinds a student meets most come first. */
const FRONT = ['volume', 'temperature', 'length', 'mass'];
const CATEGORIES = [...FRONT.map((id) => getCategory(id)!), ...UNIT_CATEGORIES.filter((c) => !FRONT.includes(c.id))];
/** What each kind opens with. The others open with their first two units and the number 1. */
const OPENS: Record<string, [from: string, to: string, value: string]> = {
  volume: ['l', 'ml', '1.5'],
  temperature: ['c', 'f', '37'],
  length: ['cm', 'in', '10'],
  mass: ['kg', 'g', '2.5'],
  speed: ['kmh', 'ms', '72'],
  time: ['h', 'min', '1.5'],
  energy: ['kj', 'j', '1.5'],
};
const opening = (id: string) => {
  const q = getCategory(id)!.quantities[0];
  const pair = OPENS[id];
  return { quantity: q.id, from: pair?.[0] ?? q.units[0].id, to: pair?.[1] ?? q.units[1]?.id ?? q.units[0].id, value: pair?.[2] ?? '1' };
};

export default function UnitConverterScreen() {
  useToolUsed('unit-converter');
  const router = useRouter();
  const t = useT();
  const p = kp();
  const s = soft();
  const c = toolInk();
  const num = useNum();
  const lang = useSettingsStore((x) => x.language);
  const params = useLocalSearchParams<{ category?: string }>();
  const initial = getCategory(params.category ?? '')?.id ?? 'volume';

  const [start] = useState(() => opening(initial));
  const [categoryId, setCategoryId] = useState(initial);
  const category = getCategory(categoryId)!;
  const [quantityId, setQuantityId] = useState(start.quantity);
  const quantity = findQuantity(category, quantityId);
  const [from, setFrom] = useState(start.from);
  const [to, setTo] = useState(start.to);
  const [input, setInput] = useState(num(start.value));
  const [picker, setPicker] = useState<'from' | 'to' | null>(null);
  const [touching, setTouching] = useState(false);

  const recents = useStudyToolsStore((x) => x.recentConversions);
  const favorites = useStudyToolsStore((x) => x.favoriteConversions);
  const addRecent = useStudyToolsStore((x) => x.addRecentConversion);
  const clearRecents = useStudyToolsStore((x) => x.clearRecentConversions);
  const toggleFavorite = useStudyToolsStore((x) => x.toggleFavoriteConversion);
  const listen = useListen('unit-converter');
  const { copied, copy } = useCopy();

  const chooseCategory = (id: string) => {
    const d = opening(id);
    setCategoryId(id);
    setQuantityId(d.quantity);
    setFrom(d.from);
    setTo(d.to);
    setInput(num(d.value));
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
  const result = parsed.ok ? convert(quantity, from, to, parsed.value) : null;
  const fromUnit = getUnit(quantity, from) ?? quantity.units[0];
  const toUnit = getUnit(quantity, to) ?? quantity.units[0];
  const name = (u: Unit) => unitName(quantity, u, lang);
  const record: ConversionRecord = { category: categoryId, quantity: quantity.id, from, to, input: input.trim() };
  const pinned = favorites.some((f) => sameConversion(f, record));

  // Kept in "Last ones" once the student stops typing, not on every key. The page's own first example is not theirs.
  const changed = input.trim() !== num(start.value) || categoryId !== initial || from !== start.from || to !== start.to || quantity.id !== start.quantity;
  const good = parsed.ok && result?.ok === true;
  useEffect(() => {
    if (!good || !changed) return;
    const id = setTimeout(() => {
      addRecent(record);
      recordLab('convert', `${categoryId}:${quantity.id}:${from}:${to}:${input.trim()}`, categoryId);
    }, 900);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [input, from, to, categoryId, quantity.id, good, changed]);

  const swap = () => {
    haptic.tap();
    setFrom(to);
    setTo(from);
    // The answer becomes the new number: "1.5 L is 1500 mL" turns into "1500 mL is 1.5 L".
    if (result?.ok) setInput(num(formatNumber(result.value, 10)));
  };
  const apply = (r: ConversionRecord) => {
    const cat = getCategory(r.category);
    if (!cat) return;
    haptic.tap();
    setCategoryId(cat.id);
    setQuantityId(r.quantity);
    setFrom(r.from);
    setTo(r.to);
    setPicker(null);
    if (r.input !== '') setInput(r.input);
  };
  const unitsOf = (r: ConversionRecord) => {
    const cat = getCategory(r.category);
    const q = cat ? findQuantity(cat, r.quantity) : undefined;
    return { q, a: q && getUnit(q, r.from), b: q && getUnit(q, r.to) };
  };
  /** "50 kg = 110.2311 lb" for a kept conversion, worked out again so it is always exact. */
  const sentence = (r: ConversionRecord) => {
    const { q, a, b } = unitsOf(r);
    const n = parseQuantity(r.input);
    const res = n.ok && q && a && b ? convert(q, r.from, r.to, n.value) : null;
    return res?.ok && a && b ? `${num(r.input)} ${a.symbol} = ${num(formatNumber(res.value, 8))} ${b.symbol}` : `${a?.symbol ?? r.from} → ${b?.symbol ?? r.to}`;
  };

  const out = result?.ok ? num(formatNumber(result.value, 10)) : '';
  const problem = !parsed.ok
    ? input.trim() === '' || parsed.error === 'Enter a number.'
      ? t('tl.conv.empty')
      : parsed.error.includes('large')
        ? t('tl.conv.big')
        : t('tl.conv.digits')
    : result && !result.ok
      ? result.error.includes('zero')
        ? t('tl.conv.cold')
        : t('tl.conv.big')
      : null;

  const how = howTo(quantity, from, to);
  const n10 = (n: number) => num(formatNumber(n, 10));
  const howText = () => {
    if (how.kind === 'same') return t('tl.conv.same', { a: fromUnit.symbol, b: toUnit.symbol });
    if (how.kind !== 'steps') return t(how.kind === 'times' ? 'tl.conv.times' : 'tl.conv.divide', { a: fromUnit.symbol, b: toUnit.symbol, n: n10(how.n) });
    const parts = how.steps.map((x) => t(`tl.conv.step.${x.do}`, { n: n10(x.n) }));
    const line = parts.length > 1 ? `${parts.slice(0, -1).join(', ')}, ${t('tl.conv.then')} ${parts.at(-1)}` : parts[0];
    return line.charAt(0).toUpperCase() + line.slice(1);
  };

  const also = parsed.ok
    ? quantity.units
        .filter((u) => u.id !== from && u.id !== to)
        .slice(0, 3)
        .flatMap((unit) => {
          const r = convert(quantity, from, unit.id, parsed.value);
          return r.ok ? [{ unit, text: num(formatNumber(r.value, 6)) }] : [];
        })
    : [];

  // The scene keeps the last good number while a new one is being typed.
  const [shown, setShown] = useState(parsed.ok ? parsed.value : 0);
  if (good && parsed.ok && parsed.value !== shown) setShown(parsed.value);
  const line = (v: number) => {
    const r = convert(quantity, from, to, v);
    return r.ok ? r.value : 0;
  };
  const both = { a: `${input.trim()} ${name(fromUnit)}`, b: `${out} ${name(toUnit)}` };
  const scene = `${quantity.id}:${from}:${to}`;
  const stageProps = { value: shown, convert: line, num, scene };

  const big = { fontFamily: 'NunitoSans_900Black', fontSize: 34, color: p.text, padding: 0, minHeight: 48 } as const;
  const unitButton = (side: 'from' | 'to', unit: Unit) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('tl.conv.change', { side: t(side === 'from' ? 'tl.conv.from' : 'tl.conv.to'), unit: name(unit) })}
      accessibilityState={{ expanded: picker === side }}
      onPress={() => {
        haptic.select();
        setPicker((x) => (x === side ? null : side));
      }}
      style={{ alignSelf: side === 'from' ? 'flex-start' : 'flex-end', height: 44, paddingHorizontal: 14, borderRadius: 14, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: picker === side ? '#7c4dff' : s.track }}
    >
      <T size={17} lh={23} w="900" color={picker === side ? '#ffffff' : s.ink} maxFontSizeMultiplier={1.15}>
        {unit.symbol}
      </T>
      <Ms name={picker === side ? 'expand_less' : 'expand_more'} size={20} color={picker === side ? '#ffffff' : s.ink} />
    </Pressable>
  );

  const keptRow = (r: ConversionRecord, i: number, last: boolean) => {
    const on = favorites.some((f) => sameConversion(f, r));
    const text = sentence(r);
    return (
      <Row key={`${r.category}-${r.quantity}-${r.from}-${r.to}-${r.input}-${i}`} gap={6} style={{ minHeight: 54, borderBottomWidth: last ? 0 : 1.5, borderBottomColor: s.track }}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('tl.conv.use', { what: text })} onPress={() => apply(r)} style={{ flex: 1, minHeight: 48, justifyContent: 'center' }}>
          <T size={17} lh={23} w="800">
            {text}
          </T>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t(on ? 'tl.conv.unpinA11y' : 'tl.conv.pinA11y', { what: text })}
          onPress={() => {
            haptic.select();
            toggleFavorite(r);
          }}
          style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
        >
          <Ms name="push_pin" fill={on} size={22} color={on ? c.goldInk : p.sub} />
        </Pressable>
      </Row>
    );
  };

  return (
    <ToolPage title={t('tl.tool.unit-converter')} scrollEnabled={!touching}>
      <Col gap={16}>
        <ChipRow label={t('tl.conv.types')} value={categoryId} onChange={chooseCategory} items={CATEGORIES.map((x) => ({ key: x.id, label: categoryName(x, lang) }))} />
        {category.quantities.length > 1 ? <ChipRow label={t('tl.conv.which')} value={quantity.id} onChange={chooseQuantity} items={category.quantities.map((q: Quantity) => ({ key: q.id, label: categoryName(q, lang) }))} /> : null}

        {quantity.id === 'volume' ? (
          <Jugs {...stageProps} label={t('tl.conv.jugs', both)} />
        ) : quantity.id === 'temperature' ? (
          <Thermometers {...stageProps} label={t('tl.conv.thermo', both)} />
        ) : (
          <Rulers {...stageProps} label={t('tl.conv.rulers', both)} onSlide={(v) => setInput(num(formatNumber(v, 6)))} onTouch={setTouching} />
        )}

        <SoftCard style={{ gap: 6, paddingVertical: 12 }}>
          <Row gap={8} style={{ alignItems: 'center' }}>
            <Col f1 gap={6}>
              <Row gap={2}>
                <TextInput
                  value={input}
                  onChangeText={(v) => setInput(v.replace(/[^0-9eE.,+\-−\s]/g, '').replace(/−/g, '-'))}
                  placeholder="0"
                  placeholderTextColor={p.sub}
                  accessibilityLabel={t('tl.conv.value', { unit: name(fromUnit) })}
                  keyboardType={Platform.OS === 'ios' ? 'numbers-and-punctuation' : 'decimal-pad'}
                  returnKeyType="done"
                  autoCorrect={false}
                  spellCheck={false}
                  maxLength={40}
                  maxFontSizeMultiplier={FONT_SCALE_CAP.input}
                  style={[big, { flex: 1, minWidth: 0, fontSize: input.length > 8 ? 22 : input.length > 6 ? 27 : 34 }]}
                />
                {input.length > 0 ? (
                  <Pressable accessibilityRole="button" accessibilityLabel={t('tl.conv.clear')} onPress={() => setInput('')} hitSlop={8} style={{ width: 30, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                    <Ms name="close" size={20} color={p.sub} />
                  </Pressable>
                ) : null}
              </Row>
              {unitButton('from', fromUnit)}
            </Col>
            <Pressable accessibilityRole="button" accessibilityLabel={t('tl.conv.swap')} onPress={swap} style={{ width: 46, height: 50 }}>
              {({ pressed }) => (
                <View style={[{ width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: '#7c4dff' }, pressed ? { transform: [{ translateY: 4 }] } : { boxShadow: '0 4px 0 0 #5a2fd6' }]}>
                  <Ms name="swap_horiz" size={26} color="#ffffff" />
                </View>
              )}
            </Pressable>
            <Col f1 gap={6}>
              <View style={{ minHeight: 48, justifyContent: 'center' }}>
                <T size={34} lh={46} w="900" color={s.ink} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.4} accessibilityLiveRegion="polite" maxFontSizeMultiplier={1.15} style={{ textAlign: 'right' }}>
                  {out || '–'}
                </T>
              </View>
              {unitButton('to', toUnit)}
            </Col>
          </Row>
          {picker ? (
            <Row gap={8} wrap style={{ paddingTop: 8 }}>
              {quantity.units.map((u) => (
                <SoftChip
                  key={u.id}
                  label={`${name(u)}, ${u.symbol}`}
                  on={u.id === (picker === 'from' ? from : to)}
                  onPress={() => {
                    if (picker === 'from') setFrom(u.id);
                    else setTo(u.id);
                    setPicker(null);
                  }}
                />
              ))}
            </Row>
          ) : null}
          {problem ? (
            <T size={15} lh={21} w="800" color={input.trim() === '' ? p.sub : c.no} accessibilityRole="alert">
              {problem}
            </T>
          ) : null}
        </SoftCard>

        <Row gap={11} style={{ paddingHorizontal: 4 }}>
          <ArtIcon name="ui-hint" size={36} />
          <T size={16} lh={22} w="800" style={{ flex: 1 }}>
            {howText()}
          </T>
        </Row>

        <Grid cols={2}>
          <Btn
            label={t(pinned ? 'tl.conv.pinned' : 'tl.conv.pin')}
            icon="push_pin"
            tone={pinned ? 'gold' : 'lilac'}
            onPress={() => {
              haptic.select();
              toggleFavorite(record);
            }}
            accessibilityLabel={t(pinned ? 'tl.conv.unpinA11y' : 'tl.conv.pinA11y', { what: `${fromUnit.symbol} → ${toUnit.symbol}` })}
          />
          <Btn label={t('tl.conv.practise')} icon="bolt" tone="lilac" onPress={() => router.push({ pathname: '/study-tools/trial', params: { units: '1' } })} accessibilityLabel={t('tl.conv.practiseA11y')} />
        </Grid>

        {also.length > 0 ? (
          <Col gap={8}>
            <Head title={t('tl.conv.also')} />
            <Grid cols={3}>
              {also.map((o) => (
                <Pressable
                  key={o.unit.id}
                  accessibilityRole="button"
                  accessibilityLabel={t('tl.conv.alsoA11y', { unit: name(o.unit), value: o.text })}
                  onPress={() => {
                    haptic.select();
                    setTo(o.unit.id);
                  }}
                  style={{ marginBottom: 3 }}
                >
                  {({ pressed }) => (
                    <View style={[{ minHeight: 66, borderRadius: 16, paddingHorizontal: 8, paddingVertical: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: p.card }, pressed ? { transform: [{ translateY: 3 }] } : { boxShadow: `0 3px 0 0 ${s.lip}` }]}>
                      <T size={18} lh={24} w="900" center numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={{ alignSelf: 'stretch' }}>
                        {o.text}
                      </T>
                      <T size={15} lh={20} w="800" color={p.sub}>
                        {o.unit.symbol}
                      </T>
                    </View>
                  )}
                </Pressable>
              ))}
            </Grid>
          </Col>
        ) : null}

        <Row gap={10} style={{ justifyContent: 'center' }}>
          <ListenButton state={listen.state} size={44} onPress={() => good && listen.toggle(`${both.a} = ${both.b}`)} />
          <Quiet label={copied ? t('tl.copied') : t('tl.copyResult')} disabled={!good} onPress={() => copy(`${input.trim()} ${fromUnit.symbol} = ${out} ${toUnit.symbol}`)} />
        </Row>

        {favorites.length > 0 ? (
          <Col gap={8}>
            <Head title={t('tl.conv.pins')} />
            <SoftCard style={{ paddingVertical: 0, paddingLeft: 14, paddingRight: 4 }}>{favorites.map((f, i) => keptRow(f, i, i === favorites.length - 1))}</SoftCard>
          </Col>
        ) : null}
        {recents.length > 0 ? (
          <Col gap={8}>
            <Head title={t('tl.conv.recent')} right={<Quiet label={t('tl.conv.clearAll')} onPress={clearRecents} />} />
            <SoftCard style={{ paddingVertical: 0, paddingLeft: 14, paddingRight: 4 }}>{recents.slice(0, 5).map((r, i, l) => keptRow(r, i, i === l.length - 1))}</SoftCard>
          </Col>
        ) : null}
        <Quiet label={t('tl.conv.why')} onPress={() => openTutorWith(t('tl.conv.askWhy'))} />
      </Col>
    </ToolPage>
  );
}
