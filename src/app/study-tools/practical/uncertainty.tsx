import { useState } from 'react';
import { View } from 'react-native';

import { Bar, Btn, Col, K, Row, T, kp } from '@/components/kit';
import { Choice, OllieCard, PicPill, Tip } from '@/components/lab/parts';
import { ToolScreen, useToolUsed } from '@/components/studytools/parts';
import { playEvent } from '@/lib/sounds';
import { fmt2, fmtSf } from '@/lab/numbers';
import { awardLabXp, usePracticalStore } from '@/lab/store';
import { ERRORS, fmtAbs, fmtPct, titrationUncertainty, uncertaintyDrill, type DrillQuestion } from '@/lab/uncertainty';

/** The titre used when the student has not done a titration yet (the design's example). */
const EXAMPLE_TITRE = 24.13;
const RIGHT_XP = 4;

/** A table with two columns and a shaded header row. */
function ErrorTable() {
  const p = kp();
  return (
    <View style={{ borderRadius: 20, backgroundColor: p.card, borderWidth: 1.5, borderColor: p.line, overflow: 'hidden' }}>
      <View style={{ flexDirection: 'row', backgroundColor: p.bg }}>
        {['Error', 'Improvement'].map((h) => (
          <T key={h} k="lbl" w="900" color={p.sub} style={{ flex: 1, paddingVertical: 8, paddingHorizontal: 12 }}>
            {h}
          </T>
        ))}
      </View>
      {ERRORS.map((e) => (
        <View key={e.error} style={{ flexDirection: 'row', borderTopWidth: 1.5, borderColor: p.line }}>
          <T k="sm" style={{ flex: 1, paddingVertical: 10, paddingHorizontal: 12 }}>
            {e.error}
          </T>
          <T k="sm" w="800" color={p.mintInk} style={{ flex: 1, paddingVertical: 10, paddingHorizontal: 12 }}>
            {e.fix}
          </T>
        </View>
      ))}
    </View>
  );
}

/** Uncertainty and errors (canvas board "Uncertainty"), from the student's own last titration, then a five-question drill. */
export default function UncertaintyScreen() {
  useToolUsed('practical');
  const p = kp();
  const lastTitre = usePracticalStore((s) => s.lastTitre);
  const recordSkill = usePracticalStore((s) => s.recordSkill);
  const titre = lastTitre ?? EXAMPLE_TITRE;
  const u = titrationUncertainty(titre);
  const [drill, setDrill] = useState<DrillQuestion[] | null>(null);
  const [at, setAt] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [xp, setXp] = useState(0);

  const start = () => {
    setDrill(uncertaintyDrill());
    setAt(0);
    setPicked(null);
    setScore(0);
    setXp(0);
  };
  const q = drill?.[at];
  const done = drill !== null && at >= drill.length;
  const choose = (i: number) => {
    if (!q || picked !== null) return;
    setPicked(i);
    const ok = i === q.answer;
    recordSkill('errors', ok);
    playEvent(ok ? 'answer.right' : 'answer.wrong');
    if (ok) {
      setScore((s) => s + 1);
      setXp((x) => x + awardLabXp(RIGHT_XP));
    }
  };
  const next = () => {
    setPicked(null);
    setAt((v) => v + 1);
    if (drill && at + 1 >= drill.length) playEvent(score === drill.length ? 'result.perfect' : 'result.pass');
  };

  const footer = (
    <View style={{ paddingHorizontal: 16 }}>
      {drill === null || done ? (
        <Btn label={done ? 'Practise 5 more' : 'Practise 5 uncertainty questions'} onPress={start} />
      ) : (
        <Btn label={at + 1 === drill.length ? 'See my score' : 'Next question'} tone={picked === null ? 'off' : 'primary'} disabled={picked === null} onPress={next} />
      )}
    </View>
  );

  return (
    <ToolScreen
      title="Uncertainty and errors"
      subtitle={lastTitre ? 'From your titration' : 'From an example titration'}
      fallback="/study-tools/practical"
      right={drill && !done ? <PicPill tone="violet" label={`${at + 1}/${drill.length}`} /> : null}
      footer={footer}
    >
      <Col gap={12} style={{ paddingHorizontal: 16, paddingBottom: 16 }}>
        {drill && q && !done ? (
          <>
            <View style={{ borderRadius: 20, backgroundColor: p.card, borderWidth: 1.5, borderColor: p.line, boxShadow: `0 5px 0 0 ${p.line}`, padding: 14, gap: 10 }}>
              <T k="tag" w="900" color={p.violetInk}>
                Question {at + 1}
              </T>
              <T k="b" w="800" size={16} lh={22}>
                {q.prompt}
              </T>
            </View>
            {q.options.map((o, i) => (
              <Choice key={o} label={o} size={15} state={picked === null ? 'idle' : i === q.answer ? 'right' : i === picked ? 'wrong' : 'idle'} onPress={() => choose(i)} disabled={picked !== null} />
            ))}
            {picked !== null ? <OllieCard tone={picked === q.answer ? 'ok' : 'bad'} title={picked === q.answer ? 'Right!' : 'Not quite'} body={q.explain} /> : null}
          </>
        ) : done && drill ? (
          <OllieCard tone={score >= 4 ? 'ok' : 'info'} title={`${score} of ${drill.length} right`} body={`${score === drill.length ? 'Every one right. ' : 'Try 5 more: the numbers change every time. '}${xp ? `+${xp} XP.` : ''}`} />
        ) : null}

        {drill === null || done ? (
          <>
            <View style={{ borderRadius: 20, backgroundColor: p.card, borderWidth: 1.5, borderColor: p.line, boxShadow: `0 5px 0 0 ${p.line}`, padding: 14, gap: 10 }}>
              <T k="tag" w="900" color={p.violetInk}>
                Percentage uncertainty
              </T>
              <Col gap={2}>
                <Row between>
                  <T k="b" w="800" style={{ flexShrink: 1 }}>
                    Burette (2 readings × ±0.05)
                  </T>
                  <T k="b" w="800">
                    {fmtPct(u.burettePct)}
                  </T>
                </Row>
                <T k="sm" color={p.sub}>
                  ±0.10 ÷ {fmt2(titre)} × 100
                </T>
                <Bar value={(u.burettePct / u.totalPct) * 100} color={K.blue} style={{ marginTop: 4 }} />
              </Col>
              <Col gap={2}>
                <Row between>
                  <T k="b" w="800" style={{ flexShrink: 1 }}>
                    Pipette (25.0 ± 0.06 cm³)
                  </T>
                  <T k="b" w="800">
                    {fmtPct(u.pipettePct)}
                  </T>
                </Row>
                <T k="sm" color={p.sub}>
                  ±0.06 ÷ 25.0 × 100
                </T>
                <Bar value={(u.pipettePct / u.totalPct) * 100} color={K.violet} style={{ marginTop: 4 }} />
              </Col>
              <Row between style={{ borderTopWidth: 1.5, borderColor: p.line, paddingTop: 10, alignItems: 'baseline' }}>
                <T k="b" w="900">
                  Total
                </T>
                <T k="h2" w="900" color={K.blueEdge}>
                  {fmtPct(u.totalPct)}
                </T>
              </Row>
              <T k="sm" color={p.sub} style={{ fontSize: 14, lineHeight: 20 }}>
                [NaOH] = {fmtSf(u.concentration, 3)} ± {fmtAbs(u.absolute)} mol/dm³
              </T>
            </View>
            <Tip>{u.burettePct >= u.pipettePct ? 'The burette is the biggest source here. A bigger titre (a more dilute acid) would make its percentage uncertainty smaller.' : 'The pipette is the biggest source here. A larger pipette would make its percentage uncertainty smaller.'}</Tip>
            <ErrorTable />
          </>
        ) : null}
      </Col>
    </ToolScreen>
  );
}
