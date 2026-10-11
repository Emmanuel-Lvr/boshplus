import type { Cheer } from './constants';

export const CHEER_INFO: Record<Cheer, { emoji: string; label: string }> = {
  clap: { emoji: '👏', label: 'Well done' },
  fire: { emoji: '🔥', label: 'On fire' },
  strong: { emoji: '💪', label: 'Keep going' },
  coffee: { emoji: '☕', label: 'Break time' },
  star: { emoji: '⭐', label: 'Star' },
};

export const CHEER_ORDER: Cheer[] = ['clap', 'fire', 'strong', 'coffee', 'star'];

/** "1 h 55 min", "25 min". */
export function lengthText(totalSeconds: number): string {
  const minutes = Math.round(totalSeconds / 60);
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

/** The code in two halves so it is easy to read out loud: "K7M 3QP". */
export const prettyCode = (code: string): string => (code.length === 6 ? `${code.slice(0, 3)} ${code.slice(3)}` : code);
