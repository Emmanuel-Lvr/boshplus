export const profile = {
  name: 'Emmanuel',
  level: 18,
  totalXp: '14,820 Total XP',
  streakLine: '12-Day Study Streak - Active Today',
  xp: 2450,
  xpForNext: 3000,
};

/** Bar heights are percentages of the tallest bar (Stitch: 52, 81, 42, 69, 100, 81, 60). */
export const weekActivity = {
  total: '1,790 XP',
  days: [
    { key: 'Mon', pct: 52, tip: 'Mon: 220 XP' },
    { key: 'Tue', pct: 81, tip: 'Tue: 340 XP' },
    { key: 'Wed', pct: 42, tip: 'Wed: 180 XP' },
    { key: 'Thu', pct: 69, tip: 'Thu: 290 XP' },
    { key: 'Fri', pct: 100, tip: 'Fri: 420 XP (Peak)' },
    { key: 'Sat', pct: 81, tip: 'Sat (Today): 340 XP 🔥', today: true },
    { key: 'Sun', pct: 60, tip: 'Sun: 250 XP Goal', future: true },
  ],
  initialTip: 'Sat (Today): 340 XP 🔥',
};

export const stats = [
  { icon: 'quiz', color: '#183ce6', value: '428', valueSize: 28, label: 'Questions', sub: '+38 this week', subColor: '#183ce6' },
  { icon: 'auto_stories', color: '#775a00', value: '46', valueSize: 28, label: 'Lessons Done', sub: '+6 this week', subColor: '#775a00' },
  { icon: 'schedule', color: '#5e25e1', value: '18h 45m', valueSize: 24, label: 'Study Time', sub: 'GCE A-Level Prep', subColor: '#444656' },
  { icon: 'target', color: '#3d5afe', value: '85.2%', valueSize: 28, label: 'Avg Score', sub: 'Top 8% in Cohort', subColor: '#183ce6' },
];

export const mastery = [
  { name: 'Computer Science', badge: 'Excellent', quiz: '91% Quiz', pct: 78, fill: '#2848ee', detailLeft: 'Lessons completed', detailRight: '31/40 Lessons (78%)' },
  { name: 'Mathematics', badge: 'Good', quiz: '78% Quiz', pct: 60, fill: '#3d5afe', detailLeft: 'Lessons completed', detailRight: '24/40 Lessons (60%)' },
  { name: 'English', badge: 'High', quiz: '86% Quiz', pct: 80, fill: '#fdc73a', detailLeft: 'Lessons completed', detailRight: '28/35 Lessons (80%)' },
  {
    name: 'Physics',
    badge: '2 weak topics',
    weak: true,
    quiz: '64% Quiz',
    pct: 51,
    fill: '#7748fa',
    detailLeft: 'Lessons: 18/35 (51%)',
    detailRight: 'Mastery: Needs Revision',
  },
];

export const badges = [
  { icon: 'local_fire_department', label: '7-Day Streak', bg: '#ffdf9a', fg: '#251a00', edge: '#d9a726', status: 'EARNED', statusColor: '#775a00' },
  { icon: 'hotel_class', label: '100 Solved', bg: '#fdc73a', fg: '#6f5400', edge: '#cf9b18', status: 'EARNED', statusColor: '#775a00' },
  { icon: 'bolt', label: 'Speed Solver', bg: '#dee0ff', fg: '#183ce6', edge: '#9fa8da', status: 'EARNED', statusColor: '#183ce6' },
  { icon: 'lock', label: 'Quiz Master', bg: '#efecff', fg: '#757688', edge: '#c5c5d9', status: '17/20', statusColor: '#757688', locked: true },
];
