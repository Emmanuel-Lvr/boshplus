import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Col, Field, K, Ms, Row, T, kp } from '@/components/kit';
import { EngineHeading, ResultCard, StatCard, StatusLine } from '@/components/lab/engine';
import { LAB_ASPECT, LAB_PICTURES } from '@/components/lab/pictures';
import { MicroscopeField, SpecimenDrawing } from '@/components/lab/Specimen';
import { FocusSnap } from '@/components/moments/NewMoments';
import { Bench3D } from '@/components/lab3d/Bench3D';
import { ToolScreen, useToolUsed } from '@/components/studytools/parts';
import { useT } from '@/i18n';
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
/** Where the focus knob starts, and where each lens is sharp (each a little further than the last). */
const FOCUS_START = 30;
const focusTarget = (lensIndex: number) => 50 + lensIndex * 9;

function ScopeRun({ practical: sp, title, tag }: { practical: ScopePractical; title: string; tag: string }) {
  const [grab, setGrab] = useState(false);
  const p = kp();
  const t = useT();
  const [lensIndex, setLens] = useState(0);
  // The focus knob's position, 0 to 100. Each lens is sharp at its own spot, close to the last (the lenses are nearly parfocal).
  const [focus, setFocus] = useState(FOCUS_START);
  const [knob, setKnob] = useState<'coarse' | 'fine'>('coarse');
  const [ticked, setTicked] = useState<boolean[]>(() => sp.rules.map(() => false));
  const [warn, setWarn] = useState(false);
  const [a, setA] = useState(sp.calc.a.value);
  const [b, setB] = useState(sp.calc.b.value);
  const [saved, setSaved] = useState(false);
  const lens = sp.lenses[lensIndex];
  const top = lensIndex === sp.lenses.length - 1;
  const err = Math.abs(focus - focusTarget(lensIndex));
  const focused = err <= 3;
  const sharpWord = focused ? 'Sharp' : err <= 12 ? 'Nearly there' : 'Blurry';
  const fineOnly = top && !sp.hand;
  const drawn = ticked.filter(Boolean).length;
  const stage = !focused ? 1 : !top ? 2 : drawn < sp.rules.length || !saved ? 3 : 4;
  // The view snaps into focus (canvas "BoshPlus new animation moments", board 8): the first time each lens comes sharp.
  const [snap, setSnap] = useState(0);
  const [snapped, setSnapped] = useState<number[]>([]);
  if (focused && !snapped.includes(lensIndex)) {
    setSnapped([...snapped, lensIndex]);
    setSnap(snap + 1);
  }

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
    setWarn(false);
    if (i === sp.lenses.length - 1 && !sp.hand) setKnob('fine');
  };
  /** Turn the chosen knob one notch: the coarse knob moves far, the fine knob a little. */
  const turn = (dir: -1 | 1) => {
    haptic.tap();
    if (knob === 'coarse' && fineOnly) {
      setWarn(true);
      playEvent('answer.wrong');
      return;
    }
    setWarn(false);
    setFocus((v) => Math.max(0, Math.min(100, v + dir * (sp.hand ? 4 : knob === 'coarse' ? 8 : 2))));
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
    <ToolScreen scrollEnabled={!grab} title={title} subtitle={tag} fallback="/study-tools/practical">
      <Col gap={16} style={{ paddingHorizontal: 16, paddingBottom: 24 }}>
        <Bench3D practicalId={sp.id} height={240} companion onGrab={setGrab} />
        <View accessibilityRole="list" accessibilityLabel="Steps" style={{ flexDirection: 'row', gap: 6 }}>
          {['Slide', 'Find', 'Focus', 'Draw'].map((name, i) => {
            const isDone = i < stage;
            const current = i === stage;
            return (
              <View key={name} accessible accessibilityLabel={`${name}${isDone ? ', done' : current ? ', now' : ''}`} style={{ flex: 1, gap: 4 }}>
                <View style={{ height: 8, borderRadius: 999, backgroundColor: isDone ? K.mint : current ? K.blue : p.halo }} />
                <T k="tag" w="800" color={current ? p.primary : isDone ? p.mintInk : p.mute} style={{ fontSize: 11 }}>
                  {name}
                </T>
              </View>
            );
          })}
        </View>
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
              blur={Math.min(1, err / 30)}
              bubble={sp.specimen === 'onion' ? { x: { 0: 196, 1: 214, 2: 236 }[lensIndex] ?? 214, y: { 0: 112, 1: 100, 2: 92 }[lensIndex] ?? 100, r: { 0: 5, 1: 13, 2: 46 }[lensIndex] ?? 13 } : undefined}
              graticule={sp.specimen === 'graticule'}
              accessibilityLabel={`${sp.drawTitle} at ×${magnification}${focused ? ', in focus' : ', out of focus'}`}
            />
            <FocusSnap play={snap} label={t('nm.focus.tag')} />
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
                {sp.hand ? 'MOVE THE LENS' : 'KNOB'}
              </T>
              {sp.hand ? null : (
                <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: 6 }}>
                  {(['coarse', 'fine'] as const).map((k) => {
                    const on = k === knob;
                    return (
                      <Pressable
                        key={k}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: on }}
                        accessibilityLabel={k === 'coarse' ? 'Coarse knob' : 'Fine knob'}
                        onPress={() => {
                          haptic.select();
                          setKnob(k);
                        }}
                        style={{ flex: 1, minHeight: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: on ? '#BBC3FF' : 'transparent', backgroundColor: on ? '#3A3A5C' : '#2E2E46' }}
                      >
                        <T k="b" w="800" size={14} color="#F2EFFF">
                          {k === 'coarse' ? 'Coarse' : 'Fine'}
                        </T>
                      </Pressable>
                    );
                  })}
                </View>
              )}
            </Col>
          </Row>
          {/* The focus track: where the knob is now, and how sharp the image looks. Turned a notch at a time. */}
          <View style={{ gap: 6 }}>
            <Row between>
              <T k="tag" w="800" color="#C9CEFF">
                FOCUS
              </T>
              <T k="tag" w="900" color={focused ? '#8DFFB0' : '#FFD678'}>
                {sharpWord.toUpperCase()}
              </T>
            </Row>
            <Row gap={8}>
              <Pressable accessibilityRole="button" accessibilityLabel={`Turn the ${sp.hand ? 'lens' : knob + ' knob'} down`} onPress={() => turn(-1)} style={{ width: 48, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: '#2E2E46', boxShadow: '0 4px 0 0 #000000' }}>
                <Ms name="remove" color="#F2EFFF" />
              </Pressable>
              <View accessible accessibilityRole="adjustable" accessibilityLabel={`Focus: ${sharpWord}`} accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={(e) => turn(e.nativeEvent.actionName === 'increment' ? 1 : -1)} style={{ flex: 1, height: 44, justifyContent: 'center' }}>
                <View style={{ height: 8, borderRadius: 999, backgroundColor: '#2E2E46' }} />
                <View style={{ position: 'absolute', left: `${focus}%`, marginLeft: -11, width: 22, height: 22, borderRadius: 11, backgroundColor: focused ? K.mint : '#F2EFFF', borderWidth: 3, borderColor: '#1B1B2F' }} />
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel={`Turn the ${sp.hand ? 'lens' : knob + ' knob'} up`} onPress={() => turn(1)} style={{ width: 48, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: '#2E2E46', boxShadow: '0 4px 0 0 #000000' }}>
                <Ms name="add" color="#F2EFFF" />
              </Pressable>
            </Row>
          </View>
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
          <EngineHeading>Draw It</EngineHeading>
          <View style={{ backgroundColor: p.card, borderRadius: 12, padding: 12, gap: 10, boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}>
            <SpecimenDrawing specimen={sp.specimen} labels={sp.labels} title={drawTitle} />
            <Row between>
              <T k="tag" w="800" color={p.sub}>
                TICK EACH RULE YOUR DRAWING KEEPS
              </T>
              <T k="tag" w="900" color={drawn === sp.rules.length ? p.mintInk : p.sub}>{`${drawn} OF ${sp.rules.length}`}</T>
            </Row>
            {sp.rules.map((r, i) => {
              const on = ticked[i];
              return (
                <Pressable
                  key={r}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={r}
                  onPress={() => {
                    haptic.select();
                    setTicked((prev) => prev.map((x, j) => (j === i ? !x : x)));
                  }}
                  style={{ flexDirection: 'row', gap: 10, alignItems: 'center', minHeight: 44, paddingVertical: 6, paddingHorizontal: 8, borderRadius: 10, backgroundColor: on ? p.mintBg : 'transparent' }}
                >
                  <View style={{ width: 24, height: 24, borderRadius: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? K.mint : p.card, borderWidth: on ? 0 : 2, borderColor: p.line }}>
                    {on ? (
                      <T k="sm" w="900" color="#FFFFFF">
                        ✓
                      </T>
                    ) : null}
                  </View>
                  <T k="b" style={{ flex: 1 }}>
                    {r}
                  </T>
                </Pressable>
              );
            })}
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
