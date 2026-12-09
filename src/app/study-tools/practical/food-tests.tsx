import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Btn, Col, K, Row, T, kp } from '@/components/kit';
import { APPARATUS_BG, TestTube } from '@/components/lab/Apparatus';
import { ApparatusStrip, Choice, Label, OllieCard, Tip } from '@/components/lab/parts';
import { showMoment } from '@/components/moments/host';
import { LAB_PICTURES } from '@/components/lab/pictures';
import { Bench3D } from '@/components/lab3d/Bench3D';
import { ToolScreen, useToolUsed } from '@/components/studytools/parts';
import { gamePicture } from '@/components/ui/GameIcon';
import { haptic } from '@/lib/haptics';
import { playEvent } from '@/lib/sounds';
import { FOOD_MAX, FOOD_TESTS, foodChoices, observationFor, randomSample, type FoodId } from '@/lab/food';
import { awardLabXp, usePracticalStore } from '@/lab/store';

interface Result {
  obs: string;
  obsOk: boolean;
  present?: boolean;
  conclusionOk?: boolean;
}

/** A small tube icon in a test row, showing the colour now in the tube. */
function MiniTube({ colour }: { colour: string }) {
  return <View style={{ width: 22, height: 34, borderBottomLeftRadius: 11, borderBottomRightRadius: 11, borderWidth: 2, borderTopWidth: 0, borderColor: '#9A9DB5', overflow: 'hidden', backgroundColor: '#FFFFFF', justifyContent: 'flex-end' }}><View style={{ height: '70%', backgroundColor: colour }} /></View>;
}

/**
 * Food tests (canvas board "FoodTests"): sample X has its own mix of starch, reducing sugar, protein and lipid. For each
 * test, add the reagent, record the full colour change, then conclude. 8 marks.
 */
export default function FoodTests() {
  const [grab, setGrab] = useState(false);
  useToolUsed('practical');
  const p = kp();
  const [sample, setSample] = useState(randomSample);
  const [open, setOpen] = useState<FoodId>('starch');
  const [added, setAdded] = useState<Partial<Record<FoodId, boolean>>>({});
  const [choices, setChoices] = useState<Partial<Record<FoodId, string[]>>>({});
  const [results, setResults] = useState<Partial<Record<FoodId, Result>>>({});
  const [finished, setFinished] = useState<{ total: number; xp: number } | null>(null);
  const addEntry = usePracticalStore((s) => s.addEntry);
  const recordSkill = usePracticalStore((s) => s.recordSkill);

  const test = FOOD_TESTS.find((t) => t.id === open)!;
  const res = results[open];
  const tubeColour = (id: FoodId) => {
    const t = FOOD_TESTS.find((x) => x.id === id)!;
    if (!added[id]) return t.start;
    return sample[id] ? t.positiveColour : t.negativeColour;
  };

  const addReagent = () => {
    // The drops fall and the colour swirls down the tube (canvas "BoshPlus more app moments", board 8). It shows the change,
    // never what it means: recording and concluding are the student's marks.
    showMoment({ kind: 'lab', props: { title: `${test.nutrient} test`, reagent: test.reagent, from: test.start, to: sample[open] ? test.positiveColour : test.negativeColour } });
    setAdded((a) => ({ ...a, [open]: true }));
    setChoices((c) => ({ ...c, [open]: foodChoices(open) }));
    playEvent('answer.pick');
  };
  const record = (obs: string) => {
    if (res) return;
    const ok = obs === observationFor(open, sample[open]);
    recordSkill('tables', ok);
    playEvent(ok ? 'answer.right' : 'answer.wrong');
    setResults((r) => ({ ...r, [open]: { obs, obsOk: ok } }));
  };
  const conclude = (present: boolean) => {
    if (!res || res.present !== undefined) return;
    const ok = present === sample[open];
    playEvent(ok ? 'answer.right' : 'answer.wrong');
    const next = { ...results, [open]: { ...res, present, conclusionOk: ok } };
    setResults(next);
    const left = FOOD_TESTS.find((t) => next[t.id]?.present === undefined);
    if (left) {
      setOpen(left.id);
      return;
    }
    const total = FOOD_TESTS.reduce((s, t) => s + (next[t.id]?.obsOk ? 1 : 0) + (next[t.id]?.conclusionOk ? 1 : 0), 0);
    const xp = awardLabXp(total * 2);
    setFinished({ total, xp });
    playEvent(total === FOOD_MAX ? 'result.perfect' : total >= 5 ? 'result.pass' : 'result.low');
    const found = FOOD_TESTS.filter((t) => sample[t.id]).map((t) => t.nutrient.toLowerCase());
    addEntry({
      kind: 'food',
      title: 'Food tests',
      subject: 'biology',
      score: total,
      max: FOOD_MAX,
      summary: found.join(' and ') || 'none found',
      details: FOOD_TESTS.map((t) => `${t.nutrient} (${t.reagent}): ${next[t.id]?.obs}; ${next[t.id]?.present ? 'present' : 'not present'}${next[t.id]?.obsOk && next[t.id]?.conclusionOk ? '' : ` (should be: ${observationFor(t.id, sample[t.id])}; ${sample[t.id] ? 'present' : 'not present'})`}`),
    });
  };
  const fresh = () => {
    setSample(randomSample());
    setOpen('starch');
    setAdded({});
    setChoices({});
    setResults({});
    setFinished(null);
  };

  return (
    <ToolScreen scrollEnabled={!grab} title="Food tests" subtitle="Sample X · record what you see" fallback="/study-tools/practical" footer={finished ? <View style={{ paddingHorizontal: 16 }}><Btn label="New sample X" tone="ghost" onPress={fresh} /></View> : undefined}>
      <Col gap={12} style={{ paddingHorizontal: 16, paddingBottom: 16 }}>
        <Bench3D practicalId="o-food" height={240} companion onGrab={setGrab} />
        <ApparatusStrip items={[{ picture: 'testTubeRack', label: 'Test tubes' }, { picture: 'dropperBottle', label: 'Reagents' }, { picture: 'waterBath', label: 'Water bath' }, { picture: 'beaker', label: 'Beaker' }]} />
        <Col gap={8}>
          {FOOD_TESTS.map((t) => {
            const r = results[t.id];
            const isOpen = t.id === open && !finished;
            const status = r?.present !== undefined ? `${r.obs}; ${r.present ? 'present' : 'not present'}` : r ? `${r.obs}` : added[t.id] ? `${t.reagent.split(',')[0]} added` : isOpen ? 'Now' : 'Next';
            const allOk = r?.obsOk && r?.conclusionOk;
            return (
              <Pressable
                key={t.id}
                accessibilityRole="button"
                accessibilityState={{ selected: isOpen }}
                accessibilityLabel={`${t.nutrient} test with ${t.reagent}. ${status}`}
                disabled={!!finished}
                onPress={() => {
                  haptic.select();
                  setOpen(t.id);
                }}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 18, backgroundColor: p.card, borderWidth: isOpen ? 2 : 1.5, borderColor: isOpen ? K.blue : p.line, boxShadow: isOpen ? `0 4px 0 0 ${K.blueEdge}` : undefined, opacity: isOpen || r ? 1 : 0.75 }}
              >
                <MiniTube colour={tubeColour(t.id)} />
                <View style={{ flex: 1 }}>
                  <T k="b" w="900" size={14}>
                    {t.nutrient} · {t.reagent}
                  </T>
                  <T k="sm" color={r ? p.sub : p.mute}>
                    {status}
                  </T>
                </View>
                {r?.present !== undefined ? <Image source={gamePicture(allOk ? 'check_circle' : 'cancel')} contentFit="contain" style={{ width: 22, height: 22 }} accessibilityIgnoresInvertColors /> : null}
              </Pressable>
            );
          })}
        </Col>

        {!finished ? (
          <View style={{ flexDirection: 'row', gap: 12, borderRadius: 20, backgroundColor: p.card, borderWidth: 1.5, borderColor: p.line, padding: 12 }}>
            <View style={{ width: 76, borderRadius: 14, backgroundColor: APPARATUS_BG, alignItems: 'center', paddingVertical: 6 }}>
              <View style={{ width: 56 }}>
                <TestTube liquid={tubeColour(open)} ppt={added[open] && sample[open] && test.positivePpt ? test.positivePpt : null} pptKey={added[open] ? 1 : 0} accessibilityLabel={`Test tube of sample X${added[open] ? ` with ${test.reagent}` : ''}`} />
              </View>
            </View>
            <Col gap={8} f1>
              <Label color={p.violetInk}>{`${test.nutrient} test`}</Label>
              {!added[open] ? (
                <>
                  <T k="sm" color={p.sub}>
                    Add {test.reagent} to sample X.
                  </T>
                  {open === 'sugar' ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Image source={LAB_PICTURES.waterBath} contentFit="contain" style={{ width: 44, height: 44 }} accessibilityIgnoresInvertColors />
                      <T k="sm" color={p.sub} style={{ flex: 1 }}>
                        Heat the tube in a boiling water bath for about 5 minutes.
                      </T>
                    </View>
                  ) : null}
                  <Btn sm label="Add the reagent" onPress={addReagent} />
                </>
              ) : !res ? (
                <>
                  <T k="sm" w="800">
                    What colour change do you see?
                  </T>
                  {(choices[open] ?? []).map((c) => (
                    <Choice key={c} label={c} size={13} height={40} onPress={() => record(c)} />
                  ))}
                </>
              ) : res.present === undefined ? (
                <>
                  <T k="sm" w="800">
                    You saw: {res.obs}. So {test.nutrient.toLowerCase()} is…
                  </T>
                  <Row gap={8}>
                    <Btn sm label="Present" tone="mint" onPress={() => conclude(true)} flex />
                    <Btn sm label="Not present" tone="ghost" onPress={() => conclude(false)} flex />
                  </Row>
                </>
              ) : null}
            </Col>
          </View>
        ) : null}

        {finished ? (
          <OllieCard tone={finished.total >= 6 ? 'ok' : 'bad'} title={`${finished.total}/${FOOD_MAX} marks${finished.xp ? ` · +${finished.xp} XP` : ''}`} body={`Sample X contained ${FOOD_TESTS.filter((t) => sample[t.id]).map((t) => t.nutrient.toLowerCase()).join(' and ')}. Saved in your practical notebook.`} />
        ) : null}

        <Tip>Write the full colour change, &quot;blue to brick-red precipitate&quot;, not just &quot;positive&quot;. The conclusion is a separate mark: &quot;reducing sugar present&quot;.</Tip>

        <View style={{ borderRadius: 20, backgroundColor: p.card, borderWidth: 1.5, borderColor: p.line, padding: 14, flexDirection: 'row', gap: 12, alignItems: 'center' }}>
          <Image source={LAB_PICTURES.microscope} contentFit="contain" style={{ width: 52, height: 90 }} accessibilityIgnoresInvertColors />
          <View style={{ flex: 1 }}>
            <Label color={p.violetInk}>Next · draw and label</Label>
            <T k="sm" color={p.sub} style={{ marginTop: 4, fontSize: 14, lineHeight: 20 }}>
              Pencil, clean outlines, no shading, ruled label lines. Magnification = drawing size ÷ actual size.
            </T>
          </View>
        </View>
      </Col>
    </ToolScreen>
  );
}
