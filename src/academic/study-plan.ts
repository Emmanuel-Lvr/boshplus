import { getSubject, getSubjectsForAcademicPath, sanitizeSubjects } from './subjects';
import type { AcademicPath, AcademicProfile } from './types';

export type StudyPhase = 'foundation' | 'revision' | 'sprint';

export interface StudyPlanInput {
  academicPath: AcademicPath;
  /** Subject ids the student chose. Anything that is not a subject of `academicPath` is ignored. */
  subjects: readonly string[];
  /** `YYYY-MM-DD`. */
  examDate?: string;
  /** Questions per day. Falls back to the pace for the phase. */
  dailyGoal?: number;
  specialization?: string;
  /** 0 to 100 per subject id, from lesson quizzes and past papers. Missing means "not started". */
  progress?: Record<string, number>;
  /** Subject ids with open mistakes or low scores. */
  weakSubjects?: readonly string[];
  now?: Date;
}

export interface StudyPlanDay {
  day: string;
  /** Subject to study; null on the review day. */
  subjectId: string | null;
  label: string;
}

export interface StudyPlanFocus {
  subjectId: string;
  name: string;
  sessions: number;
  reason: 'weak' | 'new' | 'steady';
}

export interface StudyPlan {
  academicPath: AcademicPath;
  daysLeft: number | null;
  phase: StudyPhase;
  dailyQuestions: number;
  focus: StudyPlanFocus[];
  week: StudyPlanDay[];
}

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const PACE: Record<StudyPhase, number> = { foundation: 20, revision: 30, sprint: 40 };
/** Monday to Saturday are study days; Sunday reviews mistakes. */
const STUDY_DAYS = 6;

export function daysUntil(isoDate: string, now: Date = new Date()): number {
  const [y, m, d] = isoDate.split('-').map(Number);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.ceil((new Date(y, m - 1, d).getTime() - today.getTime()) / 86_400_000);
}

/**
 * How many questions a day the student is aiming for: the goal they were given at onboarding, or else the pace for
 * how close their exam is. Home's quests, the Practice screen and the study plan all read it from here, so they agree.
 * An exam date that has already passed counts as no exam date.
 */
export function dailyGoalFor(profile: Pick<AcademicProfile, 'examDate' | 'studyGoal'>, now: Date = new Date()): number {
  if (profile.studyGoal && profile.studyGoal > 0) return profile.studyGoal;
  const daysLeft = profile.examDate ? daysUntil(profile.examDate, now) : null;
  return PACE[phaseFor(daysLeft !== null && daysLeft > 0 ? daysLeft : null)];
}

export function phaseFor(daysLeft: number | null): StudyPhase {
  if (daysLeft === null || daysLeft > 180) return 'foundation';
  return daysLeft > 60 ? 'revision' : 'sprint';
}

/**
 * Builds a weekly plan from the student's path, subjects, exam date, daily goal, progress and weak
 * subjects. Only subjects of `academicPath` can appear, so a plan can never mix paths.
 */
export function generateStudyPlan(input: StudyPlanInput): StudyPlan {
  const { academicPath, examDate, dailyGoal, progress = {}, weakSubjects = [], specialization, now } = input;
  const daysLeft = examDate ? daysUntil(examDate, now) : null;
  const phase = phaseFor(daysLeft !== null && daysLeft <= 0 ? null : daysLeft);

  let ids = sanitizeSubjects(academicPath, input.subjects, specialization);
  if (!ids.length) ids = getSubjectsForAcademicPath(academicPath, specialization).map((s) => s.id);

  // Weak and unstarted subjects come first and get more of the week.
  const weight = (id: string) => 1 + (100 - (progress[id] ?? 0)) / 100 + (weakSubjects.includes(id) ? 1 : 0);
  const chosen = [...ids].sort((a, b) => weight(b) - weight(a)).slice(0, STUDY_DAYS);
  const sessions = new Map(chosen.map((id) => [id, 1]));
  // Spare days go to the subject with the highest weight per session so far (D'Hondt).
  for (let spare = STUDY_DAYS - chosen.length; spare > 0 && chosen.length; spare--) {
    const next = chosen.reduce((best, id) => (weight(id) / (sessions.get(id)! + 1) > weight(best) / (sessions.get(best)! + 1) ? id : best), chosen[0]);
    sessions.set(next, sessions.get(next)! + 1);
  }

  const focus: StudyPlanFocus[] = chosen.map((id) => ({
    subjectId: id,
    name: getSubject(id)?.name ?? id,
    sessions: sessions.get(id)!,
    reason: weakSubjects.includes(id) ? 'weak' : (progress[id] ?? 0) === 0 ? 'new' : 'steady',
  }));

  // Interleave the subjects round by round so the same one is not studied back to back, then fill Monday to Saturday.
  const remaining = new Map(focus.map((f) => [f.subjectId, f.sessions]));
  const rotation: string[] = [];
  while ([...remaining.values()].some((n) => n > 0)) {
    for (const f of focus) {
      if ((remaining.get(f.subjectId) ?? 0) > 0) {
        rotation.push(f.subjectId);
        remaining.set(f.subjectId, (remaining.get(f.subjectId) ?? 0) - 1);
      }
    }
  }

  const week: StudyPlanDay[] = DAYS.map((day, i) => {
    if (i === 6) return { day, subjectId: null, label: 'Review mistakes' };
    const subjectId = rotation[i] ?? null;
    return { day, subjectId, label: subjectId ? (getSubject(subjectId)?.name ?? subjectId) : 'Rest' };
  });

  return { academicPath, daysLeft, phase, dailyQuestions: dailyGoal ?? PACE[phase], focus, week };
}
