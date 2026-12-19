# Říše upíra – Základna družiny

Modul pro Foundry VTT v14 a D&D 5e 6.x. Společná základna družiny (dům, hostinec, tvrz…), která roste s úrovní postav. Vlastní zjednodušená pravidla inspirovaná Bastiony z D&D 2024.

- **Tlačítko** s domečkem a vlajkou na levé liště (Tokeny) vidí všichni. Hráči vidí stav, nastavují příkazy, staví a vkládají/vybírají peníze; změny provede přihlášený PJ.
- **Velikost:** Útočiště (2 stavby) → Tvrz od 5. úrovně (4) → Pevnost od 9. (6) → Panství od 13. (8). Podle průměrné úrovně družiny, PJ může přepsat.
- **Stavby:** 16 druhů (ubytovna, kuchyně, dílna, kovárna, bylinkářská zahrada, strážnice, palisáda, úkryt před Oparem, šenk, kaple, stáje, laboratoř, archiv, síť zvědů, cvičiště, obchodní sklad). Ceny a údržba × násobek kraje z hlavní mapy (regiony s vlajkou `world.rupKraj`).
- **Tah základny** každých 7 herních dní (proběhne sám při posunu času): dokončí stavby, zaplatí výplaty, splní příkazy (peníze, předměty do skladu, obránci, zvěsti, inspirace) a hodí na událost (útok, zloději, kupec, oslava…).
- **Tresty jen za opravdové zanedbání:** když dvakrát nejsou peníze na výplaty, klesá nálada; při nejhorší náladě služebnictvo nepracuje.
- **Sklad** = skupinová postava „Sklad – …“, předměty se přetahují na postavy. **Deník** „Základna družiny“ (vidí hráči) se aktualizuje sám.

Data jsou ve world nastavení `rise-upira-panstvi.state`. API: `game.modules.get("rise-upira-panstvi").api`.

Připraveno na další vrstvu: vliv družiny v krajích (napojení na frakce a fronty).
