import { pathInfo, type AcademicProfile } from '@/academic';

export const practiceHeader = { title: 'Practice & Master', subtitle: 'Exam prep, daily drills & AI study tools', rank: 'Top 4%' };

/** The daily drill card, worded for the student's academic path. */
export function dailyDrillFor(profile: AcademicProfile) {
  const info = pathInfo(profile.path);
  return {
    title: `Daily ${info.short} Drill`,
    difficulty: 'Medium',
    description: `10 Questions · Mixed ${info.label} practice`,
    xp: 100,
    streakBonus: 0,
    completed: '',
    secondsLeft: 4 * 3600 + 32 * 60 + 12,
  };
}

export const weekly = {
  readiness: '86% Readiness',
  /** Bar heights in px as drawn by Stitch (h-10, h-12, h-8, h-11, h-14, h-12, h-3). */
  days: [
    { label: 'Mon', height: 40, tone: 'primary' },
    { label: 'Tue', height: 48, tone: 'primary' },
    { label: 'Wed', height: 32, tone: 'primary' },
    { label: 'Thu', height: 44, tone: 'primary' },
    { label: 'Fri', height: 56, tone: 'primary' },
    { label: 'Sat', height: 48, tone: 'today' },
    { label: 'Sun', height: 12, tone: 'empty' },
  ] as const,
};
