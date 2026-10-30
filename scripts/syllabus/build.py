"""Specialty lists + syllabus digests for HND / BTS, built from each volume's table of contents."""
import glob, json, re, sys, unicodedata

PRIVATE = re.compile(r'[-​﻿]')
FOOT = re.compile(r'^Page\s+(\d+)\s+(?:of|sur)\s+(\d+)$', re.I)
LEADER = re.compile(r'^(.*?)\s*\.{3,}\s*(\d+)\s*$')
SKIP_NAMES = re.compile(r'^(?:AVANT-?PROPOS|FOREWORD)$', re.I)


def clean(s):
    return re.sub(r'\s+', ' ', PRIVATE.sub('', s).replace('’', "'").replace('„', "'")).strip()


def slug(s):
    s = unicodedata.normalize('NFKD', s.lower())
    return re.sub(r'[^a-z0-9]+', '-', ''.join(c for c in s if not unicodedata.combining(c))).strip('-')


def load(path):
    raw = re.split(r'=====PAGE \d+=====\n', open(path).read())[1:]
    return [[l for l in (clean(x) for x in p.split('\n')) if l] for p in raw]


def printed(lines):
    for l in lines[:3]:
        m = FOOT.match(l)
        if m: return int(m.group(1))
    return None


def dedupe(s):
    s = (s or '').strip()
    h = len(s) // 2
    return s[:h].strip() if len(s) > 6 and s[:h].strip().lower() == s[h:].strip().lower() else s


FIELD_FIX = {  # typos in the ministry's own headings
    'petrleum and mining engineering': 'Petroleum and Mining Engineering',
    'petr0leum and mining engineering': 'Petroleum and Mining Engineering',
    'petroleum and mining engineer': 'Petroleum and Mining Engineering',
    'networks and telecommunication': 'Networks and Telecommunications',
    'information et comunication': 'Information et Communication',
    'information and comunication': 'Information and Communication',
}


FR_ACCENTS = {  # the ministry's contents pages are in capitals without accents; restore the usual French spelling
    'genie': 'génie', 'metiers': 'métiers', 'etudes': 'études', 'medico-sanitaires': 'médico-sanitaires', 'carrieres': 'carrières', 'reseaux': 'réseaux',
    'economie': 'économie', 'hotellerie': 'hôtellerie', 'elevage': 'élevage', 'education': 'éducation', 'securite': 'sécurité', 'biomedicales': 'biomédicales',
    'mecanique': 'mécanique', 'mecaniques': 'mécaniques', 'electrique': 'électrique', 'electronique': 'électronique', 'procedes': 'procédés',
    'geologique': 'géologique', 'petrolier': 'pétrolier', 'energie': 'énergie', 'productique': 'productique', 'telecommunications': 'télécommunications',
    'ecole': 'école', 'thermique': 'thermique', 'sante': 'santé', 'systemes': 'systèmes', 'systeme': 'système', 'batiment': 'bâtiment', 'agroequipement': 'agroéquipement',
    'hydrogeologie': 'hydrogéologie', 'meteorologie': 'météorologie', 'vegetale': 'végétale', 'gestion': 'gestion',
}


def fr_accents(text):
    if not text or any(ord(c) > 127 for c in text):
        return text
    def one(m):
        w = m.group(0)
        r = FR_ACCENTS.get(w.lower())
        if not r: return w
        return r[:1].upper() + r[1:] if w[:1].isupper() else r
    text = re.sub(r"[A-Za-z][A-Za-z-]*", one, text)
    return re.sub(r"\bL'", "l'", text).replace(" L'", " l'")


def title(s):
    # specialty names appear in capitals in the TOC: tidy to sentence-ish case when ALL CAPS
    if s.isupper():
        small = {'et', 'de', 'des', 'du', 'la', 'le', 'les', 'and', 'of', 'the', 'in', 'for', 'a', 'à', 'en', 'au', 'aux', 'ou', 'or'}
        words = s.lower().split(' ')
        return ' '.join(w if (i and w in small) else w[:1].upper() + w[1:] for i, w in enumerate(words))
    return s


LEADER_NOPAGE = re.compile(r'^(.*?)\s*\.{3,}\s*$')
OPT_GLUED = re.compile(r'^(.*?\bOption\s*:.*?[^\d\s])\s*(\d{1,3})\s*$', re.I)
FIXES = {
    'agricutural and food sciences agricultural engineering': 'Agricultural Engineering',
    'specialities agro-forestry and forest management': 'Agro-Forestry and Forest Management',
    'networks and telecommunication telecommunication': 'Telecommunications',
    'reseaux et telecommunications telecommunications': 'Telecommunications',
    "of non-governmental organization (ngo's)": 'Management of Non-Governmental Organizations (NGOs)',
}


def split_option(name):
    m = re.match(r'^(.*?)\s*\bOption\s*:\s*(.+)$', name, re.I)
    return (m.group(1).strip(' -:'), m.group(2).strip()) if m else (name, None)


def toc(pages):
    """(name, option, printed page) for every programme listed in the volume's table of contents."""
    entries, buf, parent = [], [], None
    for n, lines in enumerate(pages[:40], 1):
        if sum(1 for l in lines if LEADER.match(l) or LEADER_NOPAGE.match(l)) < 3:
            if entries and n > 6 and not any(LEADER.match(l) for l in lines): break
            continue
        for l in lines:
            m = LEADER.match(l) or OPT_GLUED.match(l)
            if m:
                raw = clean(' '.join(buf + [m.group(1)]))
                buf = []
                raw = FIXES.get(raw.lower(), raw)
                if not raw or SKIP_NAMES.match(raw): continue
                name, opt = split_option(raw)
                if parent and not opt:
                    name, opt = parent, raw
                entries.append((name, opt, int(m.group(2))))
                continue
            m = LEADER_NOPAGE.match(l)
            if m and m.group(1):
                parent = clean(' '.join(buf + [m.group(1)])); buf = []
                continue
            if FOOT.match(l) or re.match(r'^(?:SOMMAIRE|SUMMARY)$', l, re.I):
                continue
            if re.match(r'^(?:Field|Fili[eè]re|DOMAINE?)\b', l, re.I):
                buf = []; parent = None
            else:
                buf.append(l)
    return entries


def cover_info(lines):
    """Field and specialty written on a cover page ('Field : X / Specialty : Y')."""
    text = ' | '.join(lines[:10])
    f = re.search(r'(?:Field|Fili[eè]re)\s*:?\s*(.*?)\s*\|\s*(?:Specialty|Speciality|Sp[ée]cialit[ée])', text, re.I)
    return clean(f.group(1).replace('|', ' ')) if f else ''


SPEC_L = re.compile(r'^(?:Specialty|Speciality|Sp[ée]cialit[ée])\s*:?\s*(.*)$', re.I)
FIELD_L = re.compile(r'^(?:Field|Fili[eè]re)\s*:?\s*(.*)$', re.I)
OPT_L = re.compile(r'^Option\s*:?\s*(.*)$', re.I)
STOP = re.compile(r'^1\s*[.)]')


def header_info(lines):
    """(field, specialty, option) from a running page header; cased and accented as the ministry wrote them."""
    cur, got = None, {'f': [], 's': [], 'o': []}
    for l in lines[:14]:
        if FOOT.match(l): continue
        if STOP.match(l): break
        for key, rx in (('f', FIELD_L), ('s', SPEC_L), ('o', OPT_L)):
            m = rx.match(l)
            if m:
                cur = key
                if m.group(1): got[key].append(m.group(1))
                break
        else:
            if cur: got[cur].append(l)
    j = lambda k: clean(' '.join(got[k]))
    return j('f'), j('s'), j('o')


def digest(seg, kind):
    out = []
    ob = None
    for i, l in enumerate(seg):
        if re.match(r'^(?:1\s*[.)]\s*)?(?:The\s+)?objectives?\s+of\s+the\s+training|^1\s*[.)]\s*(?:The\s+)?objectives?\b|^1\s*[.)]\s*OBJECTIF', l, re.I):
            ob = i; break
    if ob is not None:
        obj = []
        for l in seg[ob + 1:]:
            if re.match(r'^2\s*[.)]', l): break
            obj.append(l)
        out.append('Objective: ' + ' '.join(obj)[:700])
    ue_re = re.compile(r'^([A-Z]{2,7}\s?\d{3}[A-Z]?)\s*[:：]\s*(.+)$')
    cred = re.compile(r'(\d+(?:[.,]\d+)?)\s+cr[eé]dits?\s*\(\s*(\d+)\s+(?:hours|heures)', re.I)
    head = re.compile(r'^(?:\d+|[A-Z])\s*[.)]\s+\S')
    started = False
    blocks, cur = [], None
    for l in seg:
        if re.match(r'^(?:5\s*[.)]\s*)?(?:Courses?\s+contents?|DESCRIPTIF)', l, re.I):
            started = True; continue
        if not started: continue
        m = ue_re.match(l)
        if m:
            cur = dict(code=re.sub(r'\s', '', m.group(1)), title=m.group(2), subs=[], text=[])
            blocks.append(cur); continue
        if cur is None or re.match(r'^(?:Field|Fili[eè]re|Specialty|Speciality|Sp[ée]cialit[ée]|Option)\b', l, re.I):
            continue
        if head.match(l) and len(l) < 110:
            cur['subs'].append(l)
        elif l.lower().startswith(('contents', 'contenu')) or (cur['text'] and sum(map(len, cur['text'])) < 360):
            cur['text'].append(l)
    for b in blocks:
        line = f"- {b['code']} {b['title']}"
        if b['subs']:
            line += ': ' + '; '.join(b['subs'][:14])
        elif b['text']:
            line += ': ' + ' '.join(b['text'])[:360]
        out.append(line[:900])
    return '\n'.join(out)


def run(kind):
    specs, digests = [], {}
    for f in sorted(glob.glob(f'{kind}/{kind}-vol*.txt')):
        vol = int(re.search(r'vol(\d)', f).group(1))
        pages = load(f)
        pr = [printed(p) for p in pages]
        last_pdf = {}
        for i, n in enumerate(pr):
            if n is not None: last_pdf[n] = i
        entries = toc(pages)
        # domain cover pages
        domains = []
        for i, lines in enumerate(pages):
            if lines and re.fullmatch(r'DOMAINE?', lines[1] if FOOT.match(lines[0]) and len(lines) > 1 else lines[0], re.I):
                k = 2 if FOOT.match(lines[0]) else 1
                domains.append((i, clean(' '.join(lines[k:k + 3]))))
        starts = []
        for name, opt, pg in entries:
            if pg not in last_pdf: continue
            starts.append((last_pdf[pg], name, opt))
        # Two entries on the same page: a group heading and its first option. The option's header names both.
        # Two entries on one page: either a group heading plus its first option (drop the heading), or two real
        # specialties the ministry's contents page gave the same page number (re-anchor the second one).
        fixed = []
        for k, (pi, name, opt) in enumerate(starts):
            if k + 1 < len(starts) and starts[k + 1][0] == pi:
                _, hs, ho = header_info(pages[min(pi + 1, len(pages) - 1)])
                if not hs:
                    _, hs, ho = header_info(pages[pi])
                if hs and not ho and slug(hs) == slug(name) and slug(starts[k + 1][1]) != slug(name):
                    nxt = starts[k + 1]
                    for j in range(pi + 1, min(pi + 60, len(pages))):
                        if slug(header_info(pages[j])[1]) == slug(nxt[1]):
                            starts[k + 1] = (j, nxt[1], nxt[2])
                            break
                    fixed.append((pi, name, opt))
                continue
            fixed.append((pi, name, opt))
        starts = fixed
        for idx, (pi, name, opt) in enumerate(starts):
            end = starts[idx + 1][0] if idx + 1 < len(starts) else len(pages)
            seg = [l for p in pages[pi:end] for l in p if not FOOT.match(l)]
            dom = ''
            for di, dn in domains:
                if di <= pi: dom = dn
            hf, hs, ho = header_info(pages[min(pi + 1, len(pages) - 1)])
            if not hs: hf, hs, ho = header_info(pages[pi])
            tocname = slug(name + (' ' + opt if opt else ''))
            # trust the ministry's own page header when it agrees with the table of contents
            if hs and (slug(hs) in tocname or tocname in slug(hs + ' ' + ho) or slug(ho) == slug(opt or name)):
                name, opt = dedupe(hs), (dedupe(ho) or None)
                field = hf or cover_info(pages[pi])
            else:
                field = cover_info(pages[pi]) or hf
                if field and slug(name).startswith(slug(field) + '-') and name.lower().startswith(field.lower()):
                    name = name[len(field):].strip()
            disp = title(name) + (' \u2014 ' + title(opt) if opt else '')
            sid = f"{kind}-{slug(disp)}"
            n = 2
            while sid in digests:
                sid = f"{kind}-{slug(disp)}-{n}"; n += 1
            if not field and specs: field = specs[-1]['field']
            field = FIELD_FIX.get(field.lower(), field)
            specs.append(dict(id=sid, path=kind.upper(), name=title(name), option=title(opt) if opt else None, field=title(field), domain=title(dom), volume=vol))
            digests[sid] = digest(seg, kind)
    # one spelling per field: undo doubled text, prefer the accented variant
    best = {}
    for sp in specs:
        sp['field'] = dedupe(sp['field'])
        k = slug(sp['field'])
        cur = best.get(k)
        if cur is None or (any(ord(c) > 127 for c in sp['field']) and not any(ord(c) > 127 for c in cur)):
            best[k] = sp['field']
    for sp in specs:
        sp['field'] = best[slug(sp['field'])]
        if kind == 'bts':
            sp['field'] = fr_accents(sp['field']).replace('Hôtellerie, Restauration', 'Hôtellerie et Restauration')
            sp['name'] = fr_accents(sp['name'])
            if sp['option']: sp['option'] = fr_accents(sp['option'])
        sp['name'] = dedupe(sp['name'])
        if sp['option']: sp['option'] = dedupe(sp['option'])
    return specs, digests


if __name__ == '__main__':
    kind = sys.argv[1]
    specs, digests = run(kind)
    json.dump(dict(specs=specs, digests=digests), open(f'{kind}.final.json', 'w'), ensure_ascii=False, indent=1)
    print(kind, 'specialties', len(specs), 'digest chars', sum(map(len, digests.values())))
    empty = [s['id'] for s in specs if len(digests[s['id']]) < 400]
    print('thin digests:', len(empty), empty[:12])
    print('specialties', len({s['name'] for s in specs}), 'with option', sum(1 for s in specs if s['option']))
    print('no field:', [s['name'] for s in specs if not s['field']][:10], 'no domain:', [s['name'] for s in specs if not s['domain']][:10])
