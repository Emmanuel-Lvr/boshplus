import { useEffect, useState } from 'react';
import { useReducedMotion } from 'react-native-reanimated';

import { AnimatedOllie, type OllieMove } from './AnimatedOllie';

/** How long each move shows before the next: peek (0.96 s) and arrive (1.2 s) play once, then hold their last frame briefly. */
export const MOVE_MS = 1500;
/** All the animations are drawn at one scale (2026-11-14 set), so no move needs resizing; kept for a future one that does. */
export const MOVE_SCALE: Partial<Record<OllieMove, number>> = {};

/** How long he stays on the last move before the whole sequence plays again. */
export const REPEAT_MS = 60_000;

/**
 * Professor Ollie playing his moves in a set order: by default he peeks in, flies in with his books, then waves hello. He keeps
 * waving for a minute (`repeatMs`), then the whole sequence plays again. With Reduce Motion on he goes straight to the last move
 * and holds its first frame.
 */
export function OllieSequence({ moves = ['peek', 'arrive', 'wave'], height, repeatMs = REPEAT_MS, accessibilityLabel }: { moves?: readonly OllieMove[]; height: number; repeatMs?: number | null; accessibilityLabel?: string }) {
  const calm = useReducedMotion();
  const last = moves.length - 1;
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (calm) return;
    // On the last move he waits `repeatMs` (null: for good) and starts over; before that, each move plays once.
    if (step >= last && repeatMs === null) return;
    const timer = setTimeout(() => setStep((n) => (n >= last ? 0 : n + 1)), step >= last ? (repeatMs ?? 0) : MOVE_MS);
    return () => clearTimeout(timer);
  }, [calm, step, last, repeatMs]);

  const move = moves[calm ? last : step];
  return <AnimatedOllie move={move} height={Math.round(height * (MOVE_SCALE[move] ?? 1))} accessibilityLabel={accessibilityLabel} />;
}
