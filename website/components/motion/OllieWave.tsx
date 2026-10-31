'use client';

import { useEffect } from 'react';

/**
 * Tapping Ollie (anything with data-ollie) makes him wiggle once, the touch version of the hover wiggle in
 * globals.css. One listener for the whole page; with reduced motion the class does nothing. Renders nothing.
 */
export function OllieWave() {
  useEffect(() => {
    function onDown(e: PointerEvent) {
      const ollie = (e.target as Element | null)?.closest?.('[data-ollie]');
      if (!(ollie instanceof HTMLElement) || ollie.classList.contains('is-waving')) return;
      ollie.classList.add('is-waving');
      ollie.addEventListener('animationend', () => ollie.classList.remove('is-waving'), { once: true });
    }
    document.addEventListener('pointerdown', onDown, { passive: true });
    return () => document.removeEventListener('pointerdown', onDown);
  }, []);
  return null;
}
