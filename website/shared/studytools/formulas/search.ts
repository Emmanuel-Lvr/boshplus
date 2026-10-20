// Copied from src/studytools/formulas/search.ts by scripts/website/sync-studytools.mjs. Do not edit here: change the app's file and run the script.
import type { AcademicPath } from '../academic-types';

import { toPlainText } from './markup';
import { FORMULAS } from './data';
import type { Formula, FormulaSubject } from './types';

export interface FormulaFilter {
  query?: string;
  subject?: FormulaSubject | 'all';
  topic?: string | 'all';
  /** Keep only formulas that belong to this qualification (formulas with no `levels` belong to all). */
  level?: AcademicPath | null;
  /** Keep only these ids (favourites). */
  only?: readonly string[];
}

const haystack = (f: Formula): string =>
  [f.name, f.topic, f.subject, toPlainText(f.equation), ...f.variables.map((v) => `${toPlainText(v.symbol)} ${v.meaning}`), ...(f.keywords ?? [])].join(' ').toLowerCase();

const INDEX = new Map(FORMULAS.map((f) => [f.id, haystack(f)] as const));

export function searchFormulas(filter: FormulaFilter = {}, list: readonly Formula[] = FORMULAS): Formula[] {
  const terms = (filter.query ?? '').toLowerCase().split(/\s+/).filter(Boolean);
  const only = filter.only ? new Set(filter.only) : null;
  const matches = list.filter((f) => {
    if (filter.subject && filter.subject !== 'all' && f.subject !== filter.subject) return false;
    if (filter.topic && filter.topic !== 'all' && f.topic !== filter.topic) return false;
    if (filter.level && f.levels && !f.levels.includes(filter.level)) return false;
    if (only && !only.has(f.id)) return false;
    const text = INDEX.get(f.id) ?? haystack(f);
    return terms.every((t) => text.includes(t));
  });
  if (terms.length === 0) return matches;
  // Name matches first.
  const nameScore = (f: Formula) => (terms.every((t) => f.name.toLowerCase().includes(t)) ? 0 : 1);
  return [...matches].sort((a, b) => nameScore(a) - nameScore(b));
}

/** The topics that exist inside a subject (or in all of them), in the order they first appear. */
export function topicsOf(subject: FormulaSubject | 'all', list: readonly Formula[] = FORMULAS): string[] {
  return [...new Set(list.filter((f) => subject === 'all' || f.subject === subject).map((f) => f.topic))];
}
