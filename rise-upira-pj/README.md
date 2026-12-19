# Říše upíra – PJ panel

Modul pro Foundry VTT v14 a D&D 5e 6.x. Přidá na levou lištu (skupina Tokeny) tlačítko s věží, které otevře český panel pro vypravěče. Panel vidí jen GM.

## Záložky

- **Sezení:** přehled družiny (životy, únava, kontaminace, peníze), začátek a konec sezení se shrnutím změn, rychlé přepínání scén.
- **Čas a počasí:** posun času (+10 min, +1 h, +8 h, do rána, +1 den), nové počasí (Simple Weather), makra pro přežití a Opar.
- **Fronty:** hodiny velkého příběhu (jen pro PJ), +1/−1, nové fronty. Nahrazují modul Global Progress Clocks (data se převedou samy).
- **Reputace:** frakce z Nexusu; standardně jen ty, které družina zná, ostatní na tlačítko. Hráči na stránce *Přehled* vidí jen frakce, které družina zná.
- **Pokladna:** příjmy a výdaje družiny, peníze a delerium v batozích, zápis do deníku *Pokladna družiny*.
- **Výroba:** hráči mají vlastní okno Výroba (kladivo na levé liště) a vyrábí sami, výsledek zpracuje PJ automaticky. PJ panel navíc umí sběr surovin z nestvůr. Recepty (běžné, delerium, magické předměty), kontrola surovin, hod nástrojem, spotřeba a vytvoření předmětu.

Všechna data jsou ve vlajkách `world` deníků světa (role `rupRole`), takže zůstanou i po vypnutí modulu.
