/**
 * Qualitative analysis: identify the cation in solution X with aqueous sodium hydroxide and aqueous ammonia, the tests in
 * the GCE Chemistry practical. The observations are the standard textbook results for each ion.
 */

import { pick, shuffle, type Rng } from './numbers';

export type IonId = 'fe2' | 'fe3' | 'cu' | 'zn';
export type TestId = 'naoh' | 'naohx' | 'nh3' | 'nh3x';

export interface TestResult {
  obs: string;
  /** The colour of the solution above any precipitate. */
  liquid: string;
  /** The precipitate's colour, or null when there is none (it dissolved). */
  ppt: string | null;
}

export interface Ion {
  id: IonId;
  label: string;
  name: string;
  /** What solution X looks like before any test. */
  solution: string;
  liquid: string;
  tests: Record<TestId, TestResult>;
  /** Why the evidence points to this ion. */
  because: string;
  /** What this ion would have done (said when it is guessed wrongly). */
  wouldGive: string;
}

export const TESTS: { id: TestId; label: string }[] = [
  { id: 'naoh', label: 'NaOH(aq), a few drops' },
  { id: 'naohx', label: 'NaOH(aq), in excess' },
  { id: 'nh3', label: 'NH₃(aq), a few drops' },
  { id: 'nh3x', label: 'NH₃(aq), in excess' },
];

const stays = (colour: string) => `${colour} precipitate stays (insoluble in excess)`;

export const IONS: Record<IonId, Ion> = {
  fe2: {
    id: 'fe2',
    label: 'Fe²⁺',
    name: 'iron(II)',
    solution: 'pale green',
    liquid: '#DDF2D0',
    tests: {
      naoh: { obs: 'Green precipitate', liquid: '#E6F4DC', ppt: '#5E8C4A' },
      naohx: { obs: stays('Green'), liquid: '#E6F4DC', ppt: '#5E8C4A' },
      nh3: { obs: 'Green precipitate', liquid: '#E6F4DC', ppt: '#5E8C4A' },
      nh3x: { obs: stays('Green'), liquid: '#E6F4DC', ppt: '#5E8C4A' },
    },
    because: 'A green precipitate with both reagents that does not dissolve in excess: iron(II).',
    wouldGive: 'Fe²⁺ gives a green precipitate with NaOH(aq) and NH₃(aq).',
  },
  fe3: {
    id: 'fe3',
    label: 'Fe³⁺',
    name: 'iron(III)',
    solution: 'yellow-brown',
    liquid: '#F5DDAE',
    tests: {
      naoh: { obs: 'Red-brown precipitate', liquid: '#F7E6C6', ppt: '#A0522D' },
      naohx: { obs: stays('Red-brown'), liquid: '#F7E6C6', ppt: '#A0522D' },
      nh3: { obs: 'Red-brown precipitate', liquid: '#F7E6C6', ppt: '#A0522D' },
      nh3x: { obs: stays('Red-brown'), liquid: '#F7E6C6', ppt: '#A0522D' },
    },
    because: 'A red-brown precipitate with both reagents that does not dissolve in excess: iron(III).',
    wouldGive: 'Fe³⁺ gives a red-brown precipitate with NaOH(aq) and NH₃(aq).',
  },
  cu: {
    id: 'cu',
    label: 'Cu²⁺',
    name: 'copper(II)',
    solution: 'pale blue',
    liquid: '#BFE3FF',
    tests: {
      naoh: { obs: 'Pale blue precipitate', liquid: '#D6ECFF', ppt: '#6FA8E8' },
      naohx: { obs: stays('Pale blue'), liquid: '#D6ECFF', ppt: '#6FA8E8' },
      nh3: { obs: 'Pale blue precipitate', liquid: '#D6ECFF', ppt: '#6FA8E8' },
      nh3x: { obs: 'Precipitate dissolves: deep blue solution', liquid: '#1F4FD6', ppt: null },
    },
    because: 'A pale blue precipitate with both, which dissolves in excess NH₃(aq) to a deep blue solution: copper(II).',
    wouldGive: 'Cu²⁺ gives a pale blue precipitate that dissolves in excess NH₃(aq) to a deep blue solution.',
  },
  zn: {
    id: 'zn',
    label: 'Zn²⁺',
    name: 'zinc',
    solution: 'colourless',
    liquid: '#EEF2FF',
    tests: {
      naoh: { obs: 'White precipitate', liquid: '#F2F4FF', ppt: '#FFFFFF' },
      naohx: { obs: 'Precipitate dissolves: colourless solution', liquid: '#F2F4FF', ppt: null },
      nh3: { obs: 'White precipitate', liquid: '#F2F4FF', ppt: '#FFFFFF' },
      nh3x: { obs: 'Precipitate dissolves: colourless solution', liquid: '#F2F4FF', ppt: null },
    },
    because: 'A white precipitate with both, which dissolves in excess of both reagents: zinc.',
    wouldGive: 'Zn²⁺ gives a white precipitate that dissolves in excess of both reagents.',
  },
};

export const ION_ORDER: IonId[] = ['fe2', 'fe3', 'cu', 'zn'];

export const randomIon = (rng: Rng = Math.random, not?: IonId): IonId => pick(ION_ORDER.filter((i) => i !== not), rng);

/** The right observation and two that other ions would give for the same test, shuffled. */
export function observationChoices(ion: IonId, test: TestId, rng: Rng = Math.random): string[] {
  const right = IONS[ion].tests[test].obs;
  const others = [...new Set(ION_ORDER.filter((i) => i !== ion).map((i) => IONS[i].tests[test].obs))].filter((o) => o !== right);
  return shuffle([right, ...shuffle(others, rng).slice(0, 2)], rng);
}

export interface QualMarks {
  total: number;
  max: number;
}

/** 6 marks: one for each observation recorded right first time, and two for the ion (one if it took more than one try). */
export function markQualitative(observationsRight: number, guesses: number, found: boolean): QualMarks {
  const conclusion = found ? (guesses <= 1 ? 2 : 1) : 0;
  return { total: Math.min(4, observationsRight) + conclusion, max: 6 };
}
