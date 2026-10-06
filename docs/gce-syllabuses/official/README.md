# Official GCE Board files (not in git)

The PDFs in this folder are ignored by git (about 16 MB). They come from the Board's own site, https://camgceb.org/downloads/, and can be re-downloaded:

```bash
cd docs/gce-syllabuses/official
for u in \
  2023/11/0730-ENGLISH-LANGUAGE-REVIEWED-SYLLABUS.pdf \
  2023/11/0550-GEOGRAPHY-SYLLABUS-REVIEW-2022.pdf \
  2023/11/COMMUNIQUE-ACCOMPANYING-REVISED-SYLLABUS-FOR-O55O-GEOGRAPHY-ORDINARY-LEVEL.pdf \
  2024/03/0590-LOGIC-Syllabus-Review.pdf \
  2026/03/Ordinary-Level-Physics-0580-Sample-Question.pdf \
  2024/10/2024-Subject-Report-ALG.pdf \
  2023/11/2023-AL-subject-Report.pdf \
  2023/11/2023-OL-Subject-Report.pdf; do curl -sLO "https://camgceb.org/wp-content/uploads/$u"; done
```

Then, from the repo root (needs PyMuPDF): `python scripts/gce/build.py`. It writes `src/academic/syllabus/gce-official.json`, which the tutor reads on the server (`src/server/syllabus.ts`).

The Board only publishes these three syllabuses for free (English Language 0730 at A Level, Geography 0550 and Logic 0590 at O Level). The rest are on paper from the Board's publications office or through schools; ask for them (info@camgceb.org, +237 233 322 112), scan them into this folder and extend `scripts/gce/build.py`.
