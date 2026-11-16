import { useRouter } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View, type ScrollViewInstance } from 'react-native';

import { Bar, Btn, Chip, Col, Hero, IconBtn, Ico, K, KCard, KPill, LinkBtn, List, Ms, Row, RowI, SearchBox, T, kp, tint } from '@/components/kit';
import { ELEMENT_TONE } from '@/components/studytools/elementColors';
import { PeriodicTable } from '@/components/studytools/PeriodicTable';
import { EmptyState, ToolScreen, useAfterFirstPaint, useToolUsed } from '@/components/studytools/parts';
import { haptic } from '@/lib/haptics';
import { dayKey } from '@/lib/progress';
import { CATEGORY_LABEL, CATEGORY_ORDER, CATEGORY_SINGULAR, ELEMENTS, LATIN_NAME, getElement, type ChemicalElement, type ElementCategory } from '@/studytools/chemistry/elements';
import { searchElements } from '@/studytools/chemistry/search';
import { shellsFor } from '@/studytools/chemistry/shells';
import { BADGES, DISCOVERY_XP, dayFor, questCount, questsFor } from '@/studytools/game/lab';
import { labStateOf, useLabStore } from '@/studytools/game/store';
import { useStudyToolsStore } from '@/studytools/store';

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

/** The collection card: how many elements are found, and today's element quest. */
function QuestCodex() {
  const store = useLabStore();
  const state = labStateOf(store);
  const today = dayKey();
  const day = dayFor(state, today);
  const found = state.seenElements.length;
  const quest = questsFor(today).find((q) => q.id === 'element');
  const hunter = BADGES.find((b) => b.id === 'element-hunter');
  const toBadge = hunter && state.badges[hunter.id] === undefined ? Math.max(0, hunter.need - found) : 0;
  const lines = [quest ? (questCount(day, quest) >= quest.target ? `Quest done: ${quest.title.toLowerCase()}.` : `Today’s quest: ${quest.title.toLowerCase()} (${questCount(day, quest)} of ${quest.target}).`) : 'Each element you open counts once.', toBadge > 0 && hunter ? `${toBadge} more for the ${hunter.title} badge.` : ''].filter(Boolean);
  return (
    <Hero style={{ gap: 10 }}>
      <Row gap={12}>
        <Ico size="lg" icon="auto_stories" iconSize={28} bg="rgba(255,255,255,0.14)" fg={K.gold} />
        <Col gap={2} f1>
          <T k="tag" color={K.gold}>
            Quest Codex
          </T>
          <T k="h2" color="#fff">
            {found} of {ELEMENTS.length} elements
          </T>
        </Col>
        <KPill xp label={`+${DISCOVERY_XP} XP`} accessibilityLabel={`Each new element gives ${DISCOVERY_XP} XP`} />
      </Row>
      <Bar tone="gold" value={Math.max((found / ELEMENTS.length) * 100, found > 0 ? 2 : 0)} track="rgba(255,255,255,0.18)" />
      <T k="sm" color="#c9ceff">
        {lines.join(' ')}
      </T>
    </Hero>
  );
}

function Spotlight({ element, onOpen }: { element: ChemicalElement; onOpen: (e: ChemicalElement) => void }) {
  const e = element;
  const p = kp();
  const discovered = useLabStore((st) => st.seenElements.includes(e.number));
  const favorite = useStudyToolsStore((st) => st.favoriteElements.includes(e.number));
  const toggleFavorite = useStudyToolsStore((st) => st.toggleFavoriteElement);
  const latin = LATIN_NAME[e.number];
  const c = tint(ELEMENT_TONE[e.category]);
  return (
    <KCard sel style={{ gap: 12 }}>
      <Row gap={12}>
        <View style={{ width: 72, height: 72, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: c.bg }}>
          <T k="tag" color={c.fg}>
            {e.number}
          </T>
          <T k="h1" color={c.fg} allowFontScaling={false}>
            {e.symbol}
          </T>
        </View>
        <Col gap={4} f1>
          <T k="tag" color={c.fg}>
            {CATEGORY_SINGULAR[e.category]}
          </T>
          <T k="h3" numberOfLines={1}>
            {e.name}
            {latin ? ` (${latin})` : ''}
          </T>
          <T k="sm" color={p.sub}>
            {e.group === null ? 'f-block' : `Group ${e.group}`} · Period {e.period} · Atomic mass {e.massKind === 'standard' ? e.mass : `[${e.mass}]`}
          </T>
        </Col>
        <IconBtn
          icon="bookmark"
          fill={favorite}
          color={favorite ? p.goldInk : p.mute}
          label={favorite ? `Remove ${e.name} from favourites` : `Add ${e.name} to favourites`}
          onPress={() => {
            haptic.select();
            toggleFavorite(e.number);
          }}
        />
      </Row>
      <Row gap={8} wrap>
        {discovered ? <KPill upper tone="gold" icon="star" label="Unlocked" /> : <KPill upper tone="grey" icon="lock" iconFill={false} label="Not unlocked yet" />}
        <KPill upper tone="grey" label={`Shells ${shellsFor(e.number).join(', ') || '—'}`} />
      </Row>
      <Btn tone="gold" label={`Open ${e.name} Deep Dive${discovered ? '' : ` (+${DISCOVERY_XP} XP)`}`} onPress={() => onOpen(e)} />
    </KCard>
  );
}

export default function PeriodicTableScreen() {
  useToolUsed('periodic-table');
  const router = useRouter();
  const p = kp();
  const ready = useAfterFirstPaint();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const seen = useLabStore((st) => st.seenElements);
  const discovered = useMemo(() => new Set(seen), [seen]);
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
  const clear = () => {
    setQuery('');
    setCategory('all');
  };

  return (
    <ToolScreen title="Periodic Table" subtitle="Tap an element to unlock it" scrollRef={scrollRef}>
      <Col gap={16} style={{ paddingHorizontal: 16, paddingBottom: 32 }}>
        <QuestCodex />

        <SearchBox value={query} onChangeText={setQuery} placeholder="Name, symbol or number" accessibilityLabel="Search elements" autoCorrect={false} autoCapitalize="none" />

        {query.trim() !== '' && results.length > 0 ? (
          <List>
            {results.slice(0, 6).map((e, i, list) => {
              const c = tint(ELEMENT_TONE[e.category]);
              return (
                <RowI key={e.number} last={i === list.length - 1} onPress={() => pick(e)} accessibilityRole="button" accessibilityLabel={`${e.name}, ${e.symbol}, atomic number ${e.number}`}>
                  <Ico size="sm" bg={c.bg}>
                    <T k="lbl" color={c.fg}>
                      {e.symbol}
                    </T>
                  </Ico>
                  <Col f1>
                    <T k="b" w="800">
                      {e.name}
                    </T>
                    <T k="sm" color={p.sub}>
                      No. {e.number} · {CATEGORY_LABEL[e.category]}
                    </T>
                  </Col>
                </RowI>
              );
            })}
          </List>
        ) : null}

        {filtering && results.length === 0 ? (
          <EmptyState icon="search_off" title="No element found" body={`Nothing matches "${query.trim()}". Try a name like "iron", a symbol like "Fe", or an atomic number from 1 to 118.`} action={<Btn sm tone="soft" label="Show all elements" onPress={clear} />} />
        ) : null}

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingBottom: 4 }} accessibilityRole="toolbar" accessibilityLabel="Category">
          <Chip label="All" on={category === 'all'} onPress={() => setCategory('all')} />
          {CATEGORY_ORDER.map((c) => (
            <Pressable
              key={c}
              accessibilityRole="button"
              accessibilityState={{ selected: category === c }}
              accessibilityLabel={`${CATEGORY_LABEL[c]}${category === c ? ', selected' : ''}`}
              onPress={() => setCategory(category === c ? 'all' : c)}
              style={{ height: 44, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1.5, borderColor: category === c ? K.blue : p.line, backgroundColor: category === c ? p.tint : p.card, boxShadow: `0 3px 0 0 ${category === c ? K.blue : p.line}`, flexDirection: 'row', alignItems: 'center', gap: 6 }}
            >
              <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: tint(ELEMENT_TONE[c]).fg }} />
              <T k="lbl" size={14} lh={18} color={category === c ? p.onTint : p.text}>
                {SHORT_LABEL[c]}
              </T>
            </Pressable>
          ))}
        </ScrollView>

        {filtering && results.length > 0 ? (
          <Row between>
            <T k="sm" w="800" color={p.sub} accessibilityLiveRegion="polite">
              {results.length} {results.length === 1 ? 'element matches' : 'elements match'}
            </T>
            <LinkBtn label="Show all" onPress={clear} />
          </Row>
        ) : null}

        <Col gap={6}>
          {ready ? (
            <PeriodicTable matches={matches} discovered={discovered} selected={spot.number} onSelect={pick} onPickSeries={(c) => setCategory(c)} />
          ) : (
            <View style={{ height: 288, alignItems: 'center', justifyContent: 'center', gap: 8 }} accessibilityLabel="Loading the periodic table">
              <ActivityIndicator color={K.blue} />
              <T k="sm" color={p.sub}>
                Loading the table…
              </T>
            </View>
          )}
          <Row between>
            <Row gap={6}>
              <Ms name="swipe" size={18} color={p.sub} />
              <T k="sm" color={p.sub}>
                Swipe 18 Groups horizontally
              </T>
            </Row>
            <Row gap={6}>
              <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: K.gold, borderWidth: 1.5, borderColor: '#5c4500' }} />
              <T k="sm" color={p.sub}>
                Unlocked
              </T>
            </Row>
          </Row>
        </Col>

        <Spotlight element={spot} onOpen={open} />
      </Col>
    </ToolScreen>
  );
}
