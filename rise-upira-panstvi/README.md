# Říše upíra – Panství

Modul pro Foundry VTT v14 a D&D 5e 6.x. Vlastní česká náhrada „Kingdom Manageru“ (ten je jen pro Pathfinder). Dvě vrstvy, obě v jednom okně (tlačítko s domečkem a vlajkou na levé liště, vidí ho všichni):

## Základna družiny (týdny)
- Společné útočiště družiny, roste s úrovní: Útočiště (2 stavby) → Tvrz od 5. úrovně (4) → Pevnost od 9. (6) → Panství od 13. (8).
- 16 staveb (kuchyně, dílna, kovárna, bylinkářská zahrada, strážnice, palisáda, úkryt před Oparem, šenk, kaple, stáje, laboratoř, archiv, síť zvědů, cvičiště, obchodní sklad…), každá s příkazy.
- Tah základny každých 7 herních dní (sám při posunu času): stavby, výplaty, příkazy (peníze, předměty do skladu, obránci, zvěsti, inspirace), událost.

## Království (měsíce)
- **Území:** hexy na hlavní mapě. Token družiny na hex → „Zabrat hex“. Hex se obarví barvou panství, osady mají na mapě jméno. Kraj (a jeho cenový násobek) se pozná z regionů s vlajkou `world.rupKraj`; hex na území cizí frakce jí sníží reputaci (přes PJ panel).
- **Terén a vylepšení:** pole, les, kopce, hory, bažina, řeka, pustina; statek, pila, lom, důl, cesta, strážní věž.
- **Osady a budovy:** Ves → Městečko → Město → Velkoměsto; 15 budov (tržiště, chrám, kasárna, hradby, radnice, kovárna, dílny, palác…).
- **Suroviny:** jídlo, dřevo, kámen, ruda, luxus. Peníze jsou společné se základnou.
- **Úřady:** Panovník, Velekněz, Kancléř, Pokladník, Maršál, Vyzvědač. Ukazatele Hospodářství, Stabilita, Věrnost = nejlepší dovednost držitele + budovy + vylepšení − neklid.
- **Tah království** každých 30 dní: příjem a kontrola Hospodářství, spotřeba jídla, naplánované činnosti (slavnosti, daně, potlačení nepokojů, posel k frakci, obchodní výprava, hlídky, osadníci), kontrola Stability, událost. Kontroly: k20 + ukazatel proti DC 10 + hexy/4.
- **Neklid** 0–20: každých 5 = −1 ke kontrolám; od 15 se odtrhne hex. Tresty jen za dlouhé zanedbání.

Poznámky jen pro PJ (zvěsti, hrozby) se ukládají do skrytého deníku „Panství – poznámky PJ“, ne do nastavení světa, které hráči umí přečíst. Hráčský deník „Základna družiny“ se aktualizuje sám.

Data: world nastavení `rise-upira-panstvi.state`. API: `game.modules.get("rise-upira-panstvi").api` (Base, Realm, Journal, GMNotes).

## Výkon mapy (0.2.1)
Na mapách s více než 500 dílky (Hexlands) se ovládací prvky dílků kreslí jen ve vrstvě Dílky a dílky mimo obrazovku se nekreslí. Mapa vypadá stejně, ale pohyb po ní je plynulejší.

## Oprava Hexploration (0.2.2–0.2.3)
Doplňuje chybějící kontrolu kolizí ve vidění modulu Hexploration 1.1.1 (na Foundry v14 házela chybu při každém pohybu myši a žetony nereagovaly).
