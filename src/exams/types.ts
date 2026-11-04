/**
 * What the app and our server say to each other about an exam attempt (src/app/api/exams+api.ts). The database is the source
 * of truth for a handed-in result (supabase/migrations/0017_exam_attempts.sql); the phone keeps its own copy of every answer
 * first, so an attempt carries on with no connection.
 */

export type ExamMode = 'learning' | 'exam';

export interface ExamPaperInput {
  /** The phone's id for the paper (an AI paper's id). */
  ref: string;
  source: 'ai';
  path: 'GCE_OL' | 'GCE_AL' | 'HND' | 'BTS';
  subjectId: string | null;
  subject: string;
  label: string;
  durationMin: number;
}

export interface ExamQuestionInput {
  ref: string;
  prompt: string;
  options: string[];
  correct: number;
  explanation: string;
  topic?: string;
  marks?: number;
}

export interface AnswerEvent {
  idx: number;
  choice: number | null;
  flagged: boolean;
  /** Goes up with every change on the phone, so the server keeps only the newest. */
  seq: number;
}

export interface MarkedAnswer {
  idx: number;
  choice: number | null;
  correct: number;
  right: boolean;
}

export interface ExamResult {
  score: number;
  max: number;
  right: number;
  wrong: number;
  blank: number;
  answers: MarkedAnswer[];
  topics: { topic: string; right: number; total: number }[];
}

export interface AttemptSnapshot {
  id: string;
  clientId: string;
  paperRef: string;
  mode: ExamMode;
  status: 'in_progress' | 'submitted';
  startedAt: string;
  deadlineAt: string | null;
  submittedAt: string | null;
  submittedBy: 'student' | 'time' | null;
  /** The database clock when this was sent: the phone works out its own clock's offset from it. */
  serverNow: string;
  count: number;
  answers: AnswerEvent[];
  result: ExamResult | null;
  saved?: number;
  closed?: boolean;
}

export interface HistoryItem {
  id: string;
  clientId: string;
  paperRef: string;
  subject: string;
  label: string;
  path: string;
  mode: ExamMode;
  score: number;
  maxScore: number;
  submittedAt: string;
  submittedBy: 'student' | 'time';
}

/* ------------------------------------------------------------------------------------------------ papers written on the server */

export type PaperKind = 'mock' | 'topics';

export interface JobSnapshot {
  id: string;
  clientId: string;
  status: 'writing' | 'ready' | 'failed' | 'cancelled';
  subjectId: string;
  subject: string;
  kind: PaperKind;
  language: 'en' | 'fr';
  questionCount: number;
  durationMin: number;
  free: boolean;
  topics: string[];
  batches: number;
  done: number;
  written: number;
  dropped: number;
  replaced: number;
  error: string | null;
  paperRef: string | null;
}

export interface StoredPaper {
  ref: string;
  path: 'GCE_OL' | 'GCE_AL' | 'HND' | 'BTS';
  subjectId: string | null;
  subject: string;
  label: string;
  durationMin: number;
  free: boolean;
  kind: PaperKind | null;
  language: 'en' | 'fr' | null;
  createdAt: string;
  questions: { ref: string; prompt: string; options: string[]; correct: number; explanation: string; hint: string | null; topic: string | null }[];
}

export interface NewPaperInput {
  clientId: string;
  subjectId: string;
  kind: PaperKind;
  topics: string[];
  count: number;
  minutes: number;
  language: 'en' | 'fr';
}

/* ------------------------------------------------------------------------------------------------ "Report a problem" */

export type ReportSource = 'official' | 'typed' | 'ai';
export type ReportReason = 'missing_pages' | 'wrong_details' | 'rights' | 'broken_file' | 'wrong_answer' | 'unclear' | 'other';

export interface ReportInput {
  source: ReportSource;
  /** The paper's id in its source; for a question, "<paper>#<question>". */
  ref: string;
  reason: ReportReason;
  note: string;
  /** What the student saw, so the owner can read the report without looking the paper up. */
  title: string;
}

export interface OpenReport {
  id: string;
  source: ReportSource;
  ref: string;
  title: string;
  reason: ReportReason;
  students: number;
  lastAt: string;
  notes: string[] | null;
}
