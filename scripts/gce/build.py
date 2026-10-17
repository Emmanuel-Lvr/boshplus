"""Builds src/academic/syllabus/gce-official.json from the GCE Board PDFs in docs/gce-syllabuses/official/.

Run from the repo root with PyMuPDF installed:  python scripts/gce/build.py
Output keys are "<O|A><code>" (for example "O0550", "A0765"). Each entry may hold:
  syllabus  condensed text of a syllabus: the Board's own (the ones published on camgceb.org), or a curated digest (see CURATED)
  report    {year, intro, weaknesses, recommendations} from the Board's subject (examiner) report
"""
import json, os, re, sys, unicodedata
import pymupdf

SRC = 'docs/gce-syllabuses/official'
OUT = 'src/academic/syllabus/gce-official.json'

SYLLABI = {  # file -> (key, name, label)
    '0730-ENGLISH-LANGUAGE-REVIEWED-SYLLABUS.pdf': ('A0730', 'English Language', 'GCE Board reviewed syllabus 0730 (Advanced Level)'),
    '0550-GEOGRAPHY-SYLLABUS-REVIEW-2022.pdf': ('O0550', 'Geography', 'GCE Board syllabus review 2022, 0550 (Ordinary Level)'),
    '0590-LOGIC-Syllabus-Review.pdf': ('O0590', 'Logic', 'GCE Board revised syllabus 0590 (Ordinary Level, first examined June 2025)'),
}
# Syllabuses whose PDF is a large table that text extraction scrambles (columns run together). For these, the text in the
# digest file is written by hand from the PDF, topic by topic, and kept next to it. file -> (key, name, label, digest file).
CURATED = {
    '0710-BIOLOGY-Lower-and-Upper-Sixth-Syllabus.pdf': (
        'A0710',
        'Biology',
        'Biology syllabus for Lower and Upper Sixth Forms (competency-based programme; the file supplied to the project does not name its publisher)',
        'A0710-biology-digest.txt',
    ),
    'CSC HS Syllabus 8.pdf': (
        'A0795',
        'Computer Science',
        'High School Computer Science teaching syllabus, Inspectorate of Pedagogy in charge of Computer Science, Ministry of Secondary Education, August 2020 (Lower and Upper Sixth)',
        'A0795-computer-science-digest.txt',
    ),
    'ICT_HS-Syllabus-WSS -Buea.pdf': (
        'A0796',
        'Information and Communication Technology',
        'High School ICT teaching syllabus, Inspectorate of Pedagogy in charge of Computer Science, Ministry of Secondary Education, August 2020 (Lower and Upper Sixth)',
        'A0796-ict-digest.txt',
    ),
    'Computer Science Syllabus F3_4_5.pdf': (
        'O0595',
        'Computer Science',
        'Computer Science teaching syllabus for Forms III, IV and V, Inspectorate of Pedagogy in charge of Computer Science, Ministry of Secondary Education, December 2014 (Ordinary Level)',
        'O0595-computer-science-digest.txt',
    ),
}
# report file -> (level, year)
REPORTS = {
    '2023-OL-Subject-Report.pdf': ('O', 2023),
    '2023-AL-subject-Report.pdf': ('A', 2023),
    '2024-Subject-Report-ALG.pdf': ('A', 2024),
}
NAMES = {
    '0505': 'Accounting', '0510': 'Biology', '0515': 'Chemistry', '0520': 'Commerce', '0525': 'Economics', '0530': 'English Language',
    '0535': 'Literature in English', '0540': 'Food and Nutrition', '0545': 'French', '0546': 'Special Bilingual Education French', '0550': 'Geography',
    '0555': 'Geology', '0560': 'History', '0562': 'Citizenship Education', '0565': 'Human Biology', '0570': 'Mathematics', '0575': 'Additional Mathematics',
    '0580': 'Physics', '0585': 'Religious Studies', '0590': 'Logic', '0595': 'Computer Science',
    '0705': 'Accounting', '0710': 'Biology', '0715': 'Chemistry', '0725': 'Economics', '0730': 'English Language', '0735': 'Literature in English',
    '0740': 'Food Science and Nutrition', '0745': 'French', '0746': 'Special Bilingual Education French', '0750': 'Geography', '0755': 'Geology',
    '0760': 'History', '0765': 'Pure Mathematics with Mechanics', '0770': 'Pure Mathematics with Statistics', '0775': 'Further Mathematics', '0780': 'Physics',
    '0785': 'Religious Studies', '0790': 'Philosophy', '0795': 'Computer Science', '0796': 'Information and Communication Technology',
}
O_CODES = ['0505', '0510', '0515', '0520', '0525', '0530', '0535', '0540', '0545', '0546', '0550', '0555', '0560', '0562', '0565', '0570', '0575', '0580', '0585', '0590', '0595']
A_CODES = ['0705', '0710', '0715', '0725', '0730', '0735', '0740', '0745', '0746', '0750', '0755', '0760', '0765', '0770', '0775', '0780', '0785', '0790', '0795', '0796']


def text_of(path):
    d = pymupdf.open(path)
    return '\n=====PAGE=====\n'.join(p.get_text() for p in d)


def flat(s):
    s = unicodedata.normalize('NFKC', s)  # maths italics and ligatures -> plain letters
    s = re.sub(r'=====PAGE=====', ' ', s)
    s = re.sub(r'(?m)^\s*\d{1,3}\s*$', ' ', s)  # bare page numbers
    s = s.replace('', '-').replace('', '-').replace('•', '-')
    return re.sub(r'\s+', ' ', s).strip()


def condense(key, t):
    """Drops cover pages, introductions and tables of specifications; keeps aims, objectives, exam structure and content."""
    if key == 'O0550':
        a = t.find('3. SYLLABUS AIMS')
        t = t[a:] if a >= 0 else t
        i, j = t.find('5.4 Table of Specifications'), t.find('7. Syllabus Content')
        if 0 <= i < j:
            t = t[:i] + t[j:]
        return t[:9500]
    if key == 'O0590':
        a = t.find('EVALUATION SYLLABUS')
        return (t[a:] if a >= 0 else t)[:7500]
    if key == 'A0730':
        a = t.find('2. AIMS')
        return (t[a:] if a >= 0 else t)[:10500]
    return t[:10000]


def sections(t, codes):
    """code -> (start, end) of each subject's section, skipping the contents page (dot leaders)."""
    pos = {}
    for c in codes:
        for m in re.finditer(rf'(?m)^[ \t]*{c}[ \t]*[-–:]?[ \t]*\n?[ \t]*([A-Z][A-Z ,&\-\(\)]*)[ \t]*$', t):
            tail = t[m.end():m.end() + 80]
            if '....' in t[m.start():m.end()] or '....' in tail[:40]:
                continue
            pos.setdefault(c, m.start())
    order = sorted(pos.items(), key=lambda kv: kv[1])
    out = {}
    for i, (c, s) in enumerate(order):
        out[c] = (s, order[i + 1][1] if i + 1 < len(order) else len(t))
    return out


HEAD = re.compile(r'(?m)^[ \t]*(?:\d+(?:\.\d+)*\.?[ \t]*)?(?:SUGGESTIONS?|RECOMMENDATIONS?|STRENGTHS AND AREAS FOR IMPROVEMENT)\b[^\n]*$')
NEXT_HEAD = re.compile(r'(?m)^[ \t]*(?:\d+(?:\.\d+)*\.?[ \t]*)?[A-Z][A-Z \'/&,\-]{8,70}[ \t]*$')


WEAK = re.compile(r"\b(candidates|students|many|most|some)\b[^.]{0,140}\b(failed|fail to|could not|were unable|unable to|did not|do not|poor(?:ly)?|weak(?:ness)?|confus|misinterpret|mistak|wrongly|incorrect|struggl|difficult|lacked|lack of)\b", re.I)


def weak_points(sec, limit=9):
    t = flat(sec)
    out, seen = [], set()
    for sent in re.split(r'(?<=[.!?])\s+', t):
        if 70 <= len(sent) <= 280 and WEAK.search(sent):
            k = re.sub(r'\W+', '', sent.lower())[:60]
            if k not in seen:
                seen.add(k)
                out.append(sent)
        if len(out) >= limit:
            break
    return ' '.join(out)


def report_for(sec):
    # introduction: the text just after the subject heading
    body = sec.split('\n', 2)[-1]
    intro = flat(body)[:1000]
    recs = []
    for m in HEAD.finditer(sec):
        rest = sec[m.end():]
        nxt = NEXT_HEAD.search(rest)
        chunk = rest[:nxt.start()] if nxt and nxt.start() > 80 else rest[:1800]
        recs.append(flat(chunk)[:1500])
    recs = [r for r in recs if len(r) > 60]
    return intro, ' '.join(recs)[:2200], weak_points(sec)


def main():
    out = {}
    for f, (key, name, label) in SYLLABI.items():
        t = flat(text_of(f'{SRC}/{f}'))
        out.setdefault(key, {'name': name})['syllabus'] = {'source': label, 'text': condense(key, t)}
    for f, (key, name, label, digest) in CURATED.items():
        assert os.path.exists(f'{SRC}/{f}'), f'missing source PDF {f}'  # the digest must always sit next to the PDF it summarises
        text = flat(open(f'{SRC}/{digest}', encoding='utf-8').read())
        out.setdefault(key, {'name': name})['syllabus'] = {'source': label, 'text': text}
    for f, (level, year) in REPORTS.items():
        t = text_of(f'{SRC}/{f}')
        for code, (a, b) in sections(t, O_CODES if level == 'O' else A_CODES).items():
            key = f'{level}{code}'
            intro, recs, weak = report_for(t[a:b])
            entry = out.setdefault(key, {'name': NAMES[code]})
            prev = entry.get('report')
            if prev and prev['year'] >= year:
                continue
            entry['report'] = {'year': year, 'intro': intro, 'weaknesses': weak, 'recommendations': recs}
    json.dump(out, open(OUT, 'w'), ensure_ascii=False, separators=(',', ':'))
    print(len(out), 'entries;', sum(1 for v in out.values() if 'report' in v), 'with reports;', sum(1 for v in out.values() if 'syllabus' in v), 'with syllabus')


if __name__ == '__main__':
    main()
