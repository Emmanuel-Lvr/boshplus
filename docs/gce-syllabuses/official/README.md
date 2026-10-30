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


## O Level syllabuses supplied in October 2026 (in git, not downloadable)

Supplied to the project as a folder of PDFs passed around between schools and study sites (none is a camgceb.org download), so git keeps them. Like Biology, each one's text is **written by hand from the PDF** into a digest next to it (`O05xx-*-digest.txt`), because their tables and maths symbols do not survive text extraction; `scripts/gce/build.py` (`CURATED`) reads the digests.

| Code | Subject | File | What it is | Digest |
|---|---|---|---|---|
| 0570 | Mathematics | `570 Mathematics.pdf` | GCE Board O Level syllabus, April 2011 | `O0570-mathematics-digest.txt` |
| 0575 | Additional Mathematics | `575 Additional MATHEMATICS.pdf` | GCE Board O Level syllabus, 2011 | `O0575-additional-mathematics-digest.txt` |
| 0530 | English Language | `530 ENGLISH LANGUAGE.pdf` | GCE Board O Level syllabus, 2011 | `O0530-english-language-digest.txt` |
| 0545 | French | `545 FRENCH.pdf` | GCE Board O Level syllabus, 2011 | `O0545-french-digest.txt` |
| 0540 | Food and Nutrition | `540 FOOD AND NUTRITION.pdf` | GCE Board O Level syllabus, 2011 | `O0540-food-and-nutrition-digest.txt` |
| 0520 | Commerce | `Ordinary Level Commerce Syllabus_rotated.pdf` | scanned: North West Association of Commerce Teachers scheme of work (Bamenda, September 2010) with the Board's Commerce syllabus for the 2005 and 2008 exams attached (pages 11 to 15) | `O0520-commerce-digest.txt` |
| 0515 | Chemistry | `Chemistry 3 4 and 5.pdf` | Ministry of Secondary Education teaching syllabus, Forms 3 to 5, December 2014 | `O0515-chemistry-digest.txt` |
| 0580 | Physics | `580 PHYSICS ORDINARY LEVEL.docx` | GCE Board O Level syllabus, undated (found online, see below) | `O0580-physics-digest.txt` |
| 0562 | Citizenship Education | `562 Citizenship Education.docx` | GCE Board O Level syllabus, headed 2022 (found online, see below) | `O0562-citizenship-digest.txt` |
| 0595 | Computer Science | `595-ordinary-level-gce-ict-syllabus.pdf` | GCE Board 595 ICT syllabus, undated (about 2013); added after the Ministry syllabus already there | `O0595-ict-board-digest.txt` |

- Several are older than the 2023 examiner reports and describe the papers differently (Mathematics, Commerce, ICT). The digests say so where it was checked, and the tutor is told that the report is newer and wins.
- The Commerce scan and some others carry a study site's watermark; it is not in the digests (a test checks).
- Not used: `590 Logic.pdf` (the 2011 Logic syllabus; the Board's revised 2025 one above is newer) and `Advanced Level Biology Scheme of Work.pdf` (a 2016 to 2018 school plan for the A Level Biology syllabus already held). Neither is copied here.
- The app gained an O Level Commerce subject (`ol-commerce`, code 520) so students can reach the Commerce syllabus.
- To change what the tutor knows, edit the digest and run `services/hnd-bank/.venv/bin/python scripts/gce/build.py` (any Python with PyMuPDF works). `src/__tests__/ol-syllabuses.test.ts` checks sizes, sources, last topics, watermarks and the multi-subject budget.

## A Level syllabuses supplied in October 2026 (in git, not downloadable)

The same approach as the O Level ones above: PDF next to a hand-written digest, read by `CURATED` in `scripts/gce/build.py`.

| Code | Subject | File | What it is | Digest |
|---|---|---|---|---|
| 0790 | Philosophy | `790 Philosophy.pdf` | GCE Board A Level syllabus (undated, same series as 2011) | `A0790-philosophy-digest.txt` |
| 0745 | French | `745 FRENCH.pdf` | GCE Board A Level syllabus, 2011 | `A0745-french-digest.txt` |
| 0775 | Further Mathematics | `775 Further MATH_2.pdf` | GCE Board A Level syllabus, 2011 | `A0775-further-mathematics-digest.txt` |
| 0740 | Food Science and Nutrition | `740 Food Science and Nutrition.pdf` | GCE Board A Level syllabus, April 2011 | `A0740-food-science-and-nutrition-digest.txt` |
| 0780 | Physics | `780 PHYSICS.docx` | GCE Board A Level syllabus (the 2011 Limbe review), undated (found online, see below) | `A0780-physics-digest.txt` |
| 0725 | Economics | `Syllabus-Economics-Second-Cycle.pdf` | Ministry of Secondary Education Lower and Upper Sixth teaching syllabus, undated (found online, see below) | `A0725-economics-digest.txt` |
| 0755 | Geology | `DRAFT AL GEOLOGY SYLLABUS 2019.pdf` | Ministry of Secondary Education draft syllabus, February 2019 | `A0755-geology-digest.txt` |

- Not used: `BIOLOGY SYLLABUS FOR LOWER AND UPPER SIXTH FORMS (1).pdf` is byte-for-byte the `0710` file already here; `730 English language.pdf` is the 2011 syllabus, older than the reviewed `0730` one already used; `Advanced Level Biology Scheme of Work.pdf` is a 2016 to 2018 school plan for the Biology syllabus already held.
- The app gained A Level Geology (`al-geology`, 755) and Food Science and Nutrition (`al-food`, 740) subjects so students can reach these syllabuses.
- `src/__tests__/al-syllabuses.test.ts` checks sizes, source labels, last topics and practice topics.

## Found online (October 2026)

Downloaded with the owner's approval from study sites, since the Board publishes no other syllabuses: from kamerpower.com (Dropbox links) `580 PHYSICS ORDINARY LEVEL.docx`, `780 PHYSICS.docx` and `562 Citizenship Education.docx`, the Board's own syllabuses; from temovision.com (a Google Drive link) `Syllabus-Economics-Second-Cycle.pdf`, the Ministry's A Level Economics syllabus, which carries a dreampointech.com watermark (not in the digest). The two Physics syllabuses replaced the school schemes of work used before (an O Level scheme and an A Level teaching scheme, both without author or year); those PDFs were removed. The Word files are kept as they are (git tracks .docx; only PDFs are ignored by default). The same sites list no syllabus for the subjects still missing (see docs/academic-context.md).
