import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Btn, Col, Foot, KPill, Ms, T, kp } from '@/components/kit';
import { Bench3D } from '@/components/lab3d/Bench3D';
import { OllieTip } from '@/components/lab/engine';
import { ToolScreen, useToolUsed } from '@/components/studytools/parts';
import { haptic } from '@/lib/haptics';
import { ENGINES, findPractical, practicalTag, type LabEngine } from '@/lab/catalogue';
import { kitFor } from '@/lab3d/practicals';

/** What happens in each lab engine, in four plain steps (the briefing's "What you’ll do"). */
const METHOD: Record<LabEngine, string[]> = {
  titration: ['Rinse and fill the burette; read it to 2 decimal places.', 'Pipette 25.0 cm³ into the conical flask and add the indicator.', 'Run in the titrant, then drop by drop near the end point.', 'Repeat until two titres agree within 0.10 cm³.'],
  tube: ['Take a little of the unknown in a clean test tube.', 'Add each reagent a few drops at a time, then in excess.', 'Write what you see: colour, precipitate, gas.', 'Name the ion from your observations.'],
  plot: ['Set the first value and read the instrument.', 'Change one thing a step at a time; keep the rest the same.', 'Fill the results table to the right number of decimal places.', 'Plot the graph and get the answer from the line of best fit.'],
  scope: ['Prepare and mount the specimen.', 'Focus on low power first, then high power.', 'Draw what you see with clean single lines.', 'Label it and work out the magnification.'],
  steps: ['Read the method and get the apparatus ready.', 'Do each step in order; Ollie checks as you go.', 'Answer the questions on why each step matters.', 'Record your result in the notebook.'],
};

/**
 * The briefing before a practical (canvas "Practical Lab in 3D", board Brief): its real apparatus in 3D on the bench,
 * each instrument to open full screen, what you will do, and Start.
 */
export default function PracticalBrief() {
  useToolUsed('practical');
  const { id } = useLocalSearchParams<{ id?: string }>();
  const p = kp();
  const router = useRouter();
  const [grab, setGrab] = useState(false);
  const practical = findPractical(id);
  const kit = kitFor(id);

  if (!practical) {
    return (
      <ToolScreen title="Practical not found" fallback="/study-tools/practical">
        <View style={{ padding: 16 }}>
          <T k="b">This practical is not in the lab. Go back and pick another one.</T>
        </View>
      </ToolScreen>
    );
  }

  const start = () => {
    haptic.tap();
    router.push(practical.href);
  };

  return (
    <ToolScreen
      title={practical.title}
      subtitle="Briefing"
      fallback="/study-tools/practical"
      scrollEnabled={!grab}
      footer={
        <Foot>
          <Btn label="Start the practical" trailingIcon="arrow_forward" onPress={start} />
        </Foot>
      }
    >
      <Col gap={18} style={{ paddingHorizontal: 16, paddingBottom: 24 }}>
        <Bench3D practicalId={practical.id} height={320} onGrab={setGrab} />

        <Col gap={6}>
          <T k="tag" w="900" color={p.sub} style={{ letterSpacing: 0.8 }}>
            {practicalTag(practical)}
          </T>
          <T k="h2" accessibilityRole="header">
            {practical.title}
          </T>
          <T k="b" color={p.sub}>
            {practical.desc}
          </T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
            <KPill upper tone="violet" label={ENGINES[practical.engine].name} />
            <KPill xp upper label="Earns lab XP" />
          </View>
        </Col>

        {kit.length > 0 ? (
          <Col gap={10}>
            <T k="h3" accessibilityRole="header">
              Apparatus in 3D
            </T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 }}>
              {kit.map((k) => (
                <Pressable
                  key={k.key}
                  accessibilityRole="button"
                  accessibilityLabel={`${k.title}, ${k.small}. Open in 3D.`}
                  onPress={() => {
                    haptic.tap();
                    router.push(`/study-tools/lab3d/${k.key}` as Href);
                  }}
                  style={{ width: '48.5%', flexDirection: 'row', alignItems: 'center', gap: 10, padding: 8, borderRadius: 16, backgroundColor: p.card, boxShadow: `0 3px 0 0 ${p.line}` }}
                >
                  <Image source={k.thumb} contentFit="cover" style={{ width: 48, height: 48, borderRadius: 10, backgroundColor: '#E9EDF3' }} accessibilityIgnoresInvertColors />
                  <Col gap={1} f1>
                    <T k="b" w="800" size={14} lh={18} numberOfLines={2}>
                      {k.title}
                    </T>
                    <T k="tag" w="800" color={p.primary} style={{ textTransform: 'none', fontSize: 11 }}>
                      View in 3D
                    </T>
                  </Col>
                </Pressable>
              ))}
            </View>
          </Col>
        ) : null}

        <Col gap={10}>
          <T k="h3" accessibilityRole="header">
            What you’ll do
          </T>
          <View style={{ padding: 14, borderRadius: 16, backgroundColor: p.card, gap: 12, boxShadow: `0 3px 0 0 ${p.line}` }}>
            {METHOD[practical.engine].map((step, i) => (
              <View key={step} style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
                <View style={{ width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: p.tint }}>
                  <T k="b" w="900" size={13} color={p.primary}>
                    {i + 1}
                  </T>
                </View>
                <T k="b" style={{ flex: 1 }}>
                  {step}
                </T>
              </View>
            ))}
          </View>
        </Col>

        <OllieTip text="Turn each instrument in 3D before you start: find the scale you will read and where your eye goes. Most lost marks are misread scales." />

        <Pressable accessibilityRole="link" onPress={() => router.push('/study-tools/lab3d' as Href)} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 44 }}>
          <Ms name="view_in_ar" size={20} color={p.primary} />
          <T k="b" w="800" color={p.primary}>
            See all 44 instruments in 3D
          </T>
        </Pressable>
      </Col>
    </ToolScreen>
  );
}
