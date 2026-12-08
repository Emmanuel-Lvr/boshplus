/**
 * Planning an experiment (A Level): sort the variables into what you change, what you measure and what you keep the same,
 * then choose what else a full plan needs. Two questions, one Chemistry and one Biology.
 */

import type { LabSubject } from './store';

export type Slot = 'independent' | 'dependent' | 'controlled' | 'none';

export interface PlanChip {
  text: string;
  slot: Slot;
}

export interface PlanExtra {
  text: string;
  right: boolean;
}

export interface PlanQuestion {
  id: string;
  subject: LabSubject;
  title: string;
  question: string;
  chips: PlanChip[];
  extras: PlanExtra[];
  /** Ollie's summary of a full plan. */
  model: string;
}

export const PLANS: PlanQuestion[] = [
  {
    id: 'thiosulfate',
    subject: 'chemistry',
    title: 'Rate and temperature',
    question: 'How does temperature affect the rate of reaction between sodium thiosulfate and hydrochloric acid?',
    chips: [
      { text: 'Temperature of the thiosulfate', slot: 'independent' },
      { text: 'Time for the cross to disappear', slot: 'dependent' },
      { text: 'Volumes of both solutions', slot: 'controlled' },
      { text: 'Concentrations of both solutions', slot: 'controlled' },
      { text: 'Same beaker and the same cross', slot: 'controlled' },
      { text: 'Mass of the empty beaker', slot: 'none' },
    ],
    extras: [
      { text: 'At least five temperatures, such as 20 to 60 °C', right: true },
      { text: 'Repeat each temperature and take a mean', right: true },
      { text: 'Warm the thiosulfate in a water bath and check it with a thermometer', right: true },
      { text: 'Work in a ventilated room: sulfur dioxide is given off', right: true },
      { text: 'Use a different beaker each time to save time', right: false },
      { text: 'Only test one temperature, very carefully', right: false },
    ],
    model: 'Change the temperature (at least five values), time how long the cross takes to disappear, keep volumes, concentrations and the beaker the same, repeat for a mean, and work in a ventilated room because of sulfur dioxide.',
  },
  {
    id: 'pondweed',
    subject: 'biology',
    title: 'Light and photosynthesis',
    question: 'How does light intensity affect the rate of photosynthesis in pondweed?',
    chips: [
      { text: 'Distance of the lamp from the pondweed', slot: 'independent' },
      { text: 'Bubbles of oxygen given off per minute', slot: 'dependent' },
      { text: 'Temperature of the water', slot: 'controlled' },
      { text: 'Carbon dioxide (same hydrogencarbonate solution)', slot: 'controlled' },
      { text: 'Same piece of pondweed', slot: 'controlled' },
      { text: 'Colour of the beaker label', slot: 'none' },
    ],
    extras: [
      { text: 'At least five distances, such as 10 to 50 cm', right: true },
      { text: 'Leave the pondweed 5 minutes at each distance before counting', right: true },
      { text: 'Stand a beaker of water between lamp and pondweed to stop it heating', right: true },
      { text: 'Keep the lamp and wires away from the water', right: true },
      { text: 'Count bubbles for just 5 seconds', right: false },
      { text: 'Use a new piece of pondweed at each distance', right: false },
    ],
    model: 'Change the lamp distance (at least five values), count bubbles per minute after the pondweed settles, keep temperature, carbon dioxide and the pondweed the same, use a heat shield, repeat for a mean, and keep electricity away from water.',
  },
];

export interface PlanMarks {
  total: number;
  max: number;
  slots: { slot: Exclude<Slot, 'none'>; ok: boolean }[];
}

export const SLOT_LABEL: Record<Exclude<Slot, 'none'>, string> = { independent: 'I change (independent)', dependent: 'I measure (dependent)', controlled: 'I keep the same (controlled)' };

/**
 * 7 marks: the independent variable (1), the dependent variable (1), at least two controlled variables with nothing wrong
 * among them (1), and one for each right extra chosen, up to four, less one for each wrong one.
 */
export function markPlan(plan: PlanQuestion, placed: Record<string, Slot>, extras: string[]): PlanMarks {
  const inSlot = (slot: Slot) => plan.chips.filter((c) => placed[c.text] === slot);
  const ind = inSlot('independent');
  const dep = inSlot('dependent');
  const ctl = inSlot('controlled');
  const indOk = ind.length === 1 && ind[0].slot === 'independent';
  const depOk = dep.length === 1 && dep[0].slot === 'dependent';
  const ctlOk = ctl.length >= 2 && ctl.every((c) => c.slot === 'controlled');
  const chosen = plan.extras.filter((e) => extras.includes(e.text));
  const right = chosen.filter((e) => e.right).length;
  const wrong = chosen.length - right;
  const extraMarks = Math.max(0, Math.min(4, right) - wrong);
  return {
    total: (indOk ? 1 : 0) + (depOk ? 1 : 0) + (ctlOk ? 1 : 0) + extraMarks,
    max: 7,
    slots: [
      { slot: 'independent', ok: indOk },
      { slot: 'dependent', ok: depOk },
      { slot: 'controlled', ok: ctlOk },
    ],
  };
}
