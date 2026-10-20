import 'server-only';

import { ELEMENT_NOTES_FR, ELEMENTS_FR, UNIT_CATEGORY_FR, UNIT_NAMES_FR, UNIT_NOTES_FR } from '@/content/tools-fr';
import elementsJson from '@/generated/elements.json';
import formulasJson from '@/generated/formulas.json';
import unitsJson from '@/generated/units.json';

import type { Lang } from './i18n';

/**
 * The free study tools' data, exported from the app (generated/*.json, rebuilt by scripts/website/export-app-data.mjs at
 * the repo root), in the page's language. Elements and units have French names; formulas are English only for now.
 */

/** One element as exported from the app (src/studytools/chemistry/elements.ts, plus table position and shells). */
interface RawElement {
  number: number;
  symbol: string;
  name: string;
  mass: number;
  massKind: 'standard' | 'mass-number';
  group: number | null;
  period: number;
  block: string;
  category: string;
  electronConfiguration: string;
  oxidationStates: number[];
  state: string;
  density: number | null;
  densityUnit: string;
  meltingPoint: number | null;
  boilingPoint: number | null;
  description: string;
  estimated: string[];
  row: number;
  column: number;
  shells: number[];
  latinName: string | null;
  notes: string[];
}

export type ElementData = RawElement & { slug: string };

const RAW_ELEMENTS = elementsJson as unknown as RawElement[];
export type Formula = (typeof formulasJson)['formulas'][number];
export type { MathNode } from '@/components/tools/MathView';

/** URL slug for an element: its English name ("aluminium"), the same in every language. */
const slugOf = (englishName: string) => englishName.toLowerCase();

export function elements(lang: Lang): ElementData[] {
  return RAW_ELEMENTS.map((e) => {
    const fr = lang === 'fr' ? ELEMENTS_FR[e.number] : undefined;
    return {
      ...e,
      slug: slugOf(e.name),
      name: fr?.[0] ?? e.name,
      description: fr?.[1] ?? e.description,
      notes: lang === 'fr' ? (ELEMENT_NOTES_FR[e.number] ?? e.notes) : e.notes,
    };
  });
}

export const elementSlugs = () => RAW_ELEMENTS.map((e) => slugOf(e.name));

export function elementBySlug(lang: Lang, slug: string) {
  const list = elements(lang);
  const i = list.findIndex((e) => e.slug === slug);
  return i < 0 ? null : { element: list[i], previous: list[i - 1] ?? null, next: list[i + 1] ?? null };
}

export type UnitCategory = (typeof unitsJson)[number];

/** Units with names in the page's language (symbols never change). Plain data, so it can go to the converter in the browser. */
export function units(lang: Lang): UnitCategory[] {
  if (lang === 'en') return unitsJson;
  return unitsJson.map((c) => ({
    ...c,
    name: UNIT_CATEGORY_FR[c.id] ?? c.name,
    quantities: c.quantities.map((q) => ({
      ...q,
      name: UNIT_CATEGORY_FR[q.id] ?? q.name,
      units: q.units.map((u) => ({
        ...u,
        name: UNIT_NAMES_FR[u.name] ?? u.name,
        ...('note' in u && u.note ? { note: UNIT_NOTES_FR[u.note] ?? u.note } : {}),
      })),
    })),
  }));
}

export const unitCount = () => unitsJson.reduce((n, c) => n + c.quantities.reduce((m, q) => m + q.units.length, 0), 0);

export const formulaSubjects = () => formulasJson.subjects.map((s) => s.id);
export const formulasOf = (subject: string): Formula[] => formulasJson.formulas.filter((f) => f.subject === subject);
export const formulaCount = () => formulasJson.formulas.length;

/** The topics of a subject, in the order they first appear. */
export const topicsOf = (subject: string) => [...new Set(formulasOf(subject).map((f) => f.topic))];
