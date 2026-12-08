#!/usr/bin/env python3
"""
Builds scripts/knowledge/seeds.json: the search phrases the knowledge downloader looks up on Wikipedia, one list per GCE
subject, taken from the syllabus topics the app already holds:

  - src/server/practice-topics.ts  BOARD_TOPICS (topic titles and their "hint" lists, from the GCE Board syllabuses)
  - src/academic/syllabus/gce-outline.json  (the unofficial outline's topic domains, for subjects with no board list)

Subjects that are languages or skills (English Language, French, Philosophy, Logic, Citizenship) are left out: an
encyclopaedia does not teach them. Run:  python3 scripts/knowledge/build_seeds.py
"""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
TOPICS_TS = (ROOT / 'src/server/practice-topics.ts').read_text()
OUTLINE = json.loads((ROOT / 'src/academic/syllabus/gce-outline.json').read_text())
SUBJECTS_TS = (ROOT / 'src/academic/subjects.ts').read_text()

# code -> subject id, per level ("O" or "A"), from the subject catalogue.
CODES = {}
for level, block in (('O', SUBJECTS_TS.split('GCE_AL')[0]), ('A', SUBJECTS_TS.split('GCE_AL', 1)[1].split('HND')[0])):
    for sid, code in re.findall(r"id: '([a-z-]+)', code: '(\d+)'", block):
        CODES[(level, code.lstrip('0'))] = sid
# The ids are prefixed by level, so a lookup by prefix is enough when the split above is imprecise.
for sid, code in re.findall(r"id: '((?:ol|al)-[a-z-]+)', code: '(\d+)'", SUBJECTS_TS):
    CODES[('O' if sid.startswith('ol-') else 'A', code.lstrip('0'))] = sid

SKIP = {'ol-english', 'ol-french', 'al-english-lang', 'al-french', 'al-philosophy', 'ol-logic', 'ol-citizenship', 'al-religious'}
GENERIC = re.compile(r'^(uses?|types?|importance|examples?|properties|structure|functions?|kinds?|methods?|rules?|definitions?|introduction|basic|simple|others?|etc|and|related diseases|characteristics|life cycles|location|maintenance|classification|factors|applications?|advantages|disadvantages|sources|elements|forms|work|system|devices|conservation|light|plants|animals|tools|licences|uses|parts|effects|causes|measures|problems|features|limitations|stages|process|processes|components|terms|concepts)$', re.I)


def phrases_from(title, hint):
    out = []
    clean_title = re.sub(r'\s*\((lower|upper) sixth\)\s*', '', title, flags=re.I).strip()
    out.append(clean_title)
    for part in re.split(r'[,;:]|\band\b|\bvs\.?\b|\bor\b', hint or ''):
        p = re.sub(r'\(.*?\)', '', part).replace('(', ' ').replace(')', ' ').strip(' .-')
        p = re.sub(r'\s+', ' ', p)
        p = re.sub(r'^(the|a|an|its|their|of|on|in)\s+', '', p, flags=re.I)
        if not p or GENERIC.match(p) or len(p) < 4 or len(p.split()) > 6:
            continue
        out.append(p)
    return out


seeds = {}
# 1. Board topic lists:  O0510: [ { title: '...', hint: '...' }, ... ],
for code, body in re.findall(r"\n  ([AO]\d{4}): \[(.*?)\n  \],", TOPICS_TS, flags=re.S):
    sid = CODES.get((code[0], code[1:].lstrip('0')))
    if not sid or sid in SKIP:
        continue
    for title, hint in re.findall(r"title: '((?:[^'\\]|\\.)*)', hint: '((?:[^'\\]|\\.)*)'", body):
        seeds.setdefault(sid, {})
        for p in phrases_from(title.replace("\\'", "'"), hint.replace("\\'", "'")):
            seeds[sid].setdefault(p.lower(), {'phrase': p, 'topic': re.sub(r'\s*\((lower|upper) sixth\)', '', title, flags=re.I)})

# 2. The outline's domains, for subjects the board lists did not cover.
for code, info in OUTLINE.items():
    sid = CODES.get((code[0], code[1:].lstrip('0')))
    if not sid or sid in SKIP or sid in seeds:
        continue
    for domain in info.get('domains', []):
        title, _, hint = domain.partition(':')
        title = re.sub(r'\s*\(~?\d+%\)', '', title).strip()
        seeds.setdefault(sid, {})
        for p in phrases_from(title, hint):
            seeds[sid].setdefault(p.lower(), {'phrase': p, 'topic': title})

out = [{'subjectId': sid, 'phrases': list(items.values())} for sid, items in sorted(seeds.items())]
(ROOT / 'scripts/knowledge/seeds.json').write_text(json.dumps(out, ensure_ascii=False, indent=1) + '\n')
print(f"{sum(len(s['phrases']) for s in out)} phrases for {len(out)} subjects:")
for s in out:
    print(f"  {s['subjectId']}: {len(s['phrases'])}")
