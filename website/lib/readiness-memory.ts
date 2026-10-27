'use client';

import { useSyncExternalStore } from 'react';

/**
 * The last readiness-check score per subject, kept in this browser only (localStorage), so a returning student sees
 * how they did last time. A convenience: when storage is blocked (private mode, blocked site data) nothing is shown.
 */
export type LastScore = { score: number; total: number };

const key = (slug: string) => `bp-readiness:${slug}`;
const EVENT = 'bp-readiness-score';

function read(slug: string): string | null {
  try {
    return localStorage.getItem(key(slug));
  } catch {
    return null;
  }
}

export function saveLastScore(slug: string, value: LastScore) {
  try {
    localStorage.setItem(key(slug), JSON.stringify(value));
    window.dispatchEvent(new Event(EVENT));
  } catch {
    // Storage blocked: the score simply is not remembered.
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}

/** The saved score for a subject, or null (always null while rendering on the server). */
export function useLastScore(slug: string): LastScore | null {
  const raw = useSyncExternalStore(
    subscribe,
    () => read(slug),
    () => null,
  );
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as LastScore;
    return typeof v.score === 'number' && typeof v.total === 'number' ? v : null;
  } catch {
    return null;
  }
}
