import type { Language } from '@/store/settings';

import { CATEGORY_LABEL, CATEGORY_SINGULAR, ELEMENTS, type ChemicalElement, type ElementCategory } from './chemistry/elements';
import { FORMULAS } from './formulas/data';
import { SUBJECT_LABEL, type Formula, type FormulaSubject } from './formulas/types';
import { ELEMENTS_FR } from './fr/elements';
import { FORMULAS_FR, TOPICS_FR } from './fr/formulas';
import { CATEGORIES_FR, UNITS_FR } from './fr/units';
import type { ToolId } from './tools';
import type { Quantity, Unit, UnitCategory } from './units/data';

/** The tools' own data (elements, formulas, units) in the student's language. The data itself stays English; French sits beside it. */

export const elementName = (el: Pick<ChemicalElement, 'number' | 'name'>, lang: Language): string => (lang === 'fr' ? (ELEMENTS_FR[el.number]?.[0] ?? el.name) : el.name);
export const elementText = (el: Pick<ChemicalElement, 'number' | 'description'>, lang: Language): string => (lang === 'fr' ? (ELEMENTS_FR[el.number]?.[1] ?? el.description) : el.description);

/** "du sodium", "de l’oxygène": every element is masculine in French. */
export const ofElement = (name: string): string => (/^[aeiouyéèêh]/i.test(name) && !/^(hafnium|hassium)/i.test(name) ? `de l’${name.toLowerCase()}` : `du ${name.toLowerCase()}`);
export const theElement = (name: string): string => ofElement(name).replace(/^du /, 'le ').replace(/^de l’/, 'l’');

const FAMILY_FR: Record<ElementCategory, readonly [string, string]> = {
  'alkali-metal': ['Métaux alcalins', 'Métal alcalin'],
  'alkaline-earth-metal': ['Métaux alcalino-terreux', 'Métal alcalino-terreux'],
  'transition-metal': ['Métaux de transition', 'Métal de transition'],
  'post-transition-metal': ['Métaux pauvres', 'Métal pauvre'],
  metalloid: ['Métalloïdes', 'Métalloïde'],
  nonmetal: ['Non-métaux', 'Non-métal'],
  halogen: ['Halogènes', 'Halogène'],
  'noble-gas': ['Gaz nobles', 'Gaz noble'],
  lanthanide: ['Lanthanides', 'Lanthanide'],
  actinide: ['Actinides', 'Actinide'],
};
export const familyName = (c: ElementCategory, lang: Language): string => (lang === 'fr' ? FAMILY_FR[c][0] : CATEGORY_LABEL[c]);
export const familyOne = (c: ElementCategory, lang: Language): string => (lang === 'fr' ? FAMILY_FR[c][1] : CATEGORY_SINGULAR[c]);

const SUBJECT_FR: Record<FormulaSubject, string> = { mathematics: 'Maths', physics: 'Physique', chemistry: 'Chimie', electrical: 'Électrotechnique', engineering: 'Génie' };
const SUBJECT_EN: Record<FormulaSubject, string> = { mathematics: 'Maths', physics: 'Physics', chemistry: 'Chemistry', electrical: 'Electrical', engineering: 'Engineering' };
/** The short name on a chip or a box. */
export const subjectName = (s: FormulaSubject, lang: Language): string => (lang === 'fr' ? SUBJECT_FR[s] : SUBJECT_EN[s]);
export const subjectLong = (s: FormulaSubject, lang: Language): string => (lang === 'fr' ? SUBJECT_FR[s] : SUBJECT_LABEL[s]);

/** A formula card in the student's language: its words changed, its maths the same unless the maths has words in it. */
export function formulaIn(f: Formula, lang: Language): Formula {
  const fr = lang === 'fr' ? FORMULAS_FR[f.id] : undefined;
  if (!fr) return f;
  return {
    ...f,
    name: fr.name,
    topic: TOPICS_FR[f.topic] ?? f.topic,
    equation: fr.equation ?? f.equation,
    variables: f.variables.map((v, i) => ({ ...v, symbol: fr.symbols?.[i] ?? v.symbol, meaning: fr.vars[i] ?? v.meaning, ...(fr.units?.[i] ? { unit: fr.units[i] } : {}) })),
    explanation: fr.text,
    conditions: f.conditions ? (fr.when ?? f.conditions) : undefined,
    example: f.example ? { ...f.example, problem: fr.problem ?? f.example.problem, steps: f.example.steps.map((s, i) => fr.steps?.[i] ?? s), answer: fr.answer ?? f.example.answer } : undefined,
  };
}

export const categoryName = (c: Pick<UnitCategory, 'id' | 'name'> | Pick<Quantity, 'id' | 'name'>, lang: Language): string => (lang === 'fr' ? (CATEGORIES_FR[c.id] ?? c.name) : c.name);
export const unitName = (q: Pick<Quantity, 'id'>, u: Unit, lang: Language): string => (lang === 'fr' ? (UNITS_FR[`${q.id}.${u.id}`] ?? u.name) : u.note ? `${u.name} (${u.note})` : u.name);

/** The whole lists in the student's language, made once: the searches look inside these. */
const once = <T,>(make: () => T) => {
  let made: T | undefined;
  return () => (made ??= make());
};
const elementsFr = once(() => ELEMENTS.map((e) => ({ ...e, name: elementName(e, 'fr'), description: elementText(e, 'fr') })));
const formulasFr = once(() => FORMULAS.map((f) => formulaIn(f, 'fr')));
export const elementsIn = (lang: Language): readonly ChemicalElement[] => (lang === 'fr' ? elementsFr() : ELEMENTS);
export const formulasIn = (lang: Language): readonly Formula[] => (lang === 'fr' ? formulasFr() : FORMULAS);

/** French words that find a tool, on top of its English ones. */
export const TOOL_WORDS_FR: Record<ToolId, readonly string[]> = {
  calculator: ['calculatrice', 'calculer', 'racine', 'puissance', 'factorielle', 'fraction', 'pourcentage', 'trigonométrie', 'logarithme'],
  'periodic-table': ['tableau périodique', 'élément', 'atome', 'numéro atomique', 'symbole', 'masse', 'métal', 'gaz noble', 'halogène'],
  'unit-converter': ['convertisseur', 'convertir', 'unité', 'longueur', 'masse', 'température', 'aire', 'temps', 'vitesse', 'énergie', 'puissance', 'pression', 'fréquence', 'électricité'],
  formulas: ['formule', 'équation', 'physique', 'maths', 'électricité', 'révision', 'second degré'],
  graph: ['courbe', 'graphique', 'tracer', 'fonction', 'racine', 'intersection', 'parabole', 'sinus', 'axes'],
  chemistry: ['chimie', 'masse molaire', 'moles', 'équilibrer', 'équation', 'concentration'],
  code: ['coder', 'programme', 'programmation', 'éditeur', 'algorithme', 'informatique', 'page web'],
  room: ['duel', 'salle', 'étude', 'jouer', 'amis', 'groupe', 'minuteur', 'pause', 'réviser', 'concentration'],
  practical: ['labo', 'pratique', 'expérience', 'titrage', 'dosage', 'burette', 'circuit', 'ampèremètre', 'voltmètre', 'résistance', 'incertitude', 'cahier'],
};
