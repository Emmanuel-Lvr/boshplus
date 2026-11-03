import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { BentoGrid, ContinueRow, LabCard } from '@/components/studytools/bento';
import { Chips, IconButton, SearchField, ToolScreen } from '@/components/studytools/parts';
import { ToolSearchResults, TryChips } from '@/components/studytools/ToolSearch';
import { Reveal } from '@/components/ui/motion';
import { ELEMENTS } from '@/studytools/chemistry/elements';
import { LANGUAGES } from '@/studytools/code/languages';
import { FORMULAS } from '@/studytools/formulas/data';
import { useLabStore } from '@/studytools/game/store';
import { useStudyToolsStore } from '@/studytools/store';
import { filterTools, getTool, TOOL_CATEGORIES, TOOLS, type ToolCategory, type ToolInfo } from '@/studytools/tools';
import { UNIT_CATEGORIES } from '@/studytools/units/data';
import { colors } from '@/theme';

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
      return `${LANGUAGES.length} languages run`;
    case 'room':
      return 'Quiz battles & focus';
  }
}

/**
 * The toolbox, as a bento grid: one search box (it also answers sums), the Lab card with rank, Daily Trial and quests, the tool
 * used last, then every tool as a tile showing a small preview of itself. Typing turns the page into grouped results.
 */
export default function StudyToolsHome() {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<ToolCategory | 'all'>('all');
  const recents = useStudyToolsStore((s) => s.recentTools);
  const saved = useStudyToolsStore((s) => s.history.length);
  const opened = useLabStore((s) => s.toolsOpened);

  const searching = query.trim() !== '';
  const resume = recents.map(getTool).find((t): t is ToolInfo => !!t);
  const inCategory = new Set(filterTools({ category }).map((t) => t.id));
  const categoryOptions = TOOL_CATEGORIES.map((c) => ({ id: c.id, label: `${c.label} · ${c.id === 'all' ? TOOLS.length : filterTools({ category: c.id }).length}` }));
  const open = (t: ToolInfo) => router.push(t.href);

  return (
    <ToolScreen title="Study Tools" fallback="/(tabs)/profile" right={<IconButton icon="military_tech" label="See all your progress" color={colors.tertiary} onPress={() => router.push('/study-tools/lab')} />}>
      <View className="gap-space-md px-gutter">
        <SearchField value={query} onChangeText={setQuery} placeholder="Search tools, or type a sum" label="Search tools" />

        {/* Ideas to search for: while searching, and for a student who has not used a tool yet. */}
        {searching || !resume ? <TryChips query={query} onPick={setQuery} /> : null}

        {searching ? (
          <ToolSearchResults query={query} onClear={() => setQuery('')} />
        ) : (
          <>
            <Reveal index={0}>
              <LabCard />
            </Reveal>

            {resume ? (
              <Reveal index={1}>
                <ContinueRow tool={resume} meta={metaFor(resume, saved)} onOpen={() => open(resume)} />
              </Reveal>
            ) : null}

            <Chips options={categoryOptions} value={category} onChange={setCategory} label="Tool categories" />

            <Reveal index={2}>
              <BentoGrid dimmed={(id) => !inCategory.has(id)} fresh={(id) => !opened.includes(id)} metaFor={(t) => metaFor(t, saved)} onOpen={open} />
            </Reveal>
          </>
        )}
      </View>
    </ToolScreen>
  );
}
