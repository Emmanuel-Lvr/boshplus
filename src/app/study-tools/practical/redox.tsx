import { useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';

import { Btn, Col, K, Ms, Row, T, kp } from '@/components/kit';
import { Bench, Magnifier } from '@/components/lab/Apparatus';
import { EngineHeading, IntroCard, OllieTip, ResultCard, ResultsTable, StatCard, StatusLine } from '@/components/lab/engine';
import { LabKey, Panel } from '@/components/lab/parts';
import { ToolScreen, useToolUsed } from '@/components/studytools/parts';
import { playEvent } from '@/lib/sounds';
import { findPractical, practicalTag } from '@/lab/catalogue';
import { round2 } from '@/lab/numbers';
import { findTitration, isConcordant, newSample, trialOutcome, type TitrationPractical, type TrialOutcome } from '@/lab/redox';
import { awardLabXp, usePracticalStore } from '@/lab/store';

const TRIAL_XP = 10;
const ANSWER_XP = 15;
const PHASES = ['SET UP', 'ROUGH', 'TRIAL 1', 'TRIAL 2', 'WORK IT OUT'];

interface Trial {
  added: number;
  marked: TrialOutcome | null;
  starch: boolean;
}
const fresh = (): Trial => ({ added: 0, marked: null, starch: false });

/**
 * The titration engine (canvas board Titration): the rough titre is done; run two accurate trials drop by drop, stop at
 * the end point, and once the two are concordant work out the answer from their mean.
 */
export default function TitrationEngineScreen() {
  useToolUsed('practical');
  const { id } = useLocalSearchParams<{ id?: string }>();
  const practical = findTitration(id);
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
  return <TitrationRun key={practical.id} practical={practical} tag={practicalTag(entry)} title={entry.title} />;
}

function TitrationRun({ practical: tp, tag, title }: { practical: TitrationPractical; tag: string; title: string }) {
  const p = kp();
  const sample = useMemo(() => newSample(tp), [tp]);
  const [phase, setPhase] = useState(0);
  const [trials, setTrials] = useState<[Trial, Trial]>([fresh(), fresh()]);
  const [early, setEarly] = useState(false);
  const [dropKey, setDropKey] = useState(0);
  const [swirlKey, setSwirlKey] = useState(0);
  const [xpNote, setXpNote] = useState<Record<string, number>>({});
  const answered = useRef(false);

  const live = phase < 2 ? phase : 1;
  const trial = trials[live];
  const end = sample.ends[live];
  const initial = sample.initials[live];
  const reading = round2(initial + trial.added);
  const flask = tp.flask(trial.added, end, trial.starch);
  const locked = trial.marked !== null || phase === 2;

  const titres = trials.map((t) => (t.marked && t.marked !== 'early' ? t.added : null));
  const good = trials.map((t) => t.marked === 'good');
  const concordant = good[0] && good[1] && isConcordant(trials[0].added, trials[1].added);
  const mean = concordant ? round2((trials[0].added + trials[1].added) / 2) : null;

  const markOpened = usePracticalStore((s) => s.markOpened);
  useEffect(() => {
    markOpened(tp.id, phase === 2 ? 'Concordant: your answer is worked out.' : `${PHASES[phase + 2].toLowerCase().replace('trial', 'Trial')} under way. Rough titre ${sample.rough.toFixed(2)} cm³.`);
  }, [markOpened, phase, sample.rough, tp.id]);

  useEffect(() => {
    if (mean === null || answered.current) return;
    answered.current = true;
    const xp = awardLabXp(ANSWER_XP);
    setXpNote((n) => ({ ...n, answer: xp }));
    if (xp > 0) playEvent('xp.reward');
    usePracticalStore.getState().addEntry({
      kind: 'titration',
      title,
      subject: 'chemistry',
      score: 2,
      max: 2,
      summary: `mean titre ${mean.toFixed(2)} cm³`,
      details: [tp.intro.replace(/\*\*/g, ''), `Rough ${sample.rough.toFixed(2)} cm³`, `Trial 1 ${trials[0].added.toFixed(2)} cm³`, `Trial 2 ${trials[1].added.toFixed(2)} cm³`, tp.answer(mean)],
    });
    usePracticalStore.getState().setLastTitre(mean);
  }, [mean, sample.rough, title, tp, trials]);

  const update = (patch: Partial<Trial>) => setTrials((prev) => (live === 0 ? [{ ...prev[0], ...patch }, prev[1]] : [prev[0], { ...prev[1], ...patch }]));
  const add = (cm3: number) => {
    if (locked) return;
    const next = round2(Math.min(50 - initial, trial.added + cm3));
    if (next === trial.added) return;
    setEarly(false);
    update({ added: next });
    setDropKey((k) => k + 1);
    setSwirlKey((k) => k + 1);
  };
  const mark = () => {
    if (locked) return;
    const outcome = trialOutcome(trial.added, end);
    if (outcome === 'early') {
      setEarly(true);
      playEvent('answer.wrong');
      return;
    }
    update({ marked: outcome });
    if (outcome === 'good') {
      const xp = awardLabXp(TRIAL_XP);
      setXpNote((n) => ({ ...n, [`t${live}`]: xp }));
      playEvent('answer.right');
      if (xp > 0) playEvent('xp.reward');
    } else playEvent('answer.wrong');
  };
  const restart = () => {
    setEarly(false);
    update(fresh());
  };
  const nextTrial = () => setPhase(1);

  // The pills: set up and rough are done; then trial 1, trial 2, and work it out.
  const current = phase === 0 ? 2 : phase === 1 ? 3 : 4;
  const feedback = (() => {
    if (early) return { tag: 'TOO EARLY', line: tp.starch && !trial.starch ? 'Not the end point yet. Add starch when it is pale straw, then go drop by drop.' : 'The colour hasn’t changed for good yet. Add a drop at a time until it lasts 30 seconds.', bad: true };
    if (trial.marked === 'over') return { tag: 'OVERSHOT', line: 'You went past the end point, so this titre is too big. Record it, then start the trial again.', bad: true };
    if (trial.marked === 'good') {
      const xp = xpNote[`t${live}`];
      const reward = xp ? ` +${xp} XP` : '';
      if (live === 1 && !concordant) return { tag: 'NOT CONCORDANT', line: 'More than 0.10 cm³ from trial 1. Start this trial again: examiners only average titres within 0.10 cm³.', bad: true };
      if (live === 1) return { tag: `CONCORDANT ✓${reward}`, line: 'Within 0.10 cm³ of trial 1. Now work it out from the mean.', bad: false };
      return { tag: `GOOD END POINT${reward}`, line: `Within a drop. One more trial within 0.10 cm³ of ${trial.added.toFixed(2)} cm³ and you can work it out.`, bad: false };
    }
    return null;
  })();

  const col = (i: 0 | 1) => {
    const t = titres[i];
    return t === null ? [null, null, null] : [(sample.initials[i] + trials[i].added).toFixed(2), sample.initials[i].toFixed(2), trials[i].added.toFixed(2)];
  };
  const c1 = col(0);
  const c2 = col(1);
  const roughFinal = (sample.roughInitial + sample.rough).toFixed(2);

  return (
    <ToolScreen title={tp.title} subtitle={tag} fallback="/study-tools/practical">
      <Col gap={16} style={{ paddingHorizontal: 16, paddingBottom: 24 }}>
        <View accessible accessibilityLabel={`Step ${current + 1} of 5: ${PHASES[current].toLowerCase()}`} style={{ gap: 6 }}>
          <Row gap={6}>
            {PHASES.map((ph, i) => (
              <View key={ph} style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: i < current ? K.blue : i === current ? '#BBC3FF' : p.line }} />
            ))}
          </Row>
          <Row gap={6}>
            {PHASES.map((ph, i) => (
              <T key={ph} k="tag" w="800" color={i === current ? p.primary : p.sub} center style={{ flex: 1, fontSize: 9, letterSpacing: 0.3 }} numberOfLines={1} adjustsFontSizeToFit>
                {ph}
              </T>
            ))}
          </Row>
        </View>

        <IntroCard text={tp.intro} />

        <Row gap={10} style={{ alignItems: 'stretch' }}>
          <Panel style={{ flex: 2 }}>
            <Bench
              reading={reading}
              flask={flask.colour}
              dropKey={dropKey}
              swirlKey={swirlKey}
              side="none"
              liquid={tp.liquid}
              liquidOpacity={tp.liquidOpacity}
              accessibilityLabel={`Burette over a conical flask on a white tile. Reading ${reading.toFixed(2)} cubic centimetres. ${flask.status}`}
            />
          </Panel>
          <View style={{ flex: 1, gap: 6 }}>
            <Panel>
              <Magnifier liquid={tp.liquidOpacity > 0.6 ? tp.liquid : undefined} value={reading} start={Math.floor(reading - 0.5 < 0 ? 0 : reading - 0.5)} accessibilityLabel={`Close-up of the burette scale: the ${tp.meniscus} of the meniscus at ${reading.toFixed(2)}`} />
            </Panel>
            <T k="tag" w="800" color={p.sub} center>
              {tp.meniscus === 'top' ? 'TOP OF MENISCUS' : 'BOTTOM OF MENISCUS'}
            </T>
          </View>
        </Row>

        <Row gap={8}>
          <StatCard label="BURETTE READING" value={reading.toFixed(2)} unit="cm³" accent />
          <StatCard label="ADDED THIS TRIAL" value={trial.added.toFixed(2)} unit="cm³" />
        </Row>

        <StatusLine icon={flask.icon} text={flask.status} tone={flask.tone} />

        {phase < 2 ? (
          <>
            <Row gap={8}>
              <LabKey label="Open tap +1.00" onPress={() => add(1)} onRepeat={() => add(0.5)} disabled={locked} accessibilityHint="Hold to keep the tap open" />
              <LabKey label="One drop +0.05" primary onPress={() => add(0.05)} disabled={locked} />
              {tp.starch ? <LabKey label={trial.starch ? 'Starch in' : 'Add starch'} onPress={() => update({ starch: true })} disabled={locked || trial.starch} /> : null}
            </Row>
            <Row gap={10}>
              <Btn label="Start again" tone="soft" flex onPress={restart} />
              {phase === 0 && trial.marked === 'good' ? <Btn label="Next: trial 2" flex trailingIcon="arrow_forward" onPress={nextTrial} /> : phase === 1 && concordant ? <Btn label="Work it out" flex trailingIcon="calculate" onPress={() => setPhase(2)} /> : <Btn label="Mark end point" tone="mint" flex disabled={locked || trial.added === 0} onPress={mark} />}
            </Row>
          </>
        ) : null}

        {feedback && phase < 2 ? <ResultCard tag={feedback.tag} line={feedback.line} bad={feedback.bad} /> : null}

        <Col gap={8}>
          <EngineHeading>Results Table</EngineHeading>
          <ResultsTable
            firstColumnLeft
            heads={['', 'ROUGH', 'TRIAL 1', 'TRIAL 2']}
            rows={[
              ['Final reading / cm³', roughFinal, c1[0], c2[0]],
              ['Initial reading / cm³', sample.roughInitial.toFixed(2), c1[1], c2[1]],
              ['Titre / cm³', sample.rough.toFixed(2), c1[2], c2[2]],
            ]}
          />
          <T k="sm" color={p.sub}>
            Every reading to 2 decimal places, ending in 0 or 5.
          </T>
        </Col>

        <OllieTip text={tp.tip} />

        <View style={{ backgroundColor: p.card, borderRadius: 12, padding: 16, gap: 10, boxShadow: '0 4px 6px -1px rgba(0,0,0,0.1), 0 2px 4px -2px rgba(0,0,0,0.1)' }}>
          <EngineHeading
            icon="calculate"
            right={
              mean === null ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Ms name="lock" size={14} color={p.sub} />
                  <T k="tag" w="800" color={p.sub}>
                    After 2 concordant
                  </T>
                </View>
              ) : null
            }
          >
            Work It Out
          </EngineHeading>
          <View style={{ padding: 10, borderRadius: 10, backgroundColor: p.tint }}>
            <T k="b" w="800" center>
              {tp.equation}
            </T>
          </View>
          {tp.method.map((m, i) => (
            <T key={m} k="b">{`${i + 1}. ${m}`}</T>
          ))}
          {mean !== null ? <ResultCard tag={`MEAN TITRE ${mean.toFixed(2)} cm³${xpNote.answer ? ` · +${xpNote.answer} XP` : ''}`} line={tp.answer(mean)} note="Use the mean of your concordant titres, never the rough." /> : null}
        </View>
      </Col>
    </ToolScreen>
  );
}
