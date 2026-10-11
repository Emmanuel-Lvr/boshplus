import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { LabHero, QuestStrip } from '@/components/studytools/lab';
import { QuickCalc } from '@/components/studytools/QuickCalc';
import { Chips, EmptyState, SearchField, ToolScreen } from '@/components/studytools/parts';
import { ResumeCard, ToolCard, ToolChip } from '@/components/studytools/ToolCard';
import { TactileButton } from '@/components/ui/TactileButton';
import { Reveal } from '@/components/ui/motion';
import { Text } from '@/components/ui/Text';
import { ELEMENTS } from '@/studytools/chemistry/elements';
import { FORMULAS } from '@/studytools/formulas/data';
import { useLabStore } from '@/studytools/game/store';
import { useStudyToolsStore } from '@/studytools/store';
import { filterTools, getTool, TOOL_CATEGORIES, TOOLS, type ToolCategory, type ToolInfo } from '@/studytools/tools';
import { LANGUAGES } from '@/studytools/code/languages';
import { UNIT_CATEGORIES } from '@/studytools/units/data';

/** Languages the playground can run. */
const RUNNABLE = LANGUAGES.length;

/** Two to a row, so the cards in a row are always the same height. */
const pairs = <T,>(list: readonly T[]): T[][] => Array.from({ length: Math.ceil(list.length / 2) }, (_, i) => list.slice(i * 2, i * 2 + 2));

/** What to type to try the search, each one a real match. */
const TRY_SEARCHES = ['molar mass', 'quadratic', 'celsius', 'ohm', 'plot'];

/** One true fact about a tool, from the data behind it: no invented numbers. */
function metaFor(tool: ToolInfo, saved: number): string {
  switch (tool.id) {
    case 'calculator':
      return saved > 0 ? `${saved} saved` : 'Basic & scientific';
    case 'periodic-table':
      return `${ELEMENTS.length} elements`;
    case 'unit-converter':
      return `${UNIT_CATEGORIES.length} categories`;
    case 'formulas':
      return `${FORMULAS.length} formulas`;
    case 'graph':
      return 'Up to 6 functions';
    case 'chemistry':
      return '3 calculators';
    case 'code':
      return `${RUNNABLE} languages run`;
    case 'room':
      return 'Up to 8 friends';
  }
}

/** The toolbox: every Study Tool in one place, searchable and filterable. */
export default function StudyToolsHome() {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<ToolCategory | 'all'>('all');
  const favorites = useStudyToolsStore((s) => s.favoriteTools);
  const recents = useStudyToolsStore((s) => s.recentTools);
  const saved = useStudyToolsStore((s) => s.history.length);
  const toggleFavorite = useStudyToolsStore((s) => s.toggleFavoriteTool);
  const opened = useLabStore((s) => s.toolsOpened);

  const tools = useMemo(() => filterTools({ query, category }), [query, category]);
  const searching = query.trim() !== '' || category !== 'all';
  const resume = recents.map(getTool).find((t): t is ToolInfo => !!t);
  const favoriteTools = favorites.map(getTool).filter((t): t is ToolInfo => !!t);
  const otherRecents = recents.slice(1).filter((id) => !favorites.includes(id)).map(getTool).filter((t): t is ToolInfo => !!t);
  const categoryOptions = TOOL_CATEGORIES.map((c) => ({ id: c.id, label: `${c.label} · ${c.id === 'all' ? TOOLS.length : filterTools({ category: c.id }).length}` }));

  const open = (t: ToolInfo) => router.push(t.href);
  const reset = () => {
    setQuery('');
    setCategory('all');
  };

  return (
    <ToolScreen title="Study Tools" subtitle="Your academic toolkit, all in one place." fallback="/(tabs)/profile">
      <View className="gap-space-md px-gutter">
        <SearchField value={query} onChangeText={setQuery} placeholder="Search calculators, formulas, and tools..." label="Search tools" />

        {/* Suggestions are for someone who has not used the tools yet: once there is somewhere to continue from, they are noise. */}
        {query.trim() === '' && !resume && favoriteTools.length === 0 ? (
          <View className="flex-row flex-wrap items-center gap-1.5" accessibilityLabel="Try searching for">
            <Text variant="label-sm" weight="800" className="text-on-surface-variant">
              Try:
            </Text>
            {TRY_SEARCHES.map((s) => (
              <Pressable key={s} accessibilityRole="button" accessibilityLabel={`Search for ${s}`} onPress={() => setQuery(s)} className="min-h-[32px] justify-center rounded-full bg-surface-container px-2.5">
                <Text variant="label-sm" weight="800" className="text-on-surface-variant">
                  {s}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        {/* The game around the tools: rank, streak and today's trial, then the day's quests. They step aside while searching. */}
        {!searching ? (
          <Reveal index={0}>
            <LabHero />
          </Reveal>
        ) : null}
        {!searching ? (
          <Reveal index={1}>
            <QuestStrip />
          </Reveal>
        ) : null}

        {!searching && resume ? <ResumeCard tool={resume} meta={metaFor(resume, saved)} onOpen={() => open(resume)} /> : null}

        {!searching ? <QuickCalc /> : null}

        <Chips options={categoryOptions} value={category} onChange={setCategory} label="Tool categories" />

        {!searching && (favoriteTools.length > 0 || otherRecents.length > 0) ? (
          <View className="gap-space-xs">
            <Text variant="label-md" weight="800" className="uppercase tracking-wider text-on-surface-variant">
              {favoriteTools.length > 0 ? 'Favourites' : 'Recently used'}
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingBottom: 3, paddingHorizontal: 16 }} style={{ marginHorizontal: -16 }}>
              {(favoriteTools.length > 0 ? favoriteTools : otherRecents).map((t) => (
                <ToolChip key={t.id} tool={t} onOpen={() => open(t)} />
              ))}
            </ScrollView>
            {favoriteTools.length > 0 && otherRecents.length > 0 ? (
              <>
                <Text variant="label-md" weight="800" className="mt-1 uppercase tracking-wider text-on-surface-variant">
                  Recently used
                </Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingBottom: 3, paddingHorizontal: 16 }} style={{ marginHorizontal: -16 }}>
                  {otherRecents.map((t) => (
                    <ToolChip key={t.id} tool={t} onOpen={() => open(t)} />
                  ))}
                </ScrollView>
              </>
            ) : null}
          </View>
        ) : null}

        <View className="flex-row items-center justify-between">
          <Text variant="label-md" weight="800" accessibilityLiveRegion="polite" className="uppercase tracking-wider text-on-surface-variant">
            {searching ? `${tools.length} ${tools.length === 1 ? 'tool' : 'tools'} found` : `All tools · ${tools.length}`}
          </Text>
          {searching ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Clear search and filters" onPress={reset} hitSlop={8}>
              <Text variant="label-md" weight="800" className="text-primary">
                Clear
              </Text>
            </Pressable>
          ) : null}
        </View>

        {tools.length === 0 ? (
          <EmptyState
            icon="search_off"
            title="No tools match"
            body={`Nothing found for "${query.trim()}"${category !== 'all' ? ` in ${TOOL_CATEGORIES.find((c) => c.id === category)?.label}` : ''}. Try another word or clear the search.`}
            action={<TactileButton label="Clear search" tone="soft" size="sm" onPress={reset} />}
          />
        ) : (
          <View className="gap-space-sm" accessibilityLabel={`${tools.length} tools`}>
            {pairs(tools).map((pair, row) => (
              <View key={pair[0].id} className="flex-row items-stretch gap-space-sm">
                {pair.map((tool, col) => (
                  <View key={tool.id} className="flex-1">
                    <Reveal index={row * 2 + col} style={{ flex: 1 }}>
                      <ToolCard tool={tool} meta={metaFor(tool, saved)} favorite={favorites.includes(tool.id)} fresh={!opened.includes(tool.id)} onOpen={() => open(tool)} onToggleFavorite={() => toggleFavorite(tool.id)} />
                    </Reveal>
                  </View>
                ))}
                {pair.length === 1 ? <View className="flex-1" /> : null}
              </View>
            ))}
          </View>
        )}
      </View>
    </ToolScreen>
  );
}
