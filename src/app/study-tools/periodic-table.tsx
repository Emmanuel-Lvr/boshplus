import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View, type ScrollViewInstance } from 'react-native';

import { images } from '@/assets';
import { ELEMENT_TINT } from '@/components/studytools/elementColors';
import { PeriodicTable } from '@/components/studytools/PeriodicTable';
import { EmptyState, IconButton, SearchField, ToolScreen, useAfterFirstPaint, useToolUsed } from '@/components/studytools/parts';
import { Icon } from '@/components/ui/Icon';
import { Bounce } from '@/components/ui/motion';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { haptic } from '@/lib/haptics';
import { dayKey } from '@/lib/progress';
import { CATEGORY_LABEL, CATEGORY_ORDER, CATEGORY_SINGULAR, ELEMENTS, LATIN_NAME, getElement, type ChemicalElement, type ElementCategory } from '@/studytools/chemistry/elements';
import { oxidationText, searchElements } from '@/studytools/chemistry/search';
import { shellsFor } from '@/studytools/chemistry/shells';
import { dayFor, discoveries, questCount, questsFor, rankFor } from '@/studytools/game/lab';
import { labStateOf, useLabStore } from '@/studytools/game/store';
import { useStudyToolsStore } from '@/studytools/store';
import { colors, game } from '@/theme';

/** The short names the design uses on its filter chips. */
const SHORT_LABEL: Record<ElementCategory, string> = {
  'alkali-metal': 'Alkali',
  'alkaline-earth-metal': 'Alkaline Earth',
  'transition-metal': 'Transition Metals',
  'post-transition-metal': 'Post-Transition',
  metalloid: 'Metalloids',
  nonmetal: 'Nonmetals',
  halogen: 'Halogens',
  'noble-gas': 'Noble Gases',
  lanthanide: 'Lanthanides',
  actinide: 'Actinides',
};

const LIP = '#4f00d0';

/** The collection card: how many elements are found, with Ollie's flask riding the end of the bar. */
function QuestCodex() {
  const store = useLabStore();
  const state = labStateOf(store);
  const today = dayKey();
  const day = dayFor(state, today);
  const rank = rankFor(discoveries(state));
  const found = state.seenElements.length;
  const looked = day.counts.element ?? 0;
  const toNext = rank.next ? Math.max(0, rank.next.at - rank.have) : 0;
  const quest = questsFor(today).find((q) => q.id === 'element');
  const questLine = quest ? (questCount(day, quest) >= quest.target ? `Quest done: ${quest.title}` : `Quest: ${quest.title} · ${questCount(day, quest)}/${quest.target}`) : null;
  const pct = Math.max((found / ELEMENTS.length) * 100, found > 0 ? 3 : 0);
  const [trackWidth, setTrackWidth] = useState(0);
  const MARKER = 32;

  return (
    <View
      className="rounded-2xl bg-surface-container-lowest p-space-md"
      style={{ boxShadow: `0 4px 0 0 ${colors['surface-container-highest']}` }}
      accessible
      accessibilityLabel={`Quest codex. ${found} of ${ELEMENTS.length} elements discovered. ${looked} looked up today. ${rank.next ? `${toNext} discoveries to ${rank.next.name}.` : 'Top rank.'} ${questLine ?? ''}`}
    >
      <View className="mb-space-xs flex-row items-center justify-between gap-space-sm">
        <View className="flex-row items-center gap-space-xs">
          <View className="h-8 w-8 items-center justify-center rounded-xl" style={{ backgroundColor: colors['tertiary-fixed'] }}>
            <Icon name="hotel_class" size={19} color={colors.tertiary} />
          </View>
          <View>
            <Text variant="label-sm" className="uppercase tracking-wider text-on-surface-variant">
              Quest Codex
            </Text>
            <View className="flex-row items-baseline gap-1">
              <Text variant="headline-sm" weight="700">
                {found}
              </Text>
              <Text variant="body-sm" weight="800" className="text-on-surface-variant">
                / {ELEMENTS.length} Discovered
              </Text>
            </View>
          </View>
        </View>
        <View className="flex-row items-center gap-1.5 rounded-full px-2.5 py-1" style={{ backgroundColor: colors['secondary-container'], boxShadow: '0 2px 0 0 #d9a716' }}>
          <Icon name="stars" size={14} color={colors['on-secondary-container']} />
          <Text variant="label-sm" weight="900" style={{ color: colors['on-secondary-container'] }}>
            {rank.rank.name}
          </Text>
        </View>
      </View>

      {/* The bar, with Ollie's flask riding its end */}
      <View style={{ height: MARKER + 8, justifyContent: 'center' }} onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)}>
        <ProgressBar value={pct} height={12} gradient={['#fdc73a', '#775a00', '#7748fa']} gloss />
        {trackWidth > 0 ? (
          <View pointerEvents="none" style={{ position: 'absolute', left: Math.min(Math.max((trackWidth * pct) / 100 - MARKER / 2, 0), trackWidth - MARKER), top: 0 }}>
            <Bounce>
              <View style={{ width: MARKER, height: MARKER, borderRadius: MARKER / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: colors['tertiary-container'], borderWidth: 2, borderColor: colors['surface-container-lowest'], boxShadow: `0 3px 0 0 ${LIP}` }}>
                <Icon name="biotech" size={17} color={colors['on-tertiary-container']} />
              </View>
            </Bounce>
          </View>
        ) : null}
      </View>

      <View className="flex-row items-center justify-between gap-space-xs pt-1">
        <View className="min-w-0 flex-shrink flex-row items-center gap-1.5 rounded-full px-2.5 py-1" style={{ backgroundColor: 'rgba(232,222,255,0.6)' }}>
          <Icon name="auto_awesome" size={14} color={colors.tertiary} />
          <Text variant="label-sm" numberOfLines={1} style={{ color: colors['on-tertiary-fixed'] }}>
            {looked} looked up today{rank.next ? ` · Next rank at ${rank.next.at}` : ''}
          </Text>
        </View>
        <View className="flex-row items-center gap-1">
          <Icon name="lock_clock" size={15} color={colors.secondary} />
          <Text variant="label-sm" weight="800" className="text-on-surface-variant">
            {rank.next ? `${rank.next.name} in ${toNext}` : 'Top rank'}
          </Text>
        </View>
      </View>
      {questLine ? (
        <Text variant="label-sm" weight="700" className="mt-1.5 text-on-surface-variant">
          {questLine}
        </Text>
      ) : null}
    </View>
  );
}

/** The chosen element, in full, under the table: its tile, numbers, a line from Ollie and a way in. */
function Spotlight({ element, onOpen }: { element: ChemicalElement; onOpen: (e: ChemicalElement) => void }) {
  const e = element;
  const favorite = useStudyToolsStore((s) => s.favoriteElements.includes(e.number));
  const toggleFavorite = useStudyToolsStore((s) => s.toggleFavoriteElement);
  const discovered = useLabStore((s) => s.seenElements.includes(e.number));
  const latin = LATIN_NAME[e.number];
  const shells = shellsFor(e.number);
  const density = e.density === null ? '—' : `${e.density} ${e.densityUnit}`;

  return (
    <View className="relative gap-space-sm overflow-hidden rounded-2xl bg-surface-container-lowest p-space-md" style={{ boxShadow: `0 6px 0 0 ${colors['surface-container-highest']}` }}>
      {/* A soft glow behind the tile */}
      <View pointerEvents="none" style={{ position: 'absolute', right: -32, top: -32, width: 144, height: 144, borderRadius: 72, backgroundColor: colors['tertiary-fixed'], opacity: 0.4 }} />

      <View className="flex-row items-start justify-between gap-space-sm">
        <View className="min-w-0 flex-1 flex-row items-center gap-space-sm">
          <View className="h-16 w-16 items-center justify-center rounded-2xl" style={{ backgroundColor: colors['tertiary-container'], boxShadow: `0 4px 0 0 ${LIP}` }}>
            <Text weight="700" allowFontScaling={false} style={{ fontSize: 11, lineHeight: 12, color: colors['tertiary-fixed-dim'] }}>
              {e.number}
            </Text>
            <Text weight="900" allowFontScaling={false} style={{ fontSize: 26, lineHeight: 30, color: colors['on-tertiary-container'] }}>
              {e.symbol}
            </Text>
            <Text weight="700" allowFontScaling={false} style={{ fontSize: 9, lineHeight: 11, color: colors['tertiary-fixed'] }}>
              {e.massKind === 'standard' ? e.mass : `[${e.mass}]`}
            </Text>
          </View>
          <View className="min-w-0 flex-1">
            <View className="mb-0.5 flex-row items-center gap-1.5">
              <View className="flex-shrink rounded-full px-2 py-0.5" style={{ backgroundColor: colors['tertiary-fixed'] }}>
                <Text variant="label-sm" weight="900" numberOfLines={1} className="uppercase" style={{ color: colors['on-tertiary-fixed-variant'] }}>
                  {CATEGORY_SINGULAR[e.category]}
                </Text>
              </View>
              {discovered ? <Icon name="star" size={16} color={game.yellow} /> : null}
            </View>
            <Text variant="headline-md" weight="900" numberOfLines={1}>
              {e.name}
              {latin ? ` (${latin})` : ''}
            </Text>
            <Text variant="body-sm" weight="700" className="text-on-surface-variant">
              {e.group === null ? 'f-block' : `Group ${e.group}`} · Period {e.period} · Block {e.block}
            </Text>
          </View>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={favorite ? `Remove ${e.name} from favourites` : `Add ${e.name} to favourites`}
          accessibilityState={{ selected: favorite }}
          onPress={() => {
            haptic.select();
            toggleFavorite(e.number);
          }}
          className="h-10 w-10 items-center justify-center rounded-xl"
          style={{ backgroundColor: colors['surface-container'], boxShadow: `0 2px 0 0 ${colors['outline-variant']}` }}
        >
          <Icon name="favorite" size={20} color={favorite ? colors.error : colors['on-surface-variant']} />
        </Pressable>
      </View>

      <View className="flex-row gap-2 pt-1">
        {[
          { label: 'Electrons', value: shells.join(', ') || '—' },
          { label: 'Density', value: density },
          { label: 'Oxidation', value: oxidationText(e.oxidationStates) },
        ].map((t) => (
          <View key={t.label} className="min-w-0 flex-1 rounded-xl p-2.5" style={{ backgroundColor: colors['surface-container-low'] }}>
            <Text variant="label-sm" className="text-on-surface-variant" style={{ fontSize: 11 }}>
              {t.label}
            </Text>
            <Text variant="label-lg" weight="800" adjustsFontSizeToFit numberOfLines={2} minimumFontScale={0.7}>
              {t.value}
            </Text>
          </View>
        ))}
      </View>

      <View className="flex-row items-start gap-space-sm rounded-2xl p-space-sm" style={{ backgroundColor: 'rgba(232,222,255,0.3)' }}>
        <View>
          <Image source={images.mascotAvatar} contentFit="contain" style={{ width: 44, height: 44, borderRadius: 22 }} accessibilityLabel="Ollie" />
          <View className="absolute -bottom-1 -right-1 h-4 w-4 items-center justify-center rounded-full" style={{ backgroundColor: colors['secondary-container'] }}>
            <Icon name="tips_and_updates" size={10} color={colors['on-secondary-container']} />
          </View>
        </View>
        <View className="min-w-0 flex-1">
          <View className="mb-0.5 flex-row items-center gap-1.5">
            <Text variant="label-sm" weight="900" className="uppercase" style={{ color: colors.tertiary }}>
              Professor Ollie
            </Text>
            <Text variant="label-sm" style={{ fontSize: 10, color: colors['on-surface-variant'] }}>
              Lab Director
            </Text>
          </View>
          <Text variant="body-sm" weight="600">
            “{e.description}”
          </Text>
        </View>
      </View>

      <View className="pt-space-xs">
        <TactileButton label={`Open ${e.name} Deep Dive`} leadingIcon="science" tone="tertiary" onPress={() => onOpen(e)} />
      </View>
    </View>
  );
}

export default function PeriodicTableScreen() {
  useToolUsed('periodic-table');
  const router = useRouter();
  const ready = useAfterFirstPaint();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const seen = useLabStore((s) => s.seenElements);
  const discovered = useMemo(() => new Set(seen), [seen]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<ElementCategory | 'all'>('all');
  const [picked, setPicked] = useState<ChemicalElement | null>(null);

  // The spotlight always shows an element: the one picked, else the one found last, else hydrogen.
  const spot = picked ?? getElement(seen[seen.length - 1] ?? 1) ?? ELEMENTS[0];

  const open = (e: ChemicalElement) => router.push({ pathname: '/study-tools/element', params: { number: String(e.number) } });
  const pick = (e: ChemicalElement) => {
    haptic.select();
    setPicked(e);
    // The spotlight is the last thing on the page: bring it into view.
    requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: true }));
  };

  const results = useMemo(() => searchElements(query).filter((e) => category === 'all' || e.category === category), [query, category]);
  const filtering = query.trim() !== '' || category !== 'all';
  const matches = useMemo(() => (filtering ? new Set(results.map((e) => e.number)) : null), [filtering, results]);
  const counts = useMemo(() => {
    const c = new Map<ElementCategory, number>();
    for (const e of ELEMENTS) c.set(e.category, (c.get(e.category) ?? 0) + 1);
    return c;
  }, []);

  const arcade = (
    <View className="flex-row items-center gap-0.5 rounded-full px-2 py-0.5" style={{ backgroundColor: colors['secondary-container'] }}>
      <Icon name="explore" size={13} color={colors['on-secondary-container']} />
      <Text variant="label-sm" weight="900" className="uppercase" style={{ color: colors['on-secondary-container'] }}>
        Arcade
      </Text>
    </View>
  );

  return (
    <ToolScreen
      title="Periodic Table"
      titleBadge={arcade}
      scrollRef={scrollRef}
      right={
        <>
          <IconButton icon="search" label="Open search" active={searchOpen} onPress={() => setSearchOpen((v) => !v)} />
          <Pressable accessibilityRole="button" accessibilityLabel="Open your profile" onPress={() => router.dismissTo('/(tabs)/profile')} hitSlop={6}>
            <Image source={images.mascotAvatar} contentFit="cover" style={{ width: 32, height: 32, borderRadius: 16 }} />
            <View className="absolute -bottom-1 -right-1 h-3.5 w-3.5 items-center justify-center rounded-full" style={{ backgroundColor: colors.secondary }}>
              <Icon name="bolt" size={9} color={colors['on-secondary']} />
            </View>
          </Pressable>
        </>
      }
    >
      <View className="gap-space-sm">
        {searchOpen ? (
          <View className="px-gutter">
            <SearchField value={query} onChangeText={setQuery} placeholder="Name, symbol or number" label="Search elements" />
          </View>
        ) : null}

        {query.trim() !== '' && results.length > 0 ? (
          <View className="gap-1.5 px-gutter">
            {results.slice(0, 6).map((e) => {
              const tint = ELEMENT_TINT[e.category];
              return (
                <Pressable
                  key={e.number}
                  accessibilityRole="button"
                  accessibilityLabel={`${e.name}, ${e.symbol}, atomic number ${e.number}`}
                  onPress={() => pick(e)}
                  className="min-h-[56px] flex-row items-center gap-3 rounded-xl bg-surface-container-lowest p-2"
                >
                  <View className="h-11 w-11 items-center justify-center rounded-lg" style={{ backgroundColor: tint.bg, boxShadow: `0 2px 0 0 ${tint.lip}` }}>
                    <Text weight="900" style={{ color: tint.sym, fontSize: 17 }}>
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
              );
            })}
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

        <View className="px-gutter pt-space-xs">
          <QuestCodex />
        </View>

        {/* Filter chips */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityLabel="Element categories. Tap one to filter the table." contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingTop: 4, paddingBottom: 8 }}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: category === 'all' }}
            accessibilityLabel={`All elements, ${ELEMENTS.length}`}
            onPress={() => setCategory('all')}
            className="flex-row items-center gap-1.5 rounded-full px-3.5 py-2"
            style={{ backgroundColor: category === 'all' ? colors.tertiary : colors['surface-container-lowest'], boxShadow: `0 3px 0 0 ${category === 'all' ? LIP : colors['surface-container-highest']}` }}
          >
            <View className="h-2 w-2 rounded-full" style={{ backgroundColor: category === 'all' ? '#ffffff' : colors.outline }} />
            <Text variant="label-md" style={{ color: category === 'all' ? colors['on-tertiary'] : colors['on-surface-variant'] }}>
              All ({ELEMENTS.length})
            </Text>
          </Pressable>
          {CATEGORY_ORDER.map((c) => {
            const selected = category === c;
            return (
              <Pressable
                key={c}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                accessibilityLabel={`${CATEGORY_LABEL[c]}, ${counts.get(c)} elements${selected ? ', selected' : ''}`}
                onPress={() => setCategory(selected ? 'all' : c)}
                className="flex-row items-center gap-1.5 rounded-full px-3 py-1.5"
                style={{ backgroundColor: selected ? colors.tertiary : colors['surface-container-lowest'], boxShadow: `0 3px 0 0 ${selected ? LIP : colors['surface-container-highest']}` }}
              >
                <View className="h-2 w-2 rounded-full" style={{ backgroundColor: selected ? '#ffffff' : ELEMENT_TINT[c].mass }} />
                <Text variant="label-md" style={{ color: selected ? colors['on-tertiary'] : colors['on-surface-variant'] }}>
                  {SHORT_LABEL[c]} ({counts.get(c)})
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {filtering ? (
          <View className="flex-row items-center justify-between px-gutter">
            <Text variant="label-md" weight="800" accessibilityLiveRegion="polite" className="text-on-surface-variant">
              {results.length} {results.length === 1 ? 'element matches' : 'elements match'}
            </Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Show all elements" onPress={() => { setQuery(''); setCategory('all'); }} hitSlop={8}>
              <Text variant="label-md" weight="800" className="text-primary">
                Show all
              </Text>
            </Pressable>
          </View>
        ) : null}

        {/* The table */}
        <View className="px-gutter">
          <View className="overflow-hidden rounded-2xl bg-surface-container-lowest p-space-sm" style={{ boxShadow: `0 4px 0 0 ${colors['surface-container-highest']}` }}>
            <View className="flex-row items-center justify-between px-1 pb-space-xs">
              <View className="flex-row items-center gap-1">
                <Icon name="swipe" size={17} color={colors['on-surface-variant']} />
                <Text variant="label-sm" className="text-on-surface-variant">
                  Swipe 18 Groups horizontally
                </Text>
              </View>
              <View className="flex-row items-center gap-2">
                <View className="flex-row items-center gap-1">
                  <Icon name="star" size={14} color={colors.secondary} />
                  <Text variant="label-sm" className="text-on-surface-variant">
                    Unlocked
                  </Text>
                </View>
                <View className="rounded px-2 py-0.5" style={{ backgroundColor: colors['surface-container'] }}>
                  <Text variant="label-sm" weight="800">
                    P1 – P7
                  </Text>
                </View>
              </View>
            </View>
            {ready ? (
              <PeriodicTable matches={matches} discovered={discovered} selected={spot.number} onSelect={pick} onPickSeries={(c) => setCategory(c)} />
            ) : (
              <View className="h-72 items-center justify-center gap-2" accessibilityLabel="Loading the periodic table">
                <ActivityIndicator color={colors.primary} />
                <Text variant="body-sm" className="text-on-surface-variant">
                  Loading the table…
                </Text>
              </View>
            )}
          </View>
        </View>

        <View className="px-gutter pb-space-lg pt-space-xs">
          <Spotlight element={spot} onOpen={open} />
        </View>
      </View>
    </ToolScreen>
  );
}
