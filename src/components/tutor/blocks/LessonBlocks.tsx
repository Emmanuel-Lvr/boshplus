import { View } from 'react-native';

import { K, kp, Ms, Row, T } from '@/components/kit';
import { blockAsText, segmentsOf, type PlanItem, type TutorBlock } from '@/lib/tutor-blocks';
import type { BlockState } from '@/store/tutor';

import { AnswerView } from '../AnswerView';
import { RichText } from '../RichText';
import { CardsBlock, CalloutBlock, EquationBlock, StepsBlock, TableBlock } from './basic';
import { CodeRunBlock } from './CodeRunBlock';
import { DiagramBlock } from './Diagrams';
import { QuizBlock } from './QuizBlock';
import { Arrive, BlockBoundary } from './shared';
import { ChartBlock, GraphBlock, Model3DBlock, SimBlock } from './Visuals';

/** What the screen does when the student uses a block. Left out while the answer is still arriving. */
export interface BlockHandlers {
  onState: (blockId: string, patch: BlockState) => void;
  /** A quiz answered right first time: returns the XP actually given (0 once the day's allowance is used). */
  onRight: () => number;
  onSaveCards: (cards: { front: string; back: string }[]) => void;
}

const NONE: BlockHandlers = {
  onState: () => undefined,
  onRight: () => 0,
  onSaveCards: () => undefined,
};

/** One block, drawn by the app from its checked data. If drawing it ever fails, its words are shown instead. */
export function BlockView({ block, state, handlers = NONE }: { block: TutorBlock; state?: BlockState; handlers?: BlockHandlers }) {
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
  }
  return <BlockBoundary fallback={<RichText text={blockAsText(block)} />}>{view}</BlockBoundary>;
}

/**
 * An answer with lesson blocks: the text in order, each block drawn where Ollie placed it. Without blocks it is the
 * plain answer, exactly as before.
 */
export function LessonBody({ text, blocks, final, blockState, handlers }: { text: string; blocks?: TutorBlock[]; final: boolean; blockState?: Record<string, BlockState>; handlers?: BlockHandlers }) {
  if (!blocks?.length) return <AnswerView text={text} final={final} />;
  return (
    <View style={{ gap: 14 }}>
      {segmentsOf(text, blocks).map((s, i) =>
        s.type === 'text' ? (
          <AnswerView key={`t${i}`} text={s.text} final={final} />
        ) : (
          <Arrive key={s.block.id}>
            <BlockView block={s.block} state={blockState?.[s.block.id]} handlers={handlers} />
          </Arrive>
        ),
      )}
    </View>
  );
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
};

/**
 * The lesson's outline as Ollie announced it, ticking off as the parts arrive: drawn parts count by the blocks received,
 * explanations count once something after them has arrived.
 */
export function LessonMap({ plan, blocks, final }: { plan: PlanItem[]; blocks: number; final: boolean }) {
  const p = kp();
  let drawn = 0;
  const done = plan.map((item) => {
    if (item.kind === 'text') return false;
    drawn += 1;
    return drawn <= blocks;
  });
  // An explanation is written once anything after it is done.
  for (let i = done.length - 2; i >= 0; i--) if (plan[i].kind === 'text' && done.slice(i + 1).some(Boolean)) done[i] = true;
  const ticks = final ? plan.map(() => true) : done;
  const current = final ? -1 : ticks.findIndex((d) => !d);
  return (
    <View
      accessible
      accessibilityLabel={`Lesson plan: ${plan.map((x) => x.label).join(', ')}`}
      style={{
        gap: 6,
        padding: 12,
        borderRadius: 18,
        backgroundColor: p.card,
        borderWidth: 1.5,
        borderColor: p.line,
      }}
    >
      <Row gap={6}>
        <Ms name="map" size={16} color={p.violetInk} />
        <T k="tag" color={p.violetInk}>
          LESSON PLAN
        </T>
      </Row>
      {plan.map((item, i) => {
        const on = i === current;
        return (
          <Arrive key={i} delay={i * 90}>
            <Row gap={10}>
              <View
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: 12,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: ticks[i] ? K.mint : on ? K.blue : p.track,
                }}
              >
                <Ms name={ticks[i] ? 'check' : PLAN_ICON[item.kind]} size={14} color={ticks[i] || on ? '#ffffff' : p.mute} />
              </View>
              <T k="sm" w={on ? '900' : '700'} color={ticks[i] ? p.sub : on ? p.text : p.mute} style={{ flex: 1 }}>
                {item.label}
              </T>
              {on ? (
                <T k="tag" color={p.onTint}>
                  NOW
                </T>
              ) : null}
            </Row>
          </Arrive>
        );
      })}
    </View>
  );
}
