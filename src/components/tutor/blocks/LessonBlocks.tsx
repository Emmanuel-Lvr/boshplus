import { Pressable, ScrollView, View, type LayoutChangeEvent } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { Ms, Row, T } from '@/components/kit';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { Pulse } from '@/components/ui/motion';
import { english, useT, type StringKey, type Translate } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { blockAsText, segmentsOf, type PlanItem, type TutorBlock } from '@/lib/tutor-blocks';
import type { BlockState } from '@/store/tutor';
import { blockWords } from '@/tutor/words';

import { AnswerView } from '../AnswerView';
import { quiet } from '../quiet';
import { RichText } from '../RichText';
import { CardsBlock, CalloutBlock, EquationBlock, StepsBlock, TableBlock } from './basic';
import { CodeRunBlock } from './CodeRunBlock';
import { DiagramBlock } from './Diagrams';
import { RecapBlock, TermsBlock } from './LessonExtras';
import { QuizBlock } from './QuizBlock';
import { Arrive, BlockBoundary } from './shared';
import { ChartBlock, GraphBlock, Model3DBlock, SimBlock } from './Visuals';

/** What the screen does when the student uses a block. Left out while the answer is still arriving. */
export interface BlockHandlers {
  onState: (blockId: string, patch: BlockState) => void;
  /** A quiz answered right first time: returns the XP actually given (0 once the day's allowance is used). */
  onRight: () => number;
  onSaveCards: (cards: { front: string; back: string }[]) => void;
  /** "Ask about this": pins the block above the composer so the next question is about that exact part. */
  onAsk?: (about: string) => void;
}

const NONE: BlockHandlers = {
  onState: () => undefined,
  onRight: () => 0,
  onSaveCards: () => undefined,
};

/** One block, drawn by the app from its checked data. If drawing it ever fails, its words are shown instead. */
export function BlockView({ block, state, handlers = NONE }: { block: TutorBlock; state?: BlockState; handlers?: BlockHandlers }) {
  const t = useT();
  const onState = (patch: BlockState) => handlers.onState(block.id, patch);
  let view;
  switch (block.kind) {
    case 'equation':
      view = <EquationBlock block={block} />;
      break;
    case 'steps':
      view = <StepsBlock block={block} />;
      break;
    case 'quiz':
      view = <QuizBlock block={block} state={state} onState={onState} onRight={handlers.onRight} />;
      break;
    case 'cards':
      view = <CardsBlock block={block} state={state} onState={onState} onSave={handlers.onSaveCards} />;
      break;
    case 'table':
      view = <TableBlock block={block} />;
      break;
    case 'code':
      view = <CodeRunBlock block={block} />;
      break;
    case 'diagram':
      view = <DiagramBlock block={block} />;
      break;
    case 'graph':
      view = <GraphBlock block={block} />;
      break;
    case 'chart':
      view = <ChartBlock block={block} />;
      break;
    case 'sim':
      view = <SimBlock block={block} />;
      break;
    case 'model3d':
      view = <Model3DBlock block={block} />;
      break;
    case 'callout':
      view = <CalloutBlock block={block} />;
      break;
    case 'terms':
      view = <TermsBlock block={block} />;
      break;
    case 'recap':
      view = <RecapBlock block={block} state={state} onState={onState} onSave={handlers.onSaveCards} />;
      break;
  }
  const about = aboutOf(block, t);
  return (
    <BlockBoundary fallback={<RichText text={`${t('tc.map.words')}\n\n${blockAsText(block, blockWords(t))}`} />}>
      {view}
      {about && handlers.onAsk ? <AskAbout about={about} onAsk={handlers.onAsk} /> : null}
    </BlockBoundary>
  );
}

/** What "Ask about this" calls a block, or nothing for parts that are not worth asking about on their own. */
export function aboutOf(block: TutorBlock, t: Translate = english): { ask: StringKey; quote: string } | null {
  const named = (thing: string, title: string | undefined) => (title ? t('tc.its.named', { thing, title }) : thing);
  switch (block.kind) {
    case 'diagram':
      return { ask: 'tc.ask.diagram', quote: named(t('tc.its.diagram'), (block.title ?? t(`tc.dg.${block.name}`)).toLowerCase()) };
    case 'equation':
      return { ask: 'tc.ask.formula', quote: block.label ? block.label : t('tc.its.formula') };
    case 'steps':
      return { ask: 'tc.ask.example', quote: named(t('tc.its.example'), block.title) };
    case 'graph':
      return { ask: 'tc.ask.graph', quote: named(t('tc.its.graph'), block.title) };
    case 'sim':
      return { ask: 'tc.ask.simulation', quote: t('tc.its.simulation', { name: t(`tc.simName.${block.model}`) }) };
    case 'model3d':
      return { ask: 'tc.ask.model', quote: named(t('tc.its.model'), block.title) };
    case 'table':
      return { ask: 'tc.ask.table', quote: t('tc.its.table') };
    case 'chart':
      return { ask: 'tc.ask.chart', quote: named(t('tc.its.chart'), block.title) };
    case 'code':
      return { ask: 'tc.ask.code', quote: t('tc.its.code', { lang: block.lang === 'python' ? 'Python' : 'JavaScript' }) };
    default:
      return null;
  }
}

function AskAbout({ about, onAsk }: { about: { ask: StringKey; quote: string }; onAsk: (quote: string) => void }) {
  const q = quiet();
  const t = useT();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t(about.ask)}
      hitSlop={6}
      onPress={() => {
        haptic.tap();
        onAsk(about.quote);
      }}
      style={{ alignSelf: 'flex-start', marginTop: 8, height: 34, paddingHorizontal: 12, borderRadius: 17, flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderColor: q.line }}
    >
      <Ms name="forum" size={16} color={q.accent} />
      <T k="sm" w="700" color={q.accentInk}>
        {t(about.ask)}
      </T>
    </Pressable>
  );
}

/**
 * An answer with lesson blocks: the text in order, each block drawn where Ollie placed it. Without blocks it is the
 * plain answer, exactly as before.
 */
export function LessonBody({
  text,
  blocks,
  final,
  blockState,
  handlers,
  onPartY,
}: {
  text: string;
  blocks?: TutorBlock[];
  final: boolean;
  blockState?: Record<string, BlockState>;
  handlers?: BlockHandlers;
  /** Where each part (a run of text or a block, in order) sits inside the body, for the lesson map's jumps. */
  onPartY?: (part: number, y: number) => void;
}) {
  if (!blocks?.length) return <AnswerView text={text} final={final} />;
  const at = (i: number) => (onPartY ? (e: LayoutChangeEvent) => onPartY(i, e.nativeEvent.layout.y) : undefined);
  return (
    <View style={{ gap: 14 }}>
      {segmentsOf(text, blocks).map((s, i) =>
        s.type === 'text' ? (
          <View key={`t${i}`} onLayout={at(i)}>
            <AnswerView text={s.text} final={final} />
          </View>
        ) : (
          // Measured outside the arrival animation: inside it, every block would sit at 0.
          <View key={s.block.id} onLayout={at(i)}>
            <Arrive>
              <BlockView block={s.block} state={blockState?.[s.block.id]} handlers={handlers} />
            </Arrive>
          </View>
        ),
      )}
    </View>
  );
}

/**
 * Which part of the body each line of the plan points at: drawn lines go to their block (in order), explanation lines to
 * the next run of text. -1 when the part has not arrived.
 */
export function planTargets(plan: PlanItem[], text: string, blocks: TutorBlock[]): number[] {
  const segments = segmentsOf(text, blocks);
  const texts = segments.map((s, i) => (s.type === 'text' ? i : -1)).filter((i) => i >= 0);
  const drawn = segments.map((s, i) => (s.type === 'block' ? i : -1)).filter((i) => i >= 0);
  let d = 0;
  let last = -1;
  return plan.map((item) => {
    if (item.kind === 'text') {
      const next = texts.find((i) => i > last) ?? -1;
      if (next >= 0) last = next;
      return next;
    }
    const target = drawn[d] ?? -1;
    d += 1;
    if (target >= 0) last = target;
    return target;
  });
}


const PLAN_ICON: Record<PlanItem['kind'], string> = {
  text: 'notes',
  equation: 'function',
  steps: 'format_list_numbered',
  quiz: 'quiz',
  cards: 'style',
  table: 'table',
  code: 'code',
  diagram: 'schema',
  graph: 'show_chart',
  chart: 'bar_chart',
  sim: 'tune',
  model3d: 'view_in_ar',
  callout: 'lightbulb',
  terms: 'sell',
  recap: 'psychology',
};

export type LessonLevel = 'simpler' | 'standard' | 'challenge';

/** Which lines of the plan have arrived: drawn parts by the blocks received, explanations once anything after them has. */
export function planTicks(plan: PlanItem[], blocks: number, final: boolean): boolean[] {
  if (final) return plan.map(() => true);
  let drawn = 0;
  const done = plan.map((item) => {
    if (item.kind === 'text') return false;
    drawn += 1;
    return drawn <= blocks;
  });
  for (let i = done.length - 2; i >= 0; i--) if (plan[i].kind === 'text' && done.slice(i + 1).some(Boolean)) done[i] = true;
  return done;
}

/**
 * The lesson's outline as Ollie announced it: a title with "3 of 6", a progress bar, and one chip per part. Parts tick
 * off as they arrive; the next one pulses; after Stop, parts that never came are dashed. Tapping an arrived part jumps to
 * it. `pinned` is the slim copy that sticks under the header while the lesson is read.
 */
export function LessonMap({
  plan,
  blocks,
  final,
  stopped,
  level,
  rebuilding,
  onJump,
  pinned,
}: {
  plan: PlanItem[];
  blocks: number;
  /** The answer has finished (every part is in). A stopped answer is not final. */
  final: boolean;
  stopped?: boolean;
  level?: LessonLevel;
  /** Being written again at another level. */
  rebuilding?: boolean;
  onJump?: (index: number) => void;
  pinned?: boolean;
}) {
  const q = quiet();
  const t = useT();
  const ticks = planTicks(plan, blocks, final);
  const building = !final && !stopped;
  const next = building ? ticks.findIndex((d) => !d) : -1;
  const built = ticks.filter(Boolean).length;
  const levelName = t(`tc.lv.${level ?? 'standard'}`);
  const title = building ? (rebuilding ? t('tc.map.rebuild', { level: levelName }) : t('tc.stage.building')) : stopped ? t('tc.map.stopped') : t('tc.map.yours', { level: levelName });
  // The slim pinned copy says where the lesson is ("Now: …"); the full one names every part below its bar.
  const nowLine = building && next >= 0 ? t('tc.map.now', { part: plan[next].label }) : title;
  const count = building && next >= 0 ? t('tc.map.part', { n: next + 1, total: plan.length }) : t('tc.map.count', { n: built, total: plan.length });
  const segments = (
    <View style={{ flexDirection: 'row', gap: 4, paddingHorizontal: pinned ? 16 : 12 }}>
      {plan.map((item, i) => {
        const ready = ticks[i];
        const lost = !!stopped && !ready;
        return (
          <Pressable
            key={i}
            accessibilityElementsHidden
            importantForAccessibility="no"
            disabled={!ready || !onJump}
            hitSlop={{ top: 12, bottom: 12 }}
            onPress={() => {
              haptic.tap();
              onJump?.(i);
            }}
            style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: ready ? q.goodFill : i === next ? q.accent : lost ? 'transparent' : q.line, borderWidth: lost ? 1 : 0, borderStyle: 'dashed', borderColor: q.mute }}
          />
        );
      })}
    </View>
  );
  return (
    <View
      accessibilityLabel={t('tc.map.a11y', { title, n: built, total: plan.length, parts: plan.map((x, i) => (ticks[i] ? t('tc.map.ready', { part: x.label }) : x.label)).join('; ') })}
      style={[
        { gap: 8, paddingVertical: 10, borderRadius: pinned ? 0 : 18, backgroundColor: pinned ? 'transparent' : q.page },
        pinned ? { paddingTop: 2, paddingBottom: 12 } : { borderWidth: 1.5, borderColor: q.line },
      ]}
    >
      {pinned ? (
        <Row gap={8} style={{ paddingHorizontal: 16 }}>
          <T k="sm" w="800" color={q.accentInk} numberOfLines={1} style={{ flex: 1 }}>
            {nowLine}
          </T>
          <T k="sm" w="700" color={q.sub}>
            {count}
          </T>
        </Row>
      ) : (
        <Row gap={8} style={{ paddingHorizontal: 12 }}>
          {building ? (
            <Pulse>
              <ArtIcon name="stage-preparing" size={24} />
            </Pulse>
          ) : (
            <ArtIcon name={stopped ? 'stage-retaking' : 'plan-lesson'} size={24} />
          )}
          <T k="tag" color={q.accentInk} numberOfLines={1} style={{ flex: 1 }}>
            {title.toUpperCase()}
          </T>
          <T k="tag" color={q.sub}>{count}</T>
        </Row>
      )}
      {segments}
      {pinned ? null : (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingHorizontal: 12 }}>
        {plan.map((item, i) => {
          const ready = ticks[i];
          const now = i === next;
          const lost = !!stopped && !ready;
          return (
            <Animated.View key={i} entering={FadeIn.delay(pinned ? 0 : i * 80).duration(200)}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ disabled: !ready || !onJump }}
                accessibilityLabel={ready ? item.label : t(now ? 'tc.map.soon' : lost ? 'tc.map.lost' : 'tc.map.coming', { part: item.label })}
                disabled={!ready || !onJump}
                onPress={() => {
                  haptic.tap();
                  onJump?.(i);
                }}
                style={{
                  height: 32,
                  paddingHorizontal: 10,
                  borderRadius: 16,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 5,
                  borderWidth: 1,
                  borderStyle: lost ? 'dashed' : 'solid',
                  borderColor: lost ? q.mute : q.line,
                  backgroundColor: now ? q.accentSoft : q.page,
                }}
              >
                {now ? (
                  <Pulse>
                    <Ms name="more_horiz" size={15} color={q.accent} />
                  </Pulse>
                ) : (
                  <Ms name={ready ? 'check' : PLAN_ICON[item.kind]} size={15} color={ready ? q.good : q.mute} />
                )}
                <T k="sm" w={ready || now ? '700' : '600'} color={ready || now ? q.text : q.mute} numberOfLines={1}>
                  {item.label}
                </T>
              </Pressable>
            </Animated.View>
          );
        })}
      </ScrollView>
      )}
    </View>
  );
}
