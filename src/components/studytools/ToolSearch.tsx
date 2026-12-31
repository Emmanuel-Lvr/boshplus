import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, View } from 'react-native';

import { images } from '@/assets';
import { Btn, Col, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { SoftCard } from '@/components/kit/SoftParts';
import { useLab } from '@/components/studytools/lab';
import { ELEMENT_TINT } from '@/components/studytools/elementColors';
import { Drop, Head, LinkRow, toolInk, useNum } from '@/components/tools/ToolKit';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { useT, type StringKey } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { useAcademicStore } from '@/store/academic';
import { useSettingsStore } from '@/store/settings';
import { ELEMENTS, type ChemicalElement } from '@/studytools/chemistry/elements';
import { findElements, findFormulas } from '@/studytools/find';
import { fold } from '@/studytools/fold';
import { FORMULAS } from '@/studytools/formulas/data';
import { toPlainText } from '@/studytools/formulas/markup';
import type { Formula } from '@/studytools/formulas/types';
import { questDone, questTitle, toolName } from '@/studytools/game/lab';
import { evaluate } from '@/studytools/math/expression';
import { formatNumber } from '@/studytools/math/format';
import { useStudyToolsStore } from '@/studytools/store';
import { filterTools, getTool, TOOLS, type ToolInfo } from '@/studytools/tools';
import { UNIT_CATEGORIES } from '@/studytools/units/data';
import { elementsIn, formulasIn, subjectName, TOOL_WORDS_FR } from '@/studytools/words';

/** How many of each kind to list, so the page stays short; the tools themselves have the full lists. */
const MAX_FORMULAS = 4;
const MAX_ELEMENTS = 4;

/**
 * A search that is also a sum: when the text is a calculation (digits and at least one operator), the answer. A bare number
 * is not a sum, and a broken one gives nothing here (the calculator explains errors).
 */
export function sumAnswer(query: string, angle: 'deg' | 'rad'): number | null {
  const text = query.trim();
  if (!/\d/.test(text) || !/[+\-−*/×÷^]/.test(text.replace(/^[-−]/, '')) || /[A-Za-z]{2,}/.test(text.replace(/\b(sin|cos|tan|log|ln|sqrt|pi)\b/g, ''))) return null;
  // "3,5 × 2" is how a French student writes it.
  const result = evaluate(text.replace(/(\d),(\d)/g, '$1.$2').replace(/\*/g, '×').replace(/\//g, '÷'), { angle });
  return result.ok ? result.value : null;
}

/** The tool a quest is done in: coding challenges live inside BoshPlus Codes; the Daily Trial is not a tool. */
export const questToolHref = (href: string): string => (href === '/study-tools/code-challenges' ? '/study-tools/code' : href);

/** The words a formula is found by: its name, topic, keywords and the formula itself. */
const formulaWords = (f: Formula): string => [f.name, f.topic, toPlainText(f.equation), ...(f.keywords ?? [])].join(' ');

/**
 * True when every word typed starts a word in `text`. The tool screens search inside words; here, where formulas and elements
 * share one list, "na" should find Sodium (Na), not discriminant, conditional and resonant.
 */
export function startsAWord(text: string, query: string): boolean {
  const words = fold(text).split(/[^a-z0-9²³√π∑δ]+/i).filter(Boolean);
  // A one- or two-letter search (Na, pH) is a symbol: it has to be a whole word.
  return fold(query).split(/\s+/).filter(Boolean).every((term) => words.some((w) => (term.length <= 2 ? w === term : w.startsWith(term))));
}

/** Elements whose name or symbol starts with the search, when there are any (else the full matches, for spellings like "natrium"). */
function startOfName(list: ChemicalElement[], query: string): ChemicalElement[] {
  const q = fold(query.trim());
  const starts = list.filter((e) => e.symbol.toLowerCase().startsWith(q) || fold(e.name).startsWith(q));
  return starts.length > 0 ? starts : list;
}

/** One line under a tool's name in the results. */
const NOTE_VARS: Partial<Record<ToolInfo['id'], { n: number }>> = { 'unit-converter': { n: UNIT_CATEGORIES.length }, formulas: { n: FORMULAS.length }, 'periodic-table': { n: ELEMENTS.length } };

/** An element or a formula in the results: a small coloured tile, its name, what it is. */
function FindRow({ label, tile, title, note, onPress }: { label: string; tile: React.ReactNode; title: string; note: string; onPress: () => void }) {
  return <LinkRow accessibilityLabel={label} picture={tile} title={title} note={note} onPress={onPress} />;
}

/**
 * What the search finds: the answer to a sum drops in like a till receipt, then tools, elements and formulas. A quest it would
 * help with today is pointed out under them. Nothing found: Ollie says so, and can be asked instead.
 */
export function ToolSearchResults({ query }: { query: string }) {
  const router = useRouter();
  const t = useT();
  const num = useNum();
  const p = kp();
  const language = useSettingsStore((s) => s.language);
  const angle = useStudyToolsStore((s) => s.calcAngle);
  const level = useAcademicStore((s) => s.profile?.path ?? null);
  const { day, quests } = useLab();
  const text = query.trim();
  const list = useMemo(
    () => TOOLS.map((x) => ({ ...x, title: `${x.title} ${toolName(x.id, t)}`, keywords: language === 'fr' ? [...x.keywords, ...TOOL_WORDS_FR[x.id]] : x.keywords })),
    [language, t],
  );

  const answer = sumAnswer(text, angle);
  const tools: ToolInfo[] = answer !== null ? [getTool('calculator')!] : filterTools({ query: text }, list);
  const formulas = answer !== null ? [] : findFormulas({ query: text, level }, formulasIn(language)).filter((f) => startsAWord(formulaWords(f), text)).slice(0, MAX_FORMULAS);
  const elements = answer !== null ? [] : startOfName(findElements(text, elementsIn(language)), text).slice(0, MAX_ELEMENTS);
  const nothing = answer === null && tools.length + formulas.length + elements.length === 0;

  // A quest that today's search would help with: one still open whose tool is among the results.
  const hrefs = new Set(tools.map((x) => x.href as string));
  const quest = quests.find((q) => !questDone(day, q) && hrefs.has(questToolHref(q.href)));

  if (nothing) {
    return (
      <Col gap={18}>
        <View style={{ alignItems: 'center', gap: 8, paddingTop: 14 }}>
          <Image source={images.search} contentFit="contain" style={{ width: 190, height: 200 }} accessible={false} accessibilityIgnoresInvertColors />
          <T size={24} lh={31} w="900" center accessibilityRole="header">
            {t('tl.find.none')}
          </T>
          <T size={16} lh={23} w="700" center color={p.sub} style={{ maxWidth: 310 }}>
            {t('tl.find.noneBody')}
          </T>
        </View>
        <Btn label={t('tl.find.ask')} tone="violet" onPress={() => router.push('/tutor')} />
        <Col gap={10}>
          <Head title={t('tl.find.try')} />
          <LinkRow art="calculator" title={toolName('calculator', t)} onPress={() => router.push('/study-tools/calculator')} />
          <LinkRow art="formulas" title={toolName('formulas', t)} onPress={() => router.push('/study-tools/formulas')} />
        </Col>
      </Col>
    );
  }

  return (
    <Col gap={20} accessibilityLiveRegion="polite">
      {answer !== null ? (
        <Drop at={formatNumber(answer)}>
          <SoftCard style={{ gap: 14 }}>
            <Row between gap={10}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <T size={20} lh={27} w="800" color={p.sub} numberOfLines={2}>
                  {text}
                </T>
                <T size={52} lh={64} w="900" color={toolInk().ok} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} accessibilityLabel={t('tl.find.answer', { n: num(formatNumber(answer)) })}>
                  {`= ${num(formatNumber(answer))}`}
                </T>
              </View>
              <ArtIcon name="calculator" size={48} style={{ alignSelf: 'flex-start' }} />
            </Row>
            <Btn label={t('tl.find.open')} tone="violet" onPress={() => router.push({ pathname: '/study-tools/calculator', params: { expr: text.replace(/(\d),(\d)/g, '$1.$2') } })} />
          </SoftCard>
        </Drop>
      ) : null}

      {tools.length > 0 ? (
        <Col gap={10}>
          <Head title={t('tl.find.tools')} />
          {tools.map((x) => (
            <LinkRow key={x.id} art={x.id} title={toolName(x.id, t)} note={t(`tl.note.${x.id}` as StringKey, NOTE_VARS[x.id])} onPress={() => router.push(x.href)} />
          ))}
        </Col>
      ) : null}

      {elements.length > 0 ? (
        <Col gap={10}>
          <Head title={t('tl.find.elements')} />
          {elements.map((e) => {
            const tint = ELEMENT_TINT[e.category];
            const note = t('tl.find.elementNote', { symbol: e.symbol, n: e.number });
            return (
              <FindRow
                key={e.number}
                label={`${e.name}, ${note}`}
                tile={
                  <View style={{ width: 46, height: 44, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: tint.bg, marginBottom: 3, boxShadow: `0 3px 0 0 ${tint.lip}` }}>
                    <T size={20} lh={26} w="900" color={tint.sym} maxFontSizeMultiplier={1}>
                      {e.symbol}
                    </T>
                  </View>
                }
                title={e.name}
                note={note}
                onPress={() => router.push({ pathname: '/study-tools/element', params: { number: String(e.number) } })}
              />
            );
          })}
        </Col>
      ) : null}

      {formulas.length > 0 ? (
        <Col gap={10}>
          <Head title={t('tl.find.formulas')} />
          {formulas.map((f) => (
            <FindRow
              key={f.id}
              label={`${f.name}, ${subjectName(f.subject, language)}`}
              tile={<ArtIcon name="formulas" size={46} />}
              title={f.name}
              note={subjectName(f.subject, language)}
              onPress={() => router.push({ pathname: '/study-tools/formula', params: { id: f.id } })}
            />
          ))}
        </Col>
      ) : null}

      {quest ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            haptic.tap();
            router.push(quest.href);
          }}
          style={{ minHeight: 48, borderRadius: 16, paddingHorizontal: 14, justifyContent: 'center', backgroundColor: soft().track }}
        >
          <T size={15} lh={21} w="800" color={soft().ink}>
            {t('tl.find.quest', { quest: questTitle(quest, t) })}
          </T>
        </Pressable>
      ) : null}
    </Col>
  );
}
