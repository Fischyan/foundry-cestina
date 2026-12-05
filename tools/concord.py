"""EN→CS concordance: for each English term, count Czech word stems used in base translations."""
import json, re, sys, collections, os
W = os.path.join(os.path.dirname(__file__), '..', '_work')

def flat(d, p=''):
    o = {}
    for k, v in d.items():
        kk = p + k
        if isinstance(v, dict): o.update(flat(v, kk + '.'))
        else: o[kk] = v
    return o

en = flat(json.load(open(os.path.join(W, 'en-dnd5e.json'), encoding='utf-8')))
cs = flat(json.load(open(os.path.join(W, 'base-cs-dnd5e.json'), encoding='utf-8')))
core = flat(json.load(open(os.path.join(W, 'base-cs-core.json'), encoding='utf-8')))
CANDS = {
    'token': ['žeton', 'token'], 'tile': ['dlaždic', 'dílk', 'dílek'], 'region': ['region', 'oblast'],
    'actor': ['aktér', 'postav', 'herec'], 'activity': ['aktivit', 'činnost'], 'advancement': ['postup', 'rozvoj', 'vývoj'],
    'enchantment': ['očarov', 'začarov', 'enchant'], 'creature': ['bytost', 'tvor'], 'tool': ['pomůck', 'nástroj'],
    'attune': ['sladěn', 'naladěn', 'spřízn', 'vázan'], 'long rest': ['dlouh', 'důkladn'], 'cantrip': ['trik', 'kouzélk'],
    'trait': ['rys', 'vlastnost'], 'gamemaster': ['pán jeskyně', 'vypravěč', 'gm', 'pj'], 'canvas': ['plátn', 'herní plo'],
    'sheet': ['list', 'deník', 'karta'], 'check': ['ověřen', 'test', 'kontrol'], 'feat': ['odbornost', 'nadání', 'talent'],
}
print('dnd5e keys:', file=sys.stderr)
for term, cands in CANDS.items():
    c = collections.Counter()
    for k, e in en.items():
        if isinstance(e, str) and re.search(r'\b' + term, e, re.I) and isinstance(cs.get(k), str):
            v = cs[k].lower()
            for cand in cands:
                if cand in v: c[cand] += 1
    print('dnd5e', term, dict(c))
for term, cands in CANDS.items():
    c = collections.Counter()
    for v in core.values():
        if isinstance(v, str):
            for cand in cands:
                if cand in v.lower(): c[cand] += 1
    print('core ', term, dict(c))
