import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Image } from 'expo-image';
import { Alert, ScrollView, Text as RNText, View } from 'react-native';

import { images } from '@/assets';
import { MONO } from '@/components/code/CodeEditor';
import { ActionMenu, LanguageLogo, languageInk, type MenuItem } from '@/components/code/parts';
import { Bar, Bob, Col, Grid, IconBtn, Ico, K, KCard, KPill, LinkBtn, List, Ms, Rise, Row, RowI, Sect, T, kp } from '@/components/kit';
import { Chips, ToolScreen, useToolUsed } from '@/components/studytools/parts';
import { haptic } from '@/lib/haptics';
import { EXAMPLES, starterFor, type Example } from '@/studytools/code/examples';
import { getLanguage, LANGUAGES, type LanguageId } from '@/studytools/code/languages';
import { useChallengeStore } from '@/studytools/code/challengeStore';
import { CHALLENGES } from '@/studytools/code/challenges';
import { MAX_PROGRAMS, sortedPrograms, useCodeStore, type Program } from '@/studytools/code/store';
import { ArtIcon } from '@/components/ui/ArtIcon';

const ago = (at: number): string => {
  const m = Math.max(0, Math.round((Date.now() - at) / 60000));
  if (m < 1) return 'Just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return d === 1 ? 'Yesterday' : `${d} days ago`;
};

/**
 * A one-line, plain-text peek at a program, to recognise it by: for a web page its title or heading, otherwise the first line
 * of code that is not a comment or blank.
 */
const peek = (p: Program): string => {
  const first = p.files[0]?.content ?? '';
  if (p.language === 'web') {
    const named = /<title>\s*([^<]+?)\s*<\/title>/i.exec(first) ?? /<h1[^>]*>\s*([^<]+?)\s*<\/h1>/i.exec(first);
    if (named) return named[1].slice(0, 60);
  }
  const lines = first.split('\n');
  const meaningful = (l: string) => l.trim() !== '' && !/^\s*(#|\/\/|\/\*|\*|--|<!|<\/?html|<\/?head|<meta)/i.test(l);
  if (p.language === 'c' || p.language === 'cpp') {
    // Headers and `using namespace std;` say nothing about the program: show the first line of what it does.
    const at = lines.findIndex((l) => /\bmain\s*\(/.test(l));
    const body = at === -1 ? undefined : lines.slice(at + 1).find((l) => meaningful(l) && l.trim() !== '{' && l.trim() !== '}');
    if (body) return body.trim().slice(0, 60);
  }
  const line = lines.find((l) => meaningful(l) && !/^\s*(using\s+namespace|import\s)/.test(l));
  return (line ?? '').trim().slice(0, 60);
};

/** Ollie's tips: all true of this screen and of programming, one per day. */
const TIPS = [
  'Code runs one line at a time, from the top to the bottom. Read your program in that order to find a bug.',
  'When something goes wrong, the error names a line. Tap Fix line to jump straight to it.',
  'A program is like a recipe: small, clear steps in the right order.',
  'Run your code often. A small change is easy to check, a big one is hard to untangle.',
  'Give things names that say what they hold. total_marks tells you more than x.',
  'Stuck? Tap Ollie in the editor and ask for a hint instead of starting again.',
  'Python cares about the spaces at the start of a line. Keep them the same inside a block.',
];

type ExampleFilter = 'all' | LanguageId;
type ProgramSort = 'recent' | 'name' | 'language';
const SORT_LABEL: Record<ProgramSort, string> = { recent: 'recent', name: 'name', language: 'language' };
const SHOWN_PROGRAMS = 4;

/** The home of BoshPlus Codes: one clear next step, then new programs, your programs, and examples. */
export default function CodePlaygroundHome() {
  const router = useRouter();
  useToolUsed('code');
  const programs = useCodeStore((s) => s.programs);
  const create = useCodeStore((s) => s.create);
  const remove = useCodeStore((s) => s.remove);
  const mine = useMemo(() => sortedPrograms(programs), [programs]);
  const solvedChallenges = useChallengeStore((s) => s.solved);
  const challengesDone = CHALLENGES.filter((c) => solvedChallenges[c.id] !== undefined).length;
  const [filter, setFilter] = useState<ExampleFilter>('all');
  const [showAll, setShowAll] = useState(false);
  const [sort, setSort] = useState<ProgramSort>('recent');
  const [sortOpen, setSortOpen] = useState(false);

  // The language tiles, three to a row.

  // Someone with programs already knows what the languages are: the tiles shrink to one short row each.
  const latest = mine[0];
  const others = useMemo(() => {
    const rest = mine;
    if (sort === 'name') return [...rest].sort((a, b) => a.name.localeCompare(b.name));
    if (sort === 'language') return [...rest].sort((a, b) => a.language.localeCompare(b.language) || b.updatedAt - a.updatedAt);
    return rest;
  }, [mine, sort]);
  const visibleOthers = showAll ? others : others.slice(0, SHOWN_PROGRAMS);
  const matching = EXAMPLES.filter((e) => filter === 'all' || e.language === filter);
  // "All" is a long list that would push everything below it out of reach: show a taste, with the rest one tap away.

  const open = (id: string) => router.push({ pathname: '/study-tools/code-editor', params: { program: id } });

  const start = (example: Example) => {
    // The same example opened again and never edited is the same program: carry on with it instead of adding a copy.
    const untouched = mine.find(
      (p) =>
        p.language === example.language &&
        p.name === example.title &&
        p.input === (example.input ?? '') &&
        p.files.length === example.files.length &&
        p.files.every((f, i) => f.name === example.files[i].name && f.content === example.files[i].content),
    );
    if (untouched) {
      haptic.tap();
      open(untouched.id);
      return;
    }
    const id = create({ language: example.language, name: example.title, files: example.files, input: example.input });
    if (!id) {
      Alert.alert('Too many programs', `This phone holds ${MAX_PROGRAMS} programs. Delete one you no longer need to make room.`);
      return;
    }
    haptic.tap();
    open(id);
  };

  const confirmDelete = (p: Program) =>
    Alert.alert('Delete this program?', `"${p.name}" will be removed from this phone.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => remove(p.id) },
    ]);

  const sortItems: MenuItem[] = (['recent', 'name', 'language'] as ProgramSort[]).map((id) => ({
    id,
    label: id === 'recent' ? 'Most recent first' : id === 'name' ? 'Name, A to Z' : 'Language',
    icon: id === sort ? 'check_circle' : 'radio_button_unchecked',
  }));
  const filterOptions: { id: ExampleFilter; label: string }[] = [{ id: 'all', label: 'All' }, ...LANGUAGES.map((l) => ({ id: l.id as ExampleFilter, label: l.id === 'web' ? 'Web' : l.name }))];

  const p = kp();
  const lines = (prog: Program) => (prog.language === 'web' ? `${prog.files.length} files` : `${(prog.files[0]?.content ?? '').split('\n').length} lines`);
  return (
    <ToolScreen title="BoshPlus Codes" subtitle="Write code and run it" tool="code" fallback="/study-tools">
      <Col gap={16} style={{ paddingHorizontal: 16, paddingBottom: 32 }}>
        <Rise>
          <View style={{ backgroundColor: K.ink, borderRadius: 22, boxShadow: '0 4px 0 0 #000', padding: 18, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Col gap={6} f1>
              <T k="tag" color="#7CF2A4">
                {'>_ ready'}
              </T>
              <T k="h2" color="#fff" accessibilityRole="header">
                Write code. Press Run.
              </T>
              <T k="sm" color="#c9ceff">
                Pick a language to start. Your work is saved on this phone.
              </T>
            </Col>
            <Bob>
              <Image source={images.coding} contentFit="contain" style={{ width: 104, height: 104 }} accessibilityLabel="Ollie coding" />
            </Bob>
          </View>
        </Rise>

        {latest ? (
          <Col gap={8}>
            <Sect title="Continue Where You Stopped" />
            <KCard tight onPress={() => open(latest.id)} accessibilityRole="button" accessibilityLabel={`Continue ${latest.name}, ${getLanguage(latest.language)?.name}, ${ago(latest.updatedAt)}`}>
              <Row gap={12}>
                <LanguageLogo language={latest.language} size={48} />
                <Col f1>
                  <RNText numberOfLines={1} maxFontSizeMultiplier={1.3} style={{ fontFamily: MONO, fontWeight: '800', fontSize: 15, lineHeight: 22, color: p.text }}>
                    {latest.name}
                  </RNText>
                  <T k="sm" color={p.sub} numberOfLines={1}>
                    {getLanguage(latest.language)?.name} · {lines(latest)} · {ago(latest.updatedAt).toLowerCase()}
                  </T>
                </Col>
                <Ico size="sm" round icon="play_arrow" fill="mint" />
              </Row>
            </KCard>
          </Col>
        ) : null}

        <KCard
          borderColor={K.gold}
          lipColor="#E0A800"
          style={{ gap: 10 }}
          accessibilityRole="button"
          accessibilityLabel={`Coding challenges, ${challengesDone} of ${CHALLENGES.length} solved`}
          onPress={() => {
            haptic.tap();
            router.push('/study-tools/code-challenges');
          }}
        >
          <Row gap={12}>
            <ArtIcon name="solved100" size={60} />
            <Col gap={2} f1>
              <T k="h3">Coding challenges</T>
              <T k="sm" color={p.sub}>
                Write code, get it checked, earn XP
              </T>
            </Col>
            <KPill xp label="+10 XP" />
          </Row>
          <Row gap={10}>
            <Bar tone="gold" value={Math.round((challengesDone / CHALLENGES.length) * 100)} style={{ flex: 1 }} />
            <T k="lbl">
              {challengesDone} of {CHALLENGES.length} solved
            </T>
          </Row>
        </KCard>

        <Col gap={8}>
          <Sect title="Choose Your Language" />
          <Grid cols={3}>
            {LANGUAGES.map((l) => (
              <KCard key={l.id} tight onPress={() => start(starterFor(l.id))} accessibilityRole="button" accessibilityLabel={`New ${l.name} program. ${l.tagline}`} style={{ alignItems: 'center', gap: 6 }}>
                <LanguageLogo language={l.id} size={48} />
                <T k="lbl" center numberOfLines={1}>
                  {l.id === 'web' ? 'Web' : l.name}
                </T>
              </KCard>
            ))}
          </Grid>
        </Col>

        {others.length > 0 ? (
          <Col gap={8}>
            <Sect
              title="Your Programs"
              right={
                others.length > 1 ? (
                  <LinkBtn label={`Sort: ${SORT_LABEL[sort]}`} trailingIcon="expand_more" onPress={() => setSortOpen(true)} accessibilityLabel={`Sort by ${SORT_LABEL[sort]}. Change`} />
                ) : (
                  <T k="tag" color={p.sub}>
                    {mine.length} saved
                  </T>
                )
              }
            />
            <List>
              {visibleOthers.map((prog, i) => (
                <RowI key={prog.id} last={i === visibleOthers.length - 1} onPress={() => open(prog.id)} accessibilityRole="button" accessibilityLabel={`${prog.name}, ${getLanguage(prog.language)?.name}, ${ago(prog.updatedAt)}. Open`}>
                  <LanguageLogo language={prog.language} size={36} />
                  <Col f1>
                    <RNText numberOfLines={1} maxFontSizeMultiplier={1.3} style={{ fontFamily: MONO, fontWeight: '800', fontSize: 15, lineHeight: 22, color: p.text }}>
                      {prog.name}
                    </RNText>
                    <T k="sm" color={p.sub} numberOfLines={1}>
                      {ago(prog.updatedAt)}
                      {peek(prog) !== '' ? ` · ${peek(prog)}` : ''}
                    </T>
                  </Col>
                  <IconBtn icon="delete" label={`Delete ${prog.name}`} color={p.mute} onPress={() => confirmDelete(prog)} />
                  <Ms name="chevron_right" color={p.mute} />
                </RowI>
              ))}
            </List>
            {others.length > SHOWN_PROGRAMS ? <LinkBtn center label={showAll ? 'Show fewer' : `Show all ${mine.length} programs`} trailingIcon={showAll ? 'expand_less' : 'expand_more'} onPress={() => setShowAll((v) => !v)} /> : null}
          </Col>
        ) : null}

        <Col gap={8}>
          <Sect
            title="Try An Example"
            right={
              <T k="tag" color={p.sub}>
                Tap and run
              </T>
            }
          />
          <Chips options={filterOptions} value={filter} onChange={setFilter} label="Example language" />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingBottom: 6 }}>
            {matching.map((e) => (
              <KCard key={e.id} tight onPress={() => start(e)} accessibilityRole="button" accessibilityLabel={`${getLanguage(e.language)?.name} example: ${e.title}. ${e.about}`} style={{ width: 168, gap: 6 }}>
                <T k="tag" color={languageInk(e.language)}>
                  {e.language === 'web' ? 'Web' : getLanguage(e.language)?.name}
                </T>
                <T k="lbl" numberOfLines={1}>
                  {e.title}
                </T>
                <T k="sm" color={p.sub} numberOfLines={3}>
                  {e.about}
                </T>
              </KCard>
            ))}
          </ScrollView>
        </Col>

        <KCard tight bg={p.violetBg} borderColor={K.violet} lipColor={K.violet}>
          <Row gap={12} top>
            <Image source={images.tutorAvatar} contentFit="contain" style={{ width: 44, height: 44 }} accessibilityLabel="Professor Ollie" />
            <Col gap={2} f1>
              <T k="tag" color={p.violetInk}>
                Tip from Professor Ollie
              </T>
              <T k="b">{TIPS[new Date().getDate() % TIPS.length]}</T>
            </Col>
          </Row>
        </KCard>
      </Col>

      <ActionMenu
        visible={sortOpen}
        title="Sort your programs by"
        items={sortItems}
        onSelect={(id) => {
          setSort(id as ProgramSort);
          setSortOpen(false);
        }}
        onClose={() => setSortOpen(false)}
      />
    </ToolScreen>
  );
}
