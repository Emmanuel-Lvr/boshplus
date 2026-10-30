# HND Past Papers: Google Stitch prompt

How to use: set Stitch to **Mobile**, in the same project as the rest of BoshPlus. If the design system from
`docs/boshplus-stitch-prompt.md` (PART 1) is not already in this project, paste it first. Then paste the batch below
as one generation. Refine with short edits afterwards ("make the paper cards shorter", "same owl as before").

Everything below matches what the screen really does (`src/app/hnd-papers.tsx`, `/api/hnd`). Please do not add
features that do not exist (ratings, comments, answer keys, solutions, offline packs, prices).

```text
BATCH: HND PAST PAPERS (5 screens). Same BoshPlus design system, top bar style and Bosh the owl as before.

WHAT THIS IS
Real HND national exam papers (Cameroon, Software Engineering), scanned from the original papers, typed up and checked by the BoshPlus team. A student can (1) browse papers by subject and year, (2) open a paper and read every question, (3) download the whole paper as a clean PDF, or (4) tick questions from several papers and download them as their own revision PDF.
Honesty rules shown in the UI: a downloaded "original paper" is re-typeset from the scan (same wording, numbering, marks, order) but not a photo copy. A student-built PDF is ALWAYS labelled "Not an official exam paper". There are no answers or solutions in this feature.
PDF downloads are a Premium feature; reading the questions in the app is free.

REAL CONTENT TO USE (do not invent other subjects)
Subjects (12): Computer Technology, Information Systems, System Analysis and Design, Discrete Mathematics, Digital Electronics, Digital Literacy, Case Study, Practice of Computer, English Language, French Language, Enterprise Creation and Entrepreneurship, Law and Citizenship Education.
Years: 2025, 2024, 2023, 2022, 2021, 2020.
Example papers: "HND 2025 · System Analysis and Design · 44 questions · 4 hours", "HND 2024 · Digital Electronics · 39 questions · 4 hours", "HND 2023 · Engineering Mathematics · 11 questions · 4 hours", "HND 2022 · English Language · 2 hours", "HND 2021 · Case Study · 6 hours".
Example questions:
- MCQ (Digital Electronics 2025, Q13): "The BCD number for decimal 16 is" a. 00010110 b. 00010000 c. 00010010 d. 11100000
- MCQ with a small circuit figure (Q14): "The circuit of the given figure realizes the function" with options in maths: Y = (a + b)c̄ · Y = ab + c̄ · Y = (ā + b̄)c · Y = (ab)‾ + c
- Structured (Engineering Mathematics 2023, Section A, Q3, "(5+5+5 = 15 marks)"): "Determine and evaluate where necessary" with parts i) ∫ cos x / (1 + sin²x) dx (5 marks), ii) ∫ (x² − 3x + 6) / (x(x−2)(x−1)) dx (5 marks), iii) ∫₀^π (1 − cos 2x)^½ dx (5 marks)
- Sections: "SECTION A: MCQs (40 MARKS)", "SECTION B (30 marks)". Numbering restarts at 1 in each section.
Exam header fields printed on papers: Specialty/option, Paper, Duration, Credit, General instructions ("Answer all questions").

SCREEN 1 · HND PAST PAPERS (list)
- Flow top bar: back arrow, title "HND past papers", small "Premium" chip on the right if the student has it.
- Hero card (compact, one line of Bosh, happy expression): "Real HND papers, checked against the scanned originals." Small trust row: ✓ 48 papers · 2020–2025 · Software Engineering.
- Search field: "Search questions (e.g. normalisation, BCD, Laplace)".
- Filter rows as horizontal pill chips: SUBJECT (All, Computer Technology, Information Systems, …) and YEAR (All, 2025 … 2020). Selected chip = filled purple; others = light lavender. Show one subject selected (Digital Electronics) to demonstrate.
- Paper cards (white, 20px radius, soft purple shadow): left a subject icon tile (computing / maths / language art), title "HND 2024 · Digital Electronics", meta row "39 questions · 4 hours · 5 figures", a chevron. A small year ribbon or badge is fine. Under the list: "More papers" secondary button.
- Sticky bottom bar is hidden on this state (nothing selected).

SCREEN 2 · PAPER OPEN (expanded paper / paper detail)
- Header block like a real exam cover, but app-styled: "National Exam of Higher National Diploma · 2025 Session", rows Specialty/option: Software Engineering (SWE) · Paper: Digital Electronics · Duration: 4 hours · Credit: 4. "General instructions: Answer all questions."
- Primary 3D button full width: "Download original paper (PDF)" with a download icon and a tiny lock + "Premium" tag when the student is not Premium. Caption under it (13px, muted): "Re-typeset from the scanned original: same wording, numbering and marks."
- Section headings in caps with marks: "SECTION A: MCQs (40 MARKS)".
- Question rows: a checkbox on the left (48px target), bold number "13", question text, marks right-aligned in bold "(1 mark)", options a–d indented beneath, maths rendered properly. A question with a figure shows a small rounded thumbnail of the circuit and "1 figure (in the PDF)". Parts (a), (b), (i), (ii) are indented under their question with a thin left rule, each with its own marks.
- Show 2 questions ticked (checkbox filled purple) so the selection bar appears (see screen 3).

SCREEN 3 · BUILD YOUR REVISION PDF (selection bar + sheet)
- Sticky bottom bar above the safe area: "5 questions chosen from 2 papers" + "Clear" text button, and a primary button "Make PDF".
- Tapping it opens a bottom sheet:
  - Title "Your revision PDF", an input "Title (optional)" with placeholder "e.g. Digital Electronics mock".
  - Two choice cards (radio style):
    1. "Revision compilation": grouped by paper, every question shows where it comes from (e.g. "HND 2024 · Digital Electronics · Question 14").
    2. "Selected questions": in the order you picked them, each with its source.
  - A clear notice strip (warning orange outline, not red): "Not an official exam paper: questions chosen from past HND papers for revision." with an info icon.
  - The chosen questions as a reorderable mini list (number, first line of text, source chip, remove ✕). Max 100 questions note in caption.
  - Primary button "Make my PDF"; secondary "Keep choosing".

SCREEN 4 · PDF STATES
Draw three small frames side by side or stacked:
  a) Making: the sheet button shows a spinner and "Making your PDF…" with Bosh thinking; caption "This takes a few seconds."
  b) Ready: success toast/card "Your PDF is ready ✓", file row "BoshPlus-HND-2024-Digital-Electronics.pdf · 6 pages", buttons "Open" (primary) and "Share" (secondary). Caption: "Link works for 15 minutes. Make it again any time."
  c) Premium needed: bottom sheet with Bosh encouraging, "PDF downloads are part of BoshPlus Premium", two lines: "Reading every question stays free" ✓ and "Download papers and your own revision PDFs" (Premium). Buttons "See Premium" (yellow reward button) and "Not now".

SCREEN 5 · EMPTY, ERROR AND LOADING
  a) Loading: skeleton paper cards (3) with shimmer.
  b) No results for filters: Bosh confused with "No papers match these filters yet." + "Clear filters" button.
  c) Not available / offline: Bosh with a cloud icon: "HND past papers are not available just now. Please check back soon." + "Try again" secondary button.

RULES
- One primary CTA per state. Marks always right-aligned and bold. Maths and code must look typeset, never as raw LaTeX.
- Never show answers, a score, or "correct" states in this feature.
- Never call a student-built PDF an official or original paper.
- English labels, French-ready (leave room for longer French strings: "Épreuves HND", "Télécharger l'épreuve originale (PDF)").
- Accessible: 13px minimum text, 48px touch targets, checkboxes with labels ("Choose question 13").
```
