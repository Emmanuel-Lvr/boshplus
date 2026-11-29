import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Col, Field, K, Ms, Row, T, kp } from '@/components/kit';
import { EngineHeading, ResultCard, StatCard, StatusLine } from '@/components/lab/engine';
import { LAB_ASPECT, LAB_PICTURES } from '@/components/lab/pictures';
import { MicroscopeField, SpecimenDrawing } from '@/components/lab/Specimen';
import { ToolScreen, useToolUsed } from '@/components/studytools/parts';
import { haptic } from '@/lib/haptics';
import { playEvent } from '@/lib/sounds';
import { findPractical, practicalTag } from '@/lab/catalogue';
import { findScope, type ScopePractical } from '@/lab/scope';
import { awardLabXp, usePracticalStore } from '@/lab/store';

const CALC_XP = 10;
/** World units per mm for specimens seen whole (the flower and the stem); cells are 80 units long. */
const UNITS_PER_MM: Record<string, number> = { flower: 12.3, stem: 100 };

/**
 * Microscope and drawing (canvas board Microscope): choose the objective, focus (coarse, then fine; never coarse at the
 * highest power), draw by the rules, and work out a number from your drawing or your count.
 */
export default function ScopeScreen() {
  useToolUsed('practical');
  const { id } = useLocalSearchParams<{ id?: string }>();
  const practical = findScope(id);
  const entry = findPractical(id);
  if (!practical || !entry) {
    return (
      <ToolScreen title="Practical not found" fallback="/study-tools/practical">
        <View style={{ padding: 16 }}>
          <T k="b">This practical is not in the lab. Go back and pick another one.</T>
        </View>
      </ToolScreen>
    );
  }
  return <ScopeRun key={practical.id} practical={practical} title={entry.title} tag={practicalTag(entry)} />;
}

const num = (s: string) => Number.parseFloat(s.replace(',', '.'));

function ScopeRun({ practical: sp, title, tag }: { practical: ScopePractical; title: string; tag: string }) {
  const p = kp();
  const [lensIndex, setLens] = useState(0);
  const [focused, setFocused] = useState(true);
  const [warn, setWarn] = useState(false);
  const [a, setA] = useState(sp.calc.a.value);
  const [b, setB] = useState(sp.calc.b.value);
  const [saved, setSaved] = useState(false);
  const lens = sp.lenses[lensIndex];
  const top = lensIndex === sp.lenses.length - 1;

  const unitsPerMm = sp.cellMm ? 80 / sp.cellMm : (UNITS_PER_MM[sp.specimen] ?? 100);
  const scale = 304 / (lens.fov * unitsPerMm);
  const across = sp.cellMm ? lens.fov / sp.cellMm : null;
  const answer = sp.calc.out(num(a), num(b));

  const markOpened = usePracticalStore((s) => s.markOpened);
  useEffect(() => {
    markOpened(sp.id, `Looking at ${lens.label === 'Eye' ? 'it by eye' : `×${lens.total}`}${focused ? ', in focus' : ''}.`);
  }, [focused, lens.label, lens.total, markOpened, sp.id]);

  const checkAnswer = () => {
    if (!answer || saved) return;
    setSaved(true);
    const xp = awardLabXp(CALC_XP);
    playEvent('answer.right');
    if (xp > 0) playEvent('xp.reward');
    usePracticalStore.getState().addEntry({ kind: 'scope', title, subject: 'biology', score: 1, max: 1, summary: answer.line, details: [sp.drawTitle, ...sp.labels.map((l) => `Labelled: ${l}`), answer.line] });
  };

  const pickLens = (i: number) => {
    haptic.select();
    setLens(i);
    setFocused(i === 0);
    setWarn(false);
  };
  const coarse = () => {
    haptic.tap();
    if (top && !sp.hand) {
      setWarn(true);
      playEvent('answer.wrong');
    } else {
      setFocused(true);
      setWarn(false);
    }
  };
  const fine = () => {
    haptic.tap();
    setFocused(true);
    setWarn(false);
  };

  const status = warn
    ? { text: `Not at ${lens.label}: the coarse knob can drive the lens into the slide. Use the fine knob only.`, icon: 'warning', tone: 'rose' as const }
    : !focused
      ? { text: top && !sp.hand ? 'Blurry. Turn the fine knob until the edges are sharp.' : sp.hand ? 'Blurry. Move the lens until the parts are sharp.' : 'Blurry. Coarse knob first, then fine.', icon: 'blur_on', tone: 'plain' as const }
      : top
        ? { text: sp.sharp, icon: 'check_circle', tone: 'mint' as const }
        : { text: sp.hand ? 'In focus. Look closer with a stronger lens to see the small parts.' : 'In focus. Centre a clear patch, then turn to the next objective.', icon: 'check_circle', tone: 'mint' as const };
  const magnification = lens.total;
  const drawTitle = answer?.title ?? sp.drawTitle;

  return (
    <ToolScreen title={title} subtitle={tag} fallback="/study-tools/practical">
      <Col gap={16} style={{ paddingHorizontal: 16, paddingBottom: 24 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {sp.prep.map((x) => (
            <View key={x} style={{ paddingVertical: 4, paddingHorizontal: 10, borderRadius: 999, backgroundColor: p.mintBg }}>
              <T k="tag" w="800" color={p.mintInk}>{`✓ ${x}`}</T>
            </View>
          ))}
        </View>

        <View style={{ borderRadius: 20, backgroundColor: '#1B1B2F', padding: 14, gap: 14, boxShadow: '0 5px 0 0 #000000' }}>
          <View style={{ alignSelf: 'center', width: '86%' }}>
            <MicroscopeField
              specimen={sp.specimen}
              scale={scale}
              focused={focused}
              bubble={sp.specimen === 'onion' ? { x: { 0: 196, 1: 214, 2: 236 }[lensIndex] ?? 214, y: { 0: 112, 1: 100, 2: 92 }[lensIndex] ?? 100, r: { 0: 5, 1: 13, 2: 46 }[lensIndex] ?? 13 } : undefined}
              graticule={sp.specimen === 'graticule'}
              accessibilityLabel={`${sp.drawTitle} at ×${magnification}${focused ? ', in focus' : ', out of focus'}`}
            />
          </View>
          <Row gap={12} style={{ alignItems: 'center' }}>
            <Image source={LAB_PICTURES.microscope} contentFit="contain" style={{ width: 150 * LAB_ASPECT.microscope, height: 150 }} accessibilityLabel={sp.hand ? 'Hand lens' : 'Student light microscope'} />
            <Col gap={8} f1>
              <T k="tag" w="800" color="#C9CEFF">
                {sp.hand ? 'LENS' : 'OBJECTIVE LENS'}
              </T>
              <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: 6 }}>
                {sp.lenses.map((l, i) => {
                  const on = i === lensIndex;
                  return (
                    <Pressable
                      key={l.label}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: on }}
                      accessibilityLabel={l.label === 'Eye' ? 'By eye' : `${l.label} objective`}
                      onPress={() => pickLens(i)}
                      style={{ flex: 1, minHeight: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: on ? '#BBC3FF' : 'transparent', backgroundColor: on ? K.blue : '#2E2E46', boxShadow: `0 4px 0 0 ${on ? K.blueEdge : '#000000'}` }}
                    >
                      <T k="b" w="900" size={16} color={on ? '#FFFFFF' : '#F2EFFF'}>
                        {l.label}
                      </T>
                    </Pressable>
                  );
                })}
              </View>
              <T k="tag" w="800" color="#C9CEFF">
                FOCUS
              </T>
              <Row gap={6}>
                <Pressable accessibilityRole="button" onPress={coarse} style={{ flex: 1, minHeight: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: '#2E2E46', boxShadow: '0 4px 0 0 #000000' }}>
                  <T k="b" w="800" size={14} color="#F2EFFF">
                    {sp.hand ? 'Move the lens' : 'Coarse knob'}
                  </T>
                </Pressable>
                <Pressable accessibilityRole="button" onPress={fine} style={{ flex: 1, minHeight: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: '#2E2E46', boxShadow: '0 4px 0 0 #000000' }}>
                  <T k="b" w="800" size={14} color="#F2EFFF">
                    {sp.hand ? 'Hold it steady' : 'Fine knob'}
                  </T>
                </Pressable>
              </Row>
            </Col>
          </Row>
        </View>

        <Row gap={8}>
          <StatCard label={sp.hand ? 'MAGNIFICATION' : 'TOTAL MAGNIFICATION'} value={`×${magnification}`} />
          <StatCard label="FIELD OF VIEW" value={String(lens.fov)} unit="mm" />
        </Row>
        <T k="sm" color={p.sub} style={{ marginTop: -8 }}>
          {sp.hand ? 'Magnification of the lens alone.' : `Eyepiece ×10 × objective ${lens.label}.`}
          {across ? ` About ${across >= 3 ? Math.round(across) : across.toFixed(1)} cells across.` : ''}
        </T>

        <StatusLine icon={status.icon} text={status.text} tone={status.tone} />

        <Col gap={8}>
          <EngineHeading>Your Drawing</EngineHeading>
          <View style={{ backgroundColor: p.card, borderRadius: 12, padding: 12, gap: 10, boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}>
            <SpecimenDrawing specimen={sp.specimen} labels={sp.labels} title={drawTitle} />
            {sp.rules.map((r) => (
              <View key={r} style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
                <View style={{ width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: K.mint }}>
                  <T k="sm" w="900" color="#FFFFFF">
                    ✓
                  </T>
                </View>
                <T k="b" style={{ flex: 1 }}>
                  {r}
                </T>
              </View>
            ))}
          </View>
        </Col>

        <View style={{ backgroundColor: p.card, borderRadius: 12, padding: 16, gap: 10, boxShadow: '0 4px 6px -1px rgba(0,0,0,0.1), 0 2px 4px -2px rgba(0,0,0,0.1)' }}>
          <EngineHeading icon="straighten">{sp.calc.title}</EngineHeading>
          <View style={{ padding: 10, borderRadius: 10, backgroundColor: p.tint }}>
            <T k="b" w="800" center>
              {sp.calc.formula}
            </T>
          </View>
          <Row gap={10}>
            <Col gap={4} f1>
              <T k="tag" w="800" color={p.sub}>
                {sp.calc.a.label}
              </T>
              <Field value={a} onChangeText={setA} onEndEditing={checkAnswer} keyboardType="decimal-pad" accessibilityLabel={sp.calc.a.label.toLowerCase()} />
            </Col>
            <Col gap={4} f1>
              <T k="tag" w="800" color={p.sub}>
                {sp.calc.b.label}
              </T>
              <Field value={b} onChangeText={setB} onEndEditing={checkAnswer} keyboardType="decimal-pad" accessibilityLabel={sp.calc.b.label.toLowerCase()} />
            </Col>
          </Row>
          <T k="sm" color={p.sub}>
            {sp.calc.note}
          </T>
          {answer ? (
            <Pressable accessibilityRole="button" accessibilityLabel={`${answer.line}. Save to your notebook`} onPress={checkAnswer}>
              <ResultCard tag={saved ? answer.tag.replace(/ · \+\d+ XP/, ' · SAVED') : answer.tag} line={answer.line} note={saved ? undefined : 'Tap to save it to your practical notebook.'} />
            </Pressable>
          ) : (
            <ResultCard tag="CHECK YOUR NUMBERS" line="Type both numbers" bad />
          )}
        </View>
        <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
          <Ms name="info" size={18} color={p.sub} />
          <T k="sm" color={p.sub} style={{ flex: 1 }}>
            Give the magnification of your drawing, not of the microscope.
          </T>
        </View>
      </Col>
    </ToolScreen>
  );
}
