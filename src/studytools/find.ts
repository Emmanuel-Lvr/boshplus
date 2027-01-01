import { searchElements } from './chemistry/search';
import type { ChemicalElement } from './chemistry/elements';
import { fold } from './fold';
import { searchFormulas, type FormulaFilter } from './formulas/search';
import type { Formula } from './formulas/types';

/**
 * The searches of the app, in the student's language: accents do not matter ("ethene" finds "éthène"), and a French list is searched
 * by its French words. They wrap the plain searches, which the website copies word for word.
 */

const ELEMENT_LISTS = new WeakMap<readonly ChemicalElement[], ChemicalElement[]>();
const FORMULA_LISTS = new WeakMap<readonly Formula[], Formula[]>();

export function findElements(query: string, list: readonly ChemicalElement[]): ChemicalElement[] {
  let plain = ELEMENT_LISTS.get(list);
  if (!plain) ELEMENT_LISTS.set(list, (plain = list.map((e) => ({ ...e, name: fold(e.name) }))));
  const byNumber = new Map(list.map((e) => [e.number, e] as const));
  return searchElements(fold(query), plain).map((e) => byNumber.get(e.number)!);
}

/** The plain search remembers the words of a card by its id, so a card with other words needs an id of its own. */
const MARK = 'plain:';

export function findFormulas(filter: Omit<FormulaFilter, 'only'>, list: readonly Formula[]): Formula[] {
  let plain = FORMULA_LISTS.get(list);
  if (!plain)
    FORMULA_LISTS.set(
      list,
      (plain = list.map((f) => ({ ...f, id: MARK + f.id, name: fold(f.name), variables: f.variables.map((v) => ({ ...v, meaning: fold(v.meaning) })), keywords: [...(f.keywords ?? []), f.topic].map(fold) }))),
    );
  const byId = new Map(list.map((f) => [MARK + f.id, f] as const));
  return searchFormulas({ ...filter, query: fold(filter.query ?? '') }, plain).map((f) => byId.get(f.id)!);
}
