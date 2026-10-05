import type { AcademicPath, PathScoped } from './types';

/** The one rule that decides whether something may be shown: it belongs to the student's path. */
export const isValidForAcademicPath = (item: PathScoped, academicPath: AcademicPath): boolean => item.academicPath === academicPath;

/** Everything in `items` that belongs to `academicPath`. Use this instead of ad-hoc `.filter` calls. */
export function getContentForAcademicPath<T extends PathScoped>(items: readonly T[], academicPath: AcademicPath): T[] {
  return items.filter((item) => isValidForAcademicPath(item, academicPath));
}
