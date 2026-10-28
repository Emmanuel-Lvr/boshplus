/**
 * What the marketing website (website/) shows from the app, as plain JSON-ready data: lesson counts for its stats card,
 * the study tools' data (periodic table, units, formulas) for its free tools pages, and the lesson questions for its GCE
 * readiness check. scripts/website/export-app-data.mjs
 * writes it into website/generated/, and src/__tests__/website-data.test.ts fails when those files are out of date.
 * Nothing here is used by the app itself.
 */
import { getSpecializations, getSubjectsForAcademicPath } from '@/academic/subjects';
import type { AcademicPath } from '@/academic/types';
import { courseLessons, getCourses } from '@/content';
import { ELEMENTS, ELEMENT_NOTES, LATIN_NAME, tablePosition } from '@/studytools/chemistry/elements';
import { shellOccupancy } from '@/studytools/chemistry/shells';
import { FORMULAS } from '@/studytools/formulas/data';
import { parseMarkup, toPlainText } from '@/studytools/formulas/markup';
import { SUBJECT_LABEL, SUBJECT_ORDER } from '@/studytools/formulas/types';
import { UNIT_CATEGORIES } from '@/studytools/units/data';

export { contentStats } from '@/content/stats';

/** The 118 elements, with where each sits in the table and its electrons per shell. */
export function elementsData() {
  return ELEMENTS.map((e) => ({
    ...e,
    ...tablePosition(e),
    shells: shellOccupancy(e.electronConfiguration),
    latinName: LATIN_NAME[e.number] ?? null,
    notes: ELEMENT_NOTES[e.number] ?? [],
  }));
}

/**
 * Units. Every unit becomes `base = value × factor + offset` (offset is 0 except for temperatures, whose conversion
 * functions are all of that straight-line form), so the website needs no functions from the app.
 */
export function unitsData() {
  return UNIT_CATEGORIES.map((c) => ({
    id: c.id,
    name: c.name,
    quantities: c.quantities.map((q) => ({
      id: q.id,
      name: q.name,
      baseSymbol: q.baseSymbol,
      units: q.units.map((u) => {
        const offset = u.toBase ? u.toBase(0) : 0;
        const factor = u.toBase ? u.toBase(1) - offset : u.factor;
        return { id: u.id, name: u.name, symbol: u.symbol, factor, offset, ...(u.note ? { note: u.note } : {}) };
      }),
    })),
  }));
}

/** Formulas, with their maths already parsed into the markup tree (see formulas/markup.ts) so the website only draws it. */
export function formulasData() {
  return {
    subjects: SUBJECT_ORDER.map((id) => ({ id, name: SUBJECT_LABEL[id] })),
    formulas: FORMULAS.map((f) => ({
      ...f,
      equationTree: parseMarkup(f.equation),
      plain: toPlainText(f.equation),
      variables: f.variables.map((v) => ({ ...v, symbolTree: parseMarkup(v.symbol), unitTree: v.unit ? parseMarkup(v.unit) : null })),
    })),
  };
}

/** The GCE levels the readiness check covers, with the start of their URL ("o-level-physics"). */
const READINESS_LEVELS: { path: AcademicPath; slug: string }[] = [
  { path: 'GCE_OL', slug: 'o-level' },
  { path: 'GCE_AL', slug: 'a-level' },
];

const slugify = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/**
 * The website's GCE readiness check: every O Level and A Level course with its units (the topics a result is broken
 * into), each unit's lesson names (what to study next) and the lesson practice questions, which are hand-written and
 * checked (the app's AI-written questions are made per student and are not exported).
 */
export function readinessData() {
  return READINESS_LEVELS.flatMap(({ path, slug }) =>
    getCourses(path).map((course) => ({
      slug: `${slug}-${slugify(course.subject)}`,
      academicPath: path,
      subjectId: course.subjectId,
      subject: course.subject,
      units: course.units.map((unit) => ({
        id: unit.id,
        title: unit.title,
        lessons: unit.lessons.map((l) => l.title),
        questions: unit.lessons.flatMap((l) =>
          l.questions.map((q) => ({ id: q.id, prompt: q.prompt, options: q.options, correct: q.correct, explanation: q.explanation, ...(q.tip ? { tip: q.tip } : {}) })),
        ),
      })),
    })),
  );
}

/** The four exams the website has a page for, with the start of their URL (/exams/o-level). */
const EXAM_LEVELS: { path: AcademicPath; slug: string }[] = [
  { path: 'GCE_OL', slug: 'o-level' },
  { path: 'GCE_AL', slug: 'a-level' },
  { path: 'HND', slug: 'hnd' },
  { path: 'BTS', slug: 'bts' },
];

/**
 * What the app really has for each exam, for the website's /exams pages: the subjects a student can choose (tutor, AI-written
 * practice and papers), the courses with full lessons (GCE only so far), and for HND and BTS the official programmes
 * (MINESUP's harmonised lists) grouped by field of study. The website's own words about each exam are in content/en.ts.
 */
export function examLevelsData() {
  return EXAM_LEVELS.map(({ path, slug }) => {
    const courses = getCourses(path);
    const programmes = getSpecializations(path);
    return {
      slug,
      academicPath: path,
      subjects: getSubjectsForAcademicPath(path).map((s) => s.name),
      courses: courses.map((c) => ({ subject: c.subject, units: c.units.length, lessons: courseLessons(c).length })),
      programmes: programmes.length,
      fields: [...new Set(programmes.map((p) => p.blurb))].sort((a, b) => a.localeCompare(b)),
    };
  });
}
