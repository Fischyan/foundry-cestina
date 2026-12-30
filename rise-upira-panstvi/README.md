# Říše upíra – Panství a frakce

Modul pro Foundry VTT v14 a D&D 5e 6.x. Jedno okno (věž na levé liště, vidí ho všichni) se záložkami Stůl, Frakce, Panství, Kronika a PJ.

Vzhled a nápad se Stolem vycházejí z modulu [Ultimate Kingdom Manager](https://github.com/Drxogs/ultimate-kingdom-manager) od Drxogs (MIT, jen pro Pathfinder 2e). Obrázky osad v `styles/osady` jsou převzaté odtud, licence je v `styles/osady/LICENSE-ultimate-kingdom-manager.txt`.

**0.4.0:** s PJ panelem 1.9.0 a novějším má PJ celý obsah v jeho záložce Frakce (`api.vPanelu`), samostatné okno je pro hráče a pro náhled „Jak to vidí hráči“.

## Vlastní cech družiny a novinky 0.6.0
- **Náš cech:** hráči ho uvidí, až ho PJ nabídne. Jméno, heslo, erb v pixelech a obor (stráž, obchod, řemeslo, hledání), založení stojí 25 zl.
- **Zakázky:** najatí lidé (nájem 10 zl, plat 2 zl týdně) plní zakázky opatrně, nebo naplno. Šance je vidět předem. Lidé sbírají zkušenosti a mají povahu.
- **Věhlas** (nejvýš 3 týdně a 6 mezi dvěma sezeními) vede od Party přes Spolek, Cech a Velký cech k Bratrstvu. Každý stupeň dá na výběr jednu ze dvou výhod.
- **Povýšení v cizích cechách:** hráč o něj požádá a vidí své zásluhy, PJ potvrdí, nebo odmítne.
- **Základna:** druh sídla s první stavbou hned, příkaz stavby se uloží při výběru, útok a zloději čekají na rozhodnutí PJ, nahoře je obrázek sídla.
- **Volno mezi sezeními** (0.6.3): jedna frakce přidá ze Stolu nejvýš 1 bod pověsti, ať trvá týden nebo pět.
- Pravidla cechu jsou v `scripts/spolek.js`, okno v `scripts/spolek-okno.js`, erby v `scripts/pixely.js`. Lidé mají malovaný obrázek řemesla ze základní sady Foundry (0.6.1).

## Stůl, frakce a cechy (0.3.0)
- **Stůl:** záležitosti s lhůtou. Nabídka, problém, nebo slyšení (volba bez hodu). Každá postava vyřeší jednu za herní týden vlastní dovedností, jednou týdně může družina někoho poslat (k20 + 2, bez odměny). Výsledek sám změní pověst, peníze i plány frakcí. PJ může poslední věc vrátit.
- **Frakce a cechy:** pověst, výhody, u cechů hodnosti s jednorázovým poplatkem. Body pověsti vede PJ panel. Nová frakce je skrytá, dokud ji PJ neukáže.
- **Dění na pozadí:** každých 7 herních dní se pohnou plány frakcí (k6: 1 stojí, 2–5 jeden dílek, 6 dva). Splněný plán čeká na PJ: Stalo se, nebo Odložit o 4 týdny.
- **Tajemství:** hlavní data jsou v deníku jen pro PJ (`rupRole` „frakce-pj“). Hráčům se do nastavení `rise-upira-panstvi.frakce` posílá jen vyčištěná kopie.
- **Obsah kampaně** v modulu není. Nahrává se přes `game.modules.get("rise-upira-panstvi").api.Frakce.nahraj(obsah, { nanecisto: true })`.

## Základna družiny (týdny)
- Společné útočiště družiny, roste s úrovní: Útočiště (2 stavby) → Tvrz od 5. úrovně (4) → Pevnost od 9. (6) → Panství od 13. (8).
- 16 staveb (kuchyně, dílna, kovárna, bylinkářská zahrada, strážnice, palisáda, úkryt před Oparem, šenk, kaple, stáje, laboratoř, archiv, síť zvědů, cvičiště, obchodní sklad…), každá s příkazy.
- Tah základny každých 7 herních dní (sám při posunu času): stavby, výplaty, příkazy (peníze, předměty do skladu, obránci, zvěsti, inspirace), událost.
- Obránci se nabírají jen na příkaz a každý příkaz k verbování nebo výcviku se provede jednou.

## Království (měsíce)
- **Území:** hexy na hlavní mapě. Token družiny na hex → „Zabrat hex“. Hex se obarví barvou panství, osady mají na mapě jméno. Kraj (a jeho cenový násobek) se pozná z regionů s vlajkou `world.rupKraj`; hex na území cizí frakce jí sníží reputaci (přes PJ panel).
- **Terén a vylepšení:** pole, les, kopce, hory, bažina, řeka, pustina; statek, pila, lom, důl, cesta, strážní věž.
- **Osady a budovy:** Ves → Městečko → Město → Velkoměsto; 15 budov (tržiště, chrám, kasárna, hradby, radnice, kovárna, dílny, palác…).
- **Suroviny:** jídlo, dřevo, kámen, ruda, luxus. Peníze jsou společné se základnou.
- **Úřady:** Panovník, Velekněz, Kancléř, Pokladník, Maršál, Vyzvědač. Ukazatele Hospodářství, Stabilita, Věrnost = nejlepší dovednost držitele + budovy + vylepšení − neklid.
- **Tah království** každých 30 dní: příjem a kontrola Hospodářství, spotřeba jídla, naplánované činnosti (slavnosti, daně, potlačení nepokojů, posel k frakci, obchodní výprava, hlídky, osadníci), kontrola Stability, událost. Kontroly: k20 + ukazatel proti obtížnosti podle velikosti panství (11, 13, 15 a 17). Příjem z daní se násobí krajem stejně jako ceny.
- **Posel k frakci** drží stejný strop pověsti jako Stůl: nejvýš +1 za jedno volno, ke stejné frakci jednou za tah.
- **Neklid** 0–20: každých 5 = −1 ke kontrolám; od 15 se odtrhne hex a neklid o 5 klesne. Tresty jen za dlouhé zanedbání.

Poznámky jen pro PJ (zvěsti, hrozby) se ukládají do skrytého deníku „Panství – poznámky PJ“, ne do nastavení světa, které hráči umí přečíst. Hráčský deník „Základna družiny“ se aktualizuje sám.

Data panství: world nastavení `rise-upira-panstvi.state`. API: `game.modules.get("rise-upira-panstvi").api` (Base, Realm, Journal, GMNotes).

## Výkon mapy (0.2.1)
Na mapách s více než 500 dílky (Hexlands) se ovládací prvky dílků kreslí jen ve vrstvě Dílky a dílky mimo obrazovku se nekreslí. Mapa vypadá stejně, ale pohyb po ní je plynulejší.

## Oprava Hexploration (0.2.2–0.2.3)
Doplňuje chybějící kontrolu kolizí ve vidění modulu Hexploration 1.1.1 (na Foundry v14 házela chybu při každém pohybu myši a žetony nereagovaly).
