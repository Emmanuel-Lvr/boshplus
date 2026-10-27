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

## Official HND and BTS programmes (MINESUP)

HND and BTS specialties come from the Ministry of Higher Education's harmonised programmes, not from a hand-written list.

- **Sources:** HND `https://www.minesup.gov.cm/index.php/2018/11/15/publication-des-programmes-harmonises-du-hnd` (7 PDF volumes, English) and BTS "Offre de formation BTS" Vol 1 to 7 on `minesup.gov.cm/DAUQ/` (French). GCE O/L and A/L syllabuses are NOT covered yet (no official download from the GCE Board was found).
- **Data (generated, committed):** `src/academic/syllabus/specialties.json` (id, path, name, option, field, domain; used by the app) and `src/academic/syllabus/digests.json` (about 2 MB: objective, course units and topics per specialty; **server only**, used by `src/server/syllabus.ts` to give the tutor the student's own programme).
- **Counts:** BTS 103 distinct specialties (121 programmes with options), matching the ministry's foreword. HND 129 distinct specialties (136 programmes) against the 130 the foreword states: one is probably missing and should be checked against the HND volumes.
- **Regenerate:** download the PDFs, extract each to text with PyMuPDF using one `=====PAGE n=====` marker per page, run `scripts/syllabus/build.py hnd|bts`, then `scripts/syllabus/export.py`. The extraction is heuristic (table of contents + page headers), so re-check the counts after any change.
- **Known polish:** BTS field headings and a few names lack accents (the ministry's contents pages are in capitals without accents). Digests are raw extracted text, not structured lessons.
- **Profiles:** `specialization` is now an official specialty id (e.g. `bts-genie-logiciel`). Old short ids (`software-engineering`, ...) resolve through `resolveSpecialtyId`. Subject lists no longer depend on the specialty.

## HND exam format (CNOEC "new setting")

How each HND paper is set (code, duration, credits, sections and their marks, objectives) comes from the National Committee
for the Organization of National Exams (CNOEC) "HND paper content, new setting" documents (January 2023; Nursing 2020), one
PDF per programme. The copies the project has were passed around by third-party study sites (their banners are on every page),
so they are used as reference only: `scripts/hnd/build-exam.py` removes the banners and page footers, splits each document into
papers and writes `src/academic/syllabus/hnd-exam.json`, keyed by official HND specialty id (18 programmes; the Computer
Science and Networks document also holds the Database Management option). `hndExamContentFor()` in `src/server/syllabus.ts`
gives it to the tutor ("HND EXAM FORMAT") and to the question writer. The PDFs are not in the repo.

- **Regenerate:** `services/hnd-bank/.venv/bin/python scripts/hnd/build-exam.py "<folder with the *_CONTENT*.pdf files>"`.
  `src/__tests__/hnd-exam-content.test.ts` checks the specialty ids, that no banner text is left, and that the two options stay apart.

## GCE subject codes (unofficial source)

`Subject.code` in `src/academic/subjects.ts` holds the Cameroon GCE Board subject code where one was found. They were taken from third-party listings (kamerpower.com, open-exam-prep.com), because no official Board download could be found, so they are **unverified**. Confirmed: O/L Mathematics 570, English Language 530, French 545, Physics 580, Geography 550, Additional Mathematics 575, Logic 590, Food and Nutrition 540, Citizenship Education 562; A/L Pure Mathematics with Mechanics 765, with Statistics 770, Further Mathematics 775, Physics 780, Chemistry 715, Biology 710, Computer Science 795, Economics 725, Accounting 705, English Language 730, French 745, Philosophy 790, Religious Studies 785. O/L Chemistry 515, Biology 510, Computer Science 595, Economics 525 and A/L Literature in English 735, Geography 750 were added later from open-exam-prep.com (Biology 510 and Computer Science 595 also appear in kamerpower / Scribd titles; the others are single-source). Everything gathered about GCE aims, exam structures and topic domains is in `docs/gce-syllabuses/` (unofficial). The full GCE topic lists are still missing: they need the Board's syllabus documents.

### Official GCE Board material (camgceb.org)

The Board's own site publishes only three syllabuses (A/L English Language 0730, O/L Geography 0550, O/L Logic 0590), a Physics 0580 sample paper and the examiner subject reports (O/L 2023, A/L 2023 and 2024). `scripts/gce/build.py` turns them into `src/academic/syllabus/gce-official.json` (the syllabus text, plus for every O/L and A/L subject the report's paper structure and the weaknesses the examiners saw). The tutor gets this as "OFFICIAL GCE BOARD MATERIAL" and keeps the web-collected outline only for subjects with no official syllabus text. The PDFs are git-ignored; see `docs/gce-syllabuses/official/README.md`. The 2024 A/L report also confirms every A/L subject code (0705 to 0796).

**O Level syllabuses (October 2026).** The project now also holds hand-written digests of the Board's 2011 O Level syllabuses for Mathematics, Additional Mathematics, English Language, French and Food and Nutrition, the Board's older Commerce and ICT syllabuses, the Ministry's O Level Chemistry teaching syllabus and an O Level Physics scheme of work (see `docs/gce-syllabuses/official/README.md`). Each source label says what the document is. The tutor shares its 30,000-character GCE budget between a student's subjects: one subject gets its whole syllabus; with many, every examiner report stays and each syllabus is cut to an equal share (digests open with the exam and a topic map, so the cut keeps every topic name). O Level subjects still on the unofficial outline: Accounting, Biology, Economics, Literature, Geology, History, Human Biology, Religious Studies. The same month, A Level digests were added for Philosophy, French, Further Mathematics and Food Science and Nutrition (Board syllabuses), Physics (a teaching scheme) and Geology (the Ministry's 2019 draft), with new `al-geology` and `al-food` subjects. Later the same month, copies found online replaced both Physics schemes of work with the Board's own O Level (580) and A Level (780) syllabuses and added O Level Citizenship (562, Board) and A Level Economics (725, Ministry). A Level subjects still on the unofficial outline: Accounting, Chemistry, Literature in English, Geography, History, Pure Mathematics with Mechanics or Statistics, Religious Studies.

## Question scanner (OCR)

`src/app/scanner.tsx` takes a photo with the camera (`expo-image-picker`) or from the library, sends it to `/api/ocr` (`src/app/api/ocr+api.ts`, `src/server/ocr.ts`), and shows the recognised text in an editable box. The server reads the photo with Gemini vision, so the key stays off the phone; photos are therefore sent to Google (on the free tier they may be used to improve Google products, as noted in `.env.example`). "Solve with AI Tutor" and "Generate Similar Practice Questions" hand the text to the tutor through `src/store/scan.ts` (`pending`), which the tutor screen sends on arrival. The last 12 scans are kept on the device (the History tile). Modes (single question, multiple choice, handwritten notes) change the reading instructions. The iOS simulator has no camera, so only Upload can be tried there.
