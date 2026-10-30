// Writes what the marketing website shows from the app into website/generated/ (see src/website/data.ts):
//   app-content.json  lesson, unit, course and subject counts (stats card)
//   elements.json     the periodic table          units.json   the unit converter          formulas.json   formula sheets
//   readiness.json    the GCE readiness check (O Level and A Level lesson questions, by unit)
//   exams.json        what the app has for each exam (subjects, courses, HND and BTS programmes) for the /exams pages
// Run after changing lessons or the study tools' data:
//   node scripts/website/export-app-data.mjs
// A Jest test (src/__tests__/website-data.test.ts) fails when any of these files is out of date.
//
// Node runs the TypeScript itself (type stripping, Node 22.18+); the hook below only teaches it the app's
// import style: `@/x` means src/x, and imports leave out the `.ts`.
import { existsSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const src = fileURLToPath(new URL('../../src/', import.meta.url));

registerHooks({
  resolve(specifier, context, next) {
    let path = null;
    if (specifier.startsWith('@/')) path = src + specifier.slice(2);
    else if (specifier.startsWith('.') && context.parentURL?.endsWith('.ts')) path = fileURLToPath(new URL(specifier, context.parentURL));
    if (path && !/\.[cm]?[jt]s$/.test(path)) {
      const file = [`${path}.ts`, `${path}/index.ts`].find((f) => existsSync(f));
      if (file) return next(pathToFileURL(file).href, context);
    }
    return next(specifier, context);
  },
  load(url, context, next) {
    // The app's .ts files are ES modules; saying so up front saves Node guessing (and warning about it).
    if (url.endsWith('.ts')) return next(url, { ...context, format: 'module-typescript' });
    // The app imports JSON data files (the official HND and BTS programme lists) without Node's import attribute.
    if (url.endsWith('.json')) return next(url, { ...context, format: 'json', importAttributes: { type: 'json' } });
    return next(url, context);
  },
});

const data = await import(pathToFileURL(`${src}website/data.ts`).href);
const write = (name, value) => writeFileSync(new URL(`../../website/generated/${name}`, import.meta.url), `${JSON.stringify(value, null, 2)}\n`);

const stats = data.contentStats();
write('app-content.json', stats);
write('elements.json', data.elementsData());
write('units.json', data.unitsData());
const formulas = data.formulasData();
write('formulas.json', formulas);
const readiness = data.readinessData();
write('readiness.json', readiness);
write('exams.json', data.examLevelsData());
const questions = readiness.reduce((n, c) => n + c.units.reduce((m, u) => m + u.questions.length, 0), 0);
console.log(`Wrote website/generated/: ${stats.lessons} lessons in ${stats.courses} courses; 118 elements; ${formulas.formulas.length} formulas; ${questions} readiness questions in ${readiness.length} subjects.`);
