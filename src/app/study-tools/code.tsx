import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, Pressable, Text as RNText, View } from 'react-native';

import { Image } from 'expo-image';

import { MONO } from '@/components/code/CodeEditor';
import { ActionMenu, LanguageLogo, languageColors, type MenuItem } from '@/components/code/parts';
import { Chips, ToolScreen, useToolUsed } from '@/components/studytools/parts';
import { Icon } from '@/components/ui/Icon';
import { PressScale, Reveal } from '@/components/ui/motion';
import { Text } from '@/components/ui/Text';
import { images } from '@/assets';
import { haptic } from '@/lib/haptics';
import { EXAMPLES, starterFor, type Example } from '@/studytools/code/examples';
import { getLanguage, LANGUAGES, type LanguageId } from '@/studytools/code/languages';
import { useChallengeStore } from '@/studytools/code/challengeStore';
import { CHALLENGES } from '@/studytools/code/challenges';
import { MAX_PROGRAMS, sortedPrograms, useCodeStore, type Program } from '@/studytools/code/store';
import { colors } from '@/theme';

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

/** A short hint under each language tile: what it is good for. */
const KNOWS: Record<LanguageId, string> = { python: 'Easy to read', javascript: 'Runs instantly', web: 'Pages and style', c: 'The classic basics', cpp: 'Basics for exams', sql: 'Ask your data' };

/** One or two words under a language tile once a student has programs: what it is good for. */
const CAPTION: Record<LanguageId, string> = { python: 'Beginner friendly', javascript: 'Web and apps', web: 'HTML and CSS', c: 'The basics', cpp: 'For exams', sql: 'Databases' };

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
const SHOWN_EXAMPLES = 3;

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
  const [allExamples, setAllExamples] = useState(false);

  // The language tiles, three to a row.
  const rows = Array.from({ length: Math.ceil(LANGUAGES.length / 3) }, (_, r) => LANGUAGES.slice(r * 3, r * 3 + 3));

  // Someone with programs already knows what the languages are: the tiles shrink to one short row each.
  const compact = mine.length > 0;
  const latest = mine[0];
  const others = useMemo(() => {
    const rest = mine.slice(1);
    if (sort === 'name') return [...rest].sort((a, b) => a.name.localeCompare(b.name));
    if (sort === 'language') return [...rest].sort((a, b) => a.language.localeCompare(b.language) || b.updatedAt - a.updatedAt);
    return rest;
  }, [mine, sort]);
  const visibleOthers = showAll ? others : others.slice(0, SHOWN_PROGRAMS);
  const matching = EXAMPLES.filter((e) => filter === 'all' || e.language === filter);
  // "All" is a long list that would push everything below it out of reach: show a taste, with the rest one tap away.
  const trimmed = filter === 'all' && !allExamples && matching.length > SHOWN_EXAMPLES;
  const examples = trimmed ? matching.slice(0, SHOWN_EXAMPLES) : matching;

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

  return (
    <ToolScreen title="BoshPlus Codes" subtitle="Write code and run it" tool="code" fallback="/study-tools">
      <View className="gap-space-lg px-gutter pb-space-xl">
        {/* 1. The next step: carry on, or (the first time) begin */}
        {latest ? (
          <Reveal index={0}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Continue ${latest.name}, ${getLanguage(latest.language)?.name}, ${ago(latest.updatedAt)}`}
              onPress={() => open(latest.id)}
              className="gap-space-md rounded-3xl p-space-md"
              style={{ backgroundColor: colors['primary-container'], boxShadow: `0 4px 0 0 ${colors.primary}` }}
            >
              <View className="flex-row">
                <View className="shrink rounded-full px-2.5 py-1" style={{ backgroundColor: 'rgba(255,255,255,0.2)', maxWidth: '68%' }}>
                  <Text variant="label-sm" weight="900" className="uppercase tracking-wider" numberOfLines={1} style={{ color: colors['on-primary'] }}>
                    Continue where you stopped
                  </Text>
                </View>
              </View>
              <View className="flex-row items-center gap-space-sm" style={{ paddingRight: 80 }}>
                <LanguageLogo language={latest.language} size={44} />
                <View className="min-w-0 flex-1">
                  <Text variant="headline-sm" weight="900" numberOfLines={1} style={{ color: colors['on-primary'] }}>
                    {latest.name}
                  </Text>
                  <View className="flex-row items-center gap-1.5">
                    <Text variant="body-sm" numberOfLines={1} style={{ color: 'rgba(255,255,255,0.85)' }}>
                      {getLanguage(latest.language)?.name}
                      {latest.language === 'python' ? ' 3.11' : ''}
                    </Text>
                    <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: '#34d399' }} />
                    <Text variant="body-sm" numberOfLines={1} style={{ color: 'rgba(255,255,255,0.85)' }}>
                      Saved automatically
                    </Text>
                  </View>
                </View>
              </View>
              {peek(latest) !== '' ? (
                <View className="flex-row items-center gap-2 rounded-xl px-3 py-2.5" style={{ backgroundColor: '#11131c' }}>
                  <RNText style={{ color: 'rgba(255,255,255,0.4)', fontFamily: MONO, fontSize: 13 }}>1</RNText>
                  <RNText numberOfLines={1} style={{ flex: 1, color: '#e2e8f0', fontFamily: MONO, fontSize: 13 }}>
                    {peek(latest)}
                  </RNText>
                  <Icon name="play_circle" size={18} color="rgba(255,255,255,0.4)" />
                </View>
              ) : null}
              <View className="flex-row items-center justify-between gap-3">
                <View className="min-w-0 flex-1 flex-row items-center gap-1">
                  <Icon name="schedule" size={14} color="rgba(255,255,255,0.85)" />
                  <Text variant="body-sm" numberOfLines={1} className="shrink" style={{ color: 'rgba(255,255,255,0.85)' }}>
                    {ago(latest.updatedAt)}
                    {latest.language === 'web' ? ` · ${latest.files.length} files` : ` · ${(latest.files[0]?.content ?? '').split('\n').length} lines`}
                  </Text>
                </View>
                <View className="flex-row items-center gap-1.5 rounded-xl px-5 py-2.5" style={{ backgroundColor: colors['surface-container-lowest'], boxShadow: `0 4px 0 0 ${colors['outline-variant']}` }}>
                  <Text variant="label-lg" weight="900" style={{ color: colors.primary }}>
                    Open
                  </Text>
                  <Icon name="arrow_forward" size={18} color={colors.primary} />
                </View>
              </View>
              <Image
                source={images.tutor}
                contentFit="contain"
                pointerEvents="none"
                style={{ position: 'absolute', top: 8, right: 10, width: 72, height: 86 }}
                accessibilityLabel="Professor Ollie"
              />
            </Pressable>
          </Reveal>
        ) : (
          <View className="flex-row items-center gap-space-sm">
            <View className="min-w-0 flex-1 gap-1">
              <Text variant="headline-md" weight="900">
                Write code. Press Run.
              </Text>
              <Text variant="body-md" className="text-on-surface-variant">
                Pick a language to start. Your work is saved on this phone.
              </Text>
            </View>
            <Image source={images.tutor} contentFit="contain" style={{ width: 84, height: 100 }} accessibilityLabel="Professor Ollie" />
          </View>
        )}

        {/* 1b. Challenges: tasks that are checked for you */}
        <Reveal index={1}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Coding challenges, ${challengesDone} of ${CHALLENGES.length} solved`}
            onPress={() => {
              haptic.tap();
              router.push('/study-tools/code-challenges');
            }}
            className="flex-row items-center gap-space-sm rounded-3xl bg-surface-container-lowest p-3"
            style={{ boxShadow: `0 3px 0 0 ${colors['outline-variant']}` }}
          >
            <View className="items-center justify-center rounded-2xl" style={{ width: 48, height: 48, backgroundColor: colors['tertiary-fixed'] }}>
              <Icon name="task_alt" size={26} color={colors.tertiary} />
            </View>
            <View className="min-w-0 flex-1 gap-1">
              <Text variant="body-lg" weight="900" numberOfLines={1} style={{ fontSize: 16, lineHeight: 20 }}>
                Coding challenges
              </Text>
              <Text variant="label-md" className="text-on-surface-variant" numberOfLines={1}>
                Write code, get it checked, earn XP
              </Text>
              <View className="flex-row items-center gap-2">
                <View className="h-2 flex-1 overflow-hidden rounded-full" style={{ backgroundColor: colors['surface-container-high'] }}>
                  <View style={{ width: `${Math.round((challengesDone / CHALLENGES.length) * 100)}%`, height: '100%', borderRadius: 999, backgroundColor: colors.tertiary }} />
                </View>
                <Text variant="label-sm" weight="900" style={{ color: colors.tertiary }}>
                  {challengesDone}/{CHALLENGES.length}
                </Text>
              </View>
            </View>
            <Icon name="chevron_right" size={22} color={colors['on-surface-variant']} />
          </Pressable>
        </Reveal>

        {/* 2. New program: three equal tiles, nothing to read */}
        <View className="gap-space-sm">
          <View className="flex-row items-center justify-between">
            <Text variant="label-md" weight="800" className="uppercase tracking-wider text-on-surface-variant" accessibilityRole="header">
              {compact ? 'New program' : 'Start something new'}
            </Text>
            {compact ? (
              <Text variant="label-sm" weight="800" className="text-primary">
                Tap to create
              </Text>
            ) : null}
          </View>
          {rows.map((row, r) => (
            <View key={r} className="flex-row gap-space-sm">
              {row.map((l, i) => {
                const { bg, fg } = languageColors(l.accent);
                return (
                  <View key={l.id} className="flex-1">
                    <Reveal index={r * 3 + i + 1} style={{ flex: 1 }}>
                      <PressScale
                        accessibilityRole="button"
                        accessibilityLabel={`New ${l.name} program. ${l.tagline}`}
                        onPress={() => start(starterFor(l.id))}
                        scaleTo={0.96}
                        containerStyle={{ flex: 1 }}
                        style={{ flex: 1 }}
                      >
                        {compact ? (
                          <View className="flex-1 items-center gap-1 rounded-3xl bg-surface-container-lowest px-2 py-3" style={{ boxShadow: `0 3px 0 0 ${colors['outline-variant']}` }}>
                            <LanguageLogo language={l.id} size={40} />
                            <Text variant="label-md" weight="800" numberOfLines={1} style={{ textAlign: 'center', marginTop: 4 }}>
                              {l.id === 'web' ? 'Web' : l.name}
                            </Text>
                            <Text variant="label-sm" numberOfLines={1} className="text-center text-on-surface-variant" style={{ fontSize: 10, letterSpacing: 0 }}>
                              {CAPTION[l.id]}
                            </Text>
                          </View>
                        ) : (
                          <View className="flex-1 items-center gap-2 rounded-2xl bg-surface-container-lowest px-2 py-space-md" style={{ boxShadow: `0 3px 0 0 ${colors['outline-variant']}` }}>
                            <LanguageLogo language={l.id} size={60} />
                            <Text variant="body-lg" weight="900" numberOfLines={1} style={{ textAlign: 'center' }}>
                              {l.name}
                            </Text>
                            <Text variant="label-sm" className="text-center text-on-surface-variant" numberOfLines={2}>
                              {KNOWS[l.id]}
                            </Text>
                            <View className="mt-1 flex-row items-center gap-0.5 rounded-full px-3 py-1" style={{ backgroundColor: bg }}>
                              <Icon name="add" size={16} color={fg} />
                              <Text variant="label-sm" weight="900" style={{ color: fg }}>
                                New
                              </Text>
                            </View>
                          </View>
                        )}
                      </PressScale>
                    </Reveal>
                  </View>
                );
              })}
              {row.length < 3 ? <View className="flex-1" /> : null}
              {row.length < 2 ? <View className="flex-1" /> : null}
            </View>
          ))}
        </View>

        {/* 3. Your other programs */}
        {others.length > 0 ? (
          <View className="gap-space-sm">
            <View className="flex-row items-center justify-between">
              <View className="flex-row items-center gap-1.5">
                <Text variant="label-md" weight="800" className="uppercase tracking-wider text-on-surface-variant" accessibilityRole="header">
                  Your programs
                </Text>
                <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: colors['outline-variant'] }} />
                <Text variant="label-lg" weight="900" className="text-primary">
                  {mine.length}
                </Text>
              </View>
              {others.length > 1 ? (
                <Pressable accessibilityRole="button" accessibilityLabel={`Sort by ${SORT_LABEL[sort]}. Change`} onPress={() => setSortOpen(true)} className="min-h-[36px] flex-row items-center gap-0.5">
                  <Text variant="label-sm" weight="800" className="text-primary">
                    Sort by {SORT_LABEL[sort]}
                  </Text>
                  <Icon name="expand_more" size={16} color={colors.primary} />
                </Pressable>
              ) : null}
            </View>
            {visibleOthers.map((p) => {
              const l = getLanguage(p.language);
              return (
                <View key={p.id} className="flex-row items-center rounded-3xl bg-surface-container-lowest" style={{ boxShadow: `0 3px 0 0 ${colors['outline-variant']}` }}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${p.name}, ${l?.name}, ${ago(p.updatedAt)}. Open`}
                    onPress={() => open(p.id)}
                    className="min-w-0 flex-1 flex-row items-center gap-space-sm p-3"
                  >
                    <LanguageLogo language={p.language} size={40} />
                    <View className="min-w-0 flex-1">
                      <Text variant="body-lg" weight="800" numberOfLines={1} style={{ fontSize: 15, lineHeight: 20 }}>
                        {p.name}
                      </Text>
                      <RNText numberOfLines={1} style={{ color: colors['on-surface-variant'], fontFamily: MONO, fontSize: 12, marginTop: 2 }}>
                        {ago(p.updatedAt)}
                        {peek(p) !== '' ? ` · ${peek(p)}` : ''}
                      </RNText>
                    </View>
                  </Pressable>
                  <Pressable accessibilityRole="button" accessibilityLabel={`Delete ${p.name}`} onPress={() => confirmDelete(p)} className="h-11 w-9 items-center justify-center">
                    <Icon name="delete" size={20} color={colors['on-surface-variant']} />
                  </Pressable>
                  <View className="h-11 w-8 items-center justify-center" pointerEvents="none">
                    <Icon name="chevron_right" size={20} color={colors['on-surface-variant']} />
                  </View>
                </View>
              );
            })}
            {others.length > SHOWN_PROGRAMS ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={showAll ? 'Show fewer programs' : `Show all ${mine.length} programs`}
                onPress={() => setShowAll((v) => !v)}
                className="min-h-[48px] flex-row items-center justify-center gap-2 rounded-3xl bg-surface-container-lowest"
                style={{ boxShadow: `0 3px 0 0 ${colors['outline-variant']}` }}
              >
                <Icon name={showAll ? 'expand_less' : 'inventory_2'} size={20} color={colors.primary} />
                <Text variant="label-lg" weight="800" className="text-primary">
                  {showAll ? 'Show fewer' : `Show all ${mine.length} programs`}
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {/* 4. Examples: filtered by language */}
        <View className="gap-space-sm">
          <View className="flex-row items-center justify-between">
            <Text variant="label-md" weight="800" className="uppercase tracking-wider text-on-surface-variant" accessibilityRole="header">
              Try an example
            </Text>
            <View className="flex-row items-center gap-0.5">
              <Icon name="auto_awesome" size={14} color={colors.tertiary} />
              <Text variant="label-sm" weight="800" style={{ color: colors.tertiary }}>
                Tap and run
              </Text>
            </View>
          </View>
          <Chips options={filterOptions} value={filter} onChange={setFilter} label="Example language" />
          {examples.map((e) => {
            const l = getLanguage(e.language);
            const { bg, fg } = languageColors(l?.accent ?? 'primary');
            return (
              <Pressable
                key={e.id}
                accessibilityRole="button"
                accessibilityLabel={`${l?.name} example: ${e.title}. ${e.about}`}
                onPress={() => start(e)}
                className="flex-row items-center gap-space-sm rounded-3xl bg-surface-container-lowest p-3"
                style={{ boxShadow: `0 3px 0 0 ${colors['outline-variant']}` }}
              >
                <LanguageLogo language={e.language} size={40} />
                <View className="min-w-0 flex-1 gap-0.5">
                  <View className="flex-row items-center gap-1.5">
                    <Text variant="body-lg" weight="800" numberOfLines={1} className="shrink" style={{ fontSize: 15, lineHeight: 20 }}>
                      {e.title}
                    </Text>
                    {filter === 'all' ? (
                      <View className="rounded px-1.5 py-0.5" style={{ backgroundColor: bg }}>
                        <Text variant="label-sm" weight="900" style={{ color: fg, fontSize: 10, lineHeight: 12 }}>
                          {l?.id === 'web' ? 'Web' : l?.name}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                  <Text variant="label-md" className="text-on-surface-variant" numberOfLines={2}>
                    {e.about}
                  </Text>
                </View>
                <Icon name="arrow_forward" size={20} color={colors['on-surface-variant']} />
              </Pressable>
            );
          })}
          {filter === 'all' && matching.length > SHOWN_EXAMPLES ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={allExamples ? 'Show fewer examples' : `Show all ${matching.length} examples`}
              onPress={() => setAllExamples((v) => !v)}
              className="min-h-[48px] flex-row items-center justify-center gap-2 rounded-3xl bg-surface-container-lowest"
              style={{ boxShadow: `0 3px 0 0 ${colors['outline-variant']}` }}
            >
              <Icon name={allExamples ? 'expand_less' : 'expand_more'} size={20} color={colors.primary} />
              <Text variant="label-lg" weight="800" className="text-primary">
                {allExamples ? 'Show fewer examples' : `Show all ${matching.length} examples`}
              </Text>
            </Pressable>
          ) : null}
        </View>

        {/* 5. A tip from Professor Ollie, a new one each day */}
        <View className="flex-row items-center gap-space-sm rounded-3xl py-space-sm pl-space-sm pr-space-md" style={{ backgroundColor: colors['surface-container'], boxShadow: `0 3px 0 0 ${colors['outline-variant']}` }}>
          <Image source={images.tutor} contentFit="contain" style={{ width: 72, height: 86 }} accessibilityLabel="Professor Ollie" />
          <View className="min-w-0 flex-1 gap-0.5">
            <View className="flex-row items-center gap-1.5">
              <Text variant="label-lg" weight="900" style={{ color: colors.tertiary }}>
                Tip from Professor Ollie
              </Text>
              <Icon name="star" size={15} color={colors['secondary-container']} />
            </View>
            <Text variant="body-sm" className="text-on-surface-variant">
              {TIPS[new Date().getDate() % TIPS.length]}
            </Text>
          </View>
        </View>
      </View>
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
