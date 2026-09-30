import type { TaskStatus } from '@/components/game/TaskRow';

export const missionTasks: { id: string; title: string; status: TaskStatus }[] = [
  { id: 'lesson', title: 'Complete 1 Lesson', status: { kind: 'done', statusLabel: 'Done' } },
  { id: 'questions', title: 'Answer 20 questions', status: { kind: 'progress', current: 14, total: 20 } },
  { id: 'streak', title: 'Keep streak alive', status: { kind: 'done', statusLabel: 'Saved' } },
];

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
