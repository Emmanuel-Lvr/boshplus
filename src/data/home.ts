import type { TaskStatus } from '@/components/game/TaskRow';
import type { DayLog } from '@/store/user';

export const MISSION_QUESTIONS = 10;

/** Today's mission, scored from what the student has actually done today. */
export function missionTasks(today: DayLog | undefined, activeToday: boolean): { id: string; title: string; status: TaskStatus }[] {
  const lessons = today?.lessons ?? 0;
  const questions = Math.min(today?.questions ?? 0, MISSION_QUESTIONS);
  return [
    { id: 'lesson', title: 'Complete 1 Lesson', status: lessons >= 1 ? { kind: 'done', statusLabel: 'Done' } : { kind: 'progress', current: 0, total: 1 } },
    {
      id: 'questions',
      title: `Answer ${MISSION_QUESTIONS} questions`,
      status: questions >= MISSION_QUESTIONS ? { kind: 'done', statusLabel: 'Done' } : { kind: 'progress', current: questions, total: MISSION_QUESTIONS },
    },
    { id: 'streak', title: 'Keep streak alive', status: activeToday ? { kind: 'done', statusLabel: 'Saved' } : { kind: 'progress', current: 0, total: 1 } },
  ];
}

export const resumeCourse = {
  subjectLabel: 'Computer Science · GCE A/L',
  accent: '#00bcd4',
  tintBg: '#e0f7fa',
  tintText: '#006064',
  progress: 68,
  title: 'Object-Oriented Programming (OOP)',
  subtitle: 'Inheritance & Polymorphism · Lesson 7 of 12',
  minutesLeft: 12,
};

export const recommended = [
  { id: 'encapsulation', subject: 'Comp Sci', bg: '#e0f7fa', fg: '#006064', xp: 50, title: 'Encapsulation Deep Dive', minutes: 15 },
  { id: 'vectors', subject: 'Physics', bg: '#f3e8ff', fg: '#5e25e1', xp: 50, title: 'Vectors & Mechanics', minutes: 20 },
  { id: 'calculus', subject: 'Maths', bg: '#fef3c7', fg: '#92400e', xp: 40, title: 'Calculus Past Questions', minutes: 10 },
];

export const dailyChallenge = {
  difficulty: 'Medium',
  title: '20 Questions · Speed & Accuracy',
  description: 'Test your breadth across general sciences and earn ranked leaderboard status.',
  xp: 200,
  streakBonus: 20,
  secondsLeft: 4 * 3600 + 32 * 60 + 12,
};
