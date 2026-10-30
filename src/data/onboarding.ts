import { getSpecialization, getSubjectsForAcademicPath, pathInfo, sanitizeSubjects, type AcademicPath, type AcademicProfile, type LevelStatus } from '@/academic';

/* ---------- Personalisation flow (Stitch "Onboarding 01–05, 03b") ---------- */

/** First onboarding question. The family plus the GCE level resolve to exactly one `AcademicPath`. */
export type ExamFamily = 'gce' | 'hnd' | 'bts';
export type GceLevel = 'o' | 'a';
export type { LevelStatus };
export type ExamHorizon = 'this-year' | 'next-year' | 'undecided';
export type JourneyStep = 'path' | 'level' | 'status' | 'target' | 'year' | 'specialty' | 'subjects';
/** Every screen with the journey header: the personalisation steps, then picking an avatar, then account creation as the last one. */
export type JourneyScreen = JourneyStep | 'avatar' | 'account';

/** XP awarded the first time each setup screen is answered. */
export const SETUP_STEP_XP = 10;

export const learningPaths: { id: ExamFamily; icon: string; title: string; blurb: string; tag?: string; chips?: { icon: string; label: string }[] }[] = [
  {
    id: 'gce',
    icon: 'school',
    title: 'GCE Advanced & O/L',
    blurb: 'Cameroon & West Africa GCE Ordinary and Advanced Level syllabi with past mocks.',
    tag: 'Popular',
    chips: [
      { icon: 'verified', label: 'O-Levels' },
      { icon: 'verified', label: 'A-Levels' },
    ],
  },
  { id: 'hnd', icon: 'engineering', title: 'HND Diploma', blurb: 'Vocational & technical diploma practice questions, practical drills, and revision.' },
  { id: 'bts', icon: 'workspace_premium', title: 'BTS', blurb: 'Brevet de Technicien Supérieur: professional programmes with practice papers, case studies and revision.' },
];

export const gceLevels: {
  id: GceLevel;
  icon: string;
  title: string;
  subtitle: string;
  points: string[];
  note?: string;
}[] = [
  {
    id: 'o',
    icon: 'menu_book',
    title: 'GCE O Level',
    subtitle: 'Ordinary Level · Build your foundation',
    points: ['Form 1 to Form 5 comprehensive syllabus', 'Fundamental sciences, arts & commercial drills', 'Practice questions written from your syllabus'],
  },
  {
    id: 'a',
    icon: 'school',
    title: 'GCE A Level',
    subtitle: 'Advanced Level · Take your knowledge further',
    points: ['Lower & Upper Sixth comprehensive syllabus', 'Rigorous Paper 1 (MCQ), 2 & 3 problem sets', 'Socratic AI tutoring & marking schemes'],
    note: 'Focuses on university entry requirements and high-yield scoring units!',
  },
];

export const levelStatuses: {
  id: LevelStatus;
  icon: string;
  title: string;
  blurb: string;
  /** Icon tile colours while unselected; the selected state is always solid primary. */
  tile: string;
  iconColor: string;
}[] = [
  { id: 'preparing', icon: 'trending_up', title: 'Preparing', blurb: "I'm currently studying for my upcoming A Level exams.", tile: '#dee0ff', iconColor: '#183ce6' },
  { id: 'retaking', icon: 'replay', title: 'Retaking', blurb: "I'm repeating one or more subjects to boost my score.", tile: '#e8deff', iconColor: '#5e25e1' },
  { id: 'starting', icon: 'rocket_launch', title: 'Just starting', blurb: "I'm beginning my A Level journey in Lower Sixth.", tile: '#ffdf9a', iconColor: '#775a00' },
  { id: 'completed', icon: 'workspace_premium', title: 'Completed', blurb: "I've finished my A Level, reviewing for university entrance.", tile: '#e8e5ff', iconColor: '#183ce6' },
];

/** Year of study, by family. GCE has no year step: its level already says where the student is. */
export const yearGroups: Record<'hnd' | 'bts', { title: string; hint: string; dot: string; years: { id: string; label: string; sub: string }[] }> = {
  hnd: {
    title: 'Higher National Diploma',
    hint: 'Vocational',
    dot: '#775a00',
    years: [
      { id: 'hnd-1', label: 'HND 1', sub: 'First Year' },
      { id: 'hnd-2', label: 'HND 2', sub: 'Graduation Year' },
    ],
  },
  bts: {
    title: 'Brevet de Technicien Supérieur',
    hint: 'Professional',
    dot: '#5e25e1',
    years: [
      { id: 'bts-1', label: 'BTS 1', sub: 'First Year' },
      { id: 'bts-2', label: 'BTS 2', sub: 'Graduation Year' },
    ],
  },
};

/** The answers collected so far; see the onboarding store. */
export interface JourneyAnswers {
  family: ExamFamily | null;
  level: GceLevel | null;
  status: LevelStatus | null;
}

/** The academic path these answers lead to, or null while the student has not decided yet. */
export function resolveAcademicPath(a: Pick<JourneyAnswers, 'family' | 'level'>): AcademicPath | null {
  if (a.family === 'hnd') return 'HND';
  if (a.family === 'bts') return 'BTS';
  if (a.family === 'gce') return a.level === 'o' ? 'GCE_OL' : a.level === 'a' ? 'GCE_AL' : null;
  return null;
}

/**
 * The screens this student will walk through, in order. The branch depends on earlier answers,
 * so the list (and therefore the progress percentage) grows as choices are made.
 */
export function journeySteps(a: JourneyAnswers): JourneyStep[] {
  if (a.family === 'gce') {
    if (a.level === 'o') return ['path', 'level', 'target', 'subjects'];
    if (a.level === 'a') {
      if (a.status === 'preparing' || a.status === 'retaking') return ['path', 'level', 'status', 'target', 'subjects'];
      return ['path', 'level', 'status', 'subjects'];
    }
    return ['path', 'level', 'subjects'];
  }
  if (a.family === 'hnd' || a.family === 'bts') return ['path', 'year', 'specialty', 'target', 'subjects'];
  return ['path', 'subjects'];
}

export const JOURNEY_ROUTE: Record<JourneyStep, string> = {
  path: '/(auth)/path',
  level: '/(auth)/level',
  status: '/(auth)/status',
  target: '/(auth)/exam-target',
  year: '/(auth)/year',
  specialty: '/(auth)/specialty',
  subjects: '/(auth)/subjects',
};

/** Choosing a profile picture comes after personalisation and before account creation. */
export const AVATAR_ROUTE = '/(auth)/avatar';

/** Account creation is the last screen of onboarding, after the avatar. */
export const ACCOUNT_ROUTE = '/(auth)/sign-up';

/** Where to go after `step`, given the answers so far. */
export function nextJourneyRoute(step: JourneyStep, a: JourneyAnswers): string {
  const steps = journeySteps(a);
  const i = steps.indexOf(step);
  return JOURNEY_ROUTE[steps[Math.min(i + 1, steps.length - 1)]];
}

/** The most steps the student could still have, whatever they answer next (an unanswered question counts its longest branch). */
function longestJourney(a: JourneyAnswers): number {
  const lengths = (family: JourneyAnswers['family']) => {
    if (a.family !== null && a.family !== family) return 0;
    const levels: JourneyAnswers['level'][] = family === 'gce' ? (a.level ? [a.level] : ['o', 'a']) : [null];
    const statuses: JourneyAnswers['status'][] = a.status ? [a.status] : ['preparing', null];
    return Math.max(...levels.flatMap((level) => statuses.map((status) => journeySteps({ family, level, status }).length)));
  };
  return Math.max(lengths('gce'), lengths('hnd'), lengths('bts'));
}

/**
 * Progress shown in the header, with a share left for account creation. Measured against the longest path the student
 * could still take, so answering a question never makes the bar go backwards (it only jumps ahead when a branch is shorter).
 */
export function journeyPercent(step: JourneyScreen, a: JourneyAnswers): number {
  if (step === 'account') return 100;
  // The avatar screen sits halfway between the last personalisation step and the full bar.
  if (step === 'avatar') return Math.round((journeyPercent('subjects', a) + 100) / 2);
  const steps = journeySteps(a);
  const i = Math.max(0, steps.indexOf(step));
  return Math.round(((i + 1) / (longestJourney(a) + 1)) * 100);
}

/**
 * The screens to open, in order, so a student who left part-way through is back on the screen they last saw (`at`),
 * with the earlier steps behind it for the back arrow. Empty when there is nothing to come back to.
 */
export function resumeRoutes(a: JourneyAnswers, at: JourneyScreen | null): string[] {
  if (!at || a.family === null) return [];
  const steps = journeySteps(a).map((s) => JOURNEY_ROUTE[s]);
  if (at === 'avatar') return [...steps, AVATAR_ROUTE];
  if (at === 'account') return [...steps, AVATAR_ROUTE, ACCOUNT_ROUTE];
  // A step the answers no longer lead through (the student went back and changed branch) resumes at the first one.
  const i = journeySteps(a).indexOf(at);
  return steps.slice(0, Math.max(i, 0) + 1);
}

/* ---------- Exam target ---------- */

/** Months a target session can start in: May to July for the GCE, any month for HND and BTS. */
export const examMonthsFor = (path: AcademicPath | null): readonly number[] => (path === 'GCE_OL' || path === 'GCE_AL' ? [4, 5, 6] : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
export const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const sessionOf = (d: Date) => ({ iso: `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-01`, label: `${MONTH_NAMES[d.getMonth()].slice(0, 3)} ${String(d.getFullYear()).slice(2)}` });

/**
 * The exam sittings the student can aim for, as `YYYY-MM-01` targets: the same months onboarding offers (May to July for the
 * GCE, any month for HND and BTS), up to two years ahead. A target saved earlier stays in the list, so it always shows as picked.
 */
export function upcomingSessions(path: AcademicPath, saved: string | undefined, now = new Date()) {
  const months = examMonthsFor(path);
  const list = Array.from({ length: 24 }, (_, i) => new Date(now.getFullYear(), now.getMonth() + i + 1, 1))
    .filter((d) => months.includes(d.getMonth()))
    .slice(0, 12)
    .map(sessionOf);
  if (saved && /^\d{4}-\d{2}-01$/.test(saved) && !list.some((s) => s.iso === saved)) {
    const [y, m] = saved.split('-').map(Number);
    list.unshift(sessionOf(new Date(y, m - 1, 1)));
  }
  return list;
}

/** The session is counted from the first day of the chosen month. */
export function daysUntilExam(year: number, month: number, now: Date = new Date()): number {
  const target = new Date(year, month, 1);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.ceil((target.getTime() - today.getTime()) / 86_400_000);
}

export function pacingFor(days: number) {
  if (days > 180) return { label: 'Comfortable pace', perDay: 20, text: 'You have ample time to master every syllabus unit. Doing' };
  if (days > 60) return { label: 'Steady pace', perDay: 30, text: 'Plenty of time if you stay consistent. Doing' };
  return { label: 'Sprint mode', perDay: 40, text: 'The exam is close, so focus on past papers. Doing' };
}

/* ---------- From onboarding answers to the academic profile ---------- */

/** Everything the wizard collects before an account exists. */
export interface OnboardingDraft extends JourneyAnswers {
  year: string | null;
  specialization: string | null;
  examHorizon: ExamHorizon | null;
  /** 0-based month of the target exam session. */
  examMonth: number;
  examYear: number | null;
  subjects: string[];
}

const pad2 = (n: number) => String(n).padStart(2, '0');

/** `YYYY-MM-01` for the chosen session, or undefined when the student has not set one. */
export function draftExamDate(d: Pick<OnboardingDraft, 'examHorizon' | 'examMonth' | 'examYear'>): string | undefined {
  if (d.examHorizon === null || d.examHorizon === 'undecided' || d.examYear === null) return undefined;
  return `${d.examYear}-${pad2(d.examMonth + 1)}-01`;
}

/** Builds the one academic profile from the wizard's answers; null while the path is still undecided. */
export function draftToProfile(d: OnboardingDraft): AcademicProfile | null {
  const path = resolveAcademicPath(d);
  if (!path) return null;
  const specialization = pathInfo(path).hasSpecialization && d.specialization && getSpecialization(path, d.specialization) ? d.specialization : undefined;
  const examDate = draftExamDate(d);
  return {
    path,
    specialization,
    subjects: sanitizeSubjects(path, d.subjects, specialization),
    examDate,
    studyGoal: examDate ? pacingFor(daysUntilExam(d.examYear!, d.examMonth)).perDay : undefined,
    year: d.year ?? undefined,
    status: path === 'GCE_AL' ? (d.status ?? undefined) : undefined,
  };
}

/** Subjects the picker offers for the path the wizard has reached. */
export const subjectsForDraft = (d: OnboardingDraft) => {
  const path = resolveAcademicPath(d);
  return path ? getSubjectsForAcademicPath(path, d.specialization ?? undefined) : [];
};
