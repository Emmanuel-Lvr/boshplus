import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, withTiming } from 'react-native-reanimated';

import { ArtIcon, type ArtName } from '@/components/ui/ArtIcon';
import { K, kp, Ms, Row, T, tint, type Tone } from '@/components/kit';
import { LatexView } from '@/components/smartscan/LatexView';
import { haptic } from '@/lib/haptics';
import { latexToUnicode } from '@/lib/maths-text';
import { playEvent } from '@/lib/sounds';
import type { TutorBlock } from '@/lib/tutor-blocks';
import type { BlockState } from '@/store/tutor';

import { quiet } from '../quiet';
import { RichText } from '../RichText';
import { TutorButton } from '../TutorButtons';
import { Arrive, BlockCard, BlockFrame, BlockLabel, PopLater, blockText } from './shared';

type Of<K extends TutorBlock['kind']> = Extract<TutorBlock, { kind: K }>;

/* ------------------------------------------------------------------ equation */

/** A formula drawn properly (KaTeX), with what each symbol means underneath. */
export function EquationBlock({ block }: { block: Of<'equation'> }) {
  const p = kp();
  return (
    <BlockFrame label={block.label || 'Formula'} art="formulas">
      <View>
        <LatexView text={`$$${block.latex}$$`} color={p.text} size={18} label={`Formula: ${latexToUnicode(block.latex)}`} />
      </View>
      {block.symbols?.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 6 }}>
          {block.symbols.map((s) => (
            <View
              key={s.symbol}
              style={{
                width: '50%',
                paddingRight: 8,
                flexDirection: 'row',
                gap: 6,
              }}
            >
              <SymbolText symbol={s.symbol} />
              <T k="sm" color={p.sub} style={{ flex: 1 }}>
                {blockText(s.meaning)}
              </T>
            </View>
          ))}
        </View>
      ) : null}
    </BlockFrame>
  );
}

/** A symbol such as V_s or N_{p}: the letter, then its subscript small and lowered (Unicode has no subscript for most letters). */
function SymbolText({ symbol }: { symbol: string }) {
  const m = /^(\\?[A-Za-z]+)_\{?([^{}]{1,6})\}?$/.exec(symbol.trim());
  if (!m) {
    return (
      <T k="sm" w="900">
        {latexToUnicode(symbol)}
      </T>
    );
  }
  return (
    <Row top>
      <T k="sm" w="900">
        {latexToUnicode(m[1])}
      </T>
      <T k="sm" w="900" size={10} lh={14} style={{ marginTop: 7 }}>
        {latexToUnicode(m[2])}
      </T>
    </Row>
  );
}

/* ------------------------------------------------------------------ steps */

/** A worked example that opens one step at a time, so the student can think before seeing the next line. */
export function StepsBlock({ block }: { block: Of<'steps'> }) {
  const p = kp();
  const [shown, setShown] = useState(1);
  const all = shown >= block.steps.length;
  return (
    <BlockCard label="Worked example" art="ask-breakdown" right={<T k="tag" color={p.mute}>{`Step ${shown} of ${block.steps.length}`}</T>}>
      {block.title ? (
        <T k="h3" style={{ marginBottom: 10 }}>
          {blockText(block.title)}
        </T>
      ) : null}
      <View style={{ gap: 12 }} accessibilityLiveRegion="polite">
        {block.steps.slice(0, shown).map((s, i) => (
          <Arrive key={i}>
            <Row top gap={10}>
              <PopLater delay={60}>
                <View
                  style={{
                    width: 26,
                    height: 26,
                    borderRadius: 13,
                    backgroundColor: quiet().accent,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <T k="lbl" w="900" color={quiet().onAccent}>
                    {i + 1}
                  </T>
                </View>
              </PopLater>
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                {s.title ? <T w="900">{blockText(s.title)}</T> : null}
                <RichText text={blockText(s.body)} />
              </View>
            </Row>
          </Arrive>
        ))}
      </View>
      <Row gap={8} style={{ marginTop: 14 }}>
        {!all ? <TutorButton small label="Show all" onPress={() => setShown(block.steps.length)} /> : null}
        <TutorButton
          small
          flex
          main={!all}
          icon={all ? 'restart_alt' : undefined}
          trailing={all ? undefined : 'arrow_forward'}
          label={all ? 'Start again' : 'Next step'}
          onPress={() => {
            haptic.tap();
            setShown(all ? 1 : shown + 1);
          }}
        />
      </Row>
    </BlockCard>
  );
}

/* ------------------------------------------------------------------ callout */

const CALLOUT: Record<Of<'callout'>['tone'], { art: ArtName; tone: Tone; title: string }> = {
  'real-life': { art: 'explore-world', tone: 'cyan', title: 'In real life' },
  tip: { art: 'ui-hint', tone: 'gold', title: 'Tip' },
  mistake: { art: 'mistakes', tone: 'rose', title: 'Common mistake' },
};

/** A short aside: where this shows up in real life, a tip, or a mistake examiners see often. */
export function CalloutBlock({ block }: { block: Of<'callout'> }) {
  const look = CALLOUT[block.tone];
  const t = tint(look.tone);
  return (
    <Row top gap={12} style={{ padding: 12, borderRadius: 16, backgroundColor: t.bg }}>
      <View
        style={{
          width: 36,
          height: 36,
          borderRadius: 11,
          backgroundColor: kp().card,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <ArtIcon name={look.art} size={30} />
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <BlockLabel text={block.title ?? look.title} color={t.fg} />
        <T k="b" lh={21}>
          {blockText(block.text)}
        </T>
      </View>
    </Row>
  );
}

/* ------------------------------------------------------------------ table */

/** A comparison table that scrolls sideways when it is wider than the phone. */
export function TableBlock({ block }: { block: Of<'table'> }) {
  const p = kp();
  const width = block.columns.length > 3 ? 120 : 140;
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{
        borderRadius: 16,
        borderWidth: 1.5,
        borderColor: p.line,
        backgroundColor: p.card,
      }}
    >
      <View accessibilityRole="summary">
        <View style={{ flexDirection: 'row', backgroundColor: quiet().field }}>
          {block.columns.map((c, i) => (
            <View key={i} style={{ width, paddingHorizontal: 12, paddingVertical: 9 }}>
              <T k="tag" color={p.violetInk}>
                {blockText(c).toUpperCase()}
              </T>
            </View>
          ))}
        </View>
        {block.rows.map((row, r) => (
          <View
            key={r}
            style={{
              flexDirection: 'row',
              borderTopWidth: 1,
              borderTopColor: p.line,
            }}
          >
            {row.map((cell, c) => (
              <View key={c} style={{ width, paddingHorizontal: 12, paddingVertical: 9 }}>
                <T k="sm" w={c === 0 ? '800' : '400'} lh={19}>
                  {blockText(cell)}
                </T>
              </View>
            ))}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

/* ------------------------------------------------------------------ cards */

/** Revision cards to flip through right here, and save to the Revise deck in one tap. */
export function CardsBlock({
  block,
  state,
  onState,
  onSave,
}: {
  block: Of<'cards'>;
  state?: BlockState;
  onState: (patch: BlockState) => void;
  onSave: (cards: { front: string; back: string }[]) => void;
}) {
  const p = kp();
  const calm = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const card = block.cards[index];
  const front = useAnimatedStyle(() => ({
    transform: [
      { perspective: 900 },
      {
        rotateY: withTiming(flipped ? '180deg' : '0deg', {
          duration: calm ? 0 : 500,
        }),
      },
    ],
  }));
  const back = useAnimatedStyle(() => ({
    transform: [
      { perspective: 900 },
      {
        rotateY: withTiming(flipped ? '360deg' : '180deg', {
          duration: calm ? 0 : 500,
        }),
      },
    ],
  }));
  const next = () => {
    haptic.tap();
    setFlipped(false);
    setIndex((i) => (i + 1) % block.cards.length);
  };
  const face = {
    position: 'absolute' as const,
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backfaceVisibility: 'hidden' as const,
    borderRadius: 20,
    borderWidth: 1.5,
    padding: 16,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    gap: 6,
  };
  return (
    <View style={{ gap: 10 }}>
      <Row between>
        <BlockLabel text={`Revision cards · ${index + 1} of ${block.cards.length}`} art="review-cards" />
        {state?.saved ? (
          <Row gap={4}>
            <Ms name="task_alt" size={16} color={p.mintInk} />
            <T k="tag" color={p.mintInk}>
              SAVED TO REVISE
            </T>
          </Row>
        ) : null}
      </Row>
      <Arrive key={index}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={flipped ? `Answer: ${blockText(card.back)}. Tap to see the question.` : `Question: ${blockText(card.front)}. Tap to see the answer.`}
          onPress={() => {
            haptic.select();
            setFlipped((f) => !f);
          }}
          style={{ height: 160 }}
        >
          <Animated.View
            style={[
              face,
              {
                borderColor: p.line,
                backgroundColor: p.card,
                boxShadow: `0 4px 0 0 ${p.line}`,
              },
              front,
            ]}
          >
            <T k="tag" color={p.violetInk}>
              QUESTION
            </T>
            <T k="h3" center>
              {blockText(card.front)}
            </T>
            <Row gap={4}>
              <Ms name="touch_app" size={16} color={p.mute} />
              <T k="sm" color={p.mute}>
                Tap to flip
              </T>
            </Row>
          </Animated.View>
          <Animated.View
            style={[
              face,
              {
                borderColor: K.mint,
                backgroundColor: p.mintBg,
                boxShadow: `0 4px 0 0 ${K.mintEdge}`,
              },
              back,
            ]}
          >
            <T k="tag" color={p.mintInk}>
              ANSWER
            </T>
            <T k="b" w="700" center>
              {blockText(card.back)}
            </T>
          </Animated.View>
        </Pressable>
      </Arrive>
      <Row gap={8}>
        <View style={{ flex: 1 }}>
          <TutorButton small label="Again" icon="replay" onPress={next} />
        </View>
        <View style={{ flex: 1 }}>
          <TutorButton small main label="Got it" icon="check" onPress={next} />
        </View>
      </Row>
      {!state?.saved ? (
        <TutorButton
          small
          art="review-cards"
          label={`Save ${block.cards.length === 1 ? 'this card' : `all ${block.cards.length} cards`} to Revise`}
          onPress={() => {
            onSave(block.cards);
            onState({ saved: true });
            haptic.success();
            playEvent('action.saved');
          }}
        />
      ) : null}
    </View>
  );
}
