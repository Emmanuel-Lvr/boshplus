"""Writes src/academic/syllabus/{specialties,digests}.json from the build.py outputs (hnd.final.json, bts.final.json).

Steps (see docs/academic-context.md): download the MINESUP HND and BTS volumes, extract each PDF to text with
PyMuPDF (one `=====PAGE n=====` marker per page) into hnd/hnd-volN.txt and bts/bts-volN.txt, run
`python build.py hnd` and `python build.py bts`, then run this script from the same folder.
"""
import json, sys

out = sys.argv[1] if len(sys.argv) > 1 else '../../src/academic/syllabus'
specs, digests = [], {}
for kind in ('hnd', 'bts'):
    d = json.load(open(f'{kind}.final.json'))
    specs += d['specs']
    digests.update(d['digests'])
slim = [dict(id=s['id'], path=s['path'], name=s['name'], option=s['option'], field=s['field'], domain=s['domain']) for s in specs]
json.dump(slim, open(f'{out}/specialties.json', 'w'), ensure_ascii=False, separators=(',', ':'))
json.dump({s['id']: digests[s['id']] for s in specs}, open(f'{out}/digests.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print(len(slim), 'specialties')
