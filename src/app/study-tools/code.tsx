import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, Pressable, Text as RNText, View } from 'react-native';

import { MONO } from '@/components/code/CodeEditor';
import { languageColors, Pill } from '@/components/code/parts';
import { Chips, ToolScreen, useToolUsed } from '@/components/studytools/parts';
import { Icon } from '@/components/ui/Icon';
import { PressScale, Reveal } from '@/components/ui/motion';
import { Text } from '@/components/ui/Text';
import { haptic } from '@/lib/haptics';
import { EXAMPLES, starterFor, type Example } from '@/studytools/code/examples';
import { getLanguage, LANGUAGES, type LanguageId } from '@/studytools/code/languages';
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

type ExampleFilter = 'all' | LanguageId;
const SHOWN_PROGRAMS = 4;

/** The Code Playground's home: one clear next step, then new programs, your programs, and examples. */
export default function CodePlaygroundHome() {
  const router = useRouter();
  useToolUsed('code');
  const programs = useCodeStore((s) => s.programs);
  const create = useCodeStore((s) => s.create);
  const remove = useCodeStore((s) => s.remove);
  const mine = useMemo(() => sortedPrograms(programs), [programs]);
  const [filter, setFilter] = useState<ExampleFilter>('all');
  const [showAll, setShowAll] = useState(false);

  // The language tiles, three to a row.
  const rows = Array.from({ length: Math.ceil(LANGUAGES.length / 3) }, (_, r) => LANGUAGES.slice(r * 3, r * 3 + 3));

  // Someone with programs already knows what the languages are: the tiles shrink to one short row each.
  const compact = mine.length > 0;
  const latest = mine[0];
  const others = mine.slice(1);
  const visibleOthers = showAll ? others : others.slice(0, SHOWN_PROGRAMS);
  const examples = EXAMPLES.filter((e) => filter === 'all' || e.language === filter);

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

  const filterOptions: { id: ExampleFilter; label: string }[] = [{ id: 'all', label: 'All' }, ...LANGUAGES.map((l) => ({ id: l.id as ExampleFilter, label: l.id === 'web' ? 'Web' : l.name }))];

  return (
    <ToolScreen title="Code Playground" subtitle="Write code and run it" tool="code" fallback="/study-tools">
      <View className="gap-space-lg px-gutter pb-space-xl">
        {/* 1. The next step: carry on, or (the first time) begin */}
        {latest ? (
          <Reveal index={0}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Continue ${latest.name}, ${getLanguage(latest.language)?.name}, ${ago(latest.updatedAt)}`}
              onPress={() => open(latest.id)}
              className="gap-space-sm rounded-3xl p-space-md"
              style={{ backgroundColor: colors['primary-container'], boxShadow: `0 4px 0 0 ${colors.primary}` }}
            >
              <View className="flex-row items-center justify-between">
                <Text variant="label-sm" weight="900" className="uppercase tracking-widest" style={{ color: 'rgba(255,255,255,0.8)' }}>
                  Continue where you stopped
                </Text>
                <Text variant="label-sm" weight="700" style={{ color: 'rgba(255,255,255,0.8)' }}>
                  {ago(latest.updatedAt)}
                </Text>
              </View>
              <Text variant="headline-md" weight="900" numberOfLines={1} style={{ color: colors['on-primary'] }}>
                {latest.name}
              </Text>
              {peek(latest) !== '' ? (
                <View className="rounded-xl px-3 py-2" style={{ backgroundColor: 'rgba(11,13,22,0.35)' }}>
                  <RNText numberOfLines={1} style={{ color: '#e2e8f0', fontFamily: MONO, fontSize: 13 }}>
                    {peek(latest)}
                  </RNText>
                </View>
              ) : null}
              <View className="flex-row items-center gap-1">
                <Text variant="label-lg" weight="900" style={{ color: colors['on-primary'] }}>
                  Open
                </Text>
                <Icon name="arrow_forward" size={18} color={colors['on-primary']} />
              </View>
            </Pressable>
          </Reveal>
        ) : (
          <View className="gap-1">
            <Text variant="headline-md" weight="900">
              Write code. Press Run.
            </Text>
            <Text variant="body-md" className="text-on-surface-variant">
              Pick a language to start. Your work is saved on this phone.
            </Text>
          </View>
        )}

        {/* 2. New program: three equal tiles, nothing to read */}
        <View className="gap-space-sm">
          <Text variant="label-md" weight="800" className="uppercase tracking-wider text-on-surface-variant" accessibilityRole="header">
            {compact ? 'New program' : 'Start something new'}
          </Text>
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
                          <View className="flex-1 flex-row items-center gap-2 rounded-2xl bg-surface-container-lowest px-2 py-2" style={{ minHeight: 56, boxShadow: `0 2px 0 0 ${colors['outline-variant']}` }}>
                            <View className="h-9 w-9 items-center justify-center rounded-xl" style={{ backgroundColor: bg }}>
                              <Text variant="label-md" weight="900" style={{ color: fg, fontSize: l.mark.length > 2 ? 12 : 14 }}>
                                {l.mark}
                              </Text>
                            </View>
                            <Text variant="label-lg" weight="800" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} className="min-w-0 flex-1">
                              {l.id === 'web' ? 'Web' : l.name}
                            </Text>
                          </View>
                        ) : (
                          <View className="flex-1 items-center gap-2 rounded-2xl bg-surface-container-lowest px-2 py-space-md" style={{ boxShadow: `0 3px 0 0 ${colors['outline-variant']}` }}>
                            <View className="h-14 w-14 items-center justify-center rounded-2xl" style={{ backgroundColor: bg }}>
                              <Text variant="headline-sm" weight="900" style={{ color: fg, fontSize: l.mark.length > 2 ? 16 : 20 }}>
                                {l.mark}
                              </Text>
                            </View>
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
            <Text variant="label-md" weight="800" className="uppercase tracking-wider text-on-surface-variant" accessibilityRole="header">
              Your programs · {mine.length}
            </Text>
            {visibleOthers.map((p) => {
              const l = getLanguage(p.language);
              const { bg, fg } = languageColors(l?.accent ?? 'primary');
              return (
                <View key={p.id} className="flex-row items-center rounded-2xl bg-surface-container-lowest" style={{ boxShadow: `0 2px 0 0 ${colors['outline-variant']}` }}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${p.name}, ${l?.name}, ${ago(p.updatedAt)}. Open`}
                    onPress={() => open(p.id)}
                    className="min-w-0 flex-1 flex-row items-center gap-space-sm p-space-sm"
                  >
                    <View className="h-11 w-11 items-center justify-center rounded-xl" style={{ backgroundColor: bg }}>
                      <Text variant="label-md" weight="900" style={{ color: fg }}>
                        {l?.mark}
                      </Text>
                    </View>
                    <View className="min-w-0 flex-1">
                      <Text variant="body-lg" weight="800" numberOfLines={1}>
                        {p.name}
                      </Text>
                      <Text variant="label-sm" className="text-on-surface-variant" numberOfLines={1}>
                        {ago(p.updatedAt)}
                        {peek(p) !== '' ? `  ·  ${peek(p)}` : ''}
                      </Text>
                    </View>
                  </Pressable>
                  <Pressable accessibilityRole="button" accessibilityLabel={`Delete ${p.name}`} onPress={() => confirmDelete(p)} className="h-12 w-12 items-center justify-center">
                    <Icon name="delete" size={22} color={colors['on-surface-variant']} />
                  </Pressable>
                </View>
              );
            })}
            {others.length > SHOWN_PROGRAMS ? (
              <Pressable accessibilityRole="button" onPress={() => setShowAll((v) => !v)} className="min-h-[44px] items-center justify-center">
                <Text variant="label-lg" weight="800" className="text-primary">
                  {showAll ? 'Show fewer' : `Show all ${mine.length} programs`}
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {/* 4. Examples: filtered by language */}
        <View className="gap-space-sm">
          <Text variant="label-md" weight="800" className="uppercase tracking-wider text-on-surface-variant" accessibilityRole="header">
            Try an example
          </Text>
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
                className="flex-row items-center gap-space-sm rounded-2xl bg-surface-container-lowest p-space-sm"
                style={{ boxShadow: `0 2px 0 0 ${colors['outline-variant']}` }}
              >
                <View className="min-w-0 flex-1 gap-0.5">
                  <Text variant="body-lg" weight="800" numberOfLines={1}>
                    {e.title}
                  </Text>
                  <Text variant="label-md" className="text-on-surface-variant" numberOfLines={2}>
                    {e.about}
                  </Text>
                </View>
                {filter === 'all' ? <Pill label={l?.mark ?? ''} bg={bg} fg={fg} /> : null}
                <Icon name="chevron_right" size={22} color={colors['on-surface-variant']} />
              </Pressable>
            );
          })}
        </View>
      </View>
    </ToolScreen>
  );
}
