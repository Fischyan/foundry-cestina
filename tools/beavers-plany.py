#!/usr/bin/env python3
# Sestaví compendium/cs/beavers-crafting.dnd5e-tool-recipes.json ze zdrojů modulu Beaver's Crafting.
# Použití: python3 -I tools/beavers-plany.py <složka packs-src/dnd5e-tool-recipes>
import glob,json,re,sys,os
KDE=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
Z=dict((json.loads('"'+a+'"'),json.loads('"'+b+'"')) for a,b in re.findall(r'^\s*"((?:[^"\\]|\\.)+)": "((?:[^"\\]|\\.)+)"',open(KDE+'/scripts/zbozi.js',encoding='utf8').read(),re.M))
SVITEK='''<p>Přepsání <strong>kouzla na svitek</strong> podle pravidel D&amp;D 2024.</p>
<ul>
<li>Potřebuješ zdatnost v Mystice nebo s kaligrafickými potřebami.</li>
<li>Vyber kouzlo, které máš připravené. Počítá se i trik a kouzlo, které máš vždy k dispozici. Připravené ho musíš mít každý den práce.</li>
<li>Nespotřebuješ žádnou pozici kouzla.</li>
<li>Musíš mít po ruce suroviny kouzla. Když kouzlo spotřebuje surovinu s cenou, zaplatíš ji zvlášť v řádku „Zlaté (suroviny kouzla)“. Ostatní suroviny plán nehlídá.</li>
<li>Den práce má 8 hodin a dny nemusí jít hned po sobě.</li>
<li>Cena a počet dnů podle stupně kouzla:</li>
</ul>
<table><tr><th>Stupeň</th><th>Dny</th><th>Cena</th></tr>
%s
</table>
<p>Svitek použije SO tvých kouzel a tvůj bonus k útoku kouzlem.</p>'''%'\n'.join(f'<tr><td>{a}</td><td>{b}</td><td>{c} zl</td></tr>' for a,b,c in [('Trik',1,15),(1,1,25),(2,3,100),(3,5,150),(4,10,'1 000'),(5,25,'1 500'),(6,40,'10 000'),(7,50,'12 500'),(8,60,'15 000'),(9,120,'50 000')])
def vyroba(n): return f'''<p>Výroba podle pravidel D&amp;D 2024. Potřebuješ: <strong>{n}</strong>.</p>
<ul>
<li>S tímto nářadím musíš mít zdatnost.</li>
<li>Vyber, co chceš vyrobit. Suroviny stojí polovinu ceny věci.</li>
<li>Když to PJ v nastavení povolí, stojí suroviny s odborností Řemeslník jen 40 % ceny.</li>
<li>Za každých 10 zl z ceny věci pracuješ jeden den (8 hodin), nejméně však jeden den. Když vás se zdatností pracuje víc, dny si rozdělíte.</li>
</ul>'''
def rychla(n): return f'''<p>Rychlá výroba díky odbornosti Řemeslník. Potřebuješ: <strong>{n}</strong>.</p>
<ul>
<li>Musíš mít odbornost Řemeslník a s tímto nářadím zdatnost.</li>
<li>Po dlouhém odpočinku vyrobíš zdarma jednu věc z tohoto seznamu.</li>
<li>Věc vydrží do konce tvého dalšího dlouhého odpočinku. Pak se rozpadne a zmizí.</li>
</ul>'''
E={};F={}
for f in sorted(glob.glob(sys.argv[1]+'/*.json')):
    d=json.load(open(f,encoding='utf8')); n=d['name']; i=d['_id']; en=((d.get('system') or {}).get('description') or {}).get('value','')
    if d['_key'].startswith('!folders'): F[n]={'Fast Crafting':'Rychlá výroba','Tools':'Výroba s nářadím','Requirements':'Podmínky'}[n]; continue
    if n=='Scribe Spell Scroll': cs,t='Přepsat kouzlo na svitek',SVITEK; assert en.count('<tr>')==11
    elif n=='Prepared spell': cs,t='Připravené kouzlo','<p>Kterékoli kouzlo, které má postava připravené: triky, připravená kouzla a kouzla, která má vždy k dispozici.</p>'
    elif n.startswith('Proficient in Arcana'): cs,t='Zdatnost: Mystika nebo Kaligrafické potřeby','<p>Podmínka: postava má zdatnost v Mystice nebo s kaligrafickými potřebami.</p>'
    elif n.startswith('Proficient with '): x=Z[n[16:]]; cs,t='Zdatnost: '+x,f'<p>Podmínka: postava má zdatnost s tímto nářadím: {x}.</p>'
    elif n.endswith(' Fast Crafting'): x=Z[n[:-14]]; cs,t=x+': rychlá výroba',rychla(x)
    elif n.endswith(' Recipes'):
        x=Z[n[:-8]]; cs,t=x+': výroba',vyroba(x)
        if 'Spell Scroll: see' in en: t+='<p>Svitek s kouzlem má vlastní plán <strong>Přepsat kouzlo na svitek</strong>.</p>'
    else: sys.exit('Neznámý plán: '+n)
    e={'name':cs,'description':t}
    if ((d.get('flags') or {}).get('beavers-crafting') or {}).get('recipe',{}).get('instruction'): e['recipe']={'instruction':t}
    E[i]=e
out={'label':"Výroba s nářadím D&D",'folders':F,'mapping':{'recipe':{'path':'flags.beavers-crafting.recipe','converter':'cestina-plan'}},'entries':E}
json.dump(out,open(KDE+'/compendium/cs/beavers-crafting.dnd5e-tool-recipes.json','w',encoding='utf8'),ensure_ascii=False,indent=1)
print(len(E),'plánů')
