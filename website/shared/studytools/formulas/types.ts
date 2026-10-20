// Copied from src/studytools/formulas/types.ts by scripts/website/sync-studytools.mjs. Do not edit here: change the app's file and run the script.
import type { AcademicPath } from '../academic-types';

export type FormulaSubject = 'mathematics' | 'physics' | 'chemistry' | 'electrical' | 'engineering';

export const SUBJECT_LABEL: Record<FormulaSubject, string> = {
  mathematics: 'Mathematics',
  physics: 'Physics',
  chemistry: 'Chemistry',
  electrical: 'Electrical Engineering',
  engineering: 'General Engineering',
};

export const SUBJECT_ORDER: FormulaSubject[] = ['mathematics', 'physics', 'chemistry', 'electrical', 'engineering'];

export interface FormulaVariable {
  /** In the same markup as the equation. */
  symbol: string;
  meaning: string;
  /** SI unit, in markup, where the variable has one. */
  unit?: string;
}

export interface WorkedExample {
  problem: string;
  steps: string[];
  /** The answer in words and units. */
  answer: string;
  /** The numeric working as an expression the calculator engine can evaluate, so the example is checked by a test. */
  check?: { expression: string; value: number; tolerance?: number };
}

export interface Formula {
  id: string;
  name: string;
  subject: FormulaSubject;
  topic: string;
  /** Markup (see ./markup.ts). */
  equation: string;
  variables: FormulaVariable[];
  explanation: string;
  /** When the formula holds: constant acceleration, ideal gas, |r| < 1... */
  conditions?: string;
  example?: WorkedExample;
  /** Qualifications it belongs to. Omitted means all of them. */
  levels?: AcademicPath[];
  keywords?: string[];
}
