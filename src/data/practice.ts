import { pathInfo, type AcademicProfile } from '@/academic';

export const practiceHeader = { title: 'Practice & Master', subtitle: 'Exam prep, daily drills & AI study tools' };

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
