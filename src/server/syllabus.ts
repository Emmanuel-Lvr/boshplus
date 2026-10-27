import digests from '@/academic/syllabus/digests.json';
import official from '@/academic/syllabus/gce-official.json';
import hndExam from '@/academic/syllabus/hnd-exam.json';
import outline from '@/academic/syllabus/gce-outline.json';
import { getSubject } from '@/academic/subjects';
import { getOfficialSpecialty, resolveSpecialtyId } from '@/academic/syllabus';
import type { AcademicProfile } from '@/academic/types';

const MAX_CHARS = 9000;
/** How much of one GCE subject's syllabus text goes to the AI. Long enough for the whole Biology syllabus (about 12,400 characters), so no topic is cut off. */
export const MAX_SYLLABUS_CHARS = 12500;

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


type HndExamEntry = { source: string; papers: { title: string; code: string | null; text: string }[] };

/**
 * How the national HND exam is set for a student's programme: each paper's code, duration, credits, sections with their
 * marks, and objectives, from the CNOEC "HND paper content, new setting" documents (built by scripts/hnd/build-exam.py).
 * `maxChars` is shared evenly between the papers, so every paper keeps its format line. Server only.
 */
export function hndExamContentFor(profile: AcademicProfile, maxChars = 7000): string | null {
  if (profile.path !== 'HND') return null;
  const id = resolveSpecialtyId('HND', profile.specialization);
  const entry = id ? (hndExam as Record<string, HndExamEntry>)[id] : undefined;
  if (!entry?.papers.length) return null;
  const share = Math.floor(maxChars / entry.papers.length);
  const papers = entry.papers.map((p) => `- ${p.title}${p.code ? ` (${p.code})` : ''}: ${p.text.slice(0, share)}`);
  return `How the national HND exam is set for this programme (${entry.source}):\n${papers.join('\n')}`;
}

type OutlineEntry = { name: string; domains?: string[]; topics?: string[]; exam?: string; aims?: string[] };
type OfficialEntry = {
  name: string;
  syllabus?: { source: string; text: string };
  report?: { year: number; intro: string; weaknesses: string; recommendations: string };
};

const OFFICIAL = official as Record<string, OfficialEntry>;
const OUTLINE = outline as Record<string, OutlineEntry>;

/** "570" -> "O0570" / "A0765": the key used by the GCE data files. */
const gceKey = (path: 'GCE_OL' | 'GCE_AL', code: string) => `${path === 'GCE_OL' ? 'O' : 'A'}${code.padStart(4, '0')}`;

/**
 * What the tutor knows about a GCE student's subjects, in two clearly separated parts:
 * - `official`: syllabus text and examiner reports: the GCE Board's own revised syllabuses (camgceb.org: English Language,
 *   Geography, Logic), the Lower and Upper Sixth Biology syllabus supplied to the project (its publisher is not named in the
 *   file, so its `source` label says exactly that), and the examiner subject reports (paper structure, what candidates got wrong).
 * - `unofficial`: an outline gathered from public websites, used only for subjects with no official syllabus text.
 * Server only. See docs/gce-syllabuses/.
 */
export function gceContextFor(profile: AcademicProfile): { official: string | null; unofficial: string | null } {
  if (profile.path !== 'GCE_OL' && profile.path !== 'GCE_AL') return { official: null, unofficial: null };
  const official: string[] = [];
  const unofficial: string[] = [];
  for (const id of profile.subjects) {
    const code = getSubject(id)?.code;
    if (!code) continue;
    const key = gceKey(profile.path, code);
    const entry = OFFICIAL[key];
    const lines: string[] = [];
    if (entry?.syllabus) lines.push(`  Official syllabus (${entry.syllabus.source}): ${entry.syllabus.text.slice(0, MAX_SYLLABUS_CHARS)}`);
    if (entry?.report) {
      lines.push(`  Examiner report ${entry.report.year}, paper structure: ${entry.report.intro.slice(0, 550)}`);
      if (entry.report.weaknesses) lines.push(`  Examiners found candidates weak at: ${entry.report.weaknesses.slice(0, 900)}`);
    }
    if (lines.length) official.push(`${entry?.name ?? code} (code ${code}):\n${lines.join('\n')}`);
    const o = OUTLINE[key.replace(/^([OA])0/, '$1')];
    if (o && !entry?.syllabus) {
      const parts = [`${o.name} (code ${code}):`];
      if (o.domains) parts.push(`  Topic areas: ${o.domains.join(' | ')}`);
      if (o.topics) parts.push(`  Topics: ${o.topics.join('; ')}`);
      if (o.exam) parts.push(`  Exam: ${o.exam}`);
      unofficial.push(parts.join('\n'));
    }
  }
  return {
    official: official.length ? official.join('\n').slice(0, 30000) : null,
    unofficial: unofficial.length ? unofficial.join('\n').slice(0, 5000) : null,
  };
}
