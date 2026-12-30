// Říše upíra – Základna družiny: stavby, příkazy a události.
// Vlastní pravidla inspirovaná Bastiony z D&D 2024, zjednodušená pro společnou základnu družiny.
// Ceny jsou v zl a násobí se násobkem kraje, kde základna stojí. Čas: dny herního času.
//
// Druhy výsledků příkazu (out.kind):
//   gold     – formula × násobek kraje přibude do pokladny základny
//   item     – předmět do Skladu základny: {pack, name, czName, qty (číslo nebo vzorec), price}
//   defenders– formula = kolik obránců přibude
//   morale   – +1 nálada
//   intel    – zvěsti: PJ dostane šeptem připomínku a stav front, hráči jen oznámení
//   inspire  – všechny postavy družiny dostanou hrdinskou inspiraci
//   note     – jen text pro PJ (rozhodne sám); přijde jednou, dokud se příkaz nezmění
// Pole pj u stavby = připomínka pro PJ, přijde šeptem při dokončení (věci, které hra sama nehlídá).

const EQ = "dnd5e.equipment24";
/** Tyhle příkazy se provedou jednou a pak čekají na nový. Stavba je nikdy nezačne sama. */
export const JEDNOU = ["defenders", "inspire"];

export const RANKS = [
  { rank: 1, name: "Útočiště", minLevel: 1, slots: 2, maxDefenders: 4 },
  { rank: 2, name: "Tvrz", minLevel: 5, slots: 4, maxDefenders: 10 },
  { rank: 3, name: "Pevnost", minLevel: 9, slots: 6, maxDefenders: 20 },
  { rank: 4, name: "Panství", minLevel: 13, slots: 8, maxDefenders: 40 }
];

/** Druh sídla při založení: co to je za místo a jaká stavba v něm už stojí. */
export const SIDLA = {
  hostinec: { nazev: "Hostinec", ikona: "fa-beer-mug-empty", stavba: "senk" },
  tvrz: { nazev: "Tvrz", ikona: "fa-chess-rook", stavba: "strazni" },
  statek: { nazev: "Statek", ikona: "fa-wheat-awn", stavba: "kuchyne" },
  dvur: { nazev: "Řemeslný dvůr", ikona: "fa-screwdriver-wrench", stavba: "dilna" }
};

export const FACILITIES = [
  {
    id: "ubytovna", name: "Ubytovna", icon: "fa-bed", cost: 100, days: 7, upkeep: 1, rank: 1,
    text: "Lůžka, krb a zamykatelné dveře. Družina tu bezpečně odpočívá; každá ubytovna zvedne strop obránců o 2.",
    passive: { defenderCap: 2 },
    orders: [
      { id: "hoste", name: "Ubytovat poutníky", out: { kind: "gold", formula: "1d6" } }
    ]
  },
  {
    id: "kuchyne", name: "Kuchyně a spižírna", icon: "fa-bowl-food", cost: 100, days: 7, upkeep: 1, rank: 1,
    text: "Teplé jídlo a zásoby na cestu.",
    orders: [
      { id: "zasoby", name: "Připravit zásoby", out: { kind: "item", pack: "world.zbozi-rise-upira", name: "Zásoby (1 den)", czName: "Zásoby (1 den)", qty: "4d6", price: 0.5 } }
    ]
  },
  {
    id: "dilna", name: "Dílna", icon: "fa-screwdriver-wrench", cost: 250, days: 14, upkeep: 2, rank: 1,
    text: "Truhlář a provazník. Vyrábí drobné vybavení a opravuje.",
    orders: [
      { id: "lano", name: "Upléct lano", out: { kind: "item", pack: EQ, name: "Rope", czName: "Lano (15 m)", qty: 4, price: 1 } },
      { id: "bodce", name: "Ukout bodáky", out: { kind: "item", pack: EQ, name: "Caltrops", czName: "Bodáky (pytlík)", qty: 4, price: 1 } },
      { id: "opravy", name: "Opravy pro okolí", out: { kind: "gold", formula: "3d6" } }
    ]
  },
  {
    id: "kovarna", name: "Kovárna", icon: "fa-hammer", cost: 500, days: 21, upkeep: 3, rank: 1,
    text: "Výheň, kovadlina a kovář, který se nebojí práce.",
    orders: [
      { id: "dyka", name: "Ukout dýky", out: { kind: "item", pack: EQ, name: "Dagger", czName: "Dýka", qty: 5, price: 2 } },
      { id: "mec", name: "Ukout dlouhý meč", out: { kind: "item", pack: EQ, name: "Longsword", czName: "Dlouhý meč", qty: 1, price: 15 } },
      { id: "stit", name: "Ukout štít", out: { kind: "item", pack: EQ, name: "Shield", czName: "Štít", qty: 1, price: 10 } },
      { id: "kovani", name: "Kovat pro okolí", out: { kind: "gold", formula: "6d6" } }
    ]
  },
  {
    id: "bylinkarna", name: "Bylinkářská zahrada", icon: "fa-seedling", cost: 250, days: 14, upkeep: 1, rank: 1,
    text: "Záhony léčivých bylin za zdí, chráněné před Oparem.",
    orders: [
      { id: "lektvar", name: "Léčivé lektvary", out: { kind: "item", pack: EQ, name: "Potion of Healing", czName: "Léčivý lektvar", qty: 1, price: 50 } },
      { id: "protijed", name: "Protijedy", out: { kind: "item", pack: EQ, name: "Antitoxin", czName: "Protijed", qty: 1, price: 50 } },
      { id: "byliny", name: "Prodat byliny", out: { kind: "gold", formula: "4d6" } }
    ]
  },
  {
    id: "strazni", name: "Strážnice", icon: "fa-shield-halved", cost: 250, days: 14, upkeep: 2, rank: 1,
    text: "Kavalec, zbrojnice a rozpis hlídek. Se strážnicí se nekrade. Strop obránců je o 4 vyšší, každý obránce stojí 1 zl týdně.",
    passive: { defenderCap: 4, noTheft: true },
    orders: [
      { id: "verbovat", name: "Naverbovat obránce", out: { kind: "defenders", formula: "1d4" } },
      { id: "hlidky", name: "Hlídkovat v okolí", out: { kind: "note", text: "Hlídky znají okolí. Dokud hlídkují, družinu na cestě do základny ani z ní nikdo nezaskočí." } }
    ]
  },
  {
    id: "palisada", name: "Palisáda a brána", icon: "fa-dungeon", cost: 400, days: 21, upkeep: 1, rank: 1,
    text: "Kůly, příkop a pořádná brána. Při útoku se hází o kostku méně.",
    passive: { attackDice: -1 },
    orders: []
  },
  {
    id: "krypt", name: "Úkryt před Oparem", icon: "fa-house-chimney-crack", cost: 300, days: 14, upkeep: 1, rank: 1,
    text: "Utěsněný sklep s kadidlem a mokrými plachtami. Kdo spí v základně, tomu kontaminace neroste. Hlídá to PJ.",
    pj: "Kdo spí v základně, tomu kontaminace neroste. Hra to sama nehlídá, případné zvýšení po odpočinku vrať.",
    orders: [
      { id: "ocista", name: "Očistné kadidlo", out: { kind: "note", text: "Služebnictvo pálí kadidlo. Dokud ho pálí, kdo si v základně dlouze odpočine, sníží kontaminaci o 1. Hra to sama neodečte." } }
    ]
  },
  {
    id: "senk", name: "Šenk", icon: "fa-beer-mug-empty", cost: 300, days: 14, upkeep: 2, rank: 1,
    text: "Pár stolů, sud piva a hodně uší.",
    passive: { moraleGuard: true },
    orders: [
      { id: "obchod", name: "Čepovat", out: { kind: "gold", formula: "2d6*2" } },
      { id: "naslouchat", name: "Naslouchat zvěstem", out: { kind: "intel" } }
    ]
  },
  {
    id: "kaple", name: "Kaple", icon: "fa-place-of-worship", cost: 300, days: 14, upkeep: 1, rank: 1,
    text: "Tichý kout s oltářem. Drží služebnictvo pohromadě.",
    passive: { moraleGuard: true },
    orders: [
      { id: "svetit", name: "Světit vodu", out: { kind: "item", pack: EQ, name: "Holy Water", czName: "Svěcená voda", qty: "1d2", price: 25 } },
      { id: "modlitba", name: "Společná modlitba", out: { kind: "morale" } }
    ]
  },
  {
    id: "staje", name: "Stáje", icon: "fa-horse", cost: 200, days: 14, upkeep: 2, rank: 1,
    text: "Koně a vozík. Cesty do základny a z ní jsou o čtvrtinu rychlejší. Při cestě to započítá PJ.",
    pj: "Cesty do základny a z ní trvají o čtvrtinu kratší dobu. Hra to sama nepočítá, započítej to při cestování.",
    orders: [
      { id: "pujcovat", name: "Půjčovat koně", out: { kind: "gold", formula: "1d6*2" } }
    ]
  },
  {
    id: "laborator", name: "Alchymistická laboratoř", icon: "fa-flask", cost: 500, days: 21, upkeep: 3, rank: 2,
    text: "Křivule, výheň a větrání. Nebezpečná, ale výnosná.",
    orders: [
      { id: "ohen", name: "Alchymistický oheň", out: { kind: "item", pack: EQ, name: "Alchemist's Fire", czName: "Alchymistický oheň", qty: 2, price: 50 } },
      { id: "kyselina", name: "Kyselina", out: { kind: "item", pack: EQ, name: "Acid", czName: "Kyselina (lahvička)", qty: 2, price: 25 } },
      { id: "lektvary", name: "Léčivé lektvary", out: { kind: "item", pack: EQ, name: "Potion of Healing", czName: "Léčivý lektvar", qty: 2, price: 50 } }
    ]
  },
  {
    id: "archiv", name: "Archiv a knihovna", icon: "fa-book", cost: 400, days: 21, upkeep: 1, rank: 2,
    text: "Police, mapy a písař, který umí hledat.",
    orders: [
      { id: "badat", name: "Bádat", out: { kind: "note", text: "Dokud písař bádá, hráči smí jednou týdně položit jednu otázku o světě, místě nebo nestvůře. Odpověz pravdivě (jako by uspěli v hodu na Pátrání)." } },
      { id: "mapy", name: "Kreslit mapy", out: { kind: "gold", formula: "2d6*2" } }
    ]
  },
  {
    id: "zvedove", name: "Síť zvědů", icon: "fa-user-secret", cost: 300, days: 14, upkeep: 2, rank: 2,
    text: "Děti z ulice, převozníci a hostinští, kteří za pár mědáků mluví.",
    orders: [
      { id: "sledovat", name: "Sledovat okolí", out: { kind: "intel" } }
    ]
  },
  {
    id: "cviciste", name: "Cvičiště", icon: "fa-person-running", cost: 250, days: 14, upkeep: 1, rank: 2,
    text: "Terče, panáci a písek.",
    orders: [
      { id: "vycvik", name: "Výcvik družiny", out: { kind: "inspire" } },
      { id: "drill", name: "Výcvik obránců", out: { kind: "defenders", formula: "1" } }
    ]
  },
  {
    id: "obchod", name: "Obchodní sklad", icon: "fa-warehouse", cost: 600, days: 28, upkeep: 3, rank: 2,
    text: "Zboží, váhy a smlouvy s povozníky.",
    orders: [
      { id: "obchodovat", name: "Obchodovat", out: { kind: "gold", formula: "3d6*3" } }
    ]
  }
];

/** Tabulka událostí (d100). Text ve složených závorkách doplní kód. */
export const EVENTS = [
  { max: 50, id: "klid", name: "Klidný týden", text: "Nic zvláštního se nestalo." },
  { max: 56, id: "utok", name: "Útok", text: "Na základnu zaútočili lupiči nebo něco z Oparu." },
  { max: 61, id: "pomoc", name: "Žádost o pomoc", text: "Sousedé prosí o pomoc (ztracené dítě, vlk u stáda, hádka o pole). Pomůže-li družina nebo pošle obránce, nálada +1." },
  { max: 66, id: "kupec", name: "Kupec s nabídkou", text: "Přijel kupec s jedním neobvyklým předmětem.", pj: "Nabídni běžný kouzelný předmět za tržní cenu, nebo vzácnost z Drakkenheimu." },
  { max: 71, id: "nalez", name: "Nález", text: "Služebnictvo našlo při práci zapomenutou skrýš." },
  { max: 76, id: "vydelek", name: "Dobrý týden", text: "Práce se dařila a něco navíc zbylo." },
  { max: 81, id: "novacek", name: "Nový obyvatel", text: "Do základny přišel někdo, kdo chce zůstat a pomáhat." },
  { max: 86, id: "zlodeji", name: "Zloději", text: "V noci se někdo vloupal do pokladny." },
  { max: 91, id: "spor", name: "Spor služebnictva", text: "Služebnictvo se pohádalo." },
  { max: 96, id: "posel", name: "Posel frakce", text: "Přišel posel frakce, kterou družina zná.", pj: "Nabídni práci nebo varování." },
  { max: 100, id: "oslava", name: "Oslava", text: "Služebnictvo slaví (svátek, svatba, narození). Všichni v družině dostanou hrdinskou inspiraci." }
];

/** Náhradní kraje, kdyby na mapě nebyly regiony s vlajkou world.rupKraj. */
export const KRAJE_FALLBACK = {
  E: { nazev: "Elidaen", nasobek: 1 },
  N: { nazev: "Nordlund", nasobek: 1.5 },
  O: { nazev: "Ossway", nasobek: 1.5 },
  S: { nazev: "Sūdhaem", nasobek: 1 },
  T: { nazev: "Talhost", nasobek: 1.25 },
  W: { nazev: "Westemär", nasobek: 2 }
};

export const MORALE = ["Rozpad", "Reptání", "Nespokojenost", "Klid", "Spokojenost", "Nadšení"];

/* ================================================================== */
/* Království (vlastní pravidla inspirovaná správou království z PF2,   */
/* převedená na D&D 5e: kontroly = k20 + dovednost držitele úřadu)     */
/* ================================================================== */

/** Tři ukazatele království. */
export const STATS = {
  hosp: { name: "Hospodářství", icon: "fa-coins" },
  stab: { name: "Stabilita", icon: "fa-shield" },
  vern: { name: "Věrnost", icon: "fa-heart" }
};

/** Úřady: každý patří k ukazateli a používá dovednost držitele (dnd5e klíč). */
export const ROLES = [
  { id: "panovnik", name: "Panovník", stat: "vern", skill: "per", skillName: "Přesvědčování" },
  { id: "veleknez", name: "Velekněz", stat: "vern", skill: "rel", skillName: "Náboženství" },
  { id: "kancler", name: "Kancléř", stat: "hosp", skill: "his", skillName: "Historie" },
  { id: "pokladnik", name: "Pokladník", stat: "hosp", skill: "inv", skillName: "Pátrání" },
  { id: "marsal", name: "Maršál", stat: "stab", skill: "ath", skillName: "Atletika" },
  { id: "vyzvedac", name: "Vyzvědač", stat: "stab", skill: "ste", skillName: "Nenápadnost" }
];

export const RESOURCES = {
  jidlo: "Jídlo",
  drevo: "Dřevo",
  kamen: "Kámen",
  ruda: "Ruda",
  luxus: "Luxus"
};

/** Velikost království podle počtu hexů. so = obtížnost kontrol, roste jen s velikostí. */
export const REALM_SIZES = [
  { min: 0, name: "Panství", maxActs: 2, claims: 2, so: 11 },
  { min: 10, name: "Hrabství", maxActs: 3, claims: 2, so: 13 },
  { min: 25, name: "Vévodství", maxActs: 4, claims: 3, so: 15 },
  { min: 50, name: "Království", maxActs: 5, claims: 3, so: 17 }
];

/** Terén hexu: co dává sám o sobě a jaká vylepšení na něm jdou. */
export const TERRAIN = {
  pole: { name: "Pole a pastviny", res: { jidlo: 1 }, imp: ["farma", "cesta", "vez"] },
  les: { name: "Les", res: { drevo: 1 }, imp: ["pila", "farma", "cesta", "vez"] },
  kopce: { name: "Kopce", res: { kamen: 1 }, imp: ["lom", "dul", "farma", "cesta", "vez"] },
  hory: { name: "Hory", res: { ruda: 1 }, imp: ["dul", "lom", "vez"] },
  bazina: { name: "Bažina", res: {}, imp: ["cesta", "vez"] },
  reka: { name: "Řeka a pobřeží", res: { jidlo: 1 }, imp: ["farma", "cesta", "vez"] },
  pustina: { name: "Pustina (Opar)", res: {}, imp: ["vez"] }
};

/** Vylepšení hexu. cost = zl (× násobek kraje) + suroviny. */
export const IMPROVEMENTS = {
  farma: { name: "Statek", cost: 20, mat: { drevo: 1 }, res: { jidlo: 2 }, text: "+2 jídlo za tah" },
  pila: { name: "Pila", cost: 20, mat: {}, res: { drevo: 2 }, text: "+2 dřevo za tah" },
  lom: { name: "Lom", cost: 30, mat: { drevo: 1 }, res: { kamen: 2 }, text: "+2 kámen za tah" },
  dul: { name: "Důl", cost: 40, mat: { drevo: 2 }, res: { ruda: 2 }, text: "+2 ruda za tah" },
  cesta: { name: "Cesta", cost: 20, mat: { kamen: 1 }, gold: 2, text: "+2 zl za tah, každé 4 cesty +1 Hospodářství (nejvýš +3)" },
  vez: { name: "Strážní věž", cost: 30, mat: { kamen: 1, drevo: 1 }, stat: { stab: 1 }, text: "+1 Stabilita (nejvýš +2 ze všech věží)" }
};

/** Velikost osady podle počtu budov. */
export const SETTLEMENT_SIZES = [
  { min: 0, name: "Ves", slots: 4, food: 1 },
  { min: 4, name: "Městečko", slots: 8, food: 2 },
  { min: 8, name: "Město", slots: 14, food: 3 },
  { min: 14, name: "Velkoměsto", slots: 24, food: 4 }
];

/** Budovy v osadách. stat = bonus k ukazateli (budovy dohromady nejvýš +4 na ukazatel), gold/res = za tah, unrest = snížení neklidu za tah. */
export const BUILDINGS = [
  { id: "domy", name: "Domy", cost: 10, mat: { drevo: 1 }, days: 7, text: "Lidé potřebují kde bydlet. +1 zl za tah.", gold: 1 },
  { id: "mlyn", name: "Mlýn", cost: 30, mat: { drevo: 2 }, days: 14, res: { jidlo: 2 }, text: "+2 jídlo za tah." },
  { id: "trziste", name: "Tržiště", cost: 50, mat: { drevo: 2 }, days: 14, stat: { hosp: 1 }, gold: 4, text: "+1 Hospodářství, +4 zl za tah." },
  { id: "hostinec", name: "Hostinec", cost: 40, mat: { drevo: 2 }, days: 14, stat: { vern: 1 }, gold: 2, text: "+1 Věrnost, +2 zl za tah." },
  { id: "chram", name: "Chrám", cost: 80, mat: { kamen: 3 }, days: 28, stat: { vern: 1 }, unrest: 1, text: "+1 Věrnost, neklid −1 za tah." },
  { id: "kasarna", name: "Kasárna", cost: 60, mat: { drevo: 2, kamen: 1 }, days: 21, stat: { stab: 1 }, text: "+1 Stabilita. Vojsko: +2 k obraně proti banditům a může zahnat nestvůru." },
  { id: "hradby", name: "Hradby", cost: 100, mat: { kamen: 4 }, days: 28, stat: { stab: 1 }, text: "+1 Stabilita. Bandité ukradnou nejvýš polovinu." },
  { id: "radnice", name: "Radnice", cost: 60, mat: { drevo: 1, kamen: 2 }, days: 21, stat: { hosp: 1, stab: 1 }, once: true, text: "+1 Hospodářství, +1 Stabilita. Jedna na osadu." },
  { id: "kovarna", name: "Kovárna", cost: 40, mat: { kamen: 1 }, days: 14, convert: { ruda: 1, gold: 6 }, text: "Spotřebuje 1 rudu a vydělá 6 zl za tah." },
  { id: "dilny", name: "Řemeslnické dílny", cost: 50, mat: { drevo: 2 }, days: 14, convert: { drevo: 1, luxus: 1 }, text: "Z 1 dřeva udělá 1 luxusní zboží za tah." },
  { id: "spital", name: "Špitál", cost: 60, mat: { kamen: 2 }, days: 21, stat: { vern: 1 }, text: "+1 Věrnost." },
  { id: "skola", name: "Škola a písárna", cost: 60, mat: { drevo: 1, kamen: 1 }, days: 21, stat: { hosp: 1 }, text: "+1 Hospodářství." },
  { id: "pristav", name: "Přístaviště", cost: 60, mat: { drevo: 3 }, days: 21, gold: 5, teren: "reka", text: "+5 zl za tah. Jen pro osadu u řeky nebo moře." },
  { id: "strazni", name: "Strážnice", cost: 40, mat: { drevo: 1, kamen: 1 }, days: 14, stat: { stab: 1 }, text: "+1 Stabilita." },
  { id: "palac", name: "Palác", cost: 200, mat: { kamen: 6, luxus: 2 }, days: 56, stat: { vern: 2 }, once: true, minSize: 2, text: "+2 Věrnost. Jen ve Městě a větším." }
];

/** Činnosti, které družina naplánuje na příští tah království. */
export const ACTIVITIES = [
  { id: "slavnosti", name: "Uspořádat slavnosti", stat: "vern", cost: 20, mat: { luxus: 1 }, text: "Úspěch: neklid −2. Neúspěch: peníze přijdou vniveč." },
  { id: "dane", name: "Vybrat zvláštní daně", stat: "hosp", cost: 0, text: "Úspěch: +2 zl za každý hex krát násobek kraje. Neklid +1 vždy." },
  { id: "nepokoje", name: "Potlačit nepokoje", stat: "stab", cost: 10, text: "Úspěch: neklid −1k4. Kritický neúspěch: neklid +1." },
  { id: "diplomacie", name: "Vyslat posla k frakci", stat: "vern", cost: 15, faction: true, text: "Úspěch: pověst u frakce +1. Kritický neúspěch: −1. Ke stejné frakci jen jednou za tah a za jedno volno nejvýš +1." },
  { id: "obchod", name: "Obchodní výprava", stat: "hosp", cost: 20, text: "Úspěch: prodá všechen luxus po 10 zl a přebytky ostatních surovin po 2 zl. Od každé nechá aspoň 5 a jídlo na další měsíc." },
  { id: "hlidky", name: "Hlídky proti hrozbě", stat: "stab", cost: 10, text: "Úspěch: PJ prozradí jednu hrozbu, která se blíží. +2 k obraně proti příštím banditům nebo nestvůře." },
  { id: "osidlit", name: "Přivést osadníky", stat: "vern", cost: 30, text: "Úspěch: v náhodné osadě, kde je místo, vyrostou Domy zdarma." }
];

/** Události království (k100), jednou za tah. */
export const REALM_EVENTS = [
  { max: 40, id: "klid", name: "Klidný měsíc", text: "Země žije svým životem." },
  { max: 48, id: "uroda", name: "Bohatá úroda", text: "Pole se letos vydařila. Jídlo +1k4+2." },
  { max: 54, id: "trh", name: "Výroční trh", text: "Do země se sjeli kupci. +2k6 zl." },
  { max: 60, id: "poutnici", name: "Uprchlíci", text: "Z okolí přicházejí lidé, kteří utekli před Oparem. Přijmout je (jídlo −2, Domy zdarma v hlavní osadě), nebo odmítnout (neklid +1)?", pj: "Nech hráče rozhodnout." },
  { max: 67, id: "bandite", name: "Bandité", text: "Na cestách řádí bandité." },
  { max: 72, id: "nestvura", name: "Nestvůra", text: "V zemi se objevila nestvůra." },
  { max: 77, id: "spor", name: "Spor šlechticů", text: "Dva vlivní poddaní se hádají o hranice." },
  { max: 82, id: "nemoc", name: "Nemoc", text: "Ve vsi se šíří horečka." },
  { max: 87, id: "posel", name: "Posel frakce", text: "Frakce z okolí posílá posla: nabízí spojenectví, nebo hrozí.", pj: "Vyber frakci podle kraje." },
  { max: 92, id: "neura", name: "Neúroda", text: "Sucho nebo plíseň zničily část úrody. Jídlo −1k4." },
  { max: 96, id: "objev", name: "Objev", text: "Lovci nebo horníci narazili na něco cenného. +1k4 rudy nebo luxusu." },
  { max: 100, id: "svatek", name: "Svátek", text: "Lid slaví a chválí své pány. Neklid −1, družina má hrdinskou inspiraci." }
];
