// Copied from src/studytools/chemistry/shells.ts by scripts/website/sync-studytools.mjs. Do not edit here: change the app's file and run the script.
import { ELEMENTS } from './elements';

/** The subshells inside each noble-gas core that a configuration is written against ("[Ar] 3d⁶ 4s²"). */
const CORES: Record<string, string> = {
  He: '1s2',
  Ne: '1s2 2s2 2p6',
  Ar: '1s2 2s2 2p6 3s2 3p6',
  Kr: '1s2 2s2 2p6 3s2 3p6 3d10 4s2 4p6',
  Xe: '1s2 2s2 2p6 3s2 3p6 3d10 4s2 4p6 4d10 5s2 5p6',
  Rn: '1s2 2s2 2p6 3s2 3p6 3d10 4s2 4p6 4d10 5s2 5p6 4f14 5d10 6s2 6p6',
};

const SUPERSCRIPT_DIGITS: Record<string, string> = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9' };

/**
 * Electrons per shell (2, 8, 14, 2 for iron), worked out from an electron configuration. Handles the "[Ar]" core and either
 * plain digits or superscripts for the counts. Returns an empty list for a configuration it cannot read.
 */
export function shellOccupancy(configuration: string): number[] {
  const withCore = configuration.replace(/\[(He|Ne|Ar|Kr|Xe|Rn)\]/g, (_m, symbol: string) => ` ${CORES[symbol]} `);
  const normal = [...withCore].map((c) => SUPERSCRIPT_DIGITS[c] ?? c).join('');
  const shells: number[] = [];
  for (const m of normal.matchAll(/(\d)([spdf])(\d+)/g)) {
    const n = Number(m[1]);
    shells[n - 1] = (shells[n - 1] ?? 0) + Number(m[3]);
  }
  return Array.from(shells, (v) => v ?? 0);
}

/** Electrons per shell for an element, by atomic number. */
export function shellsFor(number: number): number[] {
  const e = ELEMENTS.find((x) => x.number === number);
  return e ? shellOccupancy(e.electronConfiguration) : [];
}
