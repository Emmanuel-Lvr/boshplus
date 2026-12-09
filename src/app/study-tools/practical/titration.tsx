import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';

import { images } from '@/assets';
import { Bar, Btn, Col, Field, K, Row, Segs, T, kp, type SegState } from '@/components/kit';
import { Bench, Magnifier } from '@/components/lab/Apparatus';
import { LAB_PICTURES } from '@/components/lab/pictures';
import { Choice, Label, LabKey, MarkNote, OllieCard, Panel, PicPill, Tip, useElapsed } from '@/components/lab/parts';
import { useBurette } from '@/components/lab/useBurette';
import { showMoment } from '@/components/moments/host';
import { Bench3D } from '@/components/lab3d/Bench3D';
import { ToolScreen, useToolUsed } from '@/components/studytools/parts';
import { gamePicture } from '@/components/ui/GameIcon';
import { playEvent } from '@/lib/sounds';
import { fmt2, isTwoDp, parseNumber, shuffle } from '@/lab/numbers';
import { windowStart } from '@/lab/reading';
import { awardLabXp, usePracticalStore } from '@/lab/store';
import {
  DROP,
  PRECAUTIONS,
  RUN_LABELS,
  SETUP,
  flaskColour,
  markTitration,
  markingLine,
  newEndPoint,
  newInitialReading,
  runOutcome,
  titrationXp,
  writtenTitre,
  type Run,
  type TitrationMarks,
} from '@/lab/titration';

/** The equipment shown beside each set-up question. */
const SETUP_PICTURE = ['beaker', 'pipette', 'dropperBottle'] as const;

const STEPS = ['Fill the burette', 'Measure the alkali', 'Add the indicator', 'Titrate', 'Precautions', 'Results table', 'Calculate'];
const TITRATE = 3;
const PRECAUTION_STEP = 4;
const TABLE = 5;
const CALC = 6;
const MARKED = 7;

const SCI_KEYBOARD = Platform.OS === 'ios' ? 'numbers-and-punctuation' : 'default';
const PINK = flaskColour({ colourless: false, pink: 0.5, streak: false });
const CLEAR = 'rgba(220,230,255,0.55)';

type Phase = 'initial' | 'titrate' | 'final';

/** A labelled number field with its unit. */
function NumberField({ label, hint, value, onChange, unit, sci, accessibilityLabel }: { label: string; hint?: string; value: string; onChange: (v: string) => void; unit: string; sci?: boolean; accessibilityLabel: string }) {
  const p = kp();
  return (
    <Col gap={6}>
      <Label color={p.violetInk}>{label}</Label>
      {hint ? (
        <T k="sm" color={p.sub}>
          {hint}
        </T>
      ) : null}
      <Row gap={8}>
        <Field value={value} onChangeText={onChange} keyboardType={sci ? SCI_KEYBOARD : 'decimal-pad'} autoCorrect={false} autoCapitalize="none" maxLength={16} accessibilityLabel={accessibilityLabel} style={{ flex: 1, fontSize: 20, fontWeight: '900', borderColor: value ? K.blue : p.field }} />
        <T k="b" w="900" color={p.sub}>
          {unit}
        </T>
      </Row>
    </Col>
  );
}

/**
 * The full titration (canvas boards "Bench", "Table" and "Marking"): set up the apparatus, a rough titration and three
 * accurate ones read from a magnified burette, precautions, the results table, the calculation, then Ollie marks it out of 11.
 */
export default function FullTitration() {
  const [grab, setGrab] = useState(false);
  useToolUsed('practical');
  const p = kp();
  const router = useRouter();
  const [startedAt] = useState(() => Date.now());
  const elapsed = useElapsed(startedAt);
  const addEntry = usePracticalStore((s) => s.addEntry);
  const recordSkill = usePracticalStore((s) => s.recordSkill);
  const setLastTitre = usePracticalStore((s) => s.setLastTitre);

  const [step, setStep] = useState(0);
  const [setupPicks, setSetupPicks] = useState<number[][]>([[], [], []]);

  // The titrations.
  const [end, setEnd] = useState(newEndPoint);
  const [runs, setRuns] = useState<Run[]>([]);
  const [initial, setInitial] = useState(newInitialReading);
  const [phase, setPhase] = useState<Phase>('initial');
  const [initialText, setInitialText] = useState('');
  const [finalText, setFinalText] = useState('');
  const [stillPink, setStillPink] = useState(false);
  const burette = useBurette(end, initial);
  const runIndex = runs.length;
  const runLabel = RUN_LABELS[Math.min(runIndex, 3)];

  // Afterwards.
  const [precautionOrder] = useState(() => shuffle(PRECAUTIONS));
  const [precautions, setPrecautions] = useState<string[]>([]);
  const [chosen, setChosen] = useState<number[]>([]);
  const [meanText, setMeanText] = useState('');
  const [nAcid, setNAcid] = useState('');
  const [nAlk, setNAlk] = useState('');
  const [conc, setConc] = useState('');
  const [marks, setMarks] = useState<TitrationMarks | null>(null);
  const [xp, setXp] = useState(0);

  const segs: SegState[] = STEPS.map((_, i) => (i < step ? 'ok' : i === step ? 'now' : 'off'));

  /* ---------------- set-up steps */
  const setupDone = (i: number) => setupPicks[i].some((k) => SETUP[i].options[k].right);
  const pickSetup = (i: number, k: number) => {
    if (setupDone(i) || setupPicks[i].includes(k)) return;
    setSetupPicks((all) => all.map((list, j) => (j === i ? [...list, k] : list)));
    playEvent(SETUP[i].options[k].right ? 'answer.right' : 'answer.wrong');
  };

  /* ---------------- titrating */
  const roughTitre = runs[0] ? writtenTitre(runs[0]) : null;
  const recordInitial = () => {
    if (!initialText.trim()) return;
    playEvent('task.check');
    setPhase('titrate');
    setStillPink(false);
  };
  const stopRun = () => {
    if (burette.delivered === 0) return;
    if (runOutcome(burette.delivered, end) === 'early') {
      setStillPink(true);
      playEvent('answer.wrong');
      return;
    }
    playEvent('answer.pick');
    setStillPink(false);
    setPhase('final');
    // Stopped on the very drop that turned it (canvas "BoshPlus new animation moments", board 7). The reading is not shown:
    // reading the burette is the next step for the student.
    if (runOutcome(burette.delivered, end) === 'perfect') showMoment({ kind: 'endpoint', props: { reading: null, from: PINK, to: flaskColour({ colourless: true, pink: 0, streak: false }) } });
  };
  const recordFinal = () => {
    if (!finalText.trim()) return;
    const run: Run = { label: runLabel, initial, final: burette.reading, initialText: initialText.trim(), finalText: finalText.trim() };
    const next = [...runs, run];
    setRuns(next);
    playEvent('task.check');
    setInitialText('');
    setFinalText('');
    if (next.length >= 4) {
      setStep(PRECAUTION_STEP);
      return;
    }
    setInitial(newInitialReading());
    burette.refill();
    setPhase('initial');
  };

  /* ---------------- marking */
  const handIn = () => {
    const m = markTitration({ runs, chosen, meanText, molesAcidText: nAcid, molesAlkaliText: nAlk, concText: conc, precautions });
    setMarks(m);
    setStep(MARKED);
    const given = awardLabXp(titrationXp(m.total));
    setXp(given);
    const readingsRight = runs.every((r) => parseNumber(r.initialText) !== null && Math.abs((parseNumber(r.initialText) ?? 0) - r.initial) < 0.001 && Math.abs((parseNumber(r.finalText) ?? 0) - r.final) < 0.001);
    recordSkill('reading', readingsRight);
    recordSkill('tables', m.sections[0].got === m.sections[0].max && m.sections[1].got === m.sections[1].max);
    recordSkill('errors', m.sections[3].got === m.sections[3].max);
    setLastTitre(m.mean);
    playEvent(m.total === m.max ? 'result.perfect' : m.total >= 6 ? 'result.pass' : 'result.low');
    addEntry({
      kind: 'titration',
      title: 'Acid–base titration',
      subject: 'chemistry',
      score: m.total,
      max: m.max,
      summary: `mean titre ${fmt2(m.mean)} cm³`,
      details: [
        ...runs.map((r) => `${r.label === 'Rough' ? 'Rough' : `Titre ${r.label}`}: final ${r.finalText}, initial ${r.initialText}, titre ${fmt2(writtenTitre(r))} cm³`),
        ...m.working.map((w) => `${w.ok ? 'Right' : 'Wrong'}: ${w.text}`),
        `Precautions: ${PRECAUTIONS.filter((x) => precautions.includes(x.id)).map((x) => x.text.toLowerCase()).join('; ') || 'none'}`,
      ],
    });
  };
  const newReadings = () => {
    setEnd(newEndPoint());
    setRuns([]);
    setInitial(newInitialReading());
    burette.refill();
    setPhase('initial');
    setInitialText('');
    setFinalText('');
    setPrecautions([]);
    setChosen([]);
    setMeanText('');
    setNAcid('');
    setNAlk('');
    setConc('');
    setMarks(null);
    setXp(0);
    setStep(TITRATE);
  };

  /* ---------------- the bench drawing for each step */
  const bench = () => {
    if (step < TITRATE) {
      const filled = setupDone(0);
      const flask = setupDone(2) ? PINK : setupDone(1) ? CLEAR : 'transparent';
      return <Bench reading={initial} empty={!filled} flask={flask} side="labels" accessibilityLabel={`A burette${filled ? ' of hydrochloric acid' : ', empty,'} clamped to a retort stand above a conical flask${setupDone(1) ? ` of sodium hydroxide${setupDone(2) ? ' turned pink by phenolphthalein' : ''}` : ''} on a white tile`} />;
    }
    const colourless = burette.look.colourless;
    return <Bench reading={burette.reading} flask={phase === 'initial' ? PINK : flaskColour(burette.look)} streak={burette.look.streak && !colourless} dropKey={burette.dropKey} swirlKey={burette.swirlKey} side="none" style={{ width: '70%', alignSelf: 'center' }} accessibilityLabel={`The burette over the flask. The flask is ${phase !== 'initial' && colourless ? 'colourless' : 'pink'}. Read the burette in the close-up.`} />;
  };

  /* ---------------- footer per step */
  let footer: React.ReactNode = null;
  if (step < TITRATE) footer = <Btn label="Next step" onPress={() => setStep(step + 1)} disabled={!setupDone(step)} />;
  else if (step === TITRATE) {
    if (phase === 'initial') footer = <Btn label="Record the initial reading" onPress={recordInitial} disabled={!initialText.trim()} />;
    else if (phase === 'titrate') footer = <Btn label="Stop: it is colourless" tone="mint" onPress={stopRun} disabled={burette.delivered === 0} />;
    else footer = <Btn label="Record the final reading" onPress={recordFinal} disabled={!finalText.trim()} />;
  } else if (step === PRECAUTION_STEP) footer = <Btn label="Next: results table" onPress={() => setStep(TABLE)} disabled={precautions.length < 2} />;
  else if (step === TABLE) footer = <Btn label="Next: calculate" onPress={() => setStep(CALC)} disabled={chosen.length === 0 || !meanText.trim()} />;
  else if (step === CALC) footer = <Btn label="Hand in to Ollie" onPress={handIn} disabled={!nAcid.trim() || !nAlk.trim() || !conc.trim()} />;
  else
    footer = (
      <Row gap={8}>
        <Btn label="New readings" tone="ghost" onPress={newReadings} flex />
        <Btn label="Next practical" onPress={() => router.push('/study-tools/practical/uncertainty')} flex />
      </Row>
    );

  const tip = useMemo(() => {
    if (step !== TITRATE || phase !== 'titrate') return null;
    if (stillPink) return { tone: 'bad' as const, title: 'Not yet: the flask is still pink', body: 'Stop only when the pink has just gone and stays gone after swirling.' };
    if (runIndex === 0) return { tone: 'info' as const, title: 'Rough titration', body: 'Run the acid in about 1 cm³ at a time, swirling, until the pink goes. Hold +1.00 to keep the tap open. It shows roughly where the end point is.' };
    if (burette.look.streak) return { tone: 'info' as const, title: 'Swirl!', body: 'Colourless where the acid lands, pink again when mixed: you are close to the end point.' };
    const near = roughTitre !== null && burette.delivered >= roughTitre - 1;
    return near ? { tone: 'info' as const, title: 'Slow down', body: 'Within about 1 cm³ of your rough titre. Add one drop at a time and swirl after each drop.' } : { tone: 'info' as const, title: `Titre ${runLabel}`, body: `Run in quickly to about ${roughTitre !== null ? fmt2(roughTitre - 1) : '1 cm³ before your rough titre'} cm³ of acid, then go drop by drop.` };
  }, [step, phase, stillPink, runIndex, burette.look.streak, burette.delivered, roughTitre, runLabel]);

  /* ---------------- the table */
  const titres = runs.map(writtenTitre);
  const toggleChosen = (i: number) => setChosen((c) => (c.includes(i) ? c.filter((x) => x !== i) : [...c, i].sort()));
  const badText = runs.flatMap((r) => [r.finalText, r.initialText]).find((t) => !isTwoDp(t));
  const fixed = badText ? parseNumber(badText) : null;

  return (
    <ToolScreen scrollEnabled={!grab}
      title="Acid–base titration"
      subtitle={step === MARKED ? 'Marked by Ollie' : `Step ${step + 1} of 7`}
      fallback="/study-tools/practical"
      backIcon="close"
      backLabel="Leave the titration"
      right={<PicPill tone="violet" picture="timer" label={elapsed} accessibilityLabel={`Time so far ${elapsed}`} />}
      footer={<View style={{ paddingHorizontal: 16 }}>{footer}</View>}
    >
      <Col gap={12} style={{ paddingHorizontal: 16, paddingBottom: 16 }}>
        <Bench3D practicalId="o-acid-alkali" height={240} companion onGrab={setGrab} drive={[{ key: 'titration', id: burette.dropKey, cmd: { type: 'press', label: '+1 drop' } }, { key: 'titration', id: burette.swirlKey, cmd: { type: 'press', label: 'Swirl' } }]} />
        {step < MARKED ? <Segs items={segs} accessibilityLabel={`Step ${step + 1} of 7: ${STEPS[step]}`} /> : null}

        {step <= TITRATE ? (
          <Panel style={step === TITRATE ? { alignItems: 'center' } : undefined}>
            {/* The narrower bench while titrating keeps the controls in view; the bench top still runs edge to edge. */}
            {step === TITRATE ? <LinearGradient colors={['#EDE7DD', '#D9CFBF']} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: `${(30 / 330) * 100}%` }} /> : null}
            {bench()}
          </Panel>
        ) : null}

        {/* ---------------- set-up questions */}
        {step < TITRATE ? (
          <>
            <View style={{ borderRadius: 20, backgroundColor: p.card, borderWidth: 1.5, borderColor: p.line, padding: 14, gap: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Image source={LAB_PICTURES[SETUP_PICTURE[step]]} contentFit="contain" style={{ width: 44, height: 44 }} accessibilityIgnoresInvertColors />
                <Label color={p.violetInk}>{`Step ${step + 1} · ${SETUP[step].title}`}</Label>
              </View>
              <T k="b" w="900" size={16} lh={22}>
                {SETUP[step].question}
              </T>
              {SETUP[step].options.map((o, k) => {
                const picked = setupPicks[step].includes(k);
                return <Choice key={o.text} label={o.text} size={15} height={50} state={picked ? (o.right ? 'right' : 'wrong') : 'idle'} onPress={() => pickSetup(step, k)} disabled={setupDone(step)} />;
              })}
            </View>
            {setupPicks[step].length > 0 ? (() => {
              const last = SETUP[step].options[setupPicks[step][setupPicks[step].length - 1]];
              return <OllieCard tone={last.right ? 'ok' : 'bad'} title={last.right ? 'Right' : 'Not that one'} body={last.why} small />;
            })() : null}
            {step > 0 ? (
              <Col gap={6}>
                {SETUP.slice(0, step).map((s) => (
                  <Row key={s.id} gap={8}>
                    <Image source={gamePicture('check_circle')} contentFit="contain" style={{ width: 20, height: 20 }} accessibilityIgnoresInvertColors />
                    <T k="sm" color={p.sub} style={{ flex: 1 }}>
                      {s.title}: {s.options.find((o) => o.right)?.text.toLowerCase()}
                    </T>
                  </Row>
                ))}
              </Col>
            ) : null}
          </>
        ) : null}

        {/* ---------------- titrating */}
        {step === TITRATE ? (
          <>
            <Row gap={6}>
              {RUN_LABELS.map((l, i) => {
                const done = runs[i];
                const now = i === runIndex;
                return (
                  <View key={l} style={{ flex: 1, alignItems: 'center', paddingVertical: 6, borderRadius: 12, backgroundColor: done ? p.mintBg : now ? p.goldBg : p.card, borderWidth: 1.5, borderColor: done ? K.mint : now ? K.gold : p.line }}>
                    <T k="tag" w="900" color={done ? p.mintInk : now ? p.goldInk : p.sub}>
                      {l === 'Rough' ? 'Rough' : `Titre ${l}`}
                    </T>
                    <T k="lbl" w="900">
                      {done ? fmt2(writtenTitre(done)) : now ? 'now' : '–'}
                    </T>
                  </View>
                );
              })}
            </Row>
            {phase === 'titrate' ? (
              <>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <LabKey label="+1.00 cm³" onPress={() => burette.add(1)} onRepeat={() => burette.add(0.1)} accessibilityHint="Hold to keep the tap open" />
                  <LabKey label="+1 drop" primary onPress={() => burette.add(DROP)} />
                  <LabKey label="Swirl" onPress={burette.swirl} />
                </View>
                {tip ? <OllieCard tone={tip.tone} title={tip.title} body={tip.body} small /> : null}
              </>
            ) : (
              <View style={{ flexDirection: 'row', gap: 12, borderRadius: 20, backgroundColor: p.card, borderWidth: 1.5, borderColor: p.line, padding: 12 }}>
                <View style={{ width: 112, borderRadius: 14, overflow: 'hidden', borderWidth: 1.5, borderColor: p.line }}>
                  <Magnifier value={phase === 'initial' ? initial : burette.reading} start={windowStart(phase === 'initial' ? initial : burette.reading)} accessibilityLabel={`Close-up of the burette scale around ${windowStart(phase === 'initial' ? initial : burette.reading).toFixed(1)} cubic centimetres, with the eye level line at the bottom of the meniscus`} />
                </View>
                <Col gap={8} f1 style={{ justifyContent: 'center' }}>
                  <Label color={p.violetInk}>{runIndex === 0 ? 'Rough titration' : `Titre ${runLabel}`}</Label>
                  <T k="sm" color={p.sub}>
                    {phase === 'initial' ? 'The burette is refilled. Read it in the close-up before you start.' : 'The pink has gone. Read the burette now.'}
                  </T>
                  <NumberField label={phase === 'initial' ? 'Initial reading' : 'Final reading'} value={phase === 'initial' ? initialText : finalText} onChange={phase === 'initial' ? setInitialText : setFinalText} unit="cm³" accessibilityLabel={`${phase === 'initial' ? 'Initial' : 'Final'} burette reading in cubic centimetres`} />
                </Col>
              </View>
            )}
          </>
        ) : null}

        {/* ---------------- precautions */}
        {step === PRECAUTION_STEP ? (
          <View style={{ borderRadius: 20, backgroundColor: p.card, borderWidth: 1.5, borderColor: p.line, padding: 14, gap: 10 }}>
            <Label color={p.violetInk}>Step 5 · Precautions</Label>
            <T k="b" w="900" size={16} lh={22}>
              Choose two precautions you took in this titration.
            </T>
            {precautionOrder.map((x) => {
              const on = precautions.includes(x.id);
              return <Choice key={x.id} label={x.text} size={14} height={48} state={on ? 'chosen' : 'idle'} onPress={() => setPrecautions((c) => (on ? c.filter((y) => y !== x.id) : c.length >= 2 ? [c[1], x.id] : [...c, x.id]))} />;
            })}
          </View>
        ) : null}

        {/* ---------------- results table */}
        {step === TABLE ? (
          <>
            <View style={{ borderRadius: 20, backgroundColor: p.card, borderWidth: 1.5, borderColor: p.line, boxShadow: `0 5px 0 0 ${p.line}`, overflow: 'hidden' }}>
              <View style={{ flexDirection: 'row', backgroundColor: p.bg }}>
                <T k="lbl" w="900" color={p.sub} style={{ flex: 1.5, paddingVertical: 10, paddingHorizontal: 8 }}>
                  Burette / cm³
                </T>
                {RUN_LABELS.map((l) => (
                  <T key={l} k="lbl" w="900" color={p.sub} center style={{ flex: 1, paddingVertical: 10 }}>
                    {l}
                  </T>
                ))}
              </View>
              {(['final', 'initial'] as const).map((row) => (
                <View key={row} style={{ flexDirection: 'row', borderTopWidth: 1.5, borderColor: p.line, alignItems: 'center' }}>
                  <T k="sm" w="700" color={p.sub} style={{ flex: 1.5, paddingVertical: 12, paddingHorizontal: 8 }}>
                    {row === 'final' ? 'Final reading' : 'Initial reading'}
                  </T>
                  {runs.map((r) => {
                    const text = row === 'final' ? r.finalText : r.initialText;
                    const bad = !isTwoDp(text);
                    return (
                      <View key={r.label} style={{ flex: 1, marginVertical: 6, marginHorizontal: 2, borderRadius: 10, paddingVertical: 6, borderWidth: bad ? 2 : 0, borderColor: K.rose, backgroundColor: bad ? p.roseBg : 'transparent' }}>
                        <T k="sm" w="800" center color={bad ? p.roseInk : p.text}>
                          {text}
                        </T>
                      </View>
                    );
                  })}
                </View>
              ))}
              <View style={{ flexDirection: 'row', borderTopWidth: 1.5, borderColor: p.line, alignItems: 'center', backgroundColor: p.goldBg }}>
                <T k="sm" w="900" color={p.sub} style={{ flex: 1.5, paddingVertical: 12, paddingHorizontal: 8 }}>
                  Titre used
                </T>
                {titres.map((t, i) => {
                  if (i === 0)
                    return (
                      <T key="rough" k="sm" w="900" color={p.sub} center style={{ flex: 1 }}>
                        {fmt2(t)}
                      </T>
                    );
                  const on = chosen.includes(i - 1);
                  return (
                    <Pressable key={i} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={`Titre ${i}: ${fmt2(t)} cubic centimetres. ${on ? 'Used for the mean' : 'Not used'}`} onPress={() => toggleChosen(i - 1)} style={{ flex: 1, marginVertical: 6, marginHorizontal: 2, minHeight: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? p.mintBg : p.card, borderWidth: on ? 2 : 1.5, borderColor: on ? K.mint : p.line }}>
                      <T k="sm" w="900" color={on ? p.mintInk : p.text}>
                        {fmt2(t)}
                      </T>
                    </Pressable>
                  );
                })}
              </View>
            </View>
            {badText ? (
              <MarkNote ok={false} bold={`Write ${fixed !== null ? fmt2(fixed) : 'two decimal places'}, not ${badText}.`}>
                Every burette reading needs 2 decimal places, even when the last digit is 0.
              </MarkNote>
            ) : null}
            <Tip>Tap the titres that agree within 0.10 cm³ to use them for the mean. The rough titre never counts.</Tip>
            <View style={{ borderRadius: 20, backgroundColor: p.card, borderWidth: 1.5, borderColor: p.line, padding: 14 }}>
              <NumberField label="Mean titre" hint={chosen.length ? `(${chosen.map((i) => fmt2(titres[i + 1])).join(' + ')}) ÷ ${chosen.length} =` : 'Choose the titres first.'} value={meanText} onChange={setMeanText} unit="cm³" accessibilityLabel="Mean titre in cubic centimetres" />
            </View>
          </>
        ) : null}

        {/* ---------------- calculation */}
        {step === CALC ? (
          <>
            <View style={{ borderRadius: 20, backgroundColor: p.card, borderWidth: 1.5, borderColor: p.line, padding: 14, gap: 14 }}>
              <T k="b" w="800" color={p.sub}>
                0.100 mol/dm³ HCl reacted with 25.0 cm³ of NaOH. Your mean titre: {meanText.trim() || '?'} cm³.
              </T>
              <NumberField label="Moles of HCl" hint="moles = concentration × volume in dm³" value={nAcid} onChange={setNAcid} unit="mol" sci accessibilityLabel="Moles of hydrochloric acid" />
              <NumberField label="Moles of NaOH" hint="HCl + NaOH → NaCl + H₂O" value={nAlk} onChange={setNAlk} unit="mol" sci accessibilityLabel="Moles of sodium hydroxide" />
              <NumberField label="Concentration of NaOH" hint="concentration = moles ÷ volume in dm³" value={conc} onChange={setConc} unit="mol/dm³" sci accessibilityLabel="Concentration of sodium hydroxide in moles per cubic decimetre" />
            </View>
            <Tip>Type small numbers either way: 0.002413 or 2.413e-3.</Tip>
          </>
        ) : null}

        {/* ---------------- Ollie's marking */}
        {step === MARKED && marks ? (
          <>
            <View style={{ borderRadius: 22, backgroundColor: p.card, borderWidth: 1.5, borderColor: p.line, boxShadow: `0 5px 0 0 ${p.line}`, paddingVertical: 16, paddingLeft: 16, paddingRight: 120, minHeight: 124 }} accessible accessibilityLabel={`Ollie’s marking: ${marks.total} out of ${marks.max}. ${markingLine(marks.total, marks.max)}`}>
              <Label>Ollie’s marking · titration</Label>
              <Row gap={6} style={{ alignItems: 'baseline', marginTop: 6 }}>
                <T k="hero" w="900" size={44} lh={50} color={K.blueEdge}>
                  {String(marks.total)}
                </T>
                <T k="h2" w="900" color={p.sub}>
                  / {marks.max}
                </T>
              </Row>
              <T k="sm" color={p.sub} style={{ fontSize: 14 }}>
                {markingLine(marks.total, marks.max)}
              </T>
              <Image source={marks.total >= 6 ? images.labMarking : images.labOops} contentFit="contain" style={{ position: 'absolute', right: 4, bottom: 0, width: 112, height: 124 }} accessibilityIgnoresInvertColors />
            </View>
            <View style={{ borderRadius: 20, backgroundColor: p.card, borderWidth: 1.5, borderColor: p.line, padding: 14, gap: 10 }}>
              {marks.sections.map((s) => (
                <Row key={s.id} gap={10} accessible accessibilityLabel={`${s.label}: ${s.got} out of ${s.max}`}>
                  <T k="b" w="800" style={{ flex: 1 }}>
                    {s.label}
                  </T>
                  <Bar value={(s.got / s.max) * 100} color={s.got === s.max ? K.mint : s.got === 0 ? K.rose : K.gold} style={{ width: 110, height: 8 }} />
                  <T k="b" w="900" style={{ width: 34, textAlign: 'right' }}>
                    {s.got}/{s.max}
                  </T>
                </Row>
              ))}
            </View>
            <View style={{ borderRadius: 20, backgroundColor: p.card, borderWidth: 1.5, borderColor: p.line, padding: 14, gap: 6 }}>
              <Label color={p.violetInk}>Your working</Label>
              {marks.working.map((w) => (
                <Row key={w.text} gap={8} top>
                  <Image source={gamePicture(w.ok ? 'check_circle' : 'cancel')} contentFit="contain" style={{ width: 20, height: 20, marginTop: 1 }} accessibilityLabel={w.ok ? 'Right' : 'Wrong'} />
                  <T k="sm" style={{ flex: 1, fontSize: 14, lineHeight: 20 }}>
                    {w.text}
                  </T>
                </Row>
              ))}
            </View>
            {marks.losses.length ? (
              <Col gap={8}>
                {marks.losses.map((l) => (
                  <View key={l} style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start', borderRadius: 16, backgroundColor: p.goldBg, paddingVertical: 10, paddingHorizontal: 12 }}>
                    <T k="sm" w="900" color={p.goldInk} style={{ fontSize: 14, lineHeight: 20 }}>
                      −1
                    </T>
                    <T k="sm" color={p.sub} style={{ flex: 1, fontSize: 14, lineHeight: 20 }}>
                      {l}
                    </T>
                  </View>
                ))}
              </Col>
            ) : null}
            {xp > 0 ? (
              <Row gap={6} center>
                <Image source={gamePicture('bolt')} contentFit="contain" style={{ width: 26, height: 26 }} accessibilityIgnoresInvertColors />
                <T k="b" w="900" color={p.goldInk}>
                  +{xp} XP earned
                </T>
              </Row>
            ) : null}
            <T k="sm" color={p.sub} center>
              Saved in your practical notebook. This flask needed {fmt2(end)} cm³ of acid.
            </T>
          </>
        ) : null}
      </Col>
    </ToolScreen>
  );
}
