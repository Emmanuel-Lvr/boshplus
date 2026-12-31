import { Image } from 'expo-image';
import { Pressable, ScrollView, View } from 'react-native';
import Animated, { FadeIn, FadeInUp, FadeOut } from 'react-native-reanimated';

import { images } from '@/assets';
import { kp, Ms, Row, T } from '@/components/kit';
import { ArtIcon, type ArtName } from '@/components/ui/ArtIcon';
import { Pulse } from '@/components/ui/motion';
import { useT, type StringKey } from '@/i18n';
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
const DRAWING: Partial<Record<PlanItem['kind'], StringKey>> = { diagram: 'tc.part.draw', graph: 'tc.part.plot', sim: 'tc.part.setUp', model3d: 'tc.part.build', quiz: 'tc.part.write', code: 'tc.part.write', chart: 'tc.part.draw' };

/** Where the next part of the lesson will appear: a soft shimmer the size of its kind, named. */
export function PartShimmer({ item }: { item: PlanItem }) {
  const q = quiet();
  const t = useT();
  return (
    <Animated.View entering={FadeIn.duration(220)} exiting={FadeOut.duration(150)} accessibilityLabel={t('tc.part.soon', { part: item.label })}>
      <Pulse>
        <View style={{ height: SHIMMER_HEIGHT[item.kind] ?? 100, borderRadius: 18, borderWidth: 1.5, borderColor: q.line, backgroundColor: q.field, alignItems: 'center', justifyContent: 'center', gap: 6 }}>
          <ArtIcon name="stage-preparing" size={34} />
          <T k="sm" w="700" color={q.accentInk}>
            {t(DRAWING[item.kind] ?? 'tc.part.prepare', { part: item.label.toLowerCase() })}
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
  const t = useT();
  return (
    <Animated.View entering={FadeInUp.duration(180)} exiting={FadeOut.duration(120)} style={{ marginHorizontal: 16, marginBottom: 6 }}>
      <Row gap={8} style={{ paddingLeft: 10, paddingRight: 4, height: 38, borderRadius: 14, backgroundColor: q.accentSoft }}>
        <Ms name="subdirectory_arrow_right" size={18} color={q.accent} />
        <T k="sm" w="700" color={q.accentInk} numberOfLines={1} style={{ flex: 1 }}>
          {t('tc.pin.about', { quote })}
        </T>
        <Pressable accessibilityRole="button" accessibilityLabel={t('tc.pin.clear')} hitSlop={6} onPress={onClear} style={{ width: 32, height: 32, alignItems: 'center', justifyContent: 'center' }}>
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
  label: StringKey;
  /** Sent straight away, in the student's language… */
  prompt?: StringKey;
  /** …or put in the box to be finished by the student. */
  prefill?: StringKey;
}

/** Before a chat: ways to start a question. Each one goes into the box for the student to finish. */
export const START_CHIPS: ContextChip[] = [
  { icon: 'draw', art: 'icon-explain', label: 'tc.chip.visual', prefill: 'tc.chip.visualFill' },
  { icon: 'quiz', art: 'explore-quiz', label: 'tc.chip.test', prefill: 'tc.chip.testFill' },
  { icon: 'schema', art: 'explore-science', label: 'tc.chip.diagram', prefill: 'tc.chip.diagramFill' },
  { icon: 'lightbulb', art: 'ask-similar', label: 'tc.chip.example', prefill: 'tc.chip.exampleFill' },
  { icon: 'science', art: 'chemistry', label: 'tc.chip.practical', prefill: 'tc.chip.practicalFill' },
];

/** After an answer: the next step, sent as a real question to Ollie about what he just taught. */
export const NEXT_CHIPS: ContextChip[] = [
  { icon: 'child_care', art: 'ask-breakdown', label: 'tc.chip.simpler', prompt: 'tc.chip.simplerAsk' },
  { icon: 'quiz', art: 'ask-practise', label: 'tc.chip.harder', prompt: 'tc.chip.harderAsk' },
  { icon: 'lightbulb', art: 'ask-similar', label: 'tc.chip.another', prompt: 'tc.chip.anotherAsk' },
  { icon: 'schema', art: 'explore-science', label: 'tc.chip.redraw', prompt: 'tc.chip.redrawAsk' },
  { icon: 'science', art: 'chemistry', label: 'tc.chip.exercise', prompt: 'tc.chip.exerciseAsk' },
  { icon: 'description', art: 'exam-practice', label: 'tc.chip.past', prompt: 'tc.chip.pastAsk' },
];

export function ContextChips({ chips, onChip }: { chips: ContextChip[]; onChip: (chip: ContextChip) => void }) {
  const q = quiet();
  const t = useT();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingBottom: 8 }}>
      {chips.map((c, i) => (
        <Pressable
          key={c.label}
          accessibilityRole="button"
          accessibilityLabel={t(c.label)}
          onPress={() => {
            haptic.tap();
            onChip(c);
          }}
          style={{ height: 36, paddingLeft: c.art ? 6 : 12, paddingRight: 12, borderRadius: 18, flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1.5, borderColor: q.line, backgroundColor: q.page }}
        >
          {c.art ? <ArtIcon name={c.art} size={24} /> : <Ms name={c.icon} size={16} color={toneAt(i).fg} />}
          <T k="sm" w="700" color={q.text} numberOfLines={1}>
            {t(c.label)}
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
  const t = useT();
  return (
    <Animated.View entering={FadeInUp.duration(240)} accessibilityLiveRegion="polite" style={{ alignSelf: 'stretch', alignItems: 'center', gap: 12, paddingHorizontal: 18, paddingVertical: 20, borderRadius: 22, borderWidth: 1.5, borderColor: q.line, backgroundColor: q.page }}>
      <Image source={images.locked} contentFit="contain" style={{ width: 96, height: 96 }} accessibilityIgnoresInvertColors />
      <View style={{ alignItems: 'center', gap: 4 }}>
        <T w="900" size={19} lh={25} center color={q.text}>{t('tc.limit.title', { n: total })}</T>
        <T k="sm" color={p.sub} lh={19} center>
          {t('tc.limit.body')}
        </T>
      </View>
      <View style={{ alignSelf: 'stretch', gap: 8 }}>
        <TutorButton main label={t('tc.limit.revise')} art="review-cards" onPress={onRevise} />
        <TutorButton label={t('tc.limit.premium')} art="premium" onPress={onPremium} />
      </View>
    </Animated.View>
  );
}
