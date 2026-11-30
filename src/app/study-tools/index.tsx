import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Image } from 'expo-image';
import { Pressable, View } from 'react-native';

import { images } from '@/assets';
import { Col, Ico, K, KCard, List, Ms, Row, RowI, SearchBox, Sect, T, kp, type Tone } from '@/components/kit';
import { useLab } from '@/components/studytools/lab';
import { ArtIcon, hasArt } from '@/components/ui/ArtIcon';
import { ToolScreen } from '@/components/studytools/parts';
import { ToolSearchResults, TryChips } from '@/components/studytools/ToolSearch';
import { haptic } from '@/lib/haptics';
import { CATALOGUE, findPractical } from '@/lab/catalogue';
import { usePracticalStore } from '@/lab/store';
import { ELEMENTS } from '@/studytools/chemistry/elements';
import { LANGUAGES } from '@/studytools/code/languages';
import { FORMULAS } from '@/studytools/formulas/data';
import { labRankArt } from '@/studytools/game/rank-art';
import { useLabStore } from '@/studytools/game/store';
import { useStudyToolsStore } from '@/studytools/store';
import { getTool, type ToolId, type ToolInfo } from '@/studytools/tools';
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

/** The four things a student most often comes here for (board "Study Tools", "What Do You Need?"). */
const INTENTS: { id: ToolId; title: string; note: string; bg: 'tint' | 'goldBg' | 'mintBg' | 'violetBg' }[] = [
  { id: 'calculator', title: 'Work out a sum', note: 'Scientific calculator', bg: 'tint' },
  { id: 'formulas', title: 'Find a formula', note: `${FORMULAS.length} formulas`, bg: 'goldBg' },
  { id: 'graph', title: 'Plot a graph', note: 'Plot, zoom, find roots', bg: 'mintBg' },
  { id: 'room', title: 'Focus with friends', note: 'A shared study timer', bg: 'violetBg' },
];

/** Every tool, in three groups; the Practical Lab has its own card above. */
const GROUPS: { name: string; ids: ToolId[] }[] = [
  { name: 'MATHS', ids: ['calculator', 'graph', 'unit-converter', 'formulas'] },
  { name: 'SCIENCE', ids: ['periodic-table', 'chemistry'] },
  { name: 'CODE AND FOCUS', ids: ['code', 'room'] },
];

/**
 * The toolbox (board "Study Tools"): one search box (it also answers sums), four tiles for what students come for most, the
 * Practical Lab, and every tool in groups with a red dot on the ones not opened yet. The Lab rank sits in the header.
 * Typing turns the page into grouped results.
 */
export default function StudyToolsHome() {
  const router = useRouter();
  const p = kp();
  const [query, setQuery] = useState('');
  const recents = useStudyToolsStore((s) => s.recentTools);
  const saved = useStudyToolsStore((s) => s.history.length);
  const opened = useLabStore((s) => s.toolsOpened);
  const lastPractical = usePracticalStore((s) => s.lastOpened);
  const { rank } = useLab();
  const searching = query.trim() !== '';
  const resume = recents.map(getTool).find((t): t is ToolInfo => !!t && t.id !== 'practical');
  const continuePractical = lastPractical ? findPractical(lastPractical.id) : undefined;
  const open = (t: ToolInfo) => {
    haptic.tap();
    router.push(t.href);
  };
  const art = labRankArt(rank.rank.name);
  const tool = (id: ToolId) => getTool(id)!;
  const a11y = (t: ToolInfo) => `${t.title}. ${t.description}${opened.includes(t.id) ? '' : ' Not opened yet.'}`;

  return (
    <ToolScreen
      title="Study Tools"
      fallback="/(tabs)/profile"
      right={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Your Lab: rank, quests and badges"
          onPress={() => {
            haptic.tap();
            router.push('/study-tools/lab');
          }}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingLeft: 4, paddingRight: 12, marginRight: 4, borderRadius: 999, backgroundColor: p.goldBg }}
        >
          <Image source={art ?? images.mascotAvatar} contentFit="contain" style={{ width: 30, height: 30 }} accessibilityIgnoresInvertColors />
          <T k="lbl" w="900" color={p.goldInk} numberOfLines={1}>
            {rank.rank.name}
          </T>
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
            {resume ? (
              <KCard tight onPress={() => open(resume)} accessibilityRole="button" accessibilityLabel={`Continue where you left off: ${resume.title}`}>
                <Row gap={12}>
                  {hasArt(resume.id) ? <ArtIcon name={resume.id} size={40} /> : <Ico icon={resume.icon} tone={TOOL_TONE[resume.id]} />}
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

            <Col gap={10}>
              <T k="h3" accessibilityRole="header">
                What Do You Need?
              </T>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                {INTENTS.map((it) => (
                  <View key={it.id} style={{ width: '48.5%' }}>
                    <KCard tight bg={p[it.bg]} borderColor={p[it.bg]} onPress={() => open(tool(it.id))} accessibilityRole="button" accessibilityLabel={`${it.title}: ${it.note}`} style={{ gap: 6, minHeight: 132 }}>
                      {hasArt(it.id) ? <ArtIcon name={it.id} size={48} /> : <Ico icon={tool(it.id).icon} tone={TOOL_TONE[it.id]} />}
                      <T k="b" w="900" lh={20}>
                        {it.title}
                      </T>
                      <T k="sm" color={p.sub} numberOfLines={2}>
                        {it.note}
                      </T>
                    </KCard>
                  </View>
                ))}
              </View>
            </Col>

            <KCard tight onPress={() => (continuePractical ? router.push(continuePractical.href) : open(tool('practical')))} accessibilityRole="button" accessibilityLabel={`${a11y(tool('practical'))}${continuePractical ? ` Continue: ${continuePractical.title}.` : ''}`}>
              <Row gap={12}>
                <ArtIcon name="practical" size={56} />
                <Col f1>
                  <T k="tag" color={p.primary}>
                    PRACTICAL LAB
                  </T>
                  <T k="b" w="900">{`${CATALOGUE.length} practicals for Form 5 and Upper Sixth`}</T>
                  <T k="sm" color={p.sub} numberOfLines={1}>
                    {continuePractical ? `Continue: ${continuePractical.title}` : TOOL_LINE.practical}
                  </T>
                </Col>
                <Ms name="chevron_right" color={p.mute} />
              </Row>
            </KCard>

            <Col gap={12}>
              <Sect title="All Tools" />
              {GROUPS.map((g) => (
                <Col key={g.name} gap={8}>
                  <T k="tag" color={p.sub}>
                    {g.name}
                  </T>
                  <List>
                    {g.ids.map((id, i) => {
                      const t = tool(id);
                      const fresh = !opened.includes(id);
                      return (
                        <RowI key={id} last={i === g.ids.length - 1} onPress={() => open(t)} accessibilityLabel={a11y(t)}>
                          {hasArt(id) ? <ArtIcon name={id} size={40} /> : <Ico size="sm" icon={id === 'room' ? 'timer' : t.icon} tone={TOOL_TONE[id]} />}
                          <Col f1>
                            <T w="800" numberOfLines={1}>
                              {t.title}
                            </T>
                            <T k="sm" color={p.sub} numberOfLines={1}>
                              {TOOL_LINE[id]}
                            </T>
                          </Col>
                          {fresh ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: K.rose }} /> : null}
                          <Ms name="chevron_right" color={p.mute} />
                        </RowI>
                      );
                    })}
                  </List>
                </Col>
              ))}
              <T k="sm" color={p.sub}>
                A red dot marks a tool you have not opened yet.
              </T>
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
