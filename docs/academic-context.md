# Academic context (one user = one active academic path)

BoshPlus shows exactly one academic path at a time: `GCE_OL`, `GCE_AL`, `HND` or `BTS`.

```
USER → AcademicProfile (store/academic.ts) → path-scoped data layer → screens
```

## Rules

1. **The profile is the only source of the path.** Read it with `useAcademicProfile()` (React) from
   `src/store/academic.ts`. Nothing else stores or derives "is this a GCE / HND / BTS student".
   The onboarding store (`store/onboarding.ts`) is a *draft* that is turned into the profile on the
   account screen and then cleared; the app never reads it.
2. **Every content object has `academicPath`** (`PathScoped` in `src/academic/types.ts`): subjects,
   courses, past papers, questions, forum posts.
3. **Content is reached only through path-scoped accessors that require the path:**
   `getSubjectsForAcademicPath`, `getCourses`, `getActiveCourse`, `findLesson(path, id)`,
   `findUnit(path, id)`, `getPastPapers`, `getPaper(path, id)`, `getQuestions({ academicPath })`,
   `dailyPractice({ academicPath })`, `searchContent(query, path)`, `getForumPosts(path)`,
   `resolveMistakes(path, items)`. The raw arrays are module-private, so a screen cannot list another
   path's content. Ids from outside (route params, persisted ids) from another path are "not found".
4. **Filtering helpers:** `isValidForAcademicPath(item, path)` and `getContentForAcademicPath(items, path)`
   in `src/academic/filter.ts`. Use them instead of ad-hoc `.filter`.
5. **Progress is stored by content id and read through the path-scoped layer.** Question counts and
   daily activity are kept per path (`useUserStore.pathStats`, `DayLog.paths`). XP, level and streak
   belong to the student, not a path.

## Changing path

`changeAcademicPath(profile)` in `src/academic/switch.ts`:

- commits the new profile (bumps `epoch`; the tab navigator is keyed on it, so every tab remounts and
  forgets local state such as a picked unit or a search),
- removes old-path unfinished papers, bookmarks and downloaded PDFs,
- clears one-shot hand-offs (last reward, last review).

Subjects, programme, exam date and study goal are not carried across paths. The UI is
Profile → Academic Profile → Change Academic Path (`src/app/change-path.tsx`).

## Persistence

`boshplus-academic` (AsyncStorage, zustand `persist`) holds `{ profile, epoch }`. On rehydrate the
profile is re-validated (`normaliseProfile`): an unknown path is discarded, subjects not valid for the
path are dropped. The root layout waits for hydration and only mounts the app when the student is
signed in *and* has a profile.

## Backend (Firestore) — not built yet

The app has no backend today: content is bundled and the accessors above are the seam. When Firestore
arrives, keep the same shape and make every query filter on the path server-side:

```
users/{userId}            academicPath, subjects[], specialization, examDate, studyGoal
subjects/{id}             academicPath, name, programs[]
lessons/{id}              academicPath, subjectId, ...
questions/{id}            academicPath, subjectId, source, ...
pastPapers/{id}           academicPath, subjectId, year, ...
mockExams/{id}            academicPath, subjectId, ...
```

`getPastPapers(path)` becomes `where('academicPath', '==', path)` (add composite indexes such as
`academicPath + subjectId + year`), and the same for lessons, questions and mock exams. Do not download
all paths and filter on the device. Enforce it in security rules too: a read of a content document is
allowed only when `resource.data.academicPath == get(/users/$(uid)).data.academicPath`.

## AI tutor

`buildTutorContext(profile)` (`src/academic/tutor-context.ts`) builds the system prompt (path, subjects,
programme, exam date, "never produce another path's content"). Send it as the system message when the AI
endpoint exists. The tutor screen's header, greeting, suggested prompts and sample exchange already come
from the profile.
