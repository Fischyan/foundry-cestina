"""One-off: align my new translations (tr-*.tsv) with the base vocabulary."""
import re, glob, os
W = os.path.join(os.path.dirname(__file__), '..', '_work')

SUBS = [
    (r'Žeton', 'Token'), (r'žeton', 'token'),
    (r'Pán(?:a|ovi|em|ům|i)? jeskyně', 'GM'),
    (r'činnostech', 'aktivitách'), (r'činností', 'aktivitou'), (r'činnosti', 'aktivity'),
    (r'Činnost', 'Aktivita'), (r'činnost', 'aktivita'),
]
EXPLICIT = {
    'DOCUMENT.Token': None,  # keep base "Token"
    'BEHAVIOR.TYPES.defineSurface.FIELDS.occlusion.hint': 'Když je ovládaný nebo zjištěný token pod povrchem, dlaždice s režimem zakrývání „Povrch“ na tomto povrchu nebo nad ním zprůhlední, stejně jako textury pozadí a popředí. U povrchů na vrcholu trojrozměrné oblasti se zprůhlednění použije jen tehdy, když je token zároveň na spodní výšce oblasti nebo nad ní. Efekt spustí i najetí myší na oblast nebo klávesová zkratka „Zvýraznit objekty“.',
    'TILE.Anchor': 'Ukotvení dlaždice',
    'TILE.FIELDS.hidden.label': 'Skrytá',
    'TILE.FIELDS.hidden.hint': 'Skrýt tuto dlaždici před hráči.',
    'TILE.FIELDS.texture.alphaThreshold.hint': 'Pixely obrázku dlaždice s průhledností pod tímto prahem neomezují světlo ani počasí a nespouští zprůhlednění při najetí myší.',
    'TILE.FIELDS.name.hint': 'Volitelný název, který pomůže dlaždici rozpoznat.',
    'TYPES.HINTS.RegionBehavior.dnd5e.rotateArea': 'Otáčet tokeny, dlaždice, zdi a další objekty kolem středového bodu.',
    'DND5E.ENCHANTMENT.FIELDS.rider.items.hint': 'Tyto další předměty se přidají bytosti, když se očaruje některý z jejích předmětů, a odeberou se, pokud se očarování někdy odebere.',
    'DND5E.REGIONBEHAVIORS.APPLYACTIVEEFFECT.FIELDS.types.hint': 'Je-li nastaveno, efekty se použijí jen na tokeny těchto typů bytostí.',
    'DND5E.SUMMON.FIELDS.tempHP.hint': 'Dát vyvolané bytosti dočasné životy, které nahradí její stávající dočasné životy.',
    'DND5E.SUMMON.Warning.PlaceTokens': 'Chyba při umisťování vyvolaných bytostí do scény.',
    'DND5E.TARGET.Type.Creature.Counted.each': 'každá bytost',
    'DND5E.TARGET.Type.CreatureOrObject.Counted.each': 'každá bytost nebo předmět',
    'DND5E.TARGET.Type.WillingCreature.Counted.each': 'každá ochotná bytost',
    'DND5E.TOKEN.LockSize.Hint': 'Odemkni, chceš-li rozměry tokenu zadat ručně a zabránit jejich automatické úpravě podle velikosti bytosti.',
    'DND5E.TRANSFORM.FIELDS.transform.formless.hint': 'Umožnit bytosti odložit všechny podoby a vrátit se do výchozího stavu.',
    'SETTINGS.DND5E.COMBAT.AutoApplyDowned.Hint': 'Automaticky označit bytost jako mrtvou nebo v bezvědomí, když v boji klesne na 0 žt. Nedůležité CP se označí jako mrtvé. Důležité CP a hráčské postavy se nejdřív označí jako v bezvědomí a jako mrtvé až po třech neúspěšných záchranných hodech před smrtí.',
    'SETTINGS.DND5E.COMBAT.InitiativeGroupRoll.Name': 'Jeden hod na bytost',
    'SETTINGS.DND5E.COMBAT.InitiativeGroupRoll.Hint': 'Použít stejný hod na iniciativu pro stejné bytosti.',
}

for f in sorted(glob.glob(os.path.join(W, 'tr-*.tsv'))):
    out = []
    for line in open(f, encoding='utf-8').read().splitlines():
        if not line.strip(): continue
        k, v = line.split('\t')
        if k in EXPLICIT:
            if EXPLICIT[k] is None: continue
            v = EXPLICIT[k]
        else:
            for a, b in SUBS: v = re.sub(a, b, v)
        out.append(k + '\t' + v)
    open(f, 'w', encoding='utf-8', newline='\n').write('\n'.join(out) + '\n')
print('done')
