"""Sestaví compendium/cs/dnd5e.content24.json z podkladů v _work/gl.

c*.json = stránky „Rules Glossary“ (Příloha C), d*.json = „Appendix D: Rule References“.
Každý soubor: {"Anglický název stránky": {"name": "...", "text": "..."}}.
"""
import json, glob, os, re, sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
GL = os.path.join(ROOT, '_work', 'gl')
OUT = os.path.join(ROOT, 'compendium', 'cs', 'dnd5e.content24.json')

JOURNALS = {
    'c': ('Rules Glossary', 'Slovníček pravidel'),
    'd': ('Appendix D: Rule References', 'Příloha D: Odkazy na pravidla'),
}

TOKENS = [r'@UUID\[', r'@Embed\[', r'\[\[', r'&amp;[Rr]eference\[']

def load(prefix):
    pages = {}
    for f in sorted(glob.glob(os.path.join(GL, prefix + '*.json'))):
        for k, v in json.load(open(f, encoding='utf-8')).items():
            if k in pages:
                sys.exit('duplicitní stránka %s v %s' % (k, f))
            pages[k] = v
    return pages

def check(pages):
    bad = 0
    for k, v in pages.items():
        t = v.get('text', '')
        if re.search(r'\b(the|you|your|with|when)\b', re.sub(r'<[^>]+>|@\w+\[[^\]]*\]|\[\[[^\]]*\]\]|&amp;[Rr]eference\[[^\]]*\]', ' ', t)):
            print('  anglický zbytek?', k); bad += 1
        if t.count('<') != t.count('>'):
            print('  nesoulad <> v', k); bad += 1
    return bad

entries = {}
for p, (en, cs) in JOURNALS.items():
    pages = load(p)
    if not pages:
        continue
    print(en, len(pages), 'stránek, problémů:', check(pages))
    entries[en] = {'name': cs, 'pages': pages}

data = {'label': 'Pravidla', 'folders': {'Appendices': 'Přílohy'}, 'entries': entries}
with open(OUT, 'w', encoding='utf-8', newline='\n') as f:
    json.dump(data, f, ensure_ascii=False, indent=1)
    f.write('\n')
print('zapsáno', OUT)
