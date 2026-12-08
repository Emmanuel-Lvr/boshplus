import { useCallback, useRef, useState } from 'react';

import { round2 } from '@/lab/numbers';
import { flaskLook, type FlaskLook } from '@/lab/titration';

export interface Burette {
  /** Acid run into the flask in this titration, cm³. */
  delivered: number;
  /** What the burette shows now (the initial reading plus what was run in). */
  reading: number;
  look: FlaskLook;
  dropKey: number;
  swirlKey: number;
  add: (cm3: number) => void;
  swirl: () => void;
  refill: () => void;
}

/** One burette over one flask: run acid in, swirl, refill. `end` is the titre the flask needs, `initial` the starting reading. */
export function useBurette(end: number, initial: number): Burette {
  const [delivered, setDelivered] = useState(0);
  const [dropKey, setDropKey] = useState(0);
  const [swirlKey, setSwirlKey] = useState(0);
  // The colourless patch shows after acid lands and goes once the flask is swirled.
  const [unmixed, setUnmixed] = useState(false);
  const ref = useRef(0);

  const add = useCallback(
    (cm3: number) => {
      const next = round2(Math.min(50 - initial, ref.current + cm3));
      if (next === ref.current) return;
      ref.current = next;
      setDelivered(next);
      setDropKey((k) => k + 1);
      setUnmixed(true);
    },
    [initial],
  );
  const swirl = useCallback(() => {
    setSwirlKey((k) => k + 1);
    setUnmixed(false);
  }, []);
  const refill = useCallback(() => {
    ref.current = 0;
    setDelivered(0);
    setDropKey(0);
    setUnmixed(false);
  }, []);

  const look = flaskLook(delivered, end);
  return { delivered, reading: round2(initial + delivered), look: { ...look, streak: look.streak && unmixed }, dropKey, swirlKey, add, swirl, refill };
}
