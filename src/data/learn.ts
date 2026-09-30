import type { PathNodeData, PathTheme } from '@/components/game/PathNode';

/** Computer Science subject theme as drawn on the Learn screen. */
export const csTheme: PathTheme = { accent: '#19C6E6', edge: '#0ea5be', light: '#7be6f8', ink: '#0e8da3' };

export const learnSubject = {
  name: 'Computer Science',
  levelTag: 'A-Level • HND',
  avg: '91% Avg',
  lessonsDone: 31,
  lessonsTotal: 40,
  lessonsPercent: 78,
  xp: 3150,
  units: [
    { id: 'all', label: 'All Units' },
    { id: 'u1', label: 'Unit 1: Fundamentals' },
    { id: 'u2', label: 'Unit 2: OOP (Current)', current: true },
    { id: 'u3', label: 'Unit 3: Data Structures' },
  ],
  nextUp: { unit: 'OOP', title: 'Understanding Inheritance', xp: 50, lesson: 7 },
};

export const pathNodes: PathNodeData[] = [
  { kind: 'done', title: 'Programming Fundamentals', size: 72, dx: 0, xp: 50, maxWidth: 150, titleSize: 14 },
  { kind: 'done', title: 'Variables & Data Types', size: 68, dx: 64, maxWidth: 140, titleSize: 12 },
  { kind: 'done', title: 'Functions & Control Flow', size: 68, dx: -64, maxWidth: 150, titleSize: 12 },
  {
    kind: 'current',
    title: 'Object-Oriented Programming (OOP)',
    subtitle: 'Classes, Objects, Inheritance',
    dx: 32,
    progressLabel: 'Lesson 7/12 • 68%',
  },
  { kind: 'locked', title: 'Data Structures', dx: -56, note: 'Finish OOP to unlock', opacity: 0.8 },
  { kind: 'locked', title: 'Algorithms & Complexity', dx: 48, opacity: 0.75 },
  { kind: 'milestone', title: 'HND Past Exam Mock & Final Project', tag: 'Unit 2 Milestone' },
];
