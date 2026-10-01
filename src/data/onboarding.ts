import { brand } from '@/theme';

export type OnboardingSubject = {
  id: string;
  title: string;
  blurb: string;
  /** Level tag shown once the subject is selected. */
  tag?: string;
  color: string;
  tint: string;
  /** Darker shade used for the selected card's bottom edge. */
  edge: string;
  /** Material Symbols glyph for the unselected tile (math / CS use text glyphs instead). */
  icon?: string;
  iconColor?: string;
  glyph?: string;
  glyphSize?: number;
};

export const onboardingSubjects: OnboardingSubject[] = [
  { id: 'math', title: 'Mathematics', blurb: '40 Lessons · Calculus, Vectors', tag: 'GCE A/L', color: brand.primary, tint: brand.primaryTint, edge: brand.primaryDark, glyph: '∑ √', glyphSize: 20 },
  { id: 'cs', title: 'Computer Science', blurb: '40 Lessons · OOP & Data', tag: 'HND/AL', color: brand.csCyan, tint: brand.csTint, edge: '#0FA9C5', glyph: '</>', glyphSize: 18 },
  { id: 'physics', title: 'Physics', blurb: '35 Lessons · Mechanics & Waves', color: brand.ai, tint: brand.purpleTint, edge: '#5A2EE6', icon: 'wifi_tethering', iconColor: brand.ai },
  { id: 'chem', title: 'Chemistry', blurb: '32 Lessons · Organic & Physical', color: brand.chemPink, tint: brand.chemTint, edge: '#D82873', icon: 'science', iconColor: brand.chemPink },
  { id: 'english', title: 'English Language', blurb: '28 Lessons · Grammar & Essays', color: brand.engOrange, tint: brand.engTint, edge: '#D66C00', icon: 'menu_book', iconColor: brand.engOrange },
  { id: 'bio', title: 'Biology', blurb: '36 Lessons · Genetics & Ecology', color: brand.bioLime, tint: brand.bioTint, edge: '#66AC1A', icon: 'mood', iconColor: '#059669' },
  { id: 'econ', title: 'Economics', blurb: '30 Lessons · Micro & Macro', color: brand.econTeal, tint: brand.econTint, edge: '#0B8777', icon: 'trending_up', iconColor: brand.econTeal },
];

/* ---------- Personalisation flow (Stitch "Onboarding 01–05, 03b") ---------- */

export type LearningPath = 'gce' | 'hnd' | 'university' | 'secondary' | 'other';
export type GceLevel = 'o' | 'a';
export type LevelStatus = 'preparing' | 'retaking' | 'starting' | 'completed';
export type ExamHorizon = 'this-year' | 'next-year' | 'undecided';
export type JourneyStep = 'path' | 'level' | 'status' | 'target' | 'year' | 'subjects';

/** XP awarded the first time each setup screen is answered. */
export const SETUP_STEP_XP = 10;

export const learningPaths: { id: LearningPath; icon: string; title: string; blurb: string; tag?: string; chips?: { icon: string; label: string }[] }[] = [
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
  { id: 'hnd', icon: 'engineering', title: 'HND Diploma', blurb: 'Vocational & technical diploma past exam questions, practical drills, and revision.' },
  { id: 'university', icon: 'account_balance', title: 'University Entrance & Degree', blurb: 'Undergraduate semester topics, entrance exams, and comprehensive course packs.' },
  { id: 'secondary', icon: 'menu_book', title: 'Secondary & High School', blurb: 'Junior secondary foundation modules, step-by-step homework help, and weekly quizzes.' },
  { id: 'other', icon: 'lightbulb', title: 'Other / Lifelong Learning', blurb: 'Self-paced personal study, professional tech certifications, and competitive exams.' },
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
    points: ['Form 1 to Form 5 comprehensive syllabus', 'Fundamental sciences, arts & commercial drills', 'Past question bank spanning 2012–2024'],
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

export const yearGroups: {
  id: string;
  title: string;
  hint: string;
  dot: string;
  layout: 'grid' | 'chips';
  years: { id: string; label: string; sub?: string; badge?: string; badgeTone?: 'neutral' | 'violet' }[];
}[] = [
  {
    id: 'university',
    title: 'University',
    hint: 'Degree',
    dot: '#3d5afe',
    layout: 'grid',
    years: [
      { id: 'uni-1', label: 'Year 1', sub: 'Freshman' },
      { id: 'uni-2', label: 'Year 2', sub: 'Sophomore' },
      { id: 'uni-3', label: 'Year 3', sub: 'Junior' },
      { id: 'uni-4', label: 'Year 4+', sub: 'Senior / Finalist' },
    ],
  },
  {
    id: 'hnd',
    title: 'Higher National Diploma',
    hint: 'Vocational',
    dot: '#775a00',
    layout: 'grid',
    years: [
      { id: 'hnd-1', label: 'HND 1', sub: 'First Year' },
      { id: 'hnd-2', label: 'HND 2', sub: 'Graduation Year' },
    ],
  },
  {
    id: 'secondary',
    title: 'Secondary School',
    hint: 'GCE O / A Levels',
    dot: '#5e25e1',
    layout: 'chips',
    years: [
      { id: 'form-1', label: 'Form 1' },
      { id: 'form-2', label: 'Form 2' },
      { id: 'form-3', label: 'Form 3' },
      { id: 'form-4', label: 'Form 4' },
      { id: 'form-5', label: 'Form 5', badge: 'O-Level' },
      { id: 'l6', label: 'Lower Sixth' },
      { id: 'u6', label: 'Upper Sixth', badge: 'A-Level', badgeTone: 'violet' },
    ],
  },
];

/** Which year group is highlighted first for each learning path. */
export const recommendedYearGroup: Partial<Record<LearningPath, string>> = { university: 'university', hnd: 'hnd', secondary: 'secondary' };

/**
 * The screens this student will walk through, in order. The branch depends on earlier answers,
 * so the list (and therefore the progress percentage) grows as choices are made.
 */
export function journeySteps(a: { path: LearningPath | null; level: GceLevel | null; status: LevelStatus | null }): JourneyStep[] {
  if (a.path === 'gce') {
    if (a.level === 'o') return ['path', 'level', 'target', 'subjects'];
    if (a.level === 'a') {
      if (a.status === 'preparing' || a.status === 'retaking') return ['path', 'level', 'status', 'target', 'subjects'];
      return ['path', 'level', 'status', 'subjects'];
    }
    return ['path', 'level', 'subjects'];
  }
  if (a.path === 'hnd' || a.path === 'university' || a.path === 'secondary') return ['path', 'year', 'subjects'];
  return ['path', 'subjects'];
}

export const JOURNEY_ROUTE: Record<JourneyStep, string> = {
  path: '/(auth)/path',
  level: '/(auth)/level',
  status: '/(auth)/status',
  target: '/(auth)/exam-target',
  year: '/(auth)/year',
  subjects: '/(auth)/subjects',
};

/** Account creation is the last screen of onboarding, after personalisation. */
export const ACCOUNT_ROUTE = '/(auth)/sign-up';

/** Where to go after `step`, given the answers so far. */
export function nextJourneyRoute(step: JourneyStep, a: Parameters<typeof journeySteps>[0]): string {
  const steps = journeySteps(a);
  const i = steps.indexOf(step);
  return JOURNEY_ROUTE[steps[Math.min(i + 1, steps.length - 1)]];
}

/** Progress shown in the header: leaves room for the steps that are not built yet. */
export function journeyPercent(step: JourneyStep, a: Parameters<typeof journeySteps>[0]): number {
  const steps = journeySteps(a);
  const i = Math.max(0, steps.indexOf(step));
  return Math.round(((i + 1) / (steps.length + 1)) * 100);
}

/* ---------- Exam target ---------- */

export const examMonths = [4, 5, 6] as const; // May, June, July
export const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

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
