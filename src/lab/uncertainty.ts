/**
 * Uncertainty and errors from a titration: the percentage uncertainty of the burette and the pipette, the total, and the
 * result with its absolute uncertainty. Plus a short generated drill of the same kinds of question.
 */

import { fmtSf, pick, randomStep, shuffle, type Rng } from './numbers';
import { ACID_CONC, PIPETTE_CM3 } from './titration';

/** Half the smallest burette division, and two readings make one titre. */
export const BURETTE_READING = 0.05;
export const PIPETTE_UNCERTAINTY = 0.06;

export interface TitrationUncertainty {
  burettePct: number;
  pipettePct: number;
  totalPct: number;
  concentration: number;
  absolute: number;
}

const pct2 = (v: number) => Math.round(v * 100) / 100;

export function titrationUncertainty(titre: number): TitrationUncertainty {
  const burettePct = ((2 * BURETTE_READING) / titre) * 100;
  const pipettePct = (PIPETTE_UNCERTAINTY / PIPETTE_CM3) * 100;
  const totalPct = burettePct + pipettePct;
  const concentration = (ACID_CONC * titre) / PIPETTE_CM3;
  return { burettePct, pipettePct, totalPct, concentration, absolute: (concentration * totalPct) / 100 };
}

/** "0.41%" */
export const fmtPct = (v: number): string => `${pct2(v).toFixed(2)}%`;

/** The absolute uncertainty to one significant figure, as examiners give it ("0.0006"). */
export const fmtAbs = (v: number): string => fmtSf(v, 1);

export const ERRORS: { error: string; fix: string }[] = [
  { error: 'End-point colour change hard to see', fix: 'Place the flask on a white tile' },
  { error: 'Parallax when reading the burette', fix: 'Read the bottom of the meniscus at eye level' },
  { error: 'Air bubble in the burette jet', fix: 'Run some acid through the tap before the first reading' },
];

export interface DrillQuestion {
  prompt: string;
  options: string[];
  answer: number;
  explain: string;
}

function choice(prompt: string, right: string, wrong: string[], explain: string, rng: Rng): DrillQuestion {
  const unique = [...new Set(wrong.filter((w) => w !== right))].slice(0, 3);
  const options = shuffle([right, ...unique], rng);
  return { prompt, options, answer: options.indexOf(right), explain };
}

/** Five questions: burette, pipette, total, absolute uncertainty and one idea question, with numbers new each time. */
export function uncertaintyDrill(rng: Rng = Math.random): DrillQuestion[] {
  const titre = randomStep(15.0, 45.0, 0.05, rng);
  const bur = ((2 * BURETTE_READING) / titre) * 100;
  const q1 = choice(
    `A titre is ${titre.toFixed(2)} cm³. Each burette reading is ±0.05 cm³. What is the percentage uncertainty in the titre?`,
    fmtPct(bur),
    [fmtPct(bur / 2), fmtPct(bur * 2), fmtPct((0.1 * titre) / 100)],
    `A titre uses two readings, so ±0.10 cm³. ±0.10 ÷ ${titre.toFixed(2)} × 100 = ${fmtPct(bur)}.`,
    rng,
  );

  const pip = pick([{ v: 10.0, u: 0.04 }, { v: 20.0, u: 0.06 }, { v: 25.0, u: 0.06 }], rng);
  const pipPct = (pip.u / pip.v) * 100;
  const q2 = choice(
    `A ${pip.v.toFixed(1)} cm³ pipette is accurate to ±${pip.u.toFixed(2)} cm³. What is its percentage uncertainty?`,
    fmtPct(pipPct),
    [fmtPct(pipPct * 2), fmtPct(pip.u * 10), fmtPct((pip.u / pip.v) * 10)],
    `±${pip.u.toFixed(2)} ÷ ${pip.v.toFixed(1)} × 100 = ${fmtPct(pipPct)}. A pipette is one measurement, so it is not doubled.`,
    rng,
  );

  const a = pct2(randomStep(0.2, 0.6, 0.01, rng));
  const b = pct2(randomStep(0.1, 0.4, 0.01, rng));
  const q3 = choice(
    `The burette's uncertainty is ${a.toFixed(2)}% and the pipette's is ${b.toFixed(2)}%. What is the total percentage uncertainty in the concentration?`,
    fmtPct(a + b),
    [fmtPct(Math.abs(a - b)), fmtPct((a + b) / 2), fmtPct(a * b)],
    `When values are multiplied or divided, add their percentage uncertainties: ${a.toFixed(2)} + ${b.toFixed(2)} = ${fmtPct(a + b)}.`,
    rng,
  );

  const conc = Number(fmtSf(randomStep(0.08, 0.12, 0.0005, rng), 3));
  const total = pct2(randomStep(0.4, 1.2, 0.05, rng));
  const abs = (conc * total) / 100;
  const q4 = choice(
    `A concentration is ${conc} mol/dm³ with a total uncertainty of ${total.toFixed(2)}%. What is its absolute uncertainty?`,
    `± ${fmtAbs(abs)} mol/dm³`,
    [`± ${fmtAbs(conc * total)} mol/dm³`, `± ${fmtAbs(total / 100)} mol/dm³`, `± ${fmtAbs(abs * 10)} mol/dm³`],
    `${total.toFixed(2)}% of ${conc} = ${conc} × ${total.toFixed(2)} ÷ 100 = ${fmtAbs(abs)} mol/dm³ (to 1 significant figure).`,
    rng,
  );

  const q5 = choice(
    'Which change makes the percentage uncertainty in the titre smaller?',
    'A bigger titre, using more dilute acid',
    ['A smaller titre, using more concentrated acid', 'Reading the burette to 1 decimal place', 'Using a measuring cylinder instead of a pipette'],
    'The burette uncertainty (±0.10 cm³) stays the same, so a bigger titre makes it a smaller fraction of the reading.',
    rng,
  );

  return [q1, q2, q3, q4, q5];
}
