export const practiceHeader = { title: 'Practice & Master', subtitle: 'Exam prep, daily drills & AI study tools', rank: 'Top 4%' };

export const examCountdown = {
  exam: 'GCE Advanced Level 2025',
  daysLeft: 48,
  note: 'All mock papers cached offline',
};

export const dailyDrill = {
  title: 'Comprehensive Drill #142',
  difficulty: 'Medium',
  description: '20 Questions · Covers Pure Math, Physics & CompSci',
  xp: 200,
  streakBonus: 20,
  completed: '1,420 completed',
  secondsLeft: 4 * 3600 + 32 * 60 + 12,
};

export const weekly = {
  target: 'Target: 30 questions/day',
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
