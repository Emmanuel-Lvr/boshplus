import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { Btn, Col, Row } from '@/components/kit';
import { Bench } from '@/components/lab/Apparatus';
import { showMoment } from '@/components/moments/host';
import { LabKey, OllieCard, Panel, PicPill, type Tone } from '@/components/lab/parts';
import { useBurette } from '@/components/lab/useBurette';
import { ToolScreen, useToolUsed } from '@/components/studytools/parts';
import { playEvent } from '@/lib/sounds';
import { fmt2, randomStep, round2 } from '@/lab/numbers';
import { awardLabXp, claimLabChallenge } from '@/lab/store';
import { DROP, flaskColour, newEndPoint, runOutcome, type RunOutcome } from '@/lab/titration';

/** XP for a perfect end point in the trainer. */
const PERFECT_XP = 10;

/**
 * The end-point trainer (canvas board "Endpoint"): run acid in, slow down near the rough titre, add single drops and swirl,
 * then stop on the first drop that turns the flask colourless for good. Each refill is a new flask with its own end point.
 */
export default function EndPointTrainer() {
  useToolUsed('practical');
  const [flask, setFlask] = useState(() => {
    const end = newEndPoint();
    return { end, rough: round2(end + randomStep(0.3, 0.7, DROP)) };
  });
  const burette = useBurette(flask.end, 0);
  const [result, setResult] = useState<RunOutcome | null>(null);
  const [reward, setReward] = useState<string | null>(null);

  const add = (cm3: number) => {
    if (result) return;
    burette.add(cm3);
  };
  const stop = () => {
    if (result) return;
    const outcome = runOutcome(burette.delivered, flask.end);
    setResult(outcome);
    // Today's challenge: the end point within one drop (exactly on it, or one drop past).
    const withinOneDrop = outcome === 'perfect' || (outcome === 'over' && round2(burette.delivered - flask.end) <= DROP);
    let xp = outcome === 'perfect' ? awardLabXp(PERFECT_XP) : 0;
    if (withinOneDrop) xp += claimLabChallenge();
    setReward(xp > 0 ? `+${xp} XP` : null);
    playEvent(outcome === 'perfect' ? 'answer.right' : 'answer.wrong');
    // The end point hit exactly (canvas "BoshPlus new animation moments", board 7): the last drop turns the flask for good.
    if (outcome === 'perfect') showMoment({ kind: 'endpoint', props: { reading: fmt2(burette.reading), from: flaskColour({ colourless: false, pink: 0.5, streak: false }), to: flaskColour({ colourless: true, pink: 0, streak: false }) } });
    if (xp > 0) playEvent('xp.reward');
  };
  const refill = () => {
    const end = newEndPoint();
    setFlask({ end, rough: round2(end + randomStep(0.3, 0.7, DROP)) });
    burette.refill();
    setResult(null);
    setReward(null);
  };

  const tip = useMemo((): { tone: Tone; title: string; body: string } => {
    const v = burette.delivered;
    if (result === 'perfect') return { tone: 'ok', title: `Perfect end point: ${fmt2(v)} cm³`, body: `The first drop that turned the flask colourless for good. Record it to 2 decimal places.${reward ? ` ${reward}.` : ''}` };
    if (result === 'over') return { tone: 'bad', title: `Overshot by ${fmt2(v - flask.end)} cm³`, body: `Once within 1 cm³ of your rough titre (${fmt2(flask.rough)}), add the acid drop by drop and swirl after each one.${reward ? ` Within one drop: ${reward}.` : ''}` };
    if (result === 'early') return { tone: 'bad', title: 'Not yet: the flask is still pink', body: 'The end point is when the pink just disappears and stays gone after swirling.' };
    if (burette.look.streak) return { tone: 'info', title: 'Swirl!', body: 'Colourless where the acid lands, pink again when mixed: you are close to the end point.' };
    if (v >= flask.rough - 1) return { tone: 'info', title: 'Slow down', body: 'You are within about 1 cm³ of the rough titre. Add one drop at a time.' };
    return { tone: 'info', title: 'Add acid steadily', body: `Run in acid quickly at first (hold +1.00 to open the tap). Your rough titre was ${fmt2(flask.rough)} cm³, so slow down from about ${fmt2(flask.rough - 1)}.` };
  }, [burette.delivered, burette.look.streak, flask, result, reward]);

  const colourless = burette.look.colourless;
  return (
    <ToolScreen
      title="End-point trainer"
      subtitle="HCl into NaOH + phenolphthalein"
      fallback="/study-tools/practical"
      right={<PicPill label={`Rough: ${fmt2(flask.rough)}`} accessibilityLabel={`Rough titre ${fmt2(flask.rough)} cubic centimetres`} />}
      footer={
        <Row gap={8} style={{ paddingHorizontal: 16 }}>
          <Btn label="Refill" tone="ghost" onPress={refill} style={{ width: 110 }} />
          <Btn label="Stop and record" tone="mint" onPress={stop} disabled={!!result || burette.delivered === 0} flex />
        </Row>
      }
    >
      <Col gap={12} style={{ paddingHorizontal: 16, paddingBottom: 16 }}>
        <Panel>
          <Bench
            reading={burette.reading}
            flask={flaskColour(burette.look)}
            streak={burette.look.streak && !colourless}
            dropKey={burette.dropKey}
            swirlKey={burette.swirlKey}
            side="reading"
            accessibilityLabel={`Burette reading ${fmt2(burette.reading)} cubic centimetres; the flask is ${colourless ? 'colourless' : 'pink'}`}
          />
        </Panel>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <LabKey label="+1.00 cm³" onPress={() => add(1)} onRepeat={() => add(0.1)} disabled={!!result} accessibilityHint="Hold to keep the tap open" />
          <LabKey label="+1 drop" primary onPress={() => add(DROP)} disabled={!!result} />
          <LabKey label="Swirl" onPress={burette.swirl} disabled={!!result} />
        </View>
        <OllieCard tone={tip.tone} title={tip.title} body={tip.body} />
      </Col>
    </ToolScreen>
  );
}
