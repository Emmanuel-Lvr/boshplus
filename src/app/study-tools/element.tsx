import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Share, View } from 'react-native';
import Svg, { Circle, Text as SvgText } from 'react-native-svg';

import { images } from '@/assets';
import { ListenButton } from '@/components/game/ListenButton';
import { Btn, Col, Field, Grid, Hero, IconBtn, K, KCard, KPill, LinkBtn, List, Ms, Note, Pop, Rise, Row, RowI, Sect, T, kp, tint, type Tone } from '@/components/kit';
import { CopyButton, EmptyState, ToolScreen, useToolUsed } from '@/components/studytools/parts';
import { labStateOf, recordLab, useLabStore } from '@/studytools/game/store';
import { useListen } from '@/hooks/use-listen';
import { useStudyToolsStore } from '@/studytools/store';
import { actionXp, dayFor } from '@/studytools/game/lab';
import { dayKey } from '@/lib/progress';
import { CATEGORY_SINGULAR, ELEMENT_NOTES, ELEMENTS, FERROMAGNETIC, getElement, type ChemicalElement, type EstimatedProperty } from '@/studytools/chemistry/elements';
import { oxidationText, prettyConfiguration } from '@/studytools/chemistry/search';
import { shellsFor } from '@/studytools/chemistry/shells';
import { formatNumber } from '@/studytools/math/format';

const SUPERSCRIPT = '⁰¹²³⁴⁵⁶⁷⁸⁹';
/** "Fe" and 3 → "Fe³⁺", "Cl" and -1 → "Cl⁻". */
function ionLabel(symbol: string, charge: number): string {
  const digits = Math.abs(charge) === 1 ? '' : [...String(Math.abs(charge))].map((d) => SUPERSCRIPT[Number(d)]).join('');
  return `${symbol}${digits}${charge > 0 ? '⁺' : '⁻'}`;
}

const STATE_LABEL = { solid: 'Solid', liquid: 'Liquid', gas: 'Gas', unknown: 'Not known' } as const;

function PropRow({ label, value, note, last }: { label: string; value: string; note?: string; last?: boolean }) {
  const p = kp();
  return (
    <RowI last={last} minHeight={48} accessibilityLabel={`${label}: ${value}${note ? `. ${note}` : ''}`}>
      <T k="b" color={p.sub} style={{ flex: 1 }}>
        {label}
      </T>
      <Col style={{ alignItems: 'flex-end', maxWidth: '58%' }}>
        <T k="b" w="800" style={{ textAlign: 'right' }}>
          {value}
        </T>
        {note ? (
          <T k="sm" color={p.mute} style={{ textAlign: 'right' }}>
            {note}
          </T>
        ) : null}
      </Col>
    </RowI>
  );
}

/** The atom as rings: the nucleus in the middle, each shell's electrons spaced round it, the outer shell's in orange. */
function AtomModel({ protons, shells, label }: { protons: number; shells: number[]; label: string }) {
  const p = kp();
  const size = 240;
  const c = size / 2;
  const inner = 44;
  const outer = 110;
  const step = shells.length > 1 ? (outer - inner) / (shells.length - 1) : 0;
  return (
    <Svg width="100%" height={size} viewBox={`0 0 ${size} ${size}`} accessibilityRole="image" accessibilityLabel={label} style={{ maxWidth: 240, alignSelf: 'center' }}>
      {shells.map((_, i) => (
        <Circle key={`s${i}`} cx={c} cy={c} r={inner + i * step} fill="none" stroke={p.line} strokeWidth={2} />
      ))}
      <Circle cx={c} cy={c} r={22} fill={K.gold} stroke="#DDA312" strokeWidth={3} />
      <SvgText x={c} y={c + 5} textAnchor="middle" fontSize={protons > 99 ? 11 : 13} fontWeight="900" fill="#3d2e00">
        {`${protons} p`}
      </SvgText>
      {shells.flatMap((count, i) => {
        const r = inner + i * step;
        const outerShell = i === shells.length - 1;
        // Many electrons on a small ring would overlap: draw at most 24 a shell, the count is in the label.
        const shown = Math.min(count, 24);
        return Array.from({ length: shown }, (_, k) => {
          const a = (k / shown) * Math.PI * 2 - Math.PI / 2 + i * 0.3;
          return <Circle key={`e${i}-${k}`} cx={c + r * Math.cos(a)} cy={c + r * Math.sin(a)} r={outerShell ? 7 : 6} fill={outerShell ? K.orange : K.blue} stroke="#ffffff" strokeWidth={2} />;
        });
      })}
    </Svg>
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

  // New or not is decided before the visit is recorded, so the "unlocked" banner shows on the first look only.
  const favorite = useStudyToolsStore((s) => (element ? s.favoriteElements.includes(element.number) : false));
  const toggleFavorite = useStudyToolsStore((s) => s.toggleFavoriteElement);
  const listen = useListen('element');
  const unlock = useMemo(() => {
    if (!element) return { isNew: false, found: 0, xp: 0 };
    const seen = useLabStore.getState().seenElements;
    const isNew = !seen.includes(element.number);
    // What this first look pays, worked out before it is recorded (so the banner never has to change after it appears).
    const xp = isNew ? actionXp(dayFor(labStateOf(useLabStore.getState()), dayKey()), 'element', true) : 0;
    return { isNew, found: seen.length + (isNew ? 1 : 0), xp };
  }, [element]);
  const isNew = unlock.isNew;
  useEffect(() => {
    if (element) recordLab('element', `e${element.number}`, element.number);
  }, [element]);

  const p = kp();
  if (!element) {
    return (
      <ToolScreen tool="periodic-table" title="Element" fallback="/study-tools/periodic-table">
        <View style={{ paddingHorizontal: 16 }}>
          <EmptyState icon="help" title="Element not found" body="Open an element from the periodic table." action={<Btn sm label="Open the table" onPress={() => router.replace('/study-tools/periodic-table')} />} />
        </View>
      </ToolScreen>
    );
  }

  const e = element;
  const massLabel = e.massKind === 'standard' ? `${e.mass}` : `[${e.mass}]`;
  const massNote = e.massKind === 'standard' ? 'Standard atomic weight (abridged)' : 'Mass number of the longest-lived isotope. This element has no standard atomic weight.';
  const state = property(e, 'state', e.state === 'unknown' ? null : STATE_LABEL[e.state]);
  const density = property(e, 'density', e.density === null ? null : `${formatNumber(e.density, 6)} ${e.densityUnit}`);
  const melting = property(e, 'meltingPoint', e.meltingPoint === null ? null : `${formatNumber(e.meltingPoint, 6)} °C`);
  const boiling = property(e, 'boilingPoint', e.boilingPoint === null ? null : `${formatNumber(e.boilingPoint, 6)} °C`);
  const config = property(e, 'electronConfiguration', prettyConfiguration(e.electronConfiguration));
  const notes = ELEMENT_NOTES[e.number] ?? [];
  const shells = shellsFor(e.number);
  const ions = e.oxidationStates.filter((n) => n !== 0).slice(0, 3).map((n) => ionLabel(e.symbol, n));

  const mass = Number(isotope.trim());
  const entered = isotope.trim() !== '';
  const validIsotope = entered && Number.isInteger(mass) && mass >= e.number && mass <= 400;
  const prev = ELEMENTS.find((x) => x.number === e.number - 1);
  const next = ELEMENTS.find((x) => x.number === e.number + 1);
  const neutrons = validIsotope ? mass - e.number : null;
  const suggestedMass = Math.max(e.number, Math.round(e.mass));
  const summary = `${e.name} (${e.symbol}), atomic number ${e.number}, ${e.massKind === 'standard' ? 'atomic weight' : 'mass number'} ${massLabel}, group ${e.group ?? '—'}, period ${e.period}, ${e.electronConfiguration}`;
  const share = () => {
    Share.share({ message: `${e.name} (${e.symbol}), atomic number ${e.number}, ${massLabel} u. ${e.description}\n— BoshPlus Study Tools` }).catch(() => {});
  };
  const glass = 'rgba(255,255,255,0.14)';
  const spec = (icon: string, colour: string, label: string, value: string, note?: string) => (
    <KCard key={label} tight style={{ gap: 2 }}>
      <View accessible accessibilityLabel={`${label}: ${value}${note ? `. ${note}` : ''}`}>
        <Row gap={6}>
          <Ms name={icon} size={16} color={colour} />
          <T k="tag" color={p.sub} numberOfLines={1} style={{ flexShrink: 1 }}>
            {label}
          </T>
        </Row>
        <T k="num" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
          {value}
        </T>
        {note ? (
          <T k="sm" color={p.mute} numberOfLines={1}>
            {note}
          </T>
        ) : null}
      </View>
    </KCard>
  );
  const particle = (toneName: Tone, value: string, label: string) => {
    const t = tint(toneName);
    return (
      <View key={label} accessible accessibilityLabel={`${value} ${label}`} style={{ flex: 1, alignItems: 'center', gap: 2, paddingVertical: 10, paddingHorizontal: 6, borderRadius: 16, backgroundColor: t.bg }}>
        <T k="num" color={t.fg}>
          {value}
        </T>
        <T k="tag" color={t.fg}>
          {label}
        </T>
      </View>
    );
  };

  return (
    <ToolScreen
      tool="periodic-table"
      title={e.name}
      fallback="/study-tools/periodic-table"
      right={
        <>
          <ListenButton state={listen.state} onPress={() => listen.toggle(`${e.name}. Atomic number ${e.number}. ${e.description}`)} />
          <IconBtn icon="bookmark" fill={favorite} color={favorite ? p.goldInk : undefined} label={favorite ? `Remove ${e.name} from favourites` : `Add ${e.name} to favourites`} onPress={() => toggleFavorite(e.number)} />
        </>
      }
    >
      {/* Keyed by the element, so moving to a neighbour plays the entrance again instead of swapping in place */}
      <Col key={e.number} gap={16} style={{ paddingHorizontal: 16, paddingBottom: 32 }}>
        {isNew ? (
          <Pop>
            <KCard tight bg={p.goldBg} borderColor={K.gold} lipColor="#E0A800">
              <Row gap={12} accessibilityRole="alert">
                <Image source={images.celebrate} contentFit="contain" style={{ width: 44, height: 44 }} accessibilityIgnoresInvertColors />
                <Col f1>
                  <T k="b" w="800">
                    New element unlocked!
                  </T>
                  <T k="sm" color={p.sub}>
                    Elements {unlock.found} of {ELEMENTS.length}
                  </T>
                </Col>
                {unlock.xp > 0 ? <KPill xp label={`+${unlock.xp} XP`} /> : null}
              </Row>
            </KCard>
          </Pop>
        ) : null}

        <Rise>
          <Hero>
            <Row gap={16}>
              <View style={{ width: 112, height: 124, borderRadius: 20, backgroundColor: K.gold, boxShadow: '0 5px 0 0 #DDA312', alignItems: 'center', justifyContent: 'center' }} accessible accessibilityLabel={`Atomic number ${e.number}, symbol ${e.symbol}, mass ${massLabel}`}>
                <T k="lbl" color="#3d2e00">
                  {e.number}
                </T>
                <T allowFontScaling={false} w="900" size={48} lh={52} color="#3d2e00">
                  {e.symbol}
                </T>
                <T k="tag" color="#3d2e00">
                  {massLabel}
                </T>
              </View>
              <Col gap={6} f1>
                <T k="tag" color={K.gold}>
                  {CATEGORY_SINGULAR[e.category]}
                </T>
                <T k="h1" color="#fff" numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.7}>
                  {e.name}
                </T>
                <Row gap={6} wrap>
                  <KPill upper bg={glass} fg="#fff" label={e.group === null ? 'f-block' : `Group ${e.group}`} />
                  <KPill upper bg={glass} fg="#fff" label={`Period ${e.period}`} />
                  {FERROMAGNETIC.has(e.number) ? <KPill upper fill="gold" label="Ferromagnetic" /> : null}
                </Row>
              </Col>
            </Row>
            <T k="sm" color="#c9ceff" style={{ marginTop: 12 }}>
              {e.description}
            </T>
          </Hero>
        </Rise>

        <Col gap={8}>
          <Sect
            title="Thermodynamic Specs"
            right={
              <T k="tag" color={p.sub}>
                At 1 atm
              </T>
            }
          />
          <Grid cols={2}>
            {[
              spec('device_thermostat', p.orangeInk, 'Melting point', melting.value, melting.note),
              spec('local_fire_department', p.roseInk, 'Boiling point', boiling.value, boiling.note),
              spec('scale', p.primary, 'Density', density.value, density.note ?? (e.density !== null ? (e.densityUnit === 'g/L' ? 'Gas at 0 °C' : 'At about 20 °C') : undefined)),
              spec('deployed_code', p.mintInk, 'At room temperature', state.value, state.note),
            ]}
          </Grid>
        </Col>

        <KCard style={{ gap: 12 }}>
          <Row between>
            <T k="h3" style={{ flex: 1 }}>
              Subatomic Particle Model
            </T>
            {shells.length ? <KPill tone="gold" label={shells.join(', ')} /> : null}
          </Row>
          {shells.length ? <AtomModel protons={e.number} shells={shells} label={`${e.name} atom: a nucleus with ${shells.length} electron ${shells.length === 1 ? 'shell' : 'shells'} holding ${shells.join(', ')} electrons.`} /> : null}
          <Row gap={8}>
            {particle('gold', String(e.number), 'Protons')}
            {particle('grey', neutrons === null ? '?' : String(neutrons), 'Neutrons')}
            {particle('blue', String(e.number), 'Electrons')}
          </Row>
          <Field value={isotope} onChangeText={(v) => setIsotope(v.replace(/[^0-9]/g, ''))} placeholder={`Mass number for neutrons, e.g. ${suggestedMass}`} keyboardType="number-pad" maxLength={3} accessibilityLabel="Mass number of the isotope" />
          {!entered ? <LinkBtn icon="bolt" label={`Try ${e.symbol}-${suggestedMass}`} onPress={() => setIsotope(String(suggestedMass))} /> : null}
          {entered && !validIsotope ? (
            <T k="sm" color={p.roseInk} accessibilityRole="alert">
              The mass number must be a whole number of at least {e.number} (the atomic number).
            </T>
          ) : null}
          {validIsotope ? (
            <T k="sm" w="700" accessibilityLiveRegion="polite">
              {e.symbol}-{mass}: {e.number} protons, {mass - e.number} neutrons, {e.number} electrons ({mass} − {e.number} = {mass - e.number}).
            </T>
          ) : null}
          {shells.length > 0 && ions.length > 0 ? <Note icon="lightbulb" iconColor={p.orangeInk}>{`The orange electrons are in the outer shell: they are the ones that react. Common ${ions.length === 1 ? 'ion' : 'ions'}: ${ions.join(', ')}.`}</Note> : null}
        </KCard>

        <Col gap={8}>
          <Sect title="Properties" />
          <List>
            <PropRow label="Atomic number" value={String(e.number)} />
            <PropRow label="Electron arrangement" value={shells.join(', ') || '—'} />
            <PropRow label="Configuration" value={config.value} note={config.note} />
            <PropRow label="Oxidation states" value={oxidationText(e.oxidationStates)} note={e.number > 108 ? 'Not established' : undefined} />
            {ions.length ? <PropRow label="Common ions" value={ions.join(' · ')} /> : null}
            <PropRow label="Atomic mass" value={`${massLabel} u`} note={massNote} />
            <PropRow label="State at room temperature" value={state.value} note={state.note} />
            <PropRow label="Block" value={`${e.block}-block`} />
            <PropRow label="Family" value={CATEGORY_SINGULAR[e.category]} last />
          </List>
        </Col>

        {notes.map((n) => (
          <Note key={n} icon="info">
            {n}
          </Note>
        ))}

        <Grid cols={2}>
          <CopyButton label="Copy summary" text={summary} />
          <Btn sm tone="soft" icon="science" label="Molar mass" onPress={() => router.push({ pathname: '/study-tools/chemistry', params: { formula: e.symbol } })} />
        </Grid>
        <Btn tone="primary" icon="bolt" label={`Practice ${e.name} questions`} onPress={() => router.push({ pathname: '/study-tools/trial', params: { element: String(e.number) } })} />
        <Grid cols={2}>
          <Btn sm tone={prev ? 'ghost' : 'off'} icon="arrow_back" label={prev ? prev.symbol : '—'} disabled={!prev} accessibilityLabel={prev ? `Previous element: ${prev.name}` : 'No previous element'} onPress={() => prev && router.replace({ pathname: '/study-tools/element', params: { number: String(prev.number) } })} />
          <Btn sm tone={next ? 'ghost' : 'off'} trailingIcon="arrow_forward" label={next ? next.symbol : '—'} disabled={!next} accessibilityLabel={next ? `Next element: ${next.name}` : 'No next element'} onPress={() => next && router.replace({ pathname: '/study-tools/element', params: { number: String(next.number) } })} />
        </Grid>
        <LinkBtn center icon="ios_share" label={`Share ${e.name}`} onPress={share} />
        <T k="sm" center color={p.mute}>
          Reference values are rounded, commonly tabulated figures. Boiling and melting points are at 1 atm.
        </T>
      </Col>
    </ToolScreen>
  );
}
