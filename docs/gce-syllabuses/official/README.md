# Official GCE Board files (mostly not in git)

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

## The Biology syllabus (in git, not downloadable)

`0710-BIOLOGY-Lower-and-Upper-Sixth-Syllabus.pdf` is a 49-page syllabus for **A Level Biology (0710), Lower and Upper Sixth Forms**: three modules (The Living World, Health Education, Environmental Education and Sustainable Development), 15 topics in Lower Sixth and 12 in Upper Sixth. It is **not** one of the Board's free downloads and has no source we could re-download it from; it was supplied to the project, and the file itself does not say who published it. Because of that it is the one PDF here that git keeps (see `.gitignore`), and the app describes it that way: "the file supplied to the project does not name its publisher". If you learn who issued it (and which year), put that in the `CURATED` label in `scripts/gce/build.py`, rebuild, and fix the one test that pins the wording (`src/__tests__/biology-syllabus.test.ts`).

The PDF is a large table, and text extraction runs its columns together (headings, "competencies" and "resources" end up mixed in with the content). So the text the app uses is **written by hand from the PDF**, topic by topic, in `A0710-biology-digest.txt` (about 12,400 characters). `scripts/gce/build.py` reads that file, not the PDF's text. To change what the tutor knows about Biology, edit the digest and run the build; to check it, compare it with the PDF. The practice topics are in `src/server/practice-topics.ts` (`A0710`), and a test keeps them consistent with the digest.

