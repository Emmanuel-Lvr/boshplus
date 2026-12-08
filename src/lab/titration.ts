/**
 * The acid–base titration practical: 0.100 mol/dm³ HCl from a burette into 25.0 cm³ of NaOH with phenolphthalein.
 * Everything here is plain data and arithmetic, so the screens only draw it and the marking can be tested.
 *
 * The marking follows how GCE examiners mark a titration: readings to 2 decimal places, readings that match the burette,
 * concordant titres (within 0.10 cm³) chosen for the mean, the mole calculation with error carried forward, and precautions.
 */

import { closeTo, fmt2, fmtSci, fmtSf, isTwoDp, parseNumber, randomStep, round2, same, type Rng } from './numbers';

export const ACID_CONC = 0.1;
export const PIPETTE_CM3 = 25.0;
/** One drop from a burette. */
export const DROP = 0.05;
/** Two titres are concordant when they agree to within this. */
export const CONCORDANT = 0.1;

/** The volume of acid this flask needs (unknown to the student). */
export const newEndPoint = (rng: Rng = Math.random): number => randomStep(22.0, 26.0, DROP, rng);
/** Where the acid stands after refilling: not always exactly 0.00, as in a real lab. */
export const newInitialReading = (rng: Rng = Math.random): number => randomStep(0, 1.5, DROP, rng);

export type RunOutcome = 'early' | 'perfect' | 'over';

/** What stopping now means: still pink (early), the first drop that turned it colourless (perfect), or past it. */
export function runOutcome(added: number, end: number): RunOutcome {
  if (same(round2(added), end)) return 'perfect';
  return added > end ? 'over' : 'early';
}

export interface FlaskLook {
  colourless: boolean;
  /** How pink the flask is (0 to 1), fading as the end point nears. */
  pink: number;
  /** A colourless patch where the acid lands that turns pink again on swirling: the sign the end point is close. */
  streak: boolean;
}

export function flaskLook(added: number, end: number): FlaskLook {
  const left = round2(end - added);
  if (left <= 0) return { colourless: true, pink: 0, streak: false };
  return { colourless: false, pink: left <= 0.6 ? 0.32 : 0.5, streak: left <= 1.5 };
}

/** The colour of the flask's contents for the drawing. */
export const flaskColour = (look: FlaskLook): string => (look.colourless ? 'rgba(220,230,255,0.55)' : `rgba(236,72,153,${look.pink})`);

export type RunLabel = 'Rough' | '1' | '2' | '3';
export const RUN_LABELS: RunLabel[] = ['Rough', '1', '2', '3'];

export interface Run {
  label: RunLabel;
  /** What the burette really showed. */
  initial: number;
  final: number;
  /** What the student wrote down. */
  initialText: string;
  finalText: string;
}

/** The titre from what the student wrote (what an examiner sees), or from the burette when a value cannot be read. */
export function writtenTitre(run: Run): number {
  const i = parseNumber(run.initialText) ?? run.initial;
  const f = parseNumber(run.finalText) ?? run.final;
  return round2(f - i);
}

export const realTitre = (run: Run): number => round2(run.final - run.initial);

/**
 * The titres an examiner would average: the largest group that agree within 0.10 cm³ (the tightest one on a tie).
 * Indices are into `titres`. Empty when no two agree.
 */
export function concordantSet(titres: number[]): number[] {
  let best: number[] = [];
  let bestSpread = Infinity;
  const n = titres.length;
  for (let mask = 1; mask < 1 << n; mask += 1) {
    const idx = Array.from({ length: n }, (_, i) => i).filter((i) => mask & (1 << i));
    if (idx.length < 2) continue;
    const vals = idx.map((i) => titres[i]);
    const spread = round2(Math.max(...vals) - Math.min(...vals));
    if (spread > CONCORDANT + 1e-9) continue;
    if (idx.length > best.length || (idx.length === best.length && spread < bestSpread)) {
      best = idx;
      bestSpread = spread;
    }
  }
  return best;
}

/** The mean titre, to 2 decimal places (24.10 and 24.15 give 24.13). */
export const meanTitre = (values: number[]): number => (values.length === 0 ? 0 : round2(values.reduce((a, b) => a + b, 0) / values.length));

export const molesAcid = (titre: number): number => (ACID_CONC * titre) / 1000;
export const concentrationAlkali = (molesAlkali: number): number => molesAlkali / (PIPETTE_CM3 / 1000);

export interface Precaution {
  id: string;
  text: string;
  right: boolean;
}

export const PRECAUTIONS: Precaution[] = [
  { id: 'tile', text: 'Place a white tile under the flask to see the colour change', right: true },
  { id: 'dropwise', text: 'Add the acid drop by drop near the end point', right: true },
  { id: 'walls', text: 'Rinse the inside of the flask with distilled water near the end', right: true },
  { id: 'eye', text: 'Read the bottom of the meniscus at eye level', right: true },
  { id: 'shake', text: 'Shake the burette before each reading', right: false },
  { id: 'rinse-naoh', text: 'Rinse the burette with the NaOH solution', right: false },
];

/** The three set-up questions before titrating, each with one right answer. */
export interface SetupStep {
  id: string;
  title: string;
  question: string;
  options: { text: string; right: boolean; why: string }[];
}

export const SETUP: SetupStep[] = [
  {
    id: 'burette',
    title: 'Fill the burette',
    question: 'What do you rinse the burette with before filling it?',
    options: [
      { text: 'The hydrochloric acid', right: true, why: 'Rinsing with the acid means no water is left inside to dilute it.' },
      { text: 'Distilled water only', right: false, why: 'Water left inside would dilute the acid and make every titre too big. Rinse with the acid itself.' },
      { text: 'The sodium hydroxide', right: false, why: 'NaOH left in the burette would react with the acid before it reaches the flask. Rinse with the acid.' },
    ],
  },
  {
    id: 'pipette',
    title: 'Measure the alkali',
    question: 'Which apparatus measures exactly 25.0 cm³ of NaOH into the flask?',
    options: [
      { text: 'A 25.0 cm³ volumetric pipette', right: true, why: 'A pipette delivers 25.0 cm³ to ±0.06 cm³, precise enough for a titration.' },
      { text: 'A 50 cm³ measuring cylinder', right: false, why: 'A measuring cylinder is far less precise (about ±0.5 cm³). Use a volumetric pipette.' },
      { text: 'A 100 cm³ beaker', right: false, why: 'Beaker marks are only rough guides. Use a volumetric pipette.' },
    ],
  },
  {
    id: 'indicator',
    title: 'Add the indicator',
    question: 'How much phenolphthalein do you add to the flask?',
    options: [
      { text: '2 or 3 drops', right: true, why: 'A few drops are enough to see the colour change. Indicator is a weak acid itself, so more would change the titre.' },
      { text: 'About 5 cm³', right: false, why: 'Too much indicator reacts with the alkali and changes the titre. Two or three drops are enough.' },
      { text: 'None: the colour changes on its own', right: false, why: 'HCl and NaOH are both colourless, so without an indicator you cannot see the end point.' },
    ],
  },
];

export interface MarkLine {
  text: string;
  ok: boolean;
}

export interface MarkSection {
  id: 'recording' | 'concordant' | 'calculation' | 'precautions';
  label: string;
  got: number;
  max: number;
}

export interface TitrationMarks {
  sections: MarkSection[];
  total: number;
  max: number;
  /** The working, line by line, with a tick or a cross. */
  working: MarkLine[];
  /** Each mark lost, with how to win it back. */
  losses: string[];
  mean: number;
  concentration: number;
}

export interface TitrationAnswer {
  runs: Run[];
  /** Which of the accurate titres (0 to 2 for titres 1 to 3) the student chose for the mean. */
  chosen: number[];
  meanText: string;
  molesAcidText: string;
  molesAlkaliText: string;
  concText: string;
  /** Precaution ids the student chose. */
  precautions: string[];
}

/** Marks out of 11, the way an examiner would, carrying the student's own errors forward through the calculation. */
export function markTitration(a: TitrationAnswer): TitrationMarks {
  const losses: string[] = [];
  const working: MarkLine[] = [];

  // Recording (3): 2 decimal places everywhere, initial readings right, final readings right.
  const texts = a.runs.flatMap((r) => [
    { run: r.label, which: 'initial', text: r.initialText, real: r.initial },
    { run: r.label, which: 'final', text: r.finalText, real: r.final },
  ]);
  const badDp = texts.find((t) => !isTwoDp(t.text));
  const dpMark = badDp ? 0 : 1;
  if (badDp) losses.push(`The ${badDp.which} reading of ${badDp.run === 'Rough' ? 'the rough titre' : `titre ${badDp.run}`} was written as "${badDp.text.trim() || 'nothing'}". Burette readings always take 2 decimal places, such as ${fmt2(badDp.real)}.`);
  const wrongIn = texts.find((t) => t.which === 'initial' && !closeEnough(t.text, t.real));
  const wrongOut = texts.find((t) => t.which === 'final' && !closeEnough(t.text, t.real));
  if (wrongIn) losses.push(`An initial reading does not match the burette: it showed ${fmt2(wrongIn.real)} cm³. Read the burette again after refilling, every time.`);
  if (wrongOut) losses.push(`A final reading does not match the burette: it showed ${fmt2(wrongOut.real)} cm³. Read the bottom of the meniscus at eye level.`);
  const recording = dpMark + (wrongIn ? 0 : 1) + (wrongOut ? 0 : 1);

  // Concordant titres (2): the technique (two real titres within 0.10) and choosing the right ones for the mean.
  const accurate = a.runs.slice(1);
  const realSet = concordantSet(accurate.map(realTitre));
  const technique = realSet.length >= 2 ? 1 : 0;
  if (!technique) losses.push('None of your accurate titres agreed within 0.10 cm³. Near the end point, add the acid one drop at a time and swirl after each drop.');
  const written = accurate.map(writtenTitre);
  const expected = concordantSet(written);
  const chosen = [...a.chosen].sort();
  const choiceOk = expected.length >= 2 ? sameSet(chosen, expected) : chosen.length >= 2;
  if (!choiceOk) losses.push(expected.length >= 2 ? `Use only titres within 0.10 cm³ of each other for the mean: here titre${expected.length > 1 ? 's' : ''} ${expected.map((i) => i + 1).join(' and ')}. The rough titre never counts.` : 'Choose at least two accurate titres for the mean.');
  const concordant = technique + (choiceOk ? 1 : 0);

  // Calculation (4), each step marked from the student's own previous answer (error carried forward).
  const usedValues = (chosen.length ? chosen : expected.length ? expected : [0, 1, 2]).map((i) => written[i]).filter((v) => v !== undefined);
  const trueMean = meanTitre(usedValues);
  const mean = parseNumber(a.meanText);
  const meanOk = mean !== null && Math.abs(mean - trueMean) <= 0.006;
  working.push({ ok: meanOk, text: `Mean titre = ${mean !== null ? fmt2(mean) : '?'} cm³${meanOk ? '' : ` (should be ${fmt2(trueMean)})`}` });
  if (!meanOk) losses.push(`The mean of the titres you chose is ${fmt2(trueMean)} cm³. Add them and divide by how many there are, then give 2 decimal places.`);

  const meanUsed = mean ?? trueMean;
  const nAcidExpected = molesAcid(meanUsed);
  const nAcid = parseNumber(a.molesAcidText);
  const nAcidOk = closeTo(nAcid, nAcidExpected, 0.01);
  working.push({ ok: nAcidOk, text: `n(HCl) = 0.100 × ${fmt2(meanUsed)} ÷ 1000 = ${nAcid !== null ? fmtSci(nAcid, 4) : '?'} mol` });
  if (!nAcidOk) losses.push(`n(HCl) = concentration × volume in dm³ = 0.100 × ${fmt2(meanUsed)} ÷ 1000 = ${fmtSci(nAcidExpected, 4)} mol. Remember to divide cm³ by 1000.`);

  const nAcidUsed = nAcid ?? nAcidExpected;
  const nAlk = parseNumber(a.molesAlkaliText);
  const nAlkOk = closeTo(nAlk, nAcidUsed, 0.01);
  working.push({ ok: nAlkOk, text: `HCl : NaOH = 1 : 1, so n(NaOH) = ${nAlk !== null ? fmtSci(nAlk, 4) : '?'} mol` });
  if (!nAlkOk) losses.push('HCl + NaOH → NaCl + H₂O reacts 1 : 1, so n(NaOH) is the same as n(HCl).');

  const nAlkUsed = nAlk ?? nAcidUsed;
  const concExpected = concentrationAlkali(nAlkUsed);
  const conc = parseNumber(a.concText);
  const concOk = closeTo(conc, concExpected, 0.006);
  working.push({ ok: concOk, text: `[NaOH] = ${fmtSci(nAlkUsed, 4)} ÷ 0.0250 = ${conc !== null ? fmtSf(conc, 3) : '?'} mol/dm³` });
  if (!concOk) losses.push(`[NaOH] = n(NaOH) ÷ volume in dm³ = ${fmtSci(nAlkUsed, 4)} ÷ 0.0250 = ${fmtSf(concExpected, 3)} mol/dm³.`);
  const calculation = (meanOk ? 1 : 0) + (nAcidOk ? 1 : 0) + (nAlkOk ? 1 : 0) + (concOk ? 1 : 0);

  // Precautions (2): one mark for each sensible one, at most two; a wrong one cancels a mark.
  const picked = PRECAUTIONS.filter((p) => a.precautions.includes(p.id));
  const rightPicks = picked.filter((p) => p.right).length;
  const wrongPicks = picked.length - rightPicks;
  const precautions = Math.max(0, Math.min(2, rightPicks) - wrongPicks);
  for (const p of picked.filter((x) => !x.right)) losses.push(`"${p.text}" is not a good precaution${p.id === 'rinse-naoh' ? ': NaOH left in the burette would react with the acid' : ''}.`);
  if (rightPicks < 2) losses.push(`Give ${rightPicks === 0 ? 'two precautions' : 'a second precaution'}, such as "place a white tile under the flask to see the colour change".`);

  const sections: MarkSection[] = [
    { id: 'recording', label: 'Recording', got: recording, max: 3 },
    { id: 'concordant', label: 'Concordant titres', got: concordant, max: 2 },
    { id: 'calculation', label: 'Calculation', got: calculation, max: 4 },
    { id: 'precautions', label: 'Precautions', got: precautions, max: 2 },
  ];
  const total = sections.reduce((s, x) => s + x.got, 0);
  return { sections, total, max: 11, working, losses, mean: meanUsed, concentration: conc ?? concExpected };
}

/** A short line for the top of the marking card. */
export function markingLine(total: number, max: number): string {
  if (total === max) return 'Full marks. That is exam-ready technique.';
  if (total >= max - 2) return `Strong work. ${max - total === 1 ? 'One easy mark' : 'Two easy marks'} to win back.`;
  if (total >= max / 2) return 'A good start. Read the notes below and try new readings.';
  return 'Keep practising: each note below shows how to win a mark back.';
}

/** XP for a marked titration: 3 a mark and 3 for finishing. */
export const titrationXp = (total: number): number => (total > 0 ? total * 3 + 3 : 0);

const closeEnough = (text: string, real: number): boolean => {
  const v = parseNumber(text);
  return v !== null && Math.abs(v - real) < 0.001;
};

const sameSet = (a: number[], b: number[]) => a.length === b.length && a.every((v, i) => v === b[i]);
