/**
 * The titration engine (canvas board Titration) for the A Level titrations that are not acid–alkali: KMnO₄ into iron(II)
 * (self-indicating), iodine–thiosulphate (starch near the end) and a back titration with methyl orange. The rough titre is
 * given; the student runs two accurate trials, which must be concordant, and works out the answer from their mean.
 */

import { randomStep, round2, type Rng } from './numbers';

export type Tone = 'plain' | 'mint' | 'rose';

export interface FlaskView {
  colour: string;
  status: string;
  icon: string;
  tone: Tone;
}

export interface TitrationPractical {
  id: string;
  title: string;
  intro: string;
  /** The burette solution's colour and how strongly it shows. */
  liquid: string;
  liquidOpacity: number;
  /** "TOP OF MENISCUS" for a dark solution you cannot see through. */
  meniscus: 'top' | 'bottom';
  /** The range the true titre is drawn from. */
  range: [number, number];
  /** Starch must be added near the end point (iodine–thiosulphate). */
  starch?: boolean;
  flask: (added: number, end: number, starch: boolean) => FlaskView;
  tip: string;
  equation: string;
  method: string[];
  answer: (mean: number) => string;
}

/** Past the end point by more than this is an overshoot. */
export const OVER = 0.1;
/** Trials within this of each other are concordant. */
export const CONCORDANT = 0.1;

export type TrialOutcome = 'early' | 'good' | 'over';

export function trialOutcome(added: number, end: number): TrialOutcome {
  const a = round2(added);
  if (a < end - 1e-9) return 'early';
  return a > end + OVER + 1e-9 ? 'over' : 'good';
}

export const isConcordant = (a: number, b: number): boolean => Math.abs(round2(a - b)) <= CONCORDANT + 1e-9;

/** A new practical sample: its true titre, the rough titre already done, and each trial's own end point (within a drop). */
export function newSample(p: TitrationPractical, rng: Rng = Math.random) {
  const titre = randomStep(p.range[0], p.range[1], 0.05, rng);
  return {
    titre,
    rough: round2(titre + randomStep(0.15, 0.45, 0.05, rng)),
    roughInitial: randomStep(0, 1, 0.05, rng),
    ends: [round2(titre + randomStep(-0.05, 0.05, 0.05, rng)), round2(titre + randomStep(-0.05, 0.05, 0.05, rng))],
    initials: [randomStep(0, 1, 0.05, rng), randomStep(0, 1, 0.05, rng)],
  };
}

const sig = (v: number, sf = 3) => {
  const dp = Math.max(0, sf - 1 - Math.floor(Math.log10(Math.abs(v))));
  return v.toFixed(dp);
};

export const TITRATIONS: TitrationPractical[] = [
  {
    id: 'a-redox',
    title: 'KMnO₄ into iron(II)',
    intro: 'Titrate **25.0 cm³** of iron(II) solution **FA 1**, acidified with 20 cm³ dilute H₂SO₄, against **0.0200 mol dm⁻³ KMnO₄**, **FA 2**.',
    liquid: '#6B1A86',
    liquidOpacity: 0.85,
    meniscus: 'top',
    range: [22.0, 26.0],
    flask: (v, end) => {
      if (v >= end + OVER + 1e-9) return { colour: 'rgba(181,64,141,0.75)', status: 'Too dark: you went past the end point.', icon: 'warning', tone: 'rose' };
      if (v >= end - 1e-9) return { colour: 'rgba(239,178,208,0.75)', status: 'Pale pink that stays. That’s the end point.', icon: 'check_circle', tone: 'mint' };
      if (end - v <= 0.6) return { colour: 'rgba(223,230,184,0.7)', status: 'Pink flashes, then fades as you swirl. Go drop by drop.', icon: 'opacity', tone: 'plain' };
      return { colour: 'rgba(223,230,184,0.7)', status: 'Purple vanishes as each drop lands. Keep swirling.', icon: 'cyclone', tone: 'plain' };
    },
    tip: 'KMnO₄ is its own indicator: stop at the first pale pink that lasts 30 seconds. It’s too dark to see the bottom of the meniscus, so read the top.',
    equation: 'MnO₄⁻ + 5Fe²⁺ + 8H⁺ → Mn²⁺ + 5Fe³⁺ + 4H₂O',
    method: ['n(MnO₄⁻) = 0.0200 × titre ÷ 1000', 'n(Fe²⁺) = 5 × n(MnO₄⁻), from the 1 : 5 ratio', '[Fe²⁺] = n(Fe²⁺) × 1000 ÷ 25.0'],
    answer: (t) => `[Fe²⁺] = 5 × 0.0200 × ${t.toFixed(2)} ÷ 25.0 = ${sig(0.004 * t)} mol dm⁻³`,
  },
  {
    id: 'a-iodine',
    title: 'Iodine–thiosulphate',
    intro: 'Titrate **25.0 cm³** of iodine solution **FA 3** against **0.100 mol dm⁻³ sodium thiosulphate**, **FA 4**. Add starch only near the end point.',
    liquid: '#C9D6F2',
    liquidOpacity: 0.45,
    meniscus: 'bottom',
    range: [22.0, 26.0],
    starch: true,
    flask: (v, end, starch) => {
      if (v >= end - 1e-9) return { colour: 'rgba(225,232,250,0.55)', status: starch ? 'Blue-black gone: colourless. That’s the end point.' : 'Colourless, but without starch you could not see exactly when.', icon: 'check_circle', tone: starch ? 'mint' : 'rose' };
      const left = end - v;
      if (starch) return { colour: 'rgba(31,38,96,0.88)', status: left <= 0.5 ? 'Blue-black, fading as you swirl. Go drop by drop.' : 'Blue-black. Keep adding until it just turns colourless.', icon: 'opacity', tone: 'plain' };
      if (left <= 1.0) return { colour: 'rgba(246,234,170,0.7)', status: 'Pale straw yellow: add a few drops of starch now.', icon: 'science', tone: 'plain' };
      if (left <= 4) return { colour: 'rgba(242,209,107,0.75)', status: 'Yellow now: nearly there. Keep swirling.', icon: 'cyclone', tone: 'plain' };
      return { colour: 'rgba(181,101,29,0.75)', status: 'Brown iodine fades as the thiosulphate goes in.', icon: 'cyclone', tone: 'plain' };
    },
    tip: 'Add starch when the iodine is pale straw. Added too early, it binds the iodine and the end point comes slowly and smeared.',
    equation: 'I₂ + 2S₂O₃²⁻ → 2I⁻ + S₄O₆²⁻',
    method: ['n(S₂O₃²⁻) = 0.100 × titre ÷ 1000', 'n(I₂) = ½ × n(S₂O₃²⁻), from the 1 : 2 ratio', '[I₂] = n(I₂) × 1000 ÷ 25.0'],
    answer: (t) => `[I₂] = ½ × 0.100 × ${t.toFixed(2)} ÷ 25.0 = ${sig(0.002 * t)} mol dm⁻³`,
  },
  {
    id: 'a-back',
    title: 'Back titration',
    intro: '1.00 g of impure CaCO₃ was dissolved in 50.0 cm³ of 1.00 mol dm⁻³ HCl and made up to 250 cm³, **FA 5**. Titrate **25.0 cm³** of FA 5, with methyl orange, against **0.150 mol dm⁻³ NaOH**, **FA 6**.',
    liquid: '#C9D6F2',
    liquidOpacity: 0.4,
    meniscus: 'bottom',
    range: [20.5, 23.5],
    flask: (v, end) => {
      if (v >= end + OVER + 1e-9) return { colour: 'rgba(243,211,74,0.75)', status: 'Yellow: you went past the end point.', icon: 'warning', tone: 'rose' };
      if (v >= end - 1e-9) return { colour: 'rgba(240,138,36,0.75)', status: 'Orange that stays. That’s the end point.', icon: 'check_circle', tone: 'mint' };
      if (end - v <= 0.6) return { colour: 'rgba(224,83,60,0.7)', status: 'Orange flashes where the alkali lands, then red again. Go drop by drop.', icon: 'opacity', tone: 'plain' };
      return { colour: 'rgba(224,83,60,0.75)', status: 'Red: there is still acid left. Keep swirling.', icon: 'cyclone', tone: 'plain' };
    },
    tip: 'Methyl orange is red in acid and yellow in alkali: stop at the first orange that lasts.',
    equation: 'CaCO₃ + 2HCl → CaCl₂ + H₂O + CO₂',
    method: ['n(HCl left in 25.0 cm³) = 0.150 × titre ÷ 1000', 'HCl left in 250 cm³ = 10 × that; HCl used = 0.0500 − HCl left', 'n(CaCO₃) = ½ × HCl used; purity = n × 100.1 ÷ 1.00 × 100 %'],
    answer: (t) => {
      const left = ((0.15 * t) / 1000) * 10;
      const caco3 = (0.05 - left) / 2;
      return `HCl used = 0.0500 − ${left.toFixed(4)} = ${(0.05 - left).toFixed(4)} mol, so CaCO₃ = ${caco3.toFixed(5)} mol = ${(caco3 * 100.1).toFixed(3)} g: ${((caco3 * 100.1) / 1.0 * 100).toFixed(1)} % pure`;
    },
  },
];

export const findTitration = (id: string | undefined): TitrationPractical | undefined => TITRATIONS.find((p) => p.id === id);
