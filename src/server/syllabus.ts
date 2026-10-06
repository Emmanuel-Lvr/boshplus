import digests from '@/academic/syllabus/digests.json';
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
