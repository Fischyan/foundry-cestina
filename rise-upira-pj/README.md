# Říše upíra – PJ panel

Modul pro Foundry VTT v14 a D&D 5e 6.x. Přidá na levou lištu (skupina Tokeny) tlačítko s věží, které otevře český panel pro vypravěče. Panel vidí jen GM.

## Novinky 1.6.0

- **Obchody bez cen:** hráči v obchodech Augur Nexus ceny nevidí. Když chtějí koupit nebo prodat, PJ dostane okno s cenou z ceníku a může ji přepsat, nebo obchod odmítnout. Jde vypnout v nastavení modulu.
- Panel se hráči neotevře ani přes konzoli prohlížeče.

## Novinky 1.5.2

- Telefon: větší písmo (nastavení „Velikost písma na telefonu“ a lupy v liště panelu), automatické vyrovnání, když telefon ukazuje stránku jako na počítači. Tlačítko pro zamčení účtu heslem (heslo píše jen uživatel sám).

## Novinky 1.5.1

- Telefon: schované lišty Foundry pod panelem, bez startovních hlášek přes panel. Deník s jedinou stránkou se otevře rovnou.

## Novinky 1.5.0

- **Poznámky:** nová záložka. Čtení deníků přímo v panelu: připnuté (příprava sezení, rozcestník, ceník, slovník a cokoli připnutého), všechny deníky po složkách, hledání v textu, listování stránkami. Odkazy v textu se otevřou rovnou v panelu.
- **Telefon:** když se PJ (i pomocný PJ) přihlásí z telefonu, panel se otevře přes celou obrazovku s velkými tlačítky a mapa se na tom zařízení vypne (šetří baterii). Šipka v liště panel schová, kulatá věž vpravo dole ho vrátí. Nastavení klienta „Režim pro telefon“ (automaticky / vždy / vypnuto).
- Automatické věci (nový den, výroba hráčů) dál běží na počítači PJ, telefon je jen dálkové ovládání.

## Novinky 1.4.0

- **Svitky kouzel:** recepty v kategorii Písař (kaligrafické potřeby). Postava vybere kouzlo, které zná, a vznikne hotový svitek (trik, 1., 2. a 3. úroveň). Svitky 2. a 3. úrovně potřebují delerijní inkoust.
- **Nové recepty:** delerijní inkoust, padělaná pečeť čistoty, pohřební kadidlo, kožešinová přikrývka, těžké kožené rukavice.
- **Sběr ze zaměřené nestvůry:** v záložce Výroba stačí zaměřit tělo. Druh, SO a suroviny se poznají samy, z jednoho těla jde sbírat jen jednou. Nově i nemrtví (hrobový prach) a zvířata (kůže a maso).
- Seznam sběru jde přepsat vlajkou `world.harvest` na deníku receptů (stejně jako `world.recipes`).

## Novinky 1.3.0

- **Přehled (dashboard):** jedno místo pro celé sezení. Datum, denní doba, počasí a kraj s násobkem cen, velká tlačítka (čas, počasí, jídlo a voda, Opar, výroba, panství, GM Screen), stav družiny (životy, únava, kontaminace, peníze, jídlo a voda), fronty jako hodiny, známé frakce a scény. Otevře se sám po načtení hry (lze vypnout).
- **Upozornění:** plné fronty, poslední dílek, únava 3+, bezvědomí, chybějící jídlo nebo voda.
- **Nový herní den:** PJ dostane do chatu kartu s tlačítkem „Jídlo a voda“; fronty s tempem (např. 1 dílek za 7 dní) se posouvají samy.
- **Balíček změn po sezení:** `game.modules.get("rise-upira-pj").api.applyBundle(balíček, {dryRun})` změní reputaci, fronty, pokladnu, kontaminaci, stránky deníků, číslo sezení a přípravu jedním krokem. Vše se dá vrátit (`undoBundle()`), originál dobrodružství se nikdy nemění. `api.snapshot()` vrátí celý stav kampaně.
- **Vzhled Říše upíra:** tmavá okna (panel, Výroba, Panství), karty v chatu a deníky modulu.
- Fronty se ukládají do deníku jen pro PJ (dřív v nastavení světa, které dostávají i hráči).

## Záložky

- **Sezení:** přehled družiny (životy, únava, kontaminace, peníze), začátek a konec sezení se shrnutím změn, rychlé přepínání scén.
- **Čas a počasí:** posun času (+10 min, +1 h, +8 h, do rána, +1 den), nové počasí (Simple Weather), makra pro přežití a Opar.
- **Fronty:** hodiny velkého příběhu (jen pro PJ), +1/−1, nové fronty. Nahrazují modul Global Progress Clocks (data se převedou samy).
- **Reputace:** frakce z Nexusu; standardně jen ty, které družina zná, ostatní na tlačítko. Hráči na stránce *Přehled* vidí jen frakce, které družina zná.
- **Pokladna:** příjmy a výdaje družiny, peníze a delerium v batozích, zápis do deníku *Pokladna družiny*.
- **Výroba:** hráči mají vlastní okno Výroba (kladivo na levé liště) a vyrábí sami, výsledek zpracuje PJ automaticky. PJ panel navíc umí sběr surovin z nestvůr. Recepty (běžné, delerium, magické předměty), kontrola surovin, hod nástrojem, spotřeba a vytvoření předmětu.

Všechna data jsou ve vlajkách `world` deníků světa (role `rupRole`), takže zůstanou i po vypnutí modulu.
