import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, Share, View } from 'react-native';

import { images } from '@/assets';
import { CATEGORY_FILL } from '@/components/studytools/elementColors';
import { ListenButton } from '@/components/game/ListenButton';
import { Card, CopyButton, EmptyState, Field, IconButton, Note, ToolScreen, useToolUsed } from '@/components/studytools/parts';
import { Icon } from '@/components/ui/Icon';
import { PopIn, Reveal } from '@/components/ui/motion';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { labStateOf, recordLab, useLabStore } from '@/studytools/game/store';
import { useListen } from '@/hooks/use-listen';
import { useStudyToolsStore } from '@/studytools/store';
import { actionXp, dayFor } from '@/studytools/game/lab';
import { dayKey } from '@/lib/progress';
import { CATEGORY_SINGULAR, ELEMENT_NOTES, ELEMENTS, FERROMAGNETIC, getElement, type ChemicalElement, type EstimatedProperty } from '@/studytools/chemistry/elements';
import { oxidationText, prettyConfiguration } from '@/studytools/chemistry/search';
import { formatNumber } from '@/studytools/math/format';
import { colors, game } from '@/theme';

const SUPERSCRIPT = '⁰¹²³⁴⁵⁶⁷⁸⁹';
/** "Fe" and 3 → "Fe³⁺", "Cl" and -1 → "Cl⁻". */
function ionLabel(symbol: string, charge: number): string {
  const digits = Math.abs(charge) === 1 ? '' : [...String(Math.abs(charge))].map((d) => SUPERSCRIPT[Number(d)]).join('');
  return `${symbol}${digits}${charge > 0 ? '⁺' : '⁻'}`;
}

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

  const kelvin = (c: number | null) => (c === null ? null : `${Math.round(c + 273.15)} K`);
  const neutrons = validIsotope ? mass - e.number : null;
  const suggestedMass = Math.max(e.number, Math.round(e.mass));
  const PURPLE_DEEP = '#5B2EE6';
  const share = () => {
    Share.share({ message: `${e.name} (${e.symbol}), atomic number ${e.number}, ${massLabel}. ${e.description}\n— BoshPlus Study Tools` }).catch(() => {});
  };

  return (
    <ToolScreen tool="periodic-table" title={e.name} subtitle={`${CATEGORY_SINGULAR[e.category]} · No. ${e.number}`} fallback="/study-tools/periodic-table">
      {/* Keyed by the element, so moving to a neighbour plays the entrance again instead of swapping in place */}
      <View key={e.number} className="gap-space-md px-gutter">
        {/* Where you came from, and the three quick actions */}
        <Reveal index={0}>
        <View className="flex-row items-center justify-between gap-2">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back to the periodic table"
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/study-tools/periodic-table'))}
            className="min-h-[40px] flex-row items-center gap-1.5 rounded-full bg-surface-container px-3"
          >
            <Icon name="grid_view" size={16} color={colors.primary} />
            <Text variant="label-md" weight="800" className="text-primary">
              Periodic Table
            </Text>
          </Pressable>
          <View className="flex-row items-center gap-2">
            <IconButton icon="star" label={favorite ? `Remove ${e.name} from favourites` : `Add ${e.name} to favourites`} active={favorite} color={favorite ? game.yellow : undefined} onPress={() => toggleFavorite(e.number)} />
            <ListenButton state={listen.state} onPress={() => listen.toggle(`${e.name}. Atomic number ${e.number}. ${e.description}`)} />
            <IconButton icon="ios_share" label={`Share ${e.name}`} onPress={share} />
          </View>
        </View>
        </Reveal>

        {/* First look at this element: the unlock banner */}
        {isNew ? (
          <Reveal index={1}>
            <View className="flex-row items-center gap-space-sm rounded-2xl p-space-sm" style={{ backgroundColor: game.yellow, boxShadow: `0 4px 0 0 ${game['yellow-edge']}` }}>
              <Icon name="auto_awesome" size={26} color={game.ink} />
              <View className="min-w-0 flex-1">
                <Text variant="label-md" weight="900" style={{ color: game.ink }}>
                  New element unlocked!
                </Text>
                <Text variant="label-sm" weight="700" style={{ color: game.ink, opacity: 0.8 }}>
                  {unlock.xp > 0 ? `+${unlock.xp} XP earned · ` : ''}
                  {unlock.found} of {ELEMENTS.length} in your collection
                </Text>
              </View>
              <PopIn delay={420}>
                <View className="flex-row items-center gap-1 rounded-full px-3 py-1.5" style={{ backgroundColor: 'rgba(255,255,255,0.55)' }}>
                  <Icon name="military_tech" size={16} color={game.ink} />
                  <Text variant="label-md" weight="900" style={{ color: game.ink }}>
                    #{e.number}
                  </Text>
                </View>
              </PopIn>
            </View>
          </Reveal>
        ) : null}

        {/* Hero: the element as a big violet tile, with its neighbours one tap away inside it */}
        <Reveal index={2}>
        <LinearGradient colors={['#7C4DFF', PURPLE_DEEP]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 24, padding: 16, gap: 10, boxShadow: `0 4px 0 0 ${PURPLE_DEEP}` }}>
          <View className="flex-row items-start justify-between gap-2">
            <View>
              <Text variant="label-sm" weight="900" className="uppercase tracking-wider" style={{ color: 'rgba(255,255,255,0.75)', fontSize: 10.5 }}>
                Atomic number
              </Text>
              <Text weight="900" style={{ fontSize: 38, lineHeight: 42, color: '#ffffff' }}>
                {e.number}
              </Text>
            </View>
            <View className="items-end">
              <Text variant="label-sm" weight="900" className="uppercase tracking-wider" style={{ color: 'rgba(255,255,255,0.75)', fontSize: 10.5 }}>
                Config
              </Text>
              <View className="rounded-full px-2.5 py-1" style={{ backgroundColor: 'rgba(255,255,255,0.18)' }}>
                <Text variant="label-md" weight="800" style={{ color: '#ffffff' }}>
                  {config.value}
                </Text>
              </View>
            </View>
          </View>
          <View className="items-center gap-1">
            <Text weight="900" style={{ fontSize: 68, lineHeight: 76, color: '#ffffff' }} accessibilityLabel={`Symbol ${e.symbol}`}>
              {e.symbol}
            </Text>
            <Text variant="headline-md" weight="900" style={{ color: '#ffffff' }}>
              {e.name}
            </Text>
            <View className="rounded-full px-3 py-1" style={{ backgroundColor: 'rgba(255,255,255,0.18)' }}>
              <Text variant="label-md" weight="800" style={{ color: '#ffffff' }}>
                {e.massKind === 'standard' ? 'Mass' : 'Mass number'}: {massLabel}
              </Text>
            </View>
          </View>
          <View className="flex-row flex-wrap justify-center gap-1.5">
            <View className="flex-row items-center gap-1.5 rounded-full px-2.5 py-1" style={{ backgroundColor: 'rgba(255,255,255,0.18)' }}>
              <View className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: CATEGORY_FILL[e.category] }} />
              <Text variant="label-sm" weight="800" style={{ color: '#ffffff' }}>
                {CATEGORY_SINGULAR[e.category]}
              </Text>
            </View>
            {[`Period ${e.period}`, e.group === null ? 'f-block' : `Group ${e.group}`, `${e.block}-block`].map((tag) => (
              <View key={tag} className="rounded-full px-2.5 py-1" style={{ backgroundColor: 'rgba(255,255,255,0.18)' }}>
                <Text variant="label-sm" weight="800" style={{ color: '#ffffff' }}>
                  {tag}
                </Text>
              </View>
            ))}
          </View>
          {FERROMAGNETIC.has(e.number) ? (
            <View className="items-center">
              <View className="rounded-full px-3 py-1" style={{ backgroundColor: game.yellow }}>
                <Text variant="label-sm" weight="900" style={{ color: game.ink }}>
                  Ferromagnetic
                </Text>
              </View>
            </View>
          ) : null}
          <View className="flex-row gap-2">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={prev ? `Previous element: ${prev.name}` : 'No previous element'}
              disabled={!prev}
              onPress={() => prev && router.replace({ pathname: '/study-tools/element', params: { number: String(prev.number) } })}
              className="min-h-[46px] flex-1 flex-row items-center gap-1 rounded-xl px-2.5"
              style={{ backgroundColor: 'rgba(255,255,255,0.2)', opacity: prev ? 1 : 0.4 }}
            >
              <Icon name="arrow_back" size={16} color="#ffffff" />
              <Text variant="label-sm" weight="800" numberOfLines={1} className="min-w-0 flex-1" style={{ color: '#ffffff' }}>
                {prev ? `#${prev.number} ${prev.name} (${prev.symbol})` : '—'}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={next ? `Next element: ${next.name}` : 'No next element'}
              disabled={!next}
              onPress={() => next && router.replace({ pathname: '/study-tools/element', params: { number: String(next.number) } })}
              className="min-h-[46px] flex-1 flex-row items-center justify-end gap-1 rounded-xl px-2.5"
              style={{ backgroundColor: 'rgba(255,255,255,0.2)', opacity: next ? 1 : 0.4 }}
            >
              <Text variant="label-sm" weight="800" numberOfLines={1} className="min-w-0 flex-1 text-right" style={{ color: '#ffffff' }}>
                {next ? `#${next.number} ${next.name} (${next.symbol})` : '—'}
              </Text>
              <Icon name="arrow_forward" size={16} color="#ffffff" />
            </Pressable>
          </View>
        </LinearGradient>
        </Reveal>

        {/* Ollie's lab fact: the element's own description */}
        <Reveal index={3}>
        <View className="flex-row items-start gap-space-sm rounded-2xl bg-surface-container-lowest p-space-sm" style={{ boxShadow: `0 3px 0 0 ${colors['outline-variant']}` }}>
          <View className="h-14 w-14 items-center justify-center overflow-hidden rounded-xl" style={{ backgroundColor: colors['primary-fixed'] }}>
            <Image source={images.mascotAvatar} contentFit="contain" style={{ width: 50, height: 50 }} accessibilityLabel="Ollie" />
          </View>
          <View className="min-w-0 flex-1 gap-0.5">
            <Text variant="label-sm" weight="900" className="uppercase tracking-wider text-primary" style={{ fontSize: 10.5 }}>
              Ollie&apos;s lab fact
            </Text>
            <Text variant="body-sm" weight="600">
              {e.description}
            </Text>
          </View>
        </View>
        </Reveal>

        {/* Thermodynamic specs */}
        <Reveal index={4}>
        <View className="gap-space-xs">
          <View className="flex-row items-center justify-between">
            <View className="flex-row items-center gap-1.5">
              <Icon name="science" size={20} color={colors.primary} />
              <Text variant="headline-sm" weight="900">
                Thermodynamic specs
              </Text>
            </View>
            <Text variant="label-sm" weight="800" className="text-on-surface-variant">
              1 atm
            </Text>
          </View>
          <View className="flex-row flex-wrap gap-2">
            {[
              { label: 'Density', value: density.value, sub: e.density === null ? undefined : e.densityUnit === 'g/L' ? 'Gas at 0 °C' : 'At about 20 °C', tint: colors['on-surface'] },
              { label: 'Melting point', value: melting.value, sub: kelvin(e.meltingPoint) ?? undefined, tint: game['rose-edge'] },
              { label: 'Boiling point', value: boiling.value, sub: kelvin(e.boilingPoint) ?? undefined, tint: colors.primary },
              { label: 'Oxidation', value: oxidationText(e.oxidationStates), sub: e.oxidationStates.filter((n) => n !== 0).slice(0, 3).map((n) => ionLabel(e.symbol, n)).join(' · ') || 'Common states', tint: game['orange-edge'] },
            ].map((t) => (
              <View key={t.label} className="gap-0.5 rounded-2xl bg-surface-container-lowest p-space-sm" style={{ width: '48.5%', boxShadow: `0 3px 0 0 ${colors['outline-variant']}` }}>
                <Text variant="label-sm" weight="900" className="uppercase tracking-wider text-on-surface-variant" style={{ fontSize: 10.5 }}>
                  {t.label}
                </Text>
                <Text variant="headline-sm" weight="900" adjustsFontSizeToFit numberOfLines={1} minimumFontScale={0.7} style={{ color: t.tint, fontSize: 21, lineHeight: 27 }}>
                  {t.value}
                </Text>
                {t.sub ? (
                  <Text variant="label-sm" weight="700" numberOfLines={1} className="text-on-surface-variant">
                    {t.sub}
                  </Text>
                ) : null}
              </View>
            ))}
          </View>
        </View>
        </Reveal>

        {/* Subatomic particle model: protons and electrons follow from the atomic number; neutrons need an isotope */}
        <View className="gap-space-sm rounded-2xl bg-surface-container-lowest p-space-md" style={{ boxShadow: `0 3px 0 0 ${colors['outline-variant']}` }}>
          <View className="flex-row items-center justify-between">
            <Text variant="headline-sm" weight="900">
              Subatomic particle model
            </Text>
            <View className="rounded-full bg-surface-container px-2.5 py-1">
              <Text variant="label-sm" weight="900" className="text-on-surface-variant">
                A = Z + N
              </Text>
            </View>
          </View>
          <View className="flex-row gap-2">
            {[
              { label: 'Protons', value: String(e.number), sub: 'Z (atomic number)', bg: 'rgba(255,77,106,0.14)', fg: game['rose-edge'] },
              { label: 'Electrons', value: String(e.number), sub: 'Neutral atom', bg: 'rgba(61,90,254,0.14)', fg: colors.primary },
              { label: 'Neutrons', value: neutrons === null ? '?' : String(neutrons), sub: neutrons === null ? 'Give a mass number' : `${mass} − ${e.number}`, bg: 'rgba(255,143,31,0.16)', fg: game['orange-edge'] },
            ].map((t) => (
              <View key={t.label} className="flex-1 items-center rounded-xl py-2" style={{ backgroundColor: t.bg }}>
                <Text variant="label-sm" weight="900" className="uppercase tracking-wider" style={{ color: t.fg, fontSize: 10 }}>
                  {t.label}
                </Text>
                <Text variant="headline-md" weight="900" style={{ color: t.fg }}>
                  {t.value}
                </Text>
                <Text variant="label-sm" weight="700" numberOfLines={1} className="text-on-surface-variant" style={{ fontSize: 10 }}>
                  {t.sub}
                </Text>
              </View>
            ))}
          </View>
          <Text variant="body-sm" className="text-on-surface-variant">
            The number of neutrons depends on the isotope, so it is only worked out when you give a mass number: neutrons = mass number − atomic number.
          </Text>
          <Field label="Mass number of the isotope" value={isotope} onChangeText={(v) => setIsotope(v.replace(/[^0-9]/g, ''))} placeholder={`e.g. ${suggestedMass}`} keyboardType="number-pad" maxLength={3} error={entered && !validIsotope} />
          {!entered ? (
            <Pressable accessibilityRole="button" accessibilityLabel={`Try mass number ${suggestedMass}`} onPress={() => setIsotope(String(suggestedMass))} className="min-h-[36px] flex-row items-center gap-1.5 self-start rounded-full bg-primary-fixed px-3">
              <Icon name="bolt" size={16} color={colors.primary} />
              <Text variant="label-md" weight="800" className="text-primary">
                Try {e.symbol}-{suggestedMass}
              </Text>
            </Pressable>
          ) : null}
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
        </View>

        {/* What to do next with this element */}
        <View className="gap-space-sm rounded-2xl p-space-md" style={{ backgroundColor: colors['primary-fixed'] }}>
          <View className="flex-row items-center gap-1.5">
            <Icon name="science" size={18} color={colors.primary} />
            <Text variant="label-sm" weight="900" className="uppercase tracking-wider text-primary">
              Use {e.name} in the toolkit
            </Text>
          </View>
          <Text variant="body-sm" weight="600">
            Work out the molar mass of {e.symbol}, or test yourself on what you have just read.
          </Text>
          <TactileButton label={`Practice ${e.name} questions`} size="md" leadingIcon="bolt" onPress={() => router.push({ pathname: '/study-tools/trial', params: { element: String(e.number) } })} />
          <TactileButton label={`Molar mass of ${e.symbol}`} tone="outline" size="md" onPress={() => router.push({ pathname: '/study-tools/chemistry', params: { formula: e.symbol } })} />
        </View>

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

        <View className="flex-row flex-wrap items-center gap-2">
          <CopyButton
            label="Copy summary"
            text={`${e.name} (${e.symbol}), atomic number ${e.number}, ${e.massKind === 'standard' ? 'atomic weight' : 'mass number'} ${massLabel}, group ${e.group ?? '—'}, period ${e.period}, ${e.electronConfiguration}`}
          />
        </View>

        <Text variant="label-sm" className="text-center" style={{ color: colors['on-surface-variant'] }}>
          Reference values are rounded, commonly tabulated figures. Boiling and melting points are at 1 atm.
        </Text>
      </View>
    </ToolScreen>
  );
}
