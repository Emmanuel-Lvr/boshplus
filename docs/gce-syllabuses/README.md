# GCE syllabus information (collected from the web)

**Status: unofficial.** This was gathered from public web pages on 2026-10-06 because the Cameroon GCE Board's own documents could not be found online. Nothing here has been checked against a Board syllabus.

`gce-collected.json` holds:

- `subject_codes`: 20 O Level and 20 A Level subjects with their codes, and which source confirms each (`kamerpower + open-exam-prep` is the strongest; `open-exam-prep only` is single-source).
- `subjects`: for 22 subjects, whatever the pages state: aims, assessment objectives, exam structure (papers, durations, question types, weights), topic lists or topic domains with weights, and notes.
- `sources`, `failures` and `conflicts`: where it came from, what could not be fetched, and where the sources disagree.

## How reliable is each part

| Part | Source | Reliability |
|---|---|---|
| Aims, objectives, assessment schemes (Maths 570, Add. Maths 575, English 530/730, Food and Nutrition 540, Logic 590, Philosophy 790, Geography 550 changes) | kamerpower summaries of the Board syllabuses | Good: they paraphrase Board documents, but are third-party |
| Topic lists for Logic 590 and Philosophy 790 | kamerpower | Good |
| Topic **domains and weights** for the other subjects | open-exam-prep | Weak: the site says the weights are its own framework and that it is not endorsed by the Board |
| Paper durations for A Level subjects | open-exam-prep | Weak: its pages disagree with each other |

## What is still missing

The full topic and sub-topic lists live in Word files that kamerpower links on personal Dropbox accounts. They were **not** downloaded (files from untrusted sources are not fetched). If you download them yourself into this folder, they can be turned into proper syllabus data the same way the HND and BTS programmes were (see `docs/academic-context.md`). Not covered at all: Chemistry, Biology, Economics, Computer Science, Literature, History and Commerce syllabus documents.

## Update: Biology (A Level, 0710) now has its syllabus

A Lower and Upper Sixth Biology syllabus was supplied to the project and is built into the app's data (`docs/gce-syllabuses/official/README.md` says how). Unlike the topic domains above, this is the full topic list, with the content of each topic, for both years. Its publisher is not named in the file, so the app calls it "the Biology syllabus supplied to the project", not "the GCE Board's".

