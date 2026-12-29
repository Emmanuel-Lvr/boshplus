import type { AcademicPath } from '@/academic/types';

import type { LockedPack } from './cipher';

/** Mock Exam Day, as the server tells it (supabase/migrations/0032_mock_exam_day.sql). Times are ISO strings on the server's clock. */

export interface MockPaper {
  id: string;
  subjectId: string;
  subject: string;
  subjectFr: string | null;
  startsAt: string;
  minutes: number;
  /** Minutes after the start when the doors close. */
  doors: number;
  /** Until when answers may arrive and still be ranked. */
  answersUntil: string;
  questions: number;
  /** How many students sat it, once the results are out; null before. */
  sat: number | null;
}

export interface MockSeat {
  seat: number;
  papers: string[];
  showName: boolean;
  /** Seats taken in this student's room of 50, and which ones (0 to 49). */
  roomTaken: number;
  takenSeats: number[];
}

/** One paper of this student: opened, handed in, received. Never a score. */
export interface MockSit {
  paper: string;
  openedAt: string;
  late: boolean;
  deadline: string;
  finishedAt: string | null;
  receivedAt: string | null;
  ranked: boolean;
  answered: number;
  serverNow: string;
}

export interface MockDay {
  id: string;
  path: AcademicPath;
  /** The day itself, YYYY-MM-DD. */
  day: string;
  resultsAt: string;
  rankMin: number;
  serverNow: string;
  papers: MockPaper[];
  seat: MockSeat | null;
  sits: MockSit[];
}

export interface MockQuestion {
  prompt: string;
  options: string[];
  topic: string;
}

export interface MockAnswer {
  idx: number;
  choice: number | null;
  seq: number;
}
/** `at`: when it was given, in milliseconds on the server's clock. */
export type MockAnswerEvent = MockAnswer & { at: number };

export interface MockOpened {
  key: string;
  sit: MockSit;
  answers: MockAnswer[];
}

export interface MockWrong {
  idx: number;
  prompt: string;
  options: string[];
  choice: number | null;
  correct: number;
  topic: string;
  explanation: string;
}

export interface MockEveryone {
  /** Students in each fifth of the marks, lowest first. */
  spread: number[];
  average: number;
  best: number;
  /** `right`: how many students got it right. */
  hardest: { idx: number; topic: string; right: number };
  /** Up to ten. `name` is null for a student who did not agree to be named. */
  top: { score: number; name: string | null; avatar: string | null; mine: boolean }[];
}

export interface MockResult {
  paper: string;
  event: string;
  subjectId: string;
  subject: string;
  subjectFr: string | null;
  day: string;
  path: AcademicPath;
  score: number;
  max: number;
  /** Sat after the day: a score, never a rank. */
  late: boolean;
  /** Sat on the day and arrived in time. */
  inTime: boolean;
  /** Enough students to rank anybody. */
  enough: boolean;
  rankMin: number;
  students: number;
  rank: number | null;
  /** "Better than N of every 100." */
  betterThan: number | null;
  topics: { topic: string; right: number; total: number }[];
  wrong: MockWrong[];
  everyone: MockEveryone | null;
}

export type { LockedPack };
