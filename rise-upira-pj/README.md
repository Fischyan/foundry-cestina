# Říše upíra – PJ panel

Modul pro Foundry VTT v14 a D&D 5e 6.x. Přidá na levou lištu (skupina Tokeny) tlačítko s věží, které otevře český panel pro vypravěče. Panel vidí jen GM.

## Novinky 1.17.3 až 1.17.0

1.17.3: kořist, kterou hráči vybrali nebo ji PJ smazal, se po přihlášení neobjeví znovu (vypínač `koristZnovu`).

1.17.1: tlačítka v rozbalených seznamech se na telefonu vejdou vedle sebe, start hry nezastaví karta, kterou easy-loot neumí upravit (vypínač `easyLootKarty`).

- **Zatímco jste byli pryč:** po skoku v čase karta složí odstavec k přečtení nahlas a na klepnutí ho dá hráčům do kroniky.
- **Mapa, která se mění:** vrstvy na mapě se ukážou a zmizí podle herního data.
- **Věci, které se vracejí:** co hráči prodali, se po pár sezeních nabídne zpátky do děje.
- **Obchodníci něco shánějí:** karavana vyvěsí poptávku, odevzdání je na jedno klepnutí.
- **Mstitel na mapě:** nepřítel, který přežil, putuje mezi městy a chodí o něm zvěsti.

Každá novinka má vypínač (`mezitim`, `vesnice`, `navraty`, `poptavky`, `mstitelMapa`). Obsah leží jen v denících PJ.

## Novinky 1.16.1 a 1.16.0

1.16.1: kruhy pro hráče se v boji posunou pod pořadí bojovníků, mezera v loveckém zápisníku.

Nasazuje se spolu s Panstvím 0.7.0 a lištou 0.2.0. Každá novinka jde vypnout zvlášť: `game.modules.get("rise-upira-pj").api.prepni("id", false)`.

- **Boj na pár kliknutí:** Nástroje › Boj umí boj začít, sám pošle hráčům hod na pořadí a po konci nabídne suroviny, mince a odpočinek.
- **Čeká na tebe:** jeden řádek v Sezení s tím, co opravdu čeká. Když nic nečeká, zmizí.
- **Efekty pro hráče:** otřes, zhasnutí, nápis přes obraz, ticho a kruhy, které hráči vidí. K tomu režisér boje a hod celé družiny.
- **Družina:** hvězdička heroické inspirace, soustředění a stavy. Jako jídlo se počítá totéž co v makru Konec dne.
- **Obchody:** karavany, zakázky u řemeslníků, prodej kořisti, dluhy a dražby. Okno ceny samo upozorní na domluvená pravidla.
- **Svět:** figurky na velké mapě vidí jen PJ, lovecký zápisník, nepřítel, který utekl a vrátí se, otázka u ohně.
- **Zbraně a výroba:** mistrovství zbraní, jedna vrstva na zbrani, víc kusů najednou, recepty postupně.

## Novinky 1.15.0

- **Bude si to pamatovat:** při rozehraném sezení PJ v záložce Sezení zapíše, která postava nebo frakce si čin družiny zapamatuje. Hráčům se věta ukáže nahoře na obrazovce, jen když PJ klepne. Skryté frakce a neznámé postavy se hráčům ukážou jako „Někdo“.
- Paměť je vidět v deníku PJ, na kartě postavy (pírko v záhlaví) a u frakce v záložce Frakce. Úvodní karta sezení ji připomene.

## Novinky 1.14.1 a 1.14.0

Nasazuje se spolu s Panstvím 0.6.3. Obsah (události a ozvěny) leží jen v deníku PJ s rolí `svet-pj`, modul sám žádný příběh neobsahuje.

- **Kalendář světa:** když posun času přejde den z kalendáře, karta nového dne ukáže, co se ve světě stalo.
- **Ozvěny:** na začátku sezení dostane PJ kartu s nejvýš třemi činy družiny, které si svět pamatuje. Po čtyřech sezeních vyhasnou.
- **Ceny podle pověsti:** v okně ceny jde vybrat, ke komu obchod patří. Cena se podle pověsti upraví a volba se pamatuje.
- **Telefon** (1.14.1): dialogy jsou uprostřed a nepřečnívají přes okraj.
- **Soupeři:** po velkém zisku pověsti dostane PJ návrh, komu to vadí. Samo se nic nezmění.

## Novinky 1.13.1 a 1.13.0

- **Kontaminace při odpočinku** (jde vypnout v nastavení): od 2. stupně léčí kostky životů jen polovinu, od 3. dlouhý odpočinek nevrátí životy. Únava klesne za noc jen jednou.
- **Výroba:** hledání podle věci i suroviny. Kde surovinu vzít, jde doplnit vlajkou `world.partSources` na deníku receptů.
- **Nový den:** karta nenabízí Konec dne podruhé, když už proběhl. U Družiny je popis kroků podle toho, co makro Konec dne umí.

## Novinky 1.12.0

- **Telefon:** náhled odkazu po ťuknutí je zase vidět (od 1.10.3 byl schovaný).
- **Mapa z poznámek:** odkaz na mapu v textu (Sezení, Poznámky i obyčejný deník) ukáže její náhled a dvě tlačítka: „Otevřít jen pro mě“ a „Spustit pro všechny“. Po spuštění jde hráčům vrátit předchozí mapa. Na telefonu, kde je mapa vypnutá, se „jen pro mě“ otevře jako obrázek.

## Novinky 1.11.0

Potřebuje modul Panství 0.6.0. Oba se nasazují najednou.

- **Tempo večera:** v Sezení je vidět, jak dlouho se hraje a kolik zbývá hlavních scén. Poznají se i scény 10 a vyšší.
- **Rychlé ceny u nákupu:** Ceník, Sleva 10 %, Sleva 20 % a Nouze +50 %. Nákupy a prodeje se zapisují do Pokladny.
- **Konec sezení** ukáže i to, co čeká ve Frakcích.
- **Kontrola před sezením** hlídá také skryté deníky frakcí a panství.
- **Balíček po sezení** umí `stul`, `cechy`, `plany` a `nasCech` (tvar je v komentáři v `scripts/automation.js`). Vrácení balíčku se zastaví, když se od té doby něco změnilo; `undoBundle({ force: true })` ho vynutí.

## Novinky 1.10.4

- Telefon: široké tabulky (např. přehled scén) jako kartičky pod sebou, okna otevřená z panelu mají dole tlačítko „Zpět na panel“.

## Novinky 1.10.3

- **Telefon (např. Samsung S26 Ultra):** na telefonu je vidět jen PJ panel. Lišty, mapa, chat a okna jiných modulů jsou schované; ukážou se jen dialogy a okna, která otevře ťuknutí v panelu (přes celou obrazovku, zavírají se křížkem). Telefon se pozná i otočený na šířku, tablet a počítač zůstávají beze změny.

## Novinky 1.9.1

- **Výroba nestojí mince.** Recepty berou jen suroviny, které jdou koupit, nasbírat nebo najít. U chybějící suroviny okno ukáže, kde ji vzít.
- Neúspěch stojí jen čas, o 5 a víc i suroviny.
- Sběr surovin umí i byliny v okolí (den hledání). Obyčejný Olej platí jako Lampový olej.

## Novinky 1.9.0

- **Frakce:** Stůl, frakce a cechy, svět, kronika a panství jsou nová záložka panelu (potřebuje modul Panství 0.4.0 a novější). PJ už neotvírá druhé okno, hráčům zůstává jejich.
- Záložka Frakce ukáže číslem, kolik věcí čeká na rozhodnutí. V Sezení je na ni zkratka.
- Reputace a „Co se blíží ve světě“ se přestěhovaly z Nástrojů do Frakcí. Bez modulu Panství zůstávají na starém místě.
- Výsledky receptů se v kompendiu najdou i pod přeloženým jménem.

## Novinky 1.8.3

- **Kořist:** nová truhla se jmenuje „Kořist“, prázdná truhla sama zmizí a dvojklik na truhlu otevře okno s kořistí. Hláška o smrti hráčům neukáže jméno cizí postavy. Platí pro moduly Easy Loot 5e a Oh You Dead!.
- **Sběr surovin:** obyčejná krysa už nedává žlázu krysána. Vlajka `world.sber` na kartě bytosti určí sběr ručně (id ze seznamu, nebo „nic“). Skryté jméno se neukáže ani v kartě sběru.

## Novinky 1.8.2

- **Skrytá jména:** hráč vidí v pořadí boje a ve zprávě o iniciativě u cizích postav „Neznámá bytost“. Výjimkou jsou figurky, které mají jméno zobrazené všem. PJ vidí vše jako dřív.

## Novinky 1.8: přehlednější panel
- **Sezení** (dřív Stůl): vlevo je celý obsah večera, vpravo text. Hlavní tlačítko a zápisník „Dořešit po sezení“ zůstávají při čtení na očích.
- Pod otevřenou scénou jsou její části, kliknutím na ně text skočí. Nadpis začínající „Navíc:“ označuje část, kterou jde vynechat, a je barevně odlišený. Sbalená část pod ním se skokem rozbalí.
- Při nahlédnutí na jinou stránku vede nahoře tlačítko zpět do hrané scény.
- **Poznámky:** hledají už při psaní, deník má stránky vlevo a text vpravo. Dnešní příprava se čte jen v Sezení.
- **Nástroje** (dřív Více). U Družiny jsou kroky pro spaní pod sebou.
- Telefon a úzké okno: obsah je pod jedním tlačítkem, další scéna je i pod textem.

## Novinky 1.7.5: náhled
- **Náhled odkazu:** najetí myší na odkaz na deník nebo postavu ukáže text v kartě u myši, v panelu i v běžném deníku.
- Kliknutí v panelu kartu připne a rozečtená stránka zůstane otevřená. Zavře ji Esc, křížek nebo kliknutí vedle. Na telefonu funguje ťuknutí.
- Odkazy uvnitř karty se otevírají v ní, s tlačítkem Zpět. Kartu vidí jen PJ.

## Novinky 1.7.3

- Názvy tlačítek říkají, co se stane (třeba „Posunout čas do rána“, „Potvrdit obchod“, mapa „Jen mně“ a „Všem“).
- V Sezení a mapy je vždy jen jedno z tlačítek Začít sezení a Konec sezení.
- Vypnutý režim telefonu na zařízení zase zapne mapu, pokud ji předtím vypnul panel.
- Telefon: Pokladna a Výroba už nepřetékají z obrazovky.
- Odhalení uprostřed scény (`pozdeji`) umí `playlist: "ticho"` a změnu hudby bez změny mapy.

## Novinky 1.7.2
- „Ukázat hráčům“: vlastní jednoduché okno. Nikdo není zaškrtnutý předem, stránka zůstane vybraným hráčům v deníku a ostatní stránky zůstanou skryté.
- Nadpisy všech deníků mají písmo s českými znaky.

## Novinky 1.7.1

- **Věci do ruky:** stránka z deníku, který má v názvu „do ruky“ (nebo vlajku `world.rupRole = "doruky"`), má v panelu tlačítko „Ukázat hráčům“. U ostatních stránek se nenabízí.

## Novinky 1.7.0

- **Stůl:** nová první záložka. List na stůl z aktuální přípravy, „Minule jste“, tajemství k odškrtnutí, text scén a rezerva. Velké tlačítko **Další scéna** otevře text, přepne hráčům mapu a pustí hudbu. Chybějící mapa nebo hudba nic nezastaví. Neodškrtnutá tajemství se nabídnou v další přípravě.
- **Pravidla:** hledání v českých pravidlech i v domácích pravidlech (deník s vlajkou `world.rupRole = "pravidla"`), tabulka obtížností a seznam „Dořešit po sezení“.
- **Síla boje:** odhad podle rozpočtu 2024 pro skutečný počet postav a jejich úrovně.
- **Kontrola přípravy:** najde mrtvé odkazy, hody bez obtížnosti, chybějící nestvůry a místa, která by viděli hráči. Jen čte.
- **Méně tlačítek:** pět záložek, vše ostatní je pod „Více“.
- **Výroba:** upravené recepty, poznámky už neukazují ceny.

### Jak má vypadat příprava

- Deník s vlajkou `world.rupRole = "prep"`.
- Stránka „List na stůl“. Seznam pod větou s „tajemství“ nebo položky začínající ☐ se berou jako tajemství.
- Stránka „Minule jste“ (nepovinná).
- Scény jsou stránky začínající číslem, třeba „1. Název (40 min)“. Ostatní stránky jsou rezerva.
- Mapa a hudba scény: vlajka stránky `world.rupScena = { scene, playlist, sound }`, `playlist: "ticho"` hudbu vypne. Odhalení uprostřed scény: `pozdeji: { scene, playlist, sound, text }` přidá nad text tlačítko. Bez vlajky platí první odkaz na mapu a playlist v textu.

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

## Co je v Nástrojích

- **Mapy a číslo sezení:** číslo sezení, začátek a konec, rychlé přepínání map.
- **Čas a počasí:** posun času (+10 min, +1 h, +8 h, do rána, +1 den), nové počasí (Simple Weather), makra pro přežití a Opar.
- **Fronty:** hodiny velkého příběhu (jen pro PJ), +1/−1, nové fronty. Nahrazují modul Global Progress Clocks (data se převedou samy).
- **Reputace:** frakce z Nexusu; standardně jen ty, které družina zná, ostatní na tlačítko. Hráči na stránce *Přehled* vidí jen frakce, které družina zná.
- **Pokladna:** příjmy a výdaje družiny, peníze a delerium v batozích, zápis do deníku *Pokladna družiny*.
- **Výroba:** hráči mají vlastní okno Výroba (kladivo na levé liště) a vyrábí sami, výsledek zpracuje PJ automaticky. PJ panel navíc umí sběr surovin z nestvůr. Recepty (běžné, delerium, magické předměty), kontrola surovin, hod nástrojem, spotřeba a vytvoření předmětu.

Všechna data jsou ve vlajkách `world` deníků světa (role `rupRole`), takže zůstanou i po vypnutí modulu.
