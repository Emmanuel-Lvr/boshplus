import { brand, subjects as subjectColors, type SubjectKey } from '@/theme';

/** Picker colours for a subject, taken from the fixed subject colour mapping. */
export function subjectTheme(key: SubjectKey) {
  const tints = {
    math: brand.primaryTint,
    physics: brand.purpleTint,
    chemistry: brand.chemTint,
    english: brand.engTint,
    compsci: brand.csTint,
    biology: brand.bioTint,
    economics: brand.econTint,
  } satisfies Record<SubjectKey, string>;
  return { color: subjectColors[key].color, edge: subjectColors[key].edge, tint: tints[key] };
}
