import { Image } from 'expo-image';
import { Pressable, ScrollView, View } from 'react-native';
import Animated, { FadeIn, FadeInUp, FadeOut } from 'react-native-reanimated';

import { images } from '@/assets';
import { kp, Ms, Row, T } from '@/components/kit';
import { ArtIcon, type ArtName } from '@/components/ui/ArtIcon';
import { Pulse } from '@/components/ui/motion';
import { haptic } from '@/lib/haptics';
import type { PlanItem } from '@/lib/tutor-blocks';

import { quiet, toneAt } from './quiet';
import { TutorButton } from './TutorButtons';

/* ------------------------------------------------------------------ while a lesson is built */

const SHIMMER_HEIGHT: Partial<Record<PlanItem['kind'], number>> = {
  diagram: 230,
  graph: 230,
  sim: 260,
  model3d: 240,
  quiz: 260,
  equation: 120,
  steps: 180,
  code: 150,
  chart: 200,
  table: 140,
  cards: 180,
  callout: 80,
  terms: 70,
  recap: 160,
};
const DRAWING: Partial<Record<PlanItem['kind'], string>> = { diagram: 'Drawing', graph: 'Plotting', sim: 'Setting up', model3d: 'Building', quiz: 'Writing', code: 'Writing', chart: 'Drawing' };

/** Where the next part of the lesson will appear: a soft shimmer the size of its kind, named. */
export function PartShimmer({ item }: { item: PlanItem }) {
  const q = quiet();
  return (
    <Animated.View entering={FadeIn.duration(220)} exiting={FadeOut.duration(150)} accessibilityLabel={`${item.label} is on its way`}>
      <Pulse>
        <View style={{ height: SHIMMER_HEIGHT[item.kind] ?? 100, borderRadius: 18, borderWidth: 1.5, borderColor: q.line, backgroundColor: q.field, alignItems: 'center', justifyContent: 'center', gap: 6 }}>
          <ArtIcon name="stage-preparing" size={34} />
          <T k="sm" w="700" color={q.accentInk}>
            {`${DRAWING[item.kind] ?? 'Preparing'} ${item.label.toLowerCase()}…`}
          </T>
        </View>
      </Pulse>
    </Animated.View>
  );
}

/* ------------------------------------------------------------------ above the composer */

/** "About the diagram: galvanometer": the part of the lesson the next question is about. */
export function QuotePin({ quote, onClear }: { quote: string; onClear: () => void }) {
  const q = quiet();
  return (
    <Animated.View entering={FadeInUp.duration(180)} exiting={FadeOut.duration(120)} style={{ marginHorizontal: 16, marginBottom: 6 }}>
      <Row gap={8} style={{ paddingLeft: 10, paddingRight: 4, height: 38, borderRadius: 14, backgroundColor: q.accentSoft }}>
        <Ms name="subdirectory_arrow_right" size={18} color={q.accent} />
        <T k="sm" w="700" color={q.accentInk} numberOfLines={1} style={{ flex: 1 }}>
          {`About ${quote}`}
        </T>
        <Pressable accessibilityRole="button" accessibilityLabel="Stop asking about this part" hitSlop={6} onPress={onClear} style={{ width: 32, height: 32, alignItems: 'center', justifyContent: 'center' }}>
          <Ms name="close" size={18} color={q.accentInk} />
        </Pressable>
      </Row>
    </Animated.View>
  );
}

export interface ContextChip {
  icon: string;
  /** Its illustrated icon, drawn in place of the symbol. */
  art?: ArtName;
  label: string;
  /** Sent straight away… */
  prompt?: string;
  /** …or put in the box to be finished by the student. */
  prefill?: string;
}

/** Before a chat: ways to start a question. Each one goes into the box for the student to finish. */
export const START_CHIPS: ContextChip[] = [
  { icon: 'draw', art: 'icon-explain', label: 'Explain visually', prefill: 'Explain visually, with a diagram: ' },
  { icon: 'quiz', art: 'explore-quiz', label: 'Test my knowledge', prefill: 'Test my knowledge of ' },
  { icon: 'schema', art: 'explore-science', label: 'Show me a diagram', prefill: 'Show me a labelled diagram of ' },
  { icon: 'lightbulb', art: 'ask-similar', label: 'Give me an example', prefill: 'Give me a worked example of ' },
  { icon: 'science', art: 'chemistry', label: 'Practical exercises', prefill: 'Give me practical exercises on ' },
];

/** After an answer: the next step, sent as a real question to Ollie about what he just taught. */
export const NEXT_CHIPS: ContextChip[] = [
  { icon: 'child_care', art: 'ask-breakdown', label: 'Explain simpler', prompt: 'Explain that again more simply, with an everyday example.' },
  { icon: 'quiz', art: 'ask-practise', label: 'Quiz me harder', prompt: 'Quiz me with a harder question on this. Wait for my answer.' },
  { icon: 'lightbulb', art: 'ask-similar', label: 'Another example', prompt: 'Give me another worked example of this.' },
  { icon: 'schema', art: 'explore-science', label: 'Draw it differently', prompt: 'Explain this again with a different diagram or picture.' },
  { icon: 'science', art: 'chemistry', label: 'Practical exercise', prompt: 'Give me a practical exercise on this that I can try myself.' },
  { icon: 'description', art: 'exam-practice', label: 'Past-paper question', prompt: 'Give me a past-paper style exam question on this, then wait for my answer.' },
];

export function ContextChips({ chips, onChip }: { chips: ContextChip[]; onChip: (chip: ContextChip) => void }) {
  const q = quiet();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingBottom: 8 }}>
      {chips.map((c, i) => (
        <Pressable
          key={c.label}
          accessibilityRole="button"
          accessibilityLabel={c.label}
          onPress={() => {
            haptic.tap();
            onChip(c);
          }}
          style={{ height: 36, paddingLeft: c.art ? 6 : 12, paddingRight: 12, borderRadius: 18, flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1.5, borderColor: q.line, backgroundColor: q.page }}
        >
          {c.art ? <ArtIcon name={c.art} size={24} /> : <Ms name={c.icon} size={16} color={toneAt(i).fg} />}
          <T k="sm" w="700" color={q.text} numberOfLines={1}>
            {c.label}
          </T>
        </Pressable>
      ))}
    </ScrollView>
  );
}

/* ------------------------------------------------------------------ in the chat */

/** Today's free questions are used: said plainly, with what still works and where Premium is, never pushed. */
export function LimitCard({ total, onRevise, onPremium }: { total: number; onRevise: () => void; onPremium: () => void }) {
  const p = kp();
  const q = quiet();
  return (
    <Animated.View entering={FadeInUp.duration(240)} accessibilityLiveRegion="polite" style={{ alignSelf: 'stretch', alignItems: 'center', gap: 12, paddingHorizontal: 18, paddingVertical: 20, borderRadius: 22, borderWidth: 1.5, borderColor: q.line, backgroundColor: q.page }}>
      <Image source={images.locked} contentFit="contain" style={{ width: 96, height: 96 }} accessibilityIgnoresInvertColors />
      <View style={{ alignItems: 'center', gap: 4 }}>
        <T w="900" size={19} lh={25} center color={q.text}>{`That’s today’s ${total} questions`}</T>
        <T k="sm" color={p.sub} lh={19} center>
          New questions open again at midnight. Everything you asked today stays open, quizzes too.
        </T>
      </View>
      <View style={{ alignSelf: 'stretch', gap: 8 }}>
        <TutorButton main label="Revise today’s cards" art="review-cards" onPress={onRevise} />
        <TutorButton label="About Premium" art="premium" onPress={onPremium} />
      </View>
    </Animated.View>
  );
}
