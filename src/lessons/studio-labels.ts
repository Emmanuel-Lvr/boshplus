import { getSubject } from '@/academic/subjects';
import { getOfficialSpecialty, specialtyTitle } from '@/academic/syllabus';

import type { StudioDraft } from './studio-api';

/** "A LEVEL BIOLOGY", "O LEVEL PHYSICS · FR". */
export function subjectTag(subjectId: string, lang?: string): string {
  // An HND/BTS programme: "HND Computer Engineering — Software Engineering".
  const programme = getOfficialSpecialty(subjectId);
  if (programme) return `${programme.path} ${specialtyTitle(programme)}${lang === 'fr' ? ' · FR' : ''}`;
  const s = getSubject(subjectId);
  const level = s?.academicPath === 'GCE_OL' ? 'O Level' : s?.academicPath === 'GCE_AL' ? 'A Level' : (s?.academicPath ?? '');
  return `${level} ${s?.name ?? subjectId}${lang === 'fr' ? ' · FR' : ''}`.trim();
}

/** How a draft stands: ready, ready with things to check, or blocked by problems. */
export function draftState(d: Pick<StudioDraft, 'quality'>): { tone: 'mint' | 'gold' | 'rose'; label: string } {
  const q = d.quality ?? { ok: false, errors: [], warnings: [] };
  if (!q.ok) return { tone: 'rose', label: `✕ ${q.errors?.length ?? 0} ${q.errors?.length === 1 ? 'problem' : 'problems'}` };
  if (q.warnings?.length) return { tone: 'gold', label: `${q.warnings.length} to check` };
  return { tone: 'mint', label: '✓ Ready' };
}
