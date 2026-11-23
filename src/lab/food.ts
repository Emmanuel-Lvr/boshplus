/**
 * Food tests (O and A Level Biology): starch with iodine, reducing sugar with Benedict's, protein with biuret, lipid with
 * the ethanol emulsion test. Each sample X has its own mix of nutrients; the student records the colour change, then the
 * conclusion, which is a separate mark.
 */

import { shuffle, type Rng } from './numbers';

export type FoodId = 'starch' | 'sugar' | 'protein' | 'lipid';

export interface FoodTest {
  id: FoodId;
  nutrient: string;
  reagent: string;
  positive: string;
  negative: string;
  /** Tube colours (liquid, and precipitate when there is one). */
  start: string;
  positiveColour: string;
  positivePpt?: string;
  negativeColour: string;
}

export const FOOD_TESTS: FoodTest[] = [
  { id: 'starch', nutrient: 'Starch', reagent: 'iodine solution', positive: 'orange-brown to blue-black', negative: 'stays orange-brown', start: '#E8C9A0', positiveColour: '#1F2660', negativeColour: '#D9822B' },
  { id: 'sugar', nutrient: 'Reducing sugar', reagent: "Benedict's solution, heated", positive: 'blue to brick-red precipitate', negative: 'stays blue', start: '#E8EEFF', positiveColour: '#E9A07A', positivePpt: '#B5461B', negativeColour: '#5B8DEF' },
  { id: 'protein', nutrient: 'Protein', reagent: 'biuret solution', positive: 'blue to purple', negative: 'stays blue', start: '#E8EEFF', positiveColour: '#8B5CF6', negativeColour: '#93B4F5' },
  { id: 'lipid', nutrient: 'Lipid', reagent: 'ethanol, then water', positive: 'milky white emulsion', negative: 'stays clear', start: '#F4F6FF', positiveColour: '#F1F1F4', negativeColour: '#EEF3FF' },
];

/** Which nutrients sample X contains: at least one present and at least one absent, so every test matters. */
export function randomSample(rng: Rng = Math.random): Record<FoodId, boolean> {
  for (;;) {
    const s = { starch: rng() < 0.5, sugar: rng() < 0.5, protein: rng() < 0.5, lipid: rng() < 0.5 };
    const n = Object.values(s).filter(Boolean).length;
    if (n > 0 && n < 4) return s;
  }
}

/** The colour changes offered for a test: its two real outcomes and two that belong to other tests. */
export function foodChoices(id: FoodId, rng: Rng = Math.random): string[] {
  const t = FOOD_TESTS.find((x) => x.id === id)!;
  const others = shuffle(FOOD_TESTS.filter((x) => x.id !== id).map((x) => x.positive), rng).slice(0, 2);
  return shuffle([...new Set([t.positive, t.negative, ...others])], rng);
}

export const observationFor = (id: FoodId, present: boolean): string => {
  const t = FOOD_TESTS.find((x) => x.id === id)!;
  return present ? t.positive : t.negative;
};

/** 8 marks: an observation and a conclusion for each of the four tests. */
export const FOOD_MAX = 8;
