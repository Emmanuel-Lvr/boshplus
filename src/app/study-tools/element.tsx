import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, Share, View } from 'react-native';

import { images } from '@/assets';
import { ListenButton } from '@/components/game/ListenButton';
import { Btn, Col, Grid, Ms, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { RoundBtn, SoftCard } from '@/components/kit/SoftParts';
import { useToolUsed } from '@/components/studytools/parts';
import { Atom } from '@/components/tools/Atom';
import { ElementBadge, FAMILY_COLOUR } from '@/components/tools/ElementTiles';
import { Fact, Head, OllieSays, Quiet, ToolPage, toolInk, useNum } from '@/components/tools/ToolKit';
import { useListen } from '@/hooks/use-listen';
import { useT, type StringKey } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { useSettingsStore } from '@/store/settings';
import { ELEMENT_NOTES, ELEMENTS, FERROMAGNETIC, getElement, LATIN_NAME, type ChemicalElement } from '@/studytools/chemistry/elements';
import { commonestIsotope } from '@/studytools/chemistry/isotopes';
import { oxidationText, prettyConfiguration } from '@/studytools/chemistry/search';
import { shellsFor } from '@/studytools/chemistry/shells';
import { recordLab, useLabStore } from '@/studytools/game/store';
import { formatNumber } from '@/studytools/math/format';
import { useStudyToolsStore } from '@/studytools/store';
import { elementName, elementText, familyOne } from '@/studytools/words';

const SUPERSCRIPT = '⁰¹²³⁴⁵⁶⁷⁸⁹';
/** "Fe" and 3 → "Fe³⁺", "Cl" and -1 → "Cl⁻". */
function ionLabel(symbol: string, charge: number): string {
  const digits = Math.abs(charge) === 1 ? '' : [...String(Math.abs(charge))].map((d) => SUPERSCRIPT[Number(d)]).join('');
  return `${symbol}${digits}${charge > 0 ? '⁺' : '⁻'}`;
}

export default function ElementScreen() {
  useToolUsed('periodic-table');
  const { number } = useLocalSearchParams<{ number?: string }>();
  const router = useRouter();
  const t = useT();
  const element = getElement(Number.parseInt(number ?? '', 10));
  if (!element) {
    return (
      <ToolPage title={t('tl.el.one')} fallback="/study-tools/periodic-table" footer={<Btn label={t('tl.el.openTable')} tone="violet" onPress={() => router.replace('/study-tools/periodic-table')} />}>
        <OllieSays picture={images.thinking} text={t('tl.el.missing')} />
      </ToolPage>
    );
  }
  // A neighbour is a new page: its electrons take their places again.
  return <ElementPage key={element.number} e={element} />;
}

function ElementPage({ e }: { e: ChemicalElement }) {
  const router = useRouter();
  const t = useT();
  const p = kp();
  const s = soft();
  const c = toolInk();
  const num = useNum();
  const lang = useSettingsStore((x) => x.language);
  const kept = useStudyToolsStore((x) => x.favoriteElements.includes(e.number));
  const toggle = useStudyToolsStore((x) => x.toggleFavoriteElement);
  const listen = useListen('element');
  const [mass, setMass] = useState(() => commonestIsotope(e));
  const [more, setMore] = useState(false);
  // New or not is decided before the visit is recorded, so it says "New!" on the first look only.
  const fresh = useMemo(() => {
    const seen = useLabStore.getState().seenElements;
    return seen.includes(e.number) ? 0 : seen.length + 1;
  }, [e.number]);
  useEffect(() => recordLab('element', `e${e.number}`, e.number), [e.number]);

  const name = elementName(e, lang);
  const text = elementText(e, lang);
  const family = familyOne(e.category, lang).toLowerCase();
  const shells = shellsFor(e.number);
  const ions = e.oxidationStates.filter((n) => n !== 0).slice(0, 3).map((n) => ionLabel(e.symbol, n));
  const minus = (v: string) => num(v).replace(/^-/, '−');
  const guess = (key: ChemicalElement['estimated'][number]) => (e.estimated.includes(key) ? `, ${t('tl.el.estimated')}` : '');
  const degrees = (v: number | null) => (v === null ? '–' : `${minus(formatNumber(v, 6))} °C`);
  const iso = `${e.symbol}-${mass}`;
  const prev = getElement(e.number - 1);
  const next = getElement(e.number + 1);
  const go = (to: ChemicalElement) => router.replace({ pathname: '/study-tools/element', params: { number: String(to.number) } });

  const facts: [label: string, value: string][] = [
    [t('tl.el.shells'), shells.join(', ') || '–'],
    [t('tl.el.config'), prettyConfiguration(e.electronConfiguration) + guess('electronConfiguration')],
    [t(ions.length === 1 ? 'tl.el.ion' : 'tl.el.ions'), ions.join(', ')],
    [t('tl.el.oxidation'), e.oxidationStates.length ? oxidationText(e.oxidationStates) + guess('oxidationStates') : t('tl.el.unknown')],
    [t('tl.el.density'), e.density === null ? t('tl.el.unknown') : `${num(formatNumber(e.density, 6))} ${e.densityUnit}, ${e.estimated.includes('density') ? t('tl.el.estimated') : t(e.densityUnit === 'g/L' ? 'tl.el.densityGas' : 'tl.el.densityRoom')}`],
    [t('tl.el.place'), e.group === null ? t('tl.el.placeF', { p: e.period }) : t('tl.el.placeOf', { g: e.group, p: e.period })],
    [t('tl.el.block'), e.block],
    [t('tl.el.latin'), lang === 'en' ? (LATIN_NAME[e.number] ?? '') : ''],
    [t('tl.el.magnet'), FERROMAGNETIC.has(e.number) ? t('tl.el.yes') : ''],
  ];
  const shown = facts.filter(([, v]) => v !== '');

  const stepper = (icon: string, label: string, to: number, ok: boolean) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !ok }}
      disabled={!ok}
      onPress={() => {
        haptic.select();
        setMass(to);
      }}
      style={{ width: 46, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: s.track, opacity: ok ? 1 : 0.4 }}
    >
      <Ms name={icon} size={24} color={s.ink} />
    </Pressable>
  );

  return (
    <ToolPage
      title={name}
      fallback="/study-tools/periodic-table"
      right={
        <RoundBtn
          icon="push_pin"
          on={kept}
          label={t(kept ? 'tl.el.unkeep' : 'tl.el.keep', { name })}
          onPress={() => {
            haptic.select();
            toggle(e.number);
          }}
        />
      }
    >
      <Col gap={16}>
        <Atom symbol={e.symbol} colour={FAMILY_COLOUR[e.category]} shells={shells} label={t('tl.el.atom', { name, shells: shells.join(', ') })} />
        <Row gap={14}>
          <ElementBadge e={e} size={64} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <T size={26} lh={32} w="900" accessibilityRole="header">
              {name}
            </T>
            <T size={16} lh={21} w="700" color={p.sub}>
              {e.state === 'unknown' ? t('tl.el.lineNoState', { n: e.number, family }) : t('tl.el.line', { n: e.number, family, state: t(`tl.el.${e.state}`) })}
            </T>
          </View>
          <ListenButton state={listen.state} size={44} onPress={() => listen.toggle(t('tl.el.speak', { name, n: e.number, text }))} />
        </Row>
        {fresh > 0 ? (
          <View accessibilityRole="alert" style={{ alignSelf: 'flex-start', paddingHorizontal: 14, paddingVertical: 7, borderRadius: 14, backgroundColor: c.goldBg }}>
            <T size={15} lh={20} w="900" color={c.goldInk}>
              {t('tl.el.new', { n: fresh, total: ELEMENTS.length })}
            </T>
          </View>
        ) : null}
        <Col gap={10}>
          <Row gap={10} style={{ alignItems: 'stretch' }}>
            <Fact label={t(e.massKind === 'standard' ? 'tl.el.mass' : 'tl.el.massNumber')} value={num(String(e.mass))} />
            <Fact label={t('tl.el.melts') + guess('meltingPoint')} value={degrees(e.meltingPoint)} />
            <Fact label={t('tl.el.boils') + guess('boilingPoint')} value={degrees(e.boilingPoint)} />
          </Row>
          <Row gap={10} style={{ alignItems: 'stretch' }}>
            <Fact label={t('tl.el.protons')} value={String(e.number)} />
            <Fact label={t('tl.el.neutrons', { iso })} value={String(mass - e.number)} />
            <Fact label={t('tl.el.electrons')} value={String(e.number)} />
          </Row>
        </Col>
        <T size={16} lh={23} w="700">
          {text}
        </T>
        <Grid cols={2}>
          <Btn label={t('tl.el.practise')} icon="bolt" tone="lilac" onPress={() => router.push({ pathname: '/study-tools/trial', params: { element: String(e.number) } })} />
          <Btn label={t('tl.chem.molar')} tone="lilac" onPress={() => router.push({ pathname: '/study-tools/chemistry', params: { formula: e.symbol, tab: 'mass' } })} />
        </Grid>

        {ions.length > 0 ? <OllieSays picture={images.lab} text={t('tl.el.outer')} /> : null}
        <Col gap={8}>
          <Head title={t('tl.el.isotope')} />
          <SoftCard style={{ gap: 8, paddingVertical: 12 }}>
            <Row gap={12} between>
              {stepper('remove', t('tl.el.isotopeLess'), mass - 1, mass > e.number)}
              <T size={28} lh={36} w="900" center style={{ flex: 1 }} accessibilityLiveRegion="polite">
                {iso}
              </T>
              {stepper('add', t('tl.el.isotopeMore'), mass + 1, mass < e.number * 3 + 2)}
            </Row>
            <T size={16} lh={22} w="800" center color={p.sub}>
              {t('tl.el.isotopeSum', { mass, n: e.number, neutrons: mass - e.number })}
            </T>
          </SoftCard>
        </Col>

        <Quiet label={t('tl.el.more')} icon={more ? 'expand_less' : 'expand_more'} onPress={() => setMore((v) => !v)} />
        {more ? (
          <Col gap={12}>
            <SoftCard style={{ paddingVertical: 0, gap: 0 }}>
              {shown.map(([label, value], i) => (
                <Row key={label} gap={12} accessible accessibilityLabel={`${label}: ${value}`} style={{ minHeight: 52, paddingVertical: 8, borderBottomWidth: i === shown.length - 1 ? 0 : 1.5, borderBottomColor: s.track }}>
                  <T size={15} lh={21} w="700" color={p.sub} style={{ flex: 1 }}>
                    {label}
                  </T>
                  <T size={16} lh={22} w="900" style={{ maxWidth: '58%', textAlign: 'right' }}>
                    {value}
                  </T>
                </Row>
              ))}
            </SoftCard>
            {[
              ...(ELEMENT_NOTES[e.number] ? [t(`tl.el.note${e.number}` as StringKey)] : []),
              ...(e.massKind === 'standard' ? [] : [t('tl.el.massNote')]),
              ...(e.number > 103 ? [t('tl.el.tooFew')] : []),
              t('tl.el.rounded'),
            ].map((x) => (
              <T key={x} size={15} lh={21} w="700" color={p.sub}>
                {x}
              </T>
            ))}
          </Col>
        ) : null}

        <Quiet label={t('tl.form.share')} onPress={() => Share.share({ message: `${name} (${e.symbol}), ${e.number}, ${num(String(e.mass))}. ${text}\nBoshPlus` }).catch(() => {})} />
        <Row between>
          {prev ? <Neighbour name={elementName(prev, lang)} label={t('tl.el.before', { name: elementName(prev, lang) })} icon="chevron_left" onPress={() => go(prev)} /> : <View />}
          {next ? <Neighbour name={elementName(next, lang)} label={t('tl.el.after', { name: elementName(next, lang) })} icon="chevron_right" onPress={() => go(next)} /> : <View />}
        </Row>
      </Col>
    </ToolPage>
  );
}

function Neighbour({ name, label, icon, onPress }: { name: string; label: string; icon: 'chevron_left' | 'chevron_right'; onPress: () => void }) {
  const ink = soft().ink;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      style={{ minHeight: 48, flexDirection: icon === 'chevron_left' ? 'row' : 'row-reverse', alignItems: 'center', gap: 2 }}
    >
      <Ms name={icon} size={24} color={ink} />
      <T size={16} lh={22} w="900" color={ink}>
        {name}
      </T>
    </Pressable>
  );
}
