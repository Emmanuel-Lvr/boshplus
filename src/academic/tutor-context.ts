import { getSpecialization, getSubject, getSubjectsForAcademicPath } from './subjects';
import { pathInfo, type AcademicProfile } from './types';

/** The names of the subjects the student studies; the whole path's subjects when they have not picked any. */
export function studentSubjectNames(profile: AcademicProfile): string[] {
  const picked = profile.subjects.map((id) => getSubject(id)?.name).filter((n): n is string => !!n);
  return picked.length ? picked : getSubjectsForAcademicPath(profile.path, profile.specialization).map((s) => s.name);
}

/** Subject names with the GCE Board code where one is known, for example "Mathematics (GCE code 570)". */
function studentSubjectsWithCodes(profile: AcademicProfile): string[] {
  const picked = profile.subjects.map((id) => getSubject(id)).filter((s): s is NonNullable<ReturnType<typeof getSubject>> => !!s);
  if (!picked.length) return studentSubjectNames(profile);
  return picked.map((s) => (s.code ? `${s.name} (GCE code ${s.code})` : s.name));
}

/**
 * The system prompt for the AI tutor. It carries the student's academic context so answers, examples
 * and practice questions stay at their level and never drift into another path.
 */
export function buildTutorContext(profile: AcademicProfile): string {
  const info = pathInfo(profile.path);
  const specialization = getSpecialization(profile.path, profile.specialization)?.title;
  return [
    `The student is preparing for ${profile.path} (${info.audience}).`,
    `Their subjects are ${studentSubjectsWithCodes(profile).join(', ')}.`,
    `Their specialization is ${specialization ?? 'N/A'}.`,
    ...(profile.examDate ? [`Their target exam date is ${profile.examDate}.`] : []),
    '',
    'Always answer at the appropriate academic level for this path.',
    `Teach, quiz and set past questions ONLY for ${info.label}. Never mix in syllabus content, question styles or difficulty from another level or programme (GCE O Level, GCE A Level, HND and BTS are separate).`,
    'If the student asks for content from a different level, say kindly that you are set to their own level and that they can change it in their Profile.',
    'Prefer examples from the student\'s own subjects listed above.',
  ].join('\n');
}

/** What the tutor header shows: the path and the student's main subject. */
export function tutorHeaderLabel(profile: AcademicProfile): string {
  const [first] = studentSubjectNames(profile);
  return `${pathInfo(profile.path).short} · ${first ?? 'All subjects'}`;
}
