/**
 * What the marketing website (website/) shows from the app, as plain JSON-ready data: lesson counts for its stats card and
 * the study tools' data (periodic table, units, formulas) for its free tools pages. scripts/website/export-app-data.mjs
 * writes it into website/generated/, and src/__tests__/website-data.test.ts fails when those files are out of date.
 * Nothing here is used by the app itself.
 */
import { ELEMENTS, ELEMENT_NOTES, LATIN_NAME, tablePosition } from '@/studytools/chemistry/elements';
import { shellOccupancy } from '@/studytools/chemistry/shells';
import { FORMULAS } from '@/studytools/formulas/data';
import { parseMarkup, toPlainText } from '@/studytools/formulas/markup';
import { SUBJECT_LABEL, SUBJECT_ORDER } from '@/studytools/formulas/types';
import { UNIT_CATEGORIES } from '@/studytools/units/data';

export { contentStats } from '@/content/stats';

/** The 118 elements, with where each sits in the table and its electrons per shell. */
export function elementsData() {
  return ELEMENTS.map((e) => ({
    ...e,
    ...tablePosition(e),
    shells: shellOccupancy(e.electronConfiguration),
    latinName: LATIN_NAME[e.number] ?? null,
    notes: ELEMENT_NOTES[e.number] ?? [],
  }));
}

/**
 * Units. Every unit becomes `base = value × factor + offset` (offset is 0 except for temperatures, whose conversion
 * functions are all of that straight-line form), so the website needs no functions from the app.
 */
export function unitsData() {
  return UNIT_CATEGORIES.map((c) => ({
    id: c.id,
    name: c.name,
    quantities: c.quantities.map((q) => ({
      id: q.id,
      name: q.name,
      baseSymbol: q.baseSymbol,
      units: q.units.map((u) => {
        const offset = u.toBase ? u.toBase(0) : 0;
        const factor = u.toBase ? u.toBase(1) - offset : u.factor;
        return { id: u.id, name: u.name, symbol: u.symbol, factor, offset, ...(u.note ? { note: u.note } : {}) };
      }),
    })),
  }));
}

/** Formulas, with their maths already parsed into the markup tree (see formulas/markup.ts) so the website only draws it. */
export function formulasData() {
  return {
    subjects: SUBJECT_ORDER.map((id) => ({ id, name: SUBJECT_LABEL[id] })),
    formulas: FORMULAS.map((f) => ({
      ...f,
      equationTree: parseMarkup(f.equation),
      plain: toPlainText(f.equation),
      variables: f.variables.map((v) => ({ ...v, symbolTree: parseMarkup(v.symbol), unitTree: v.unit ? parseMarkup(v.unit) : null })),
    })),
  };
}
