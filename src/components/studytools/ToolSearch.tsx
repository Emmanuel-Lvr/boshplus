import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { useLab } from '@/components/studytools/lab';
import { accentColors } from '@/components/studytools/accents';
import { ELEMENT_TINT } from '@/components/studytools/elementColors';
import { EmptyState, MathView, useCopy, usePressed } from '@/components/studytools/parts';
import { ArtIcon, hasArt } from '@/components/ui/ArtIcon';
import { Icon } from '@/components/ui/Icon';
import { PopIn } from '@/components/ui/motion';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { haptic } from '@/lib/haptics';
import { useAcademicStore } from '@/store/academic';
import type { ChemicalElement } from '@/studytools/chemistry/elements';
import { searchElements } from '@/studytools/chemistry/search';
import { searchFormulas } from '@/studytools/formulas/search';
import { toPlainText } from '@/studytools/formulas/markup';
import { SUBJECT_LABEL, type Formula } from '@/studytools/formulas/types';
import { questDone } from '@/studytools/game/lab';
import { evaluate } from '@/studytools/math/expression';
import { formatNumber } from '@/studytools/math/format';
import { useStudyToolsStore } from '@/studytools/store';
import { filterTools, getTool, type ToolInfo } from '@/studytools/tools';
import { colors, game } from '@/theme';

/** What to type to try the search: a formula, a sum, a law, an element and a unit. Each one finds something. */
export const TRY_SEARCHES = ['molar mass', '2^10', 'ohm', 'Na', 'celsius'] as const;

/** How many of each kind to list, so the page stays short; the tools themselves have the full lists. */
const MAX_FORMULAS = 4;
const MAX_ELEMENTS = 6;
/** The longest formula (as plain text) shown beside its name in the results. */
const MAX_PREVIEW = 16;

/**
 * A search that is also a sum: when the text is a calculation (digits and at least one operator), the answer. A bare number
 * is not a sum, and a broken one gives nothing here (the calculator explains errors).
 */
export function sumAnswer(query: string, angle: 'deg' | 'rad'): number | null {
  const text = query.trim();
  if (!/\d/.test(text) || !/[+\-−*/×÷^]/.test(text.replace(/^[-−]/, '')) || /[A-Za-z]{2,}/.test(text.replace(/\b(sin|cos|tan|log|ln|sqrt|pi)\b/g, ''))) return null;
  const result = evaluate(text.replace(/\*/g, '×').replace(/\//g, '÷'), { angle });
  return result.ok ? result.value : null;
}

/** The tool a quest is done in: coding challenges live inside BoshPlus Codes; the Daily Trial is not a tool. */
export const questToolHref = (href: string): string => (href === '/study-tools/code-challenges' ? '/study-tools/code' : href);

/** The words a formula is found by: its name, topic, keywords and the formula itself. */
const formulaWords = (f: Formula): string => [f.name, f.topic, toPlainText(f.equation), ...(f.keywords ?? [])].join(' ').toLowerCase();

/**
 * True when every word typed starts a word in `text`. The tool screens search inside words; here, where formulas and elements
 * share one list, "na" should find Sodium (Na), not discriminant, conditional and resonant.
 */
export function startsAWord(text: string, query: string): boolean {
  const words = text.toLowerCase().split(/[^a-z0-9²³√π∑Δ]+/i).filter(Boolean);
  // A one- or two-letter search (Na, pH) is a symbol: it has to be a whole word.
  return query.toLowerCase().split(/\s+/).filter(Boolean).every((term) => words.some((w) => (term.length <= 2 ? w === term : w.startsWith(term))));
}

/** Elements whose name or symbol starts with the search, when there are any (else the full matches, for spellings like "natrium"). */
function startOfName(list: ChemicalElement[], query: string): ChemicalElement[] {
  const q = query.trim().toLowerCase();
  const starts = list.filter((e) => e.symbol.toLowerCase().startsWith(q) || e.name.toLowerCase().startsWith(q));
  return starts.length > 0 ? starts : list;
}

/** A small label above each group of results. */
const GroupLabel = ({ children }: { children: string }) => (
  <Text variant="label-sm" className="text-on-surface-variant" accessibilityRole="header">
    {children}
  </Text>
);

/** A white raised row that sinks when pressed. */
function ResultRow({ label, onPress, children }: { label: string; onPress: () => void; children: ReactNode }) {
  const { pressed, handlers } = usePressed();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      {...handlers}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingVertical: 10,
        paddingHorizontal: 12,
        borderRadius: 16,
        backgroundColor: colors['surface-container-lowest'],
        transform: [{ translateY: pressed ? 3 : 0 }],
        boxShadow: pressed ? undefined : `0 3px 0 0 ${colors['surface-container-highest']}`,
      }}
    >
      {children}
    </Pressable>
  );
}

/** The "Try" chips: tap one to fill the search with it. */
export function TryChips({ query, onPick }: { query: string; onPick: (s: string) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 6, alignItems: 'center', paddingHorizontal: 16 }} style={{ marginHorizontal: -16 }} accessibilityLabel="Try searching for">
      <Text variant="label-sm" className="text-on-surface-variant">
        TRY
      </Text>
      {TRY_SEARCHES.map((s) => {
        const on = s === query.trim();
        return (
          <Pressable
            key={s}
            accessibilityRole="button"
            accessibilityLabel={`Search for ${s}`}
            accessibilityState={{ selected: on }}
            onPress={() => onPick(s)}
            className="h-8 justify-center rounded-full px-3"
            style={{ borderWidth: 2, borderColor: on ? colors['primary-container'] : colors['surface-container-highest'], backgroundColor: on ? colors['primary-fixed'] : colors['surface-container-lowest'] }}
          >
            <Text variant="label-md" weight="800" style={{ fontSize: 12 }}>
              {s}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/**
 * What the toolbox search finds, in groups: the answer to a sum, then tools, formulas and elements. A quest it would help
 * with today is pointed out under the results.
 */
export function ToolSearchResults({ query, onClear }: { query: string; onClear: () => void }) {
  const router = useRouter();
  const angle = useStudyToolsStore((s) => s.calcAngle);
  const level = useAcademicStore((s) => s.profile?.path ?? null);
  const { day, quests } = useLab();
  const { copied, copy } = useCopy();
  const text = query.trim();

  const answer = sumAnswer(text, angle);
  const tools: ToolInfo[] = answer !== null ? [getTool('calculator')!] : filterTools({ query: text });
  const formulas = answer !== null ? [] : searchFormulas({ query: text, level }).filter((f) => startsAWord(formulaWords(f), text)).slice(0, MAX_FORMULAS);
  const elements = answer !== null ? [] : startOfName(searchElements(text), text).slice(0, MAX_ELEMENTS);
  const nothing = answer === null && tools.length + formulas.length + elements.length === 0;

  // A quest that today's search would help with: one still open whose tool is among the results.
  const hrefs = new Set(tools.map((t) => t.href as string));
  const quest = quests.find((q) => !questDone(day, q) && hrefs.has(questToolHref(q.href)));

  if (nothing) {
    return (
      <EmptyState
        icon="search_off"
        title={`Nothing for “${text}”`}
        body="Try a tool name, a formula, an element symbol like Na, or a sum like 12 × 7."
        action={<TactileButton label="Clear search" tone="soft" size="sm" onPress={onClear} />}
      />
    );
  }

  const openCalculator = () => router.push({ pathname: '/study-tools/calculator', params: { expr: text } });

  return (
    <View className="gap-3.5" accessibilityLiveRegion="polite">
      {answer !== null ? (
        <PopIn>
          <View className="gap-2.5 rounded-[20px] bg-surface-container-lowest px-space-md py-3.5" style={{ boxShadow: `0 4px 0 0 ${colors['surface-container-highest']}` }}>
            <View className="flex-row items-center gap-2">
              <Icon name="calculate" size={18} color={colors['primary-container']} />
              <GroupLabel>ANSWER</GroupLabel>
            </View>
            <View className="items-end">
              <Text variant="body-md" numberOfLines={1} className="text-on-surface-variant" style={{ fontFamily: 'Menlo', fontSize: 14 }}>
                {text}
              </Text>
              <Text variant="display-hero" weight="900" numberOfLines={1} style={{ fontSize: 36, lineHeight: 44 }} accessibilityLabel={`equals ${formatNumber(answer)}`}>
                {`= ${formatNumber(answer)}`}
              </Text>
            </View>
            <View className="flex-row gap-2">
              <View style={{ flex: 1 }}>
                <TactileButton label={copied ? 'COPIED' : 'COPY'} tone="soft" size="sm" leadingIcon={copied ? 'check' : 'content_copy'} onPress={() => copy(String(answer))} />
              </View>
              <View style={{ flex: 2 }}>
                <TactileButton label="OPEN IN CALCULATOR" size="sm" trailingIcon="arrow_forward" onPress={openCalculator} />
              </View>
            </View>
          </View>
        </PopIn>
      ) : null}

      {tools.length > 0 ? (
        <View className="gap-2">
          <GroupLabel>{`TOOLS · ${tools.length}`}</GroupLabel>
          {tools.map((t) => {
            const accent = accentColors(t.accent);
            return (
              <ResultRow key={t.id} label={`${t.title}. ${t.description}`} onPress={() => router.push(t.href)}>
                {hasArt(t.id) ? (
                  <ArtIcon name={t.id} size={44} />
                ) : (
                  <View className="h-10 w-10 items-center justify-center rounded-xl" style={{ backgroundColor: accent.bg }}>
                    <Icon name={t.icon} size={22} color={accent.fg} />
                  </View>
                )}
                <View className="min-w-0 flex-1">
                  <Text variant="label-lg" weight="900" numberOfLines={1}>
                    {t.title}
                  </Text>
                  <Text variant="body-sm" numberOfLines={1} className="text-on-surface-variant">
                    {t.description}
                  </Text>
                </View>
                <Icon name="chevron_right" size={22} color={colors.outline} />
              </ResultRow>
            );
          })}
        </View>
      ) : null}

      {formulas.length > 0 ? (
        <View className="gap-2">
          <GroupLabel>{`FORMULAS · ${formulas.length}`}</GroupLabel>
          {formulas.map((f) => (
            <ResultRow key={f.id} label={`${f.name}, ${SUBJECT_LABEL[f.subject]}`} onPress={() => router.push({ pathname: '/study-tools/formula', params: { id: f.id } })}>
              <View className="h-10 w-10 items-center justify-center rounded-xl" style={{ backgroundColor: 'rgba(255,143,31,0.16)' }}>
                <Icon name="functions" size={22} color={game['orange-edge']} />
              </View>
              <View className="min-w-0 flex-1">
                <Text variant="label-lg" weight="900" numberOfLines={1}>
                  {f.name}
                </Text>
                <Text variant="label-sm" className="text-on-surface-variant">
                  {SUBJECT_LABEL[f.subject].toUpperCase()}
                </Text>
              </View>
              {/* Only a short formula fits beside the name; a long one would be cut off, and the formula screen shows it whole. */}
              {toPlainText(f.equation).length <= MAX_PREVIEW ? (
                <View className="rounded-[10px] bg-surface-container-low px-2">
                  <MathView markup={f.equation} size={13} />
                </View>
              ) : null}
            </ResultRow>
          ))}
        </View>
      ) : null}

      {elements.length > 0 ? (
        <View className="gap-2">
          <GroupLabel>{`ELEMENTS · ${elements.length}`}</GroupLabel>
          <View className="flex-row flex-wrap gap-2">
            {elements.map((e) => {
              const tint = ELEMENT_TINT[e.category];
              return (
                <Pressable
                  key={e.number}
                  accessibilityRole="button"
                  accessibilityLabel={`${e.name}, ${e.symbol}, atomic number ${e.number}, ${formatNumber(e.mass)} grams per mole`}
                  onPress={() => {
                    haptic.tap();
                    router.push({ pathname: '/study-tools/element', params: { number: String(e.number) } });
                  }}
                  className="gap-0.5 rounded-2xl bg-surface-container-lowest p-2.5"
                  style={{ width: 112, boxShadow: `0 3px 0 0 ${colors['surface-container-highest']}` }}
                >
                  <Text variant="label-sm" weight="800" style={{ color: tint.num }}>
                    {e.number}
                  </Text>
                  <Text variant="headline-md" weight="900" style={{ color: tint.sym }}>
                    {e.symbol}
                  </Text>
                  <Text variant="label-md" weight="800" numberOfLines={1}>
                    {e.name}
                  </Text>
                  <Text variant="body-sm" className="text-on-surface-variant">
                    {`${formatNumber(e.mass)} g/mol`}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}

      {quest ? (
        <View className="flex-row items-center gap-2.5 rounded-[14px] bg-surface-container-low px-3 py-2.5">
          <Icon name="flag" size={20} color={colors.tertiary} />
          <Text variant="body-sm" className="flex-1 text-on-surface-variant">
            Today&apos;s quest:{' '}
            <Text variant="body-sm" weight="800">
              {quest.title}
            </Text>
            . This counts toward your chest.
          </Text>
        </View>
      ) : null}
    </View>
  );
}
