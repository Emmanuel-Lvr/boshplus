import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Image } from 'expo-image';
import { Pressable, ScrollView } from 'react-native';

import { images } from '@/assets';
import { Bar, Chip, Col, Grid, Hero, Ico, K, KCard, KPill, Ms, Rise, Row, SearchBox, Sect, T, kp, type Tone } from '@/components/kit';
import { useLab } from '@/components/studytools/lab';
import { ArtIcon, hasArt } from '@/components/ui/ArtIcon';
import { ToolScreen } from '@/components/studytools/parts';
import { ToolSearchResults, TryChips } from '@/components/studytools/ToolSearch';
import { haptic } from '@/lib/haptics';
import { ELEMENTS } from '@/studytools/chemistry/elements';
import { LANGUAGES } from '@/studytools/code/languages';
import { FORMULAS } from '@/studytools/formulas/data';
import { questsFinished } from '@/studytools/game/lab';
import { labRankArt } from '@/studytools/game/rank-art';
import { useLabStore } from '@/studytools/game/store';
import { useStudyToolsStore } from '@/studytools/store';
import { filterTools, getTool, TOOL_CATEGORIES, TOOLS, type ToolCategory, type ToolId, type ToolInfo } from '@/studytools/tools';
import { UNIT_CATEGORIES } from '@/studytools/units/data';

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
    case 'practical':
      return 'Chemistry & Physics';
  }
}

/** The colour each tool wears in the toolbox. */
const TOOL_TONE: Record<ToolId, Tone> = { calculator: 'blue', graph: 'violet', 'unit-converter': 'cyan', formulas: 'gold', 'periodic-table': 'pink', chemistry: 'lime', room: 'orange', code: 'blue', practical: 'mint' };
/** The order of the tiles: the calculator across the top, the six small tools, then BoshPlus Codes across the bottom. */
const TILE_ORDER: ToolId[] = ['graph', 'unit-converter', 'formulas', 'periodic-table', 'chemistry', 'room'];
/** One short line under each tool's name. */
const TOOL_LINE: Record<ToolId, string> = {
  calculator: 'Sums, powers, sin, cos, tan and logs.',
  graph: 'Plot, zoom, find roots.',
  'unit-converter': 'Science and everyday units.',
  formulas: 'For your subjects.',
  'periodic-table': `Collect all ${ELEMENTS.length}.`,
  chemistry: 'Molar mass, moles, balancing.',
  room: 'Quiz battles and focus.',
  code: 'Write code and run it. Python, JavaScript, web and more.',
  practical: 'Titrations, ion tests and circuits, marked by Ollie.',
};

/**
 * The toolbox: one search box (it also answers sums), the Lab card with rank, Daily Trial and quests, the tool used last,
 * then every tool as a tile. Typing turns the page into grouped results.
 */
export default function StudyToolsHome() {
  const router = useRouter();
  const p = kp();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<ToolCategory | 'all'>('all');
  const recents = useStudyToolsStore((s) => s.recentTools);
  const saved = useStudyToolsStore((s) => s.history.length);
  const opened = useLabStore((s) => s.toolsOpened);
  const { day, quests, rank } = useLab();
  const searching = query.trim() !== '';
  const resume = recents.map(getTool).find((t): t is ToolInfo => !!t);
  const inCategory = new Set(filterTools({ category }).map((t) => t.id));
  const open = (t: ToolInfo) => {
    haptic.tap();
    router.push(t.href);
  };
  const goLab = () => {
    haptic.tap();
    router.push('/study-tools/lab');
  };
  const toNext = rank.next ? Math.max(0, rank.next.at - rank.have) : 0;
  const finished = questsFinished(day, quests);
  const art = labRankArt(rank.rank.name);
  const glass = 'rgba(255,255,255,0.14)';
  const tool = (id: ToolId) => getTool(id)!;
  const dim = (id: ToolId) => (inCategory.has(id) ? 1 : 0.35);
  const a11y = (t: ToolInfo) => `${t.title}. ${t.description}${opened.includes(t.id) ? '' : ' New.'}${inCategory.has(t.id) ? '' : ' Not in this category.'}`;

  return (
    <ToolScreen
      title="Study Tools"
      fallback="/(tabs)/profile"
      right={
        <Pressable accessibilityRole="button" accessibilityLabel="Your Lab: rank, quests and badges" onPress={goLab} style={{ minHeight: 44, justifyContent: 'center', marginRight: 4 }}>
          <KPill lg tone="gold" icon="science" label="Your Lab" />
        </Pressable>
      }
    >
      <Col gap={16} style={{ paddingHorizontal: 16, paddingBottom: 32 }}>
        <SearchBox value={query} onChangeText={setQuery} placeholder="Search tools, or type a sum" accessibilityLabel="Search tools" returnKeyType="search" autoCorrect={false} />
        {/* Ideas to search for: while searching, and for a student who has not used a tool yet. */}
        {searching || !resume ? <TryChips query={query} onPick={setQuery} /> : null}
        {searching ? (
          <ToolSearchResults query={query} onClear={() => setQuery('')} />
        ) : (
          <>
            <Rise>
              <Pressable accessibilityRole="button" accessibilityLabel={`Your Lab. Rank: ${rank.rank.name}. ${rank.have} discoveries. ${rank.next ? `${toNext} more to reach ${rank.next.name}.` : 'The top rank.'}`} onPress={goLab}>
                <Hero style={{ gap: 12 }}>
                  <Row gap={12}>
                    <Image source={art ?? images.mascotAvatar} contentFit="contain" style={{ width: 64, height: 64 }} accessibilityIgnoresInvertColors />
                    <Col gap={2} f1>
                      <T k="tag" color={K.gold}>
                        Lab rank
                      </T>
                      <T k="h3" color="#fff" numberOfLines={1}>
                        {rank.rank.name}
                      </T>
                      <T k="sm" color="#c9ceff">
                        {rank.have} {rank.have === 1 ? 'discovery' : 'discoveries'}
                        {rank.next ? ` · ${toNext} more to reach ${rank.next.name}` : ' · the top rank'}
                      </T>
                    </Col>
                    <Ms name="chevron_right" color="#fff" />
                  </Row>
                  <Bar tone="gold" value={rank.pct} track="rgba(255,255,255,0.18)" />
                  <Row gap={8} wrap>
                    <KPill lg bg={glass} fg="#fff">
                      <Ms name={day.trialDone ? 'check_circle' : 'bolt'} fill size={18} color={K.gold} />
                      <T k="lbl" size={14} lh={18} color="#fff">
                        {day.trialDone ? 'Daily Trial done' : 'Daily Trial ready'}
                      </T>
                    </KPill>
                    <KPill lg bg={glass} fg="#fff">
                      <Ms name="flag" fill size={18} color={K.gold} />
                      <T k="lbl" size={14} lh={18} color="#fff">
                        {finished} of {quests.length} quests
                      </T>
                    </KPill>
                  </Row>
                </Hero>
              </Pressable>
            </Rise>

            {resume ? (
              <KCard tight onPress={() => open(resume)} accessibilityRole="button" accessibilityLabel={`Continue where you left off: ${resume.title}`}>
                <Row gap={12}>
                  {hasArt(resume.id) ? <ArtIcon name={resume.id} size={48} /> : <Ico icon={resume.icon} tone={TOOL_TONE[resume.id]} />}
                  <Col f1>
                    <T k="tag" color={p.sub}>
                      Continue
                    </T>
                    <T k="b" w="800" numberOfLines={1}>
                      {resume.title}
                    </T>
                    <T k="sm" color={p.sub} numberOfLines={1}>
                      {metaFor(resume, saved)}
                    </T>
                  </Col>
                  <Ms name="chevron_right" color={p.mute} />
                </Row>
              </KCard>
            ) : null}

            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingBottom: 4 }} accessibilityRole="toolbar" accessibilityLabel="Tool categories">
              {TOOL_CATEGORIES.map((c) => (
                <Chip key={c.id} label={c.id === 'all' ? 'All tools' : c.label} on={category === c.id} onPress={() => setCategory(c.id)} />
              ))}
            </ScrollView>

            <Col gap={10}>
              <Sect
                title="Your Toolbox"
                right={
                  <T k="tag" color={p.sub}>
                    {category === 'all' ? TOOLS.length : inCategory.size} tools
                  </T>
                }
              />
              <KCard tight onPress={() => open(tool('calculator'))} accessibilityRole="button" accessibilityLabel={a11y(tool('calculator'))} style={{ opacity: dim('calculator') }}>
                <Row gap={12}>
                  <ArtIcon name="calculator" size={60} />
                  <Col f1>
                    <T k="b" w="800">
                      {tool('calculator').title}
                    </T>
                    <T k="sm" color={p.sub}>
                      {TOOL_LINE.calculator}
                    </T>
                  </Col>
                  <Ms name="chevron_right" color={p.mute} />
                </Row>
              </KCard>
              <Grid cols={2} gap={12}>
                {TILE_ORDER.map((id) => {
                  const t = tool(id);
                  return (
                    <KCard key={id} tight onPress={() => open(t)} accessibilityRole="button" accessibilityLabel={a11y(t)} style={{ flex: 1, minHeight: 132, gap: 8, justifyContent: 'space-between', opacity: dim(id) }}>
                      <Row between top>
                        {hasArt(id) ? <ArtIcon name={id} size={52} /> : <Ico icon={id === 'room' ? 'timer' : t.icon} tone={TOOL_TONE[id]} />}
                        {opened.includes(id) ? null : <KPill tone="gold" label="NEW" />}
                      </Row>
                      <Col gap={2}>
                        <T k="b" w="800" numberOfLines={1}>
                          {t.title}
                        </T>
                        {/* Room for two lines on every tile, so the two titles in a row line up. */}
                        <T k="sm" color={p.sub} numberOfLines={2} style={{ minHeight: 36 }}>
                          {TOOL_LINE[id]}
                        </T>
                      </Col>
                    </KCard>
                  );
                })}
              </Grid>
              <KCard tight onPress={() => open(tool('practical'))} accessibilityRole="button" accessibilityLabel={a11y(tool('practical'))} style={{ opacity: dim('practical') }}>
                <Row gap={12}>
                  <ArtIcon name="practical" size={60} />
                  <Col f1>
                    <Row gap={6}>
                      <T k="b" w="800" style={{ flexShrink: 1 }} numberOfLines={1}>
                        {tool('practical').title}
                      </T>
                      {opened.includes('practical') ? null : <KPill tone="gold" label="NEW" />}
                    </Row>
                    <T k="sm" color={p.sub}>
                      {TOOL_LINE.practical}
                    </T>
                  </Col>
                  <Ms name="chevron_right" color={p.mute} />
                </Row>
              </KCard>
              <KCard tight bg={K.ink} borderColor={K.ink} lipColor="#000" onPress={() => open(tool('code'))} accessibilityRole="button" accessibilityLabel={a11y(tool('code'))} style={{ opacity: dim('code') }}>
                <Row gap={12}>
                  <Image source={images.coding} contentFit="contain" style={{ width: 64, height: 64 }} accessibilityIgnoresInvertColors />
                  <Col f1>
                    <T k="b" w="800" color="#fff">
                      {tool('code').title}
                    </T>
                    <T k="sm" color="#c9ceff">
                      {TOOL_LINE.code}
                    </T>
                  </Col>
                  <Ms name="chevron_right" color="#fff" />
                </Row>
              </KCard>
            </Col>

            <KCard tight bg={p.violetBg} borderColor={K.violet} lipColor={K.violet} onPress={() => router.push('/tutor')} accessibilityRole="button" accessibilityLabel="Not sure which tool? Tell Professor Ollie the question and he will pick one.">
              <Row gap={12}>
                <Image source={images.tutorAvatar} contentFit="contain" style={{ width: 44, height: 44 }} accessibilityIgnoresInvertColors />
                <Col f1>
                  <T k="b" w="800" color={p.violetInk}>
                    Not sure which tool?
                  </T>
                  <T k="sm" color={p.sub}>
                    Tell me the question and I will pick one.
                  </T>
                </Col>
                <Ms name="arrow_forward" color={p.violetInk} />
              </Row>
            </KCard>
          </>
        )}
      </Col>
    </ToolScreen>
  );
}
