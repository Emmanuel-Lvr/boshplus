import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { Btn, Col, T, kp } from '@/components/kit';
import { APPARATUS_BG, TestTube } from '@/components/lab/Apparatus';
import { ApparatusStrip, Choice, Label, OllieCard } from '@/components/lab/parts';
import { ToolScreen, useToolUsed } from '@/components/studytools/parts';
import { playEvent } from '@/lib/sounds';
import { IONS, ION_ORDER, markQualitative, observationChoices, randomIon, TESTS, type IonId, type TestId } from '@/lab/qualitative';
import { awardLabXp, usePracticalStore } from '@/lab/store';

interface Logged {
  test: TestId;
  /** What the student recorded. */
  obs: string;
  right: boolean;
}

/**
 * Qualitative analysis (canvas board "Qualitative"): add NaOH(aq) and NH₃(aq), a few drops then in excess, record what you
 * see, then name the cation. Each fresh sample is a new unknown.
 */
export default function Qualitative() {
  useToolUsed('practical');
  const p = kp();
  const [ion, setIon] = useState<IonId>(() => randomIon());
  const [current, setCurrent] = useState<TestId | null>(null);
  const [n, setN] = useState(0);
  const [log, setLog] = useState<Logged[]>([]);
  const [choices, setChoices] = useState<string[]>([]);
  const [guesses, setGuesses] = useState<IonId[]>([]);
  const [finished, setFinished] = useState<{ total: number; max: number; xp: number } | null>(null);
  const addEntry = usePracticalStore((s) => s.addEntry);
  const recordSkill = usePracticalStore((s) => s.recordSkill);

  const x = IONS[ion];
  const cur = current ? x.tests[current] : null;
  const pending = current !== null && !log.some((l) => l.test === current);

  const addReagent = (t: TestId) => {
    if (finished) return;
    setCurrent(t);
    setN((v) => v + 1);
    playEvent('answer.pick');
    if (!log.some((l) => l.test === t)) setChoices(observationChoices(ion, t));
  };
  const record = (obs: string) => {
    if (!current || !pending) return;
    const right = obs === x.tests[current].obs;
    recordSkill('tables', right);
    playEvent(right ? 'answer.right' : 'answer.wrong');
    setLog((l) => [...l, { test: current, obs, right }]);
  };
  const guess = (g: IonId) => {
    if (finished || guesses.includes(g)) return;
    const next = [...guesses, g];
    setGuesses(next);
    if (g !== ion) {
      playEvent('answer.wrong');
      return;
    }
    const marks = markQualitative(log.filter((l) => l.right).length, next.length, true);
    const xp = awardLabXp(marks.total * 2);
    setFinished({ ...marks, xp });
    playEvent(marks.total === marks.max ? 'result.perfect' : 'result.pass');
    addEntry({
      kind: 'qualitative',
      title: 'Qualitative analysis',
      subject: 'chemistry',
      score: marks.total,
      max: marks.max,
      summary: `X was ${x.label}`,
      details: [`Solution X: ${x.solution}`, ...log.map((l) => `${TESTS.find((t) => t.id === l.test)?.label}: ${l.obs}${l.right ? '' : ` (should be: ${x.tests[l.test].obs})`}`), `Conclusion: ${x.label}, ${x.name}`],
    });
  };
  const fresh = () => {
    setIon((old) => randomIon(Math.random, old));
    setCurrent(null);
    setLog([]);
    setChoices([]);
    setGuesses([]);
    setFinished(null);
  };

  const last = guesses.length ? IONS[guesses[guesses.length - 1]] : null;
  const right = last?.id === ion;
  const tubeLabel = cur && current ? `Test tube after adding ${TESTS.find((t) => t.id === current)?.label}` : `Test tube of ${x.solution} solution X`;
  const verdictBody = useMemo(() => (last ? (right ? `${x.because}${finished ? ` ${finished.total}/${finished.max} marks${finished.xp ? `, +${finished.xp} XP` : ''}.` : ''}` : last.wouldGive) : ''), [last, right, x, finished]);

  return (
    <ToolScreen
      title="Qualitative analysis"
      subtitle="Solution X · which cation is it?"
      fallback="/study-tools/practical"
      footer={
        <View style={{ paddingHorizontal: 16 }}>
          <Btn label="Fresh sample of X" tone="ghost" onPress={fresh} />
        </View>
      }
    >
      <Col gap={12} style={{ paddingHorizontal: 16, paddingBottom: 16 }}>
        <ApparatusStrip items={[{ picture: 'testTubeRack', label: 'Test tubes' }, { picture: 'dropperBottle', label: 'NaOH(aq)' }, { picture: 'dropperBottle', label: 'NH₃(aq)' }, { picture: 'washBottle', label: 'Distilled water' }]} />
        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'stretch' }}>
          <View style={{ width: 112, borderRadius: 20, backgroundColor: APPARATUS_BG, borderWidth: 1.5, borderColor: p.line, alignItems: 'center', justifyContent: 'center', paddingVertical: 10 }}>
            <View style={{ width: 52 }}>
              <TestTube liquid={cur ? cur.liquid : x.liquid} ppt={cur ? cur.ppt : null} pptKey={n} accessibilityLabel={tubeLabel} />
            </View>
          </View>
          <Col gap={8} f1>
            <Label>Add a reagent</Label>
            {TESTS.map((t) => (
              <Choice key={t.id} label={t.label} size={13} height={44} state={current === t.id ? 'chosen' : 'idle'} onPress={() => addReagent(t.id)} disabled={!!finished} />
            ))}
          </Col>
        </View>

        {pending ? (
          <View style={{ gap: 8, borderRadius: 18, padding: 12, backgroundColor: p.violetBg }}>
            <T k="b" w="900" color={p.violetInk}>
              What do you see? Record it.
            </T>
            {choices.map((c) => (
              <Choice key={c} label={c} size={14} height={44} onPress={() => record(c)} />
            ))}
          </View>
        ) : null}

        <View style={{ borderRadius: 18, backgroundColor: p.card, borderWidth: 1.5, borderColor: p.line, overflow: 'hidden' }}>
          <View style={{ flexDirection: 'row', backgroundColor: p.bg }}>
            <T k="lbl" w="900" color={p.sub} style={{ flex: 1, padding: 8, paddingHorizontal: 10 }}>
              Test
            </T>
            <T k="lbl" w="900" color={p.sub} style={{ flex: 1.4, padding: 8, paddingHorizontal: 10 }}>
              Observation
            </T>
          </View>
          {log.map((l) => (
            <View key={l.test} style={{ flexDirection: 'row', borderTopWidth: 1.5, borderColor: p.line }}>
              <T k="sm" w="800" style={{ flex: 1, padding: 8, paddingHorizontal: 10 }}>
                {TESTS.find((t) => t.id === l.test)?.label}
              </T>
              <T k="sm" color={l.right ? p.sub : p.roseInk} style={{ flex: 1.4, padding: 8, paddingHorizontal: 10 }}>
                {l.right ? l.obs : `${l.obs}. Look again: ${x.tests[l.test].obs.toLowerCase()}`}
              </T>
            </View>
          ))}
          {log.length === 0 ? (
            <T k="sm" color={p.sub} style={{ padding: 10, borderTopWidth: 1.5, borderColor: p.line }}>
              Add a reagent to start. Solution X is {x.solution}.
            </T>
          ) : null}
        </View>

        <Col gap={6}>
          <Label>The cation in X is</Label>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {ION_ORDER.map((id) => (
              <Choice key={id} label={IONS[id].label} center height={46} size={16} style={{ flex: 1, paddingHorizontal: 4 }} state={guesses.includes(id) ? (id === ion ? 'right' : 'wrong') : 'idle'} onPress={() => guess(id)} disabled={!!finished} accessibilityLabel={IONS[id].name} />
            ))}
          </View>
        </Col>

        {last ? <OllieCard tone={right ? 'ok' : 'bad'} title={right ? `Correct: ${x.name}, ${x.label}` : `Not ${last.label}`} body={verdictBody} /> : null}
      </Col>
    </ToolScreen>
  );
}
