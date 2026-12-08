/**
 * The burette-reading drill: a magnified burette with the meniscus at a known reading, and four answers made from the real
 * mistakes students make (reading the top of the meniscus, one decimal place, counting the scale the wrong way).
 */

import { fmt2, randomStep, round2, shuffle, type Rng } from './numbers';

export const newReading = (rng: Rng = Math.random): number => randomStep(1.0, 48.0, 0.05, rng);

/** The first value shown in the magnified window: the window is 1.00 cm³ tall, starts on a whole or half number, and keeps the meniscus away from its edges. */
export function windowStart(value: number): number {
  const start = Math.floor((value - 0.25) * 2) / 2;
  return Math.max(0, Math.min(49, round2(start)));
}

export interface ReadingOption {
  label: string;
  right: boolean;
  title: string;
  body: string;
}

const oneDp = (v: number) => (Math.round(v * 10 + 1e-6) / 10).toFixed(1);

export function readingOptions(value: number, rng: Rng = Math.random): ReadingOption[] {
  const right = fmt2(value);
  const whole = Math.floor(value + 1e-9) + 1;
  const options: ReadingOption[] = [
    { label: right, right: true, title: 'Exactly right!', body: 'Bottom of the meniscus, eye level, 2 decimal places. That earns the reading mark and keeps your titre precise.' },
    {
      label: fmt2(value - 0.05),
      right: false,
      title: 'That is the top of the meniscus',
      body: `The liquid curves down in the middle. Read the very bottom of the curve: here it is at ${right}.`,
    },
    {
      label: oneDp(value),
      right: false,
      title: 'Close, but one decimal place loses the mark',
      body: `Examiners want burette readings to 2 decimal places, even when the last digit is 0. Here the bottom of the meniscus is at ${right}.`,
    },
    {
      label: fmt2(2 * whole - value),
      right: false,
      title: 'The scale counts downwards',
      body: `A burette reads 0 at the top and gets bigger going down, so this reading is ${right}, not counted from ${whole}.`,
    },
  ];
  // Never two buttons with the same text.
  const seen = new Set<string>();
  return shuffle(
    options.filter((o) => (seen.has(o.label) ? false : (seen.add(o.label), true))),
    rng,
  );
}

/** What a screen reader says about the magnified burette. */
export function readingDescription(value: number): string {
  const start = windowStart(value);
  return `Magnified burette from ${start.toFixed(1)} to ${(start + 1).toFixed(1)} cubic centimetres, with the eye level line at the bottom of the meniscus.`;
}
