import { useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';

import { Row, T } from '@/components/kit';
import { haptic } from '@/lib/haptics';
import { playEvent } from '@/lib/sounds';
import type { TutorBlock } from '@/lib/tutor-blocks';
import type { BlockState } from '@/store/tutor';

import { quiet } from '../quiet';
import { TutorButton } from '../TutorButtons';
import { Arrive, BlockFrame, BlockLabel, PopLater, blockText } from './shared';

type Of<K extends TutorBlock['kind']> = Extract<TutorBlock, { kind: K }>;

/** The lesson's key words as chips; tapping one opens what it means, tapping it again closes it. */
export function TermsBlock({ block }: { block: Of<'terms'> }) {
  const q = quiet();
  const [open, setOpen] = useState(-1);
  const term = open >= 0 ? block.terms[open] : undefined;
  return (
    <BlockFrame label="Key words · tap one" art="icon-terms">
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {block.terms.map((t, i) => {
          const on = open === i;
          return (
            <Pressable
              key={t.term}
              accessibilityRole="button"
              accessibilityState={{ expanded: on }}
              accessibilityLabel={`${blockText(t.term)}. ${on ? 'Close' : 'What it means'}`}
              onPress={() => {
                haptic.select();
                setOpen(on ? -1 : i);
              }}
              style={{ paddingHorizontal: 12, height: 34, borderRadius: 17, justifyContent: 'center', backgroundColor: on ? q.accentSoft : q.page, borderWidth: 1, borderColor: on ? q.accent : q.line }}
            >
              <T k="sm" w="700" color={on ? q.accentInk : q.text} numberOfLines={1}>
                {blockText(t.term)}
              </T>
            </Pressable>
          );
        })}
      </View>
      {term ? (
        <Animated.View key={open} entering={FadeIn.duration(180)} exiting={FadeOut.duration(120)} accessibilityLiveRegion="polite" style={{ padding: 12, borderRadius: 14, backgroundColor: q.field }}>
          <T k="sm" lh={20}>
            <T k="sm" w="900">{`${blockText(term.term)}: `}</T>
            {blockText(term.meaning)}
          </T>
        </Animated.View>
      ) : null}
    </BlockFrame>
  );
}

/**
 * "Remember these 3 things" at the end of a lesson. Saving turns each point into a revision card: the question it answers
 * on the front, the point on the back (a point without a question is asked as "Remember: …").
 */
export function RecapBlock({ block, state, onState, onSave }: { block: Of<'recap'>; state?: BlockState; onState: (patch: BlockState) => void; onSave: (cards: { front: string; back: string }[]) => void }) {
  const q = quiet();
  const saved = !!state?.saved;
  const n = block.points.length;
  return (
    <View style={{ gap: 12, paddingHorizontal: 16, paddingVertical: 14, borderRadius: 18, borderWidth: 1.5, borderColor: q.line, backgroundColor: q.page }}>
      <BlockLabel art="review-cards" text={block.title ? blockText(block.title) : `${n} ${n === 1 ? 'thing' : 'things'} to remember`} />
      <View style={{ gap: 10 }}>
        {block.points.map((x, i) => (
          <Arrive key={i} delay={i * 90}>
            <Row top gap={10}>
              <PopLater delay={120 + i * 90}>
                <View style={{ width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: q.bubble }}>
                  <T k="tag" color={q.accentInk}>
                    {i + 1}
                  </T>
                </View>
              </PopLater>
              <T k="b" lh={21} style={{ flex: 1, minWidth: 0 }}>
                {blockText(x.point)}
              </T>
            </Row>
          </Arrive>
        ))}
      </View>
      <TutorButton
        main={!saved}
        disabled={saved}
        icon={saved ? 'check_circle' : 'style'}
        label={saved ? `Saved ${n} cards to Revise` : `Save as ${n} flashcards`}
        accessibilityLabel={saved ? `Saved ${n} cards to Revise` : `Save as ${n} revision cards`}
        onPress={() => {
          haptic.success();
          playEvent('task.check');
          onSave(block.points.map((x) => ({ front: x.question ? blockText(x.question) : `Remember: ${blockText(x.point).slice(0, 80)}…`, back: blockText(x.point) })));
          onState({ saved: true });
        }}
      />
    </View>
  );
}
