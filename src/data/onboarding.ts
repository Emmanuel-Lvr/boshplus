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

export const onboardingSteps = 4;
export const onboardingCopy = {
  title: 'Make learning feel like a game.',
  body: 'Master your GCE & HND subjects through bite-sized lessons, interactive past question quizzes, and daily level-ups.',
};
