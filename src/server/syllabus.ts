import digests from '@/academic/syllabus/digests.json';
import outline from '@/academic/syllabus/gce-outline.json';
import { getSubject } from '@/academic/subjects';
import { getOfficialSpecialty, resolveSpecialtyId } from '@/academic/syllabus';
import type { AcademicProfile } from '@/academic/types';

const MAX_CHARS = 9000;

/**
 * The official programme text (objective, course units and topics) for a student's HND or BTS specialty,
 * taken from the MINESUP harmonised programmes. Server only: the digests are large and never bundled into the app.
 */
export function officialSyllabusFor(profile: AcademicProfile): string | null {
  if (profile.path !== 'HND' && profile.path !== 'BTS') return null;
  const id = resolveSpecialtyId(profile.path, profile.specialization);
  const specialty = getOfficialSpecialty(id);
  const text = id ? (digests as Record<string, string>)[id] : undefined;
  if (!specialty || !text) return null;
  const title = specialty.option ? `${specialty.name} (${specialty.option})` : specialty.name;
  return `Official ${profile.path} programme for "${title}" (field: ${specialty.field}), from the Ministry of Higher Education (MINESUP):\n${text.slice(0, MAX_CHARS)}`;
}


type OutlineEntry = { name: string; domains?: string[]; topics?: string[]; exam?: string; aims?: string[] };

/**
 * An UNOFFICIAL outline of the student's GCE subjects (aims, exam structure, topic areas), gathered from public
 * websites because the GCE Board's own syllabus documents could not be obtained (see docs/gce-syllabuses/).
 * Only subjects that have a known Board code and collected details are included. Server only.
 */
export function unofficialGceOutlineFor(profile: AcademicProfile): string | null {
  if (profile.path !== 'GCE_OL' && profile.path !== 'GCE_AL') return null;
  const level = profile.path === 'GCE_OL' ? 'O' : 'A';
  const blocks: string[] = [];
  for (const id of profile.subjects) {
    const code = getSubject(id)?.code;
    const entry = code ? (outline as Record<string, OutlineEntry>)[`${level}${code}`] : undefined;
    if (!entry) continue;
    const lines = [`${entry.name} (code ${code}):`];
    if (entry.domains) lines.push(`  Topic areas: ${entry.domains.join(' | ')}`);
    if (entry.topics) lines.push(`  Topics: ${entry.topics.join('; ')}`);
    if (entry.exam) lines.push(`  Exam: ${entry.exam}`);
    blocks.push(lines.join('\n'));
  }
  return blocks.length ? blocks.join('\n').slice(0, 7000) : null;
}
