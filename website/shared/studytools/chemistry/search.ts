// Copied from src/studytools/chemistry/search.ts by scripts/website/sync-studytools.mjs. Do not edit here: change the app's file and run the script.
import { CATEGORY_LABEL, ELEMENTS, type ChemicalElement, type ElementCategory } from './elements';

/**
 * Finds elements by what a student types: a symbol ("Fe"), a name ("iron", "chlor"), or an atomic number ("26").
 * Exact matches come first, then names/symbols that start with the text, then names that contain it.
 */
export function searchElements(query: string, list: readonly ChemicalElement[] = ELEMENTS): ChemicalElement[] {
  const q = query.trim().toLowerCase();
  if (q === '') return [...list];
  if (/^\d+$/.test(q)) {
    const n = Number(q);
    return list.filter((e) => e.number === n || String(e.number).startsWith(q)).sort((a, b) => Number(b.number === n) - Number(a.number === n) || a.number - b.number);
  }
  const score = (e: ChemicalElement): number => {
    const name = e.name.toLowerCase();
    const symbol = e.symbol.toLowerCase();
    if (symbol === q) return 0;
    if (name === q) return 1;
    if (name.startsWith(q)) return 2;
    if (symbol.startsWith(q)) return 3;
    if (name.includes(q)) return 4;
    // Alternative spellings students use.
    const aliases: Record<string, string[]> = { Al: ['aluminum'], Cs: ['cesium'], S: ['sulphur'], Na: ['natrium'], K: ['kalium'], Fe: ['ferrum'], Cu: ['cuprum'], Ag: ['argentum'], Au: ['aurum'], Pb: ['plumbum'], Hg: ['hydrargyrum'], Sn: ['stannum'], W: ['wolfram'] };
    if ((aliases[e.symbol] ?? []).some((a) => a.startsWith(q))) return 5;
    return -1;
  };
  return list
    .map((e) => ({ e, s: score(e) }))
    .filter((x) => x.s >= 0)
    .sort((a, b) => a.s - b.s || a.e.number - b.e.number)
    .map((x) => x.e);
}

/** Applies a category filter ('all' keeps everything). */
export function filterByCategory(category: ElementCategory | 'all', list: readonly ChemicalElement[] = ELEMENTS): ChemicalElement[] {
  return category === 'all' ? [...list] : list.filter((e) => e.category === category);
}

export const categoryLabel = (c: ElementCategory) => CATEGORY_LABEL[c];

/** "1s2 2s2 2p6" with the numbers as superscripts for reading: 1s² 2s² 2p⁶. */
export function prettyConfiguration(config: string): string {
  const sup: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
  return config.replace(/([spdf])(\d+)/g, (_m, orbital: string, n: string) => orbital + [...n].map((d) => sup[d]).join(''));
}

/** "−2, +4" for a list of oxidation states; "none common" for an empty list. */
export function oxidationText(states: number[]): string {
  return states.length ? states.map((n) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : '0')).join(', ') : 'none common';
}
