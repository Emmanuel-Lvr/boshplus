import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, TextInput, useWindowDimensions, View } from 'react-native';
import { Image } from 'expo-image';

import { images } from '@/assets';
import { Col, Ms, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { RoundBtn, SoftCard } from '@/components/kit/SoftParts';
import { useToolUsed } from '@/components/studytools/parts';
import { COLUMNS, ElementBadge, MiniTable, TileBoard } from '@/components/tools/ElementTiles';
import { ChipRow, Head, LinkRow, OllieSays, ToolPage, useFirstToday } from '@/components/tools/ToolKit';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { useSettingsStore } from '@/store/settings';
import { CATEGORY_ORDER, ELEMENTS, tablePosition, type ChemicalElement, type ElementCategory } from '@/studytools/chemistry/elements';
import { findElements } from '@/studytools/find';
import { useLabStore } from '@/studytools/game/store';
import { elementName, elementsIn, familyName, familyOne } from '@/studytools/words';
import { FONT_SCALE_CAP } from '@/theme';

const LAST = 19 - COLUMNS;

export default function PeriodicTableScreen() {
  useToolUsed('periodic-table');
  const router = useRouter();
  const t = useT();
  const p = kp();
  const s = soft();
  const lang = useSettingsStore((x) => x.language);
  const { width } = useWindowDimensions();
  const W = Math.min(width, 640) - 32;
  const seenList = useLabStore((x) => x.seenElements);
  const seen = useMemo(() => new Set(seenList), [seenList]);
  const wave = useFirstToday('periodic-table');
  const [start, setStart] = useState(LAST);
  const [family, setFamily] = useState<ElementCategory | 'all'>('all');
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const [touching, setTouching] = useState(false);

  const matches = useMemo(() => (family === 'all' ? null : new Set(ELEMENTS.filter((e) => e.category === family).map((e) => e.number))), [family]);
  const open = (e: ChemicalElement) => {
    haptic.tap();
    router.push({ pathname: '/study-tools/element', params: { number: String(e.number) } });
  };
  const chooseFamily = (f: ElementCategory | 'all') => {
    setFamily(f);
    if (f === 'all') return;
    // The frame goes to where that family stands.
    const columns = ELEMENTS.filter((e) => e.category === f).map((e) => tablePosition(e).column);
    const low = Math.min(...columns);
    const high = Math.max(...columns);
    if (low < start || high >= start + COLUMNS) setStart(Math.max(1, Math.min(LAST, high - low >= COLUMNS ? low : Math.round((low + high) / 2 - COLUMNS / 2 + 0.5))));
  };

  if (searching) {
    const found = query.trim() === '' ? [] : findElements(query, elementsIn(lang)).slice(0, 12);
    return (
      <ToolPage
        title={t('tl.pt.title')}
        onBack={() => {
          setSearching(false);
          setQuery('');
        }}
        head={
          <Row gap={8} style={{ flex: 1, height: 48, borderRadius: 16, paddingHorizontal: 12, backgroundColor: p.card, borderWidth: 2, borderColor: '#7c4dff', marginBottom: 3 }}>
            <Ms name="search" size={22} color={s.ink} />
            <TextInput
              autoFocus
              value={query}
              onChangeText={setQuery}
              placeholder={t('tl.pt.searchHint')}
              placeholderTextColor={p.sub}
              accessibilityLabel={t('tl.pt.search')}
              autoCorrect={false}
              autoCapitalize="none"
              returnKeyType="search"
              maxLength={40}
              maxFontSizeMultiplier={FONT_SCALE_CAP.input}
              style={{ flex: 1, minWidth: 0, color: p.text, fontFamily: 'NunitoSans_800ExtraBold', fontSize: 17, paddingVertical: 0 }}
            />
            {query ? (
              <Pressable accessibilityRole="button" accessibilityLabel={t('tl.clearSearch')} hitSlop={10} onPress={() => setQuery('')}>
                <Ms name="cancel" size={22} color={p.sub} />
              </Pressable>
            ) : null}
          </Row>
        }
      >
        <Col gap={10}>
          {found.map((e) => (
            <LinkRow key={e.number} picture={<ElementBadge e={ELEMENTS[e.number - 1]} />} title={e.name} note={`${e.number} · ${familyOne(e.category, lang)}`} accessibilityLabel={t('tl.pt.tile', { name: e.name, symbol: e.symbol, n: e.number })} onPress={() => open(e)} />
          ))}
          {query.trim() !== '' && found.length === 0 ? <OllieSays picture={images.thinking} text={t('tl.pt.none')} /> : null}
        </Col>
      </ToolPage>
    );
  }

  const groups = t('tl.pt.groups', { a: start, b: start + COLUMNS - 1 });
  return (
    <ToolPage title={t('tl.pt.title')} scrollEnabled={!touching} right={<RoundBtn icon="search" label={t('tl.pt.search')} onPress={() => setSearching(true)} />}>
      <Col gap={14}>
        <SoftCard style={{ paddingHorizontal: 8, paddingVertical: 10, alignItems: 'center' }}>
          <MiniTable
            width={W - 24}
            start={start}
            onStart={(x) => {
              haptic.select();
              setStart(x);
            }}
            matches={matches}
            onTouch={setTouching}
            label={t('tl.pt.frame')}
            text={groups}
          />
        </SoftCard>
        <Head
          title={groups}
          right={
            <T size={15} lh={20} w="800" color={p.sub}>
              {t('tl.pt.slide')}
            </T>
          }
        />
        <TileBoard width={W} start={start} matches={matches} seen={seen} wave={wave} onOpen={open}>
          {({ height }) => (
            <View style={{ height, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Image source={images.lab} contentFit="contain" style={{ width: 40, height }} accessible={false} accessibilityIgnoresInvertColors />
              <T size={15} lh={20} w="800" style={{ flex: 1 }} maxFontSizeMultiplier={1.15}>
                {t('tl.pt.tap')}
              </T>
            </View>
          )}
        </TileBoard>
        <T size={15} lh={21} w="800" center color={p.sub}>
          {t('tl.pt.openedOf', { n: seen.size, total: ELEMENTS.length })}
        </T>
        <Col gap={8}>
          <Head title={t('tl.pt.families')} />
          <ChipRow label={t('tl.pt.families')} value={family} onChange={chooseFamily} items={[{ key: 'all', label: t('tl.pt.all') }, ...CATEGORY_ORDER.map((c) => ({ key: c, label: familyName(c, lang) }))]} />
          {matches ? (
            <Row gap={8} wrap>
              {ELEMENTS.filter((e) => matches.has(e.number)).map((e) => (
                <Pressable key={e.number} accessibilityRole="button" accessibilityLabel={t('tl.pt.tile', { name: elementName(e, lang), symbol: e.symbol, n: e.number })} onPress={() => open(e)}>
                  <ElementBadge e={e} />
                </Pressable>
              ))}
            </Row>
          ) : null}
        </Col>
      </Col>
    </ToolPage>
  );
}
