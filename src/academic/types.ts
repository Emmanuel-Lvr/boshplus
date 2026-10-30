/**
 * The academic path is the single source of truth for what BoshPlus shows. A student has exactly one
 * active path at a time and every piece of content is tagged with the path it belongs to.
 */
export type AcademicPath = 'GCE_OL' | 'GCE_AL' | 'HND' | 'BTS';

export const ACADEMIC_PATHS: readonly AcademicPath[] = ['GCE_OL', 'GCE_AL', 'HND', 'BTS'];

export const isAcademicPath = (value: unknown): value is AcademicPath => ACADEMIC_PATHS.includes(value as AcademicPath);

/** Anything the app can show a student must carry the path it belongs to. */
export interface PathScoped {
  readonly academicPath: AcademicPath;
}

/** A GCE student's situation (A Level only; asked during onboarding). */
export type LevelStatus = 'preparing' | 'retaking' | 'starting' | 'completed';

export interface AcademicProfile {
  path: AcademicPath;
  /** Ids from the subject catalogue, always valid for `path` (see `sanitizeSubjects`). */
  subjects: string[];
  /** HND / BTS programme id (see `getSpecializations`). Absent for GCE. */
  specialization?: string;
  /** Target exam session, `YYYY-MM-DD` (the first day of the chosen month). */
  examDate?: string;
  /** Questions per day the student aims for. */
  studyGoal?: number;
  /** Year of study chosen in onboarding, for example `hnd-1`. */
  year?: string;
  status?: LevelStatus;
}

export interface AcademicPathInfo {
  id: AcademicPath;
  /** Short label for chips and badges. */
  short: string;
  /** Full name shown on the Home and Profile screens. */
  label: string;
  /** The qualification family: the first onboarding question. */
  family: 'GCE' | 'HND' | 'BTS';
  /** Examining body, for exam-target copy. */
  board: string;
  /** What a student at this level is called in AI prompts. */
  audience: string;
  /** Material Symbols name. */
  icon: string;
  /** True when the student studies a named programme (HND / BTS). */
  hasSpecialization: boolean;
}

export const ACADEMIC_PATH_INFO: Record<AcademicPath, AcademicPathInfo> = {
  GCE_OL: { id: 'GCE_OL', short: 'GCE O/L', label: 'GCE Ordinary Level', family: 'GCE', board: 'Cameroon GCE Board', audience: 'GCE Ordinary Level, Forms 1 to 5', icon: 'menu_book', hasSpecialization: false },
  GCE_AL: { id: 'GCE_AL', short: 'GCE A/L', label: 'GCE Advanced Level', family: 'GCE', board: 'Cameroon GCE Board', audience: 'GCE Advanced Level, Lower and Upper Sixth', icon: 'school', hasSpecialization: false },
  HND: { id: 'HND', short: 'HND', label: 'Higher National Diploma', family: 'HND', board: 'HND examinations', audience: 'Higher National Diploma', icon: 'engineering', hasSpecialization: true },
  BTS: { id: 'BTS', short: 'BTS', label: 'Brevet de Technicien Supérieur', family: 'BTS', board: 'BTS examinations', audience: 'Brevet de Technicien Supérieur', icon: 'workspace_premium', hasSpecialization: true },
};

export const pathInfo = (path: AcademicPath): AcademicPathInfo => ACADEMIC_PATH_INFO[path];
