import json, re, sys, os, glob, collections

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
W = os.path.join(ROOT, '_work')
OUT = os.path.join(ROOT, 'lang')
SHOW_DIFF = '--diff' in sys.argv

def flat(d, p=''):
    o = {}
    for k, v in d.items():
        kk = p + k
        if isinstance(v, dict): o.update(flat(v, kk + '.'))
        else: o[kk] = v
    return o

def load(f): return json.load(open(os.path.join(W, f), encoding='utf-8'))

def tsv(pattern):
    d = {}
    for f in sorted(glob.glob(os.path.join(W, pattern))):
        for line in open(f, encoding='utf-8').read().splitlines():
            if not line.strip(): continue
            k, v = line.split('\t')
            d[k] = v.replace('\\n', '\n')
    return d

def fill_plurals(d, en_keys=None):
    added = 0
    keys = set(d)
    for k in list(d):
        for suffix in ('other', 'otherSized'):
            if k.endswith('.' + suffix):
                base = k[:-len(suffix) - 1]
                one = suffix.replace('other', 'one')
                if base + '.' + one in keys or (en_keys and base + '.' + one in en_keys):
                    for f in ('few', 'many'):
                        nk = base + '.' + suffix.replace('other', f)
                        if nk not in keys:
                            d[nk] = d[k]; added += 1
    return added

def conflicts(d):
    ks = set(d); bad = []
    for k in ks:
        parts = k.split('.')
        for i in range(1, len(parts)):
            if '.'.join(parts[:i]) in ks: bad.append(k)
    return bad

PH = re.compile(r'\{[^}]+\}|<[a-z]+')
def ph_check(name, en, cs):
    issues = []
    for k, v in cs.items():
        e = en.get(k)
        if not isinstance(e, str) or not isinstance(v, str): continue
        a = collections.Counter(PH.findall(e)); b = collections.Counter(PH.findall(v))
        if set(a) != set(b): issues.append((k, e, v))
    print(name, 'placeholder mismatches:', len(issues))
    for i in issues[:40]: print('  ', i)

# ---------- unify terminology (dnd5e) ----------
SUBS = [
    (r'Body výdrže', 'Životy'), (r'body výdrže', 'životy'),
    (r'Bodů výdrže', 'Životů'), (r'bodů výdrže', 'životů'),
    (r'bodům výdrže', 'životům'), (r'bodech výdrže', 'životech'),
    (r'bodu výdrže', 'životu'), (r'Bod výdrže', 'Život'), (r'bod výdrže', 'život'),
    (r'bodem výdrže', 'životem'), (r'body výdrže', 'životy'),
    (r'Vzorec výdrže', 'Vzorec životů'),
    (r'\bDMBV\b', 'dočasné max. žt'), (r'\bDBV\b', 'dočasné žt'), (r'\bBV\b', 'žt'),
    (r'([Kk]ost(?:ka|ky|ku|ek|kám|kami|kou|ce)) obnovy', r'\1 životů'),
    (r'\bNP\b', 'CP'),  # glossary: nonplayer character = cizí postava (CP)
]
DND_OVERRIDES = {
    'DND5E.WEAPON.Mastery.Graze': 'Škrábnutí',
    'DND5E.ConBlinded': 'Slepý/á',
    'DND5E.ConDeafened': 'Hluchý/á',
    'DND5E.ConExhaustion': 'Unavený/á',
    'DND5E.ConGrappled': 'Uchvácený/á',
    'DND5E.ConIncapacitated': 'Neschopný/á',
    'DND5E.ConRestrained': 'Zadržený/á',
    'DND5E.ConStunned': 'Ochromený/á',
    'DND5E.Exhaustion': 'Únava',
    'DND5E.ExhaustionLevel': 'Stupeň únavy {n}',
    'DND5E.DamageRoll': 'Hod na zranění',
    'DND5E.HitPointsTempShort': 'Dočasné žt',
    'DND5E.HitPointsTempMaxShort': 'Dočasné max. žt',
    'DND5E.HP': 'žt',
    'DND5E.TARGET.Type.Ring.Counted.few': 'prstence',
    'DND5E.TARGET.Type.Ring.Counted.many': 'prstence',
    'DND5E.HITPOINTS.Counted.few': '{number} životy',
    'DND5E.HITDICE.Counted.few': '{number} kostky životů',
    'DND5E.CONCENTRATION.Warning.BreakWithoutGM': 'Přerušení soustředění na efekt aktivní na jiných bytostech vyžaduje přítomného GM.',
    # tools = pomůcky (glossary), musical instruments stay "nástroj"
    'TYPES.Item.tool': 'Pomůcka',
    'TYPES.Item.toolPl': 'Pomůcky',
    'DND5E.CHECK.FIELDS.check.associated.label': 'Přiřazené dovednosti či pomůcky',
    'DND5E.CHECK.FIELDS.check.associated.hint': 'Představuje ověření vlastnosti s využitím zdatnosti a bonusů pro danou dovednost či pomůcku.',
    'DND5E.CHECK.Hint': 'Vyžádej si ověření vlastnosti, případně podpořené dovedností či pomůckou.',
    'DND5E.CHECK.ThisTool': 'Tato pomůcka',
    'DND5E.FlagsToolExpertise': 'Kvalifikace s pomůckami',
    'DND5E.FlagsToolExpertiseHint': 'Zdvojnásobí tvůj zdatnostní bonus u všech ověření vlastností, při kterých používáš pomůcky.',
    'DND5E.ItemToolBase': 'Výchozí pomůcka',
    'DND5E.ItemToolBonus': 'Bonus pomůcky',
    'DND5E.ItemToolDetails': 'Podrobnosti o pomůcce',
    'DND5E.ItemToolProficiency': 'Zdatnost s pomůckou',
    'DND5E.ItemToolProperties': 'Parametry pomůcky',
    'DND5E.ItemToolStatus': 'Stav pomůcky',
    'DND5E.ItemToolType': 'Typ pomůcky',
    'DND5E.ItemToolUsage': 'Použití pomůcky',
    'DND5E.StartingEquipment.Choice.Tool': 'Volba pomůcky',
    'DND5E.TOOL.SECTIONS.Global.Hint': 'Tyto bonusy platí pro ověření prováděná s jakoukoli pomůckou.',
    'DND5E.ToolBonuses': 'Bonusy pomůcek',
    'DND5E.ToolCheck': 'Ověření s pomůckou',
    'DND5E.ToolConfigure': 'Nastavení zdatnosti s pomůckami',
    'DND5E.TraitToolPlural.one': 'Zdatnost s pomůckou',
    'DND5E.TraitToolPlural.other': 'Zdatnosti s pomůckami',
    'DND5E.TraitToolProf': 'Zdatnosti s pomůckami',
    'EDITOR.DND5E.Inline.CheckUsing': 'Ověření {check} s pomůckou {tool}',
    'DND5E.LegendaryAction.Description': 'Počet použití legendárních akcí: {uses}. Hned po tahu jiné bytosti může {name} utratit jedno použití a provést jednu z následujících akcí. {name} na začátku každého svého tahu získá zpět všechna utracená použití.',
    'DND5E.Prerequisites.Warning.NotRepeatable': '{name} už nesmí mít dříve získané',
    'EDITOR.DND5E.Inline.DamageLong': '{damage} zranění',
    'DND5E.VEHICLE.MOUNTABLE.FIELDS.hp.conditions.label': 'Stavy životů',
    'DND5E.REST.HitDice.AutoSpend.Hint': 'Automaticky utrácí kostky životů, dokud nedojdou, nebo dokud se životy nedoplní.',
}
# target counts: (one, few, other) – used as "{count} {type}"
TARGETS = {
    'Ally': ('spojenec', 'spojenci', 'spojenců'),
    'Circle': ('kruh', 'kruhy', 'kruhů'),
    'Cone': ('kužel', 'kužely', 'kuželů'),
    'Creature': ('bytost', 'bytosti', 'bytostí'),
    'CreatureOrObject': ('bytost nebo předmět', 'bytosti nebo předměty', 'bytostí nebo předmětů'),
    'Cube': ('krychle', 'krychle', 'krychlí'),
    'Cylinder': ('válec', 'válce', 'válců'),
    'Emanation': ('vyzařování', 'vyzařování', 'vyzařování'),
    'Enemy': ('nepřítel', 'nepřátelé', 'nepřátel'),
    'Line': ('dráha', 'dráhy', 'drah'),
    'Object': ('předmět', 'předměty', 'předmětů'),
    'Radius': ('poloměr', 'poloměry', 'poloměrů'),
    'Space': ('políčko', 'políčka', 'políček'),
    'Sphere': ('koule', 'koule', 'koulí'),
    'Square': ('čtverec', 'čtverce', 'čtverců'),
    'Target': ('cíl', 'cíle', 'cílů'),
    'Wall': ('stěna', 'stěny', 'stěn'),
    'WillingCreature': ('ochotná bytost', 'ochotné bytosti', 'ochotných bytostí'),
}
for t, (one, few, other) in TARGETS.items():
    b = 'DND5E.TARGET.Type.%s.Counted.' % t
    DND_OVERRIDES.update({b + 'one': one, b + 'few': few, b + 'many': other, b + 'other': other})

def build_dnd():
    en = flat(load('en-dnd5e.json'))
    cs = flat(load('base-cs-dnd5e.json'))
    tr = tsv('tr-dnd-*.tsv')
    out = {}
    for k in en:
        if k in tr: out[k] = tr[k]
        elif k in cs: out[k] = cs[k]
    # keep Lethrendis plural extras (few/many/two) for keys present in EN family
    for k, v in cs.items():
        if k not in out and re.search(r'\.(few|many|two)$', k) and k.rsplit('.', 1)[0] + '.other' in en:
            out[k] = v
    changed = 0
    for k, v in list(out.items()):
        if isinstance(v, str):
            nv = v
            for a, b in SUBS: nv = re.sub(a, b, nv)
            if nv != v:
                out[k] = nv; changed += 1
                if SHOW_DIFF: print('  SUB', k, '|', v, '=>', nv)
    out.update(DND_OVERRIDES)
    pl = fill_plurals(out, set(en))
    missing = [k for k in en if k not in out]
    print('dnd5e: en', len(en), 'out', len(out), 'missing', len(missing), 'unified', changed, 'plural fills', pl)
    print('dnd5e conflicts', conflicts(out)[:10])
    ph_check('dnd5e', en, out)
    left = [k for k, v in out.items() if isinstance(v, str) and re.search(r'výdrž|\bBV\b|obnovy', v)]
    print('leftover výdrž/BV/obnovy:', [(k, out[k]) for k in left][:20])
    return out

def build_core():
    cs = flat(load('base-cs-core.json'))
    tr = tsv('tr-core-*.tsv')
    out = dict(cs); out.update(tr)
    out.pop('EDITOR.Font', None)  # obsolete leaf, now a group in v14
    pl = fill_plurals(out)
    print('core: base', len(cs), 'added', len(set(tr) - set(cs)), 'out', len(out), 'plural fills', pl)
    print('core conflicts', conflicts(out)[:10])
    ph = load('ph-core.json')
    bad = [(k, out.get(k)) for k, p in ph.items() if any(out.get(k, '').count(t) != p.count(t) for t in set(p))]
    print('core placeholder issues', bad)
    return out

def write(path, d):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w', encoding='utf-8', newline='\n') as f:
        json.dump(dict(sorted(d.items())), f, ensure_ascii=False, indent=2)
        f.write('\n')

if __name__ == '__main__':
    d = build_dnd(); c = build_core()
    write(os.path.join(OUT, 'dnd5e', 'cs.json'), d)
    write(os.path.join(OUT, 'cs.json'), c)
    print('written')
