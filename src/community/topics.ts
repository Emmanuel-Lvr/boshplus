import { getSubject, getSubjectsForAcademicPath, subjectTheme, type AcademicPath } from '@/academic';
import { colors } from '@/theme';

export const GENERAL = 'general';
export const PAPERS = 'papers';

export interface TopicChoice {
  id: string;
  label: string;
}

export interface TopicLook extends TopicChoice {
  bg: string;
  fg: string;
  dot: string;
}

/** The topics a question can be filed under on a path: study life, past papers, then the student's own subjects first, then the rest. */
export function topicChoices(path: AcademicPath, mine: readonly string[] = []): TopicChoice[] {
  const subjects = getSubjectsForAcademicPath(path);
  const own = subjects.filter((s) => mine.includes(s.id));
  const others = subjects.filter((s) => !mine.includes(s.id));
  return [
    { id: GENERAL, label: 'General' },
    { id: PAPERS, label: 'Past Papers' },
    ...[...own, ...others].map((s) => ({ id: s.id, label: s.name })),
  ];
}

/** The chips above the feed: everything, then the same topics. */
export const feedFilters = (path: AcademicPath, mine: readonly string[] = []): TopicChoice[] => [{ id: 'all', label: 'All Topics' }, ...topicChoices(path, mine)];

/** How a topic's tag looks on a post. A topic the app does not know (a subject that was removed) still shows, in grey. */
export function topicLook(id: string): TopicLook {
  if (id === GENERAL) return { id, label: 'General', bg: colors['surface-container'], fg: colors['on-surface'], dot: colors.outline };
  if (id === PAPERS) return { id, label: 'Past Papers', bg: colors['secondary-fixed'], fg: colors['on-secondary-fixed'], dot: colors['secondary-container'] };
  const subject = getSubject(id);
  if (!subject) return { id, label: 'Other', bg: colors['surface-container'], fg: colors['on-surface'], dot: colors.outline };
  const theme = subjectTheme(subject.key);
  return { id, label: subject.name, bg: theme.tint, fg: colors['on-surface'], dot: theme.color };
}
