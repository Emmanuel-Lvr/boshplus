import { pathInfo, type AcademicProfile } from '@/academic';
import { secondsUntilMidnight } from '@/data/home';

export const practiceHeader = { title: 'Practice & Master', subtitle: 'Exam prep, daily drills & AI study tools' };

/** The daily drill card, worded for the student's academic path. */
export function dailyDrillFor(profile: AcademicProfile) {
  const info = pathInfo(profile.path);
  return {
    title: `Daily ${info.short} Drill`,
    description: `10 Questions · Mixed ${info.label} practice`,
    xp: 100,
    streakBonus: 0,
    completed: '',
    // Until the day's questions change (they are chosen per day on the device).
    secondsLeft: secondsUntilMidnight(),
  };
}
