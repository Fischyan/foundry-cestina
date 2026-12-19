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
//   note     – jen text pro PJ (rozhodne sám)

const EQ = "dnd5e.equipment24";

export const RANKS = [
  { rank: 1, name: "Útočiště", minLevel: 1, slots: 2, maxDefenders: 4 },
  { rank: 2, name: "Tvrz", minLevel: 5, slots: 4, maxDefenders: 10 },
  { rank: 3, name: "Pevnost", minLevel: 9, slots: 6, maxDefenders: 20 },
  { rank: 4, name: "Panství", minLevel: 13, slots: 8, maxDefenders: 40 }
];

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
      { id: "zasoby", name: "Připravit zásoby", out: { kind: "item", pack: EQ, name: "Rations", czName: "Dávka jídla", qty: "2d6", price: 0.5 } }
    ]
  },
  {
    id: "dilna", name: "Dílna", icon: "fa-screwdriver-wrench", cost: 250, days: 14, upkeep: 2, rank: 1,
    text: "Truhlář a provazník. Vyrábí drobné vybavení a opravuje.",
    orders: [
      { id: "lano", name: "Upléct lano", out: { kind: "item", pack: EQ, name: "Rope", czName: "Lano (15 m)", qty: 2, price: 1 } },
      { id: "bodce", name: "Ukout bodáky", out: { kind: "item", pack: EQ, name: "Caltrops", czName: "Bodáky (pytlík)", qty: 2, price: 1 } },
      { id: "opravy", name: "Opravy pro okolí", out: { kind: "gold", formula: "2d6" } }
    ]
  },
  {
    id: "kovarna", name: "Kovárna", icon: "fa-hammer", cost: 500, days: 21, upkeep: 3, rank: 1,
    text: "Výheň, kovadlina a kovář, který se nebojí práce.",
    orders: [
      { id: "dyka", name: "Ukout dýky", out: { kind: "item", pack: EQ, name: "Dagger", czName: "Dýka", qty: 2, price: 2 } },
      { id: "mec", name: "Ukout dlouhý meč", out: { kind: "item", pack: EQ, name: "Longsword", czName: "Dlouhý meč", qty: 1, price: 15 } },
      { id: "stit", name: "Ukout štít", out: { kind: "item", pack: EQ, name: "Shield", czName: "Štít", qty: 1, price: 10 } },
      { id: "kovani", name: "Kovat pro okolí", out: { kind: "gold", formula: "3d6" } }
    ]
  },
  {
    id: "bylinkarna", name: "Bylinkářská zahrada", icon: "fa-seedling", cost: 250, days: 14, upkeep: 1, rank: 1,
    text: "Záhony léčivých bylin za zdí, chráněné před Oparem.",
    orders: [
      { id: "lektvar", name: "Léčivé lektvary", out: { kind: "item", pack: EQ, name: "Potion of Healing", czName: "Léčivý lektvar", qty: 1, price: 50 } },
      { id: "protijed", name: "Protijedy", out: { kind: "item", pack: EQ, name: "Antitoxin", czName: "Protijed", qty: 2, price: 50 } },
      { id: "byliny", name: "Prodat byliny", out: { kind: "gold", formula: "2d6" } }
    ]
  },
  {
    id: "strazni", name: "Strážnice", icon: "fa-shield-halved", cost: 250, days: 14, upkeep: 2, rank: 1,
    text: "Kavalec, zbrojnice a rozpis hlídek. Se strážnicí se nekrade.",
    passive: { defenderCap: 4, noTheft: true },
    orders: [
      { id: "verbovat", name: "Naverbovat obránce", out: { kind: "defenders", formula: "1d4" } },
      { id: "hlidky", name: "Hlídkovat v okolí", out: { kind: "note", text: "Hlídky zmapovaly okolí. Při příští cestě z/do základny družina nemůže být zaskočena." } }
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
    text: "Utěsněný sklep s kadidlem a mokrými plachtami. Odpočinek v základně nikdy nezvyšuje kontaminaci.",
    orders: [
      { id: "ocista", name: "Očistné kadidlo", out: { kind: "note", text: "Služebnictvo připravilo kadidlo: kdo si v základně dlouze odpočine, sníží kontaminaci o 1." } }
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
    text: "Koně a vozík. Cesty z/do základny jsou o čtvrtinu rychlejší.",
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
      { id: "badat", name: "Bádat", out: { kind: "note", text: "Hráči smí položit jednu otázku o světě, místě nebo nestvůře. Odpověz pravdivě (jako by uspěli v hodu na Pátrání)." } },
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
  { max: 66, id: "kupec", name: "Kupec s nabídkou", text: "Přijel kupec s jedním neobvyklým předmětem. PJ: nabídni běžný kouzelný předmět za tržní cenu, nebo vzácnost z Drakkenheimu." },
  { max: 71, id: "nalez", name: "Nález", text: "Služebnictvo našlo při práci zapomenutou skrýš." },
  { max: 76, id: "vydelek", name: "Dobrý týden", text: "Práce se dařila a něco navíc zbylo." },
  { max: 81, id: "novacek", name: "Nový obyvatel", text: "Do základny přišel někdo, kdo chce zůstat a pomáhat." },
  { max: 86, id: "zlodeji", name: "Zloději", text: "V noci se někdo vloupal do pokladny." },
  { max: 91, id: "spor", name: "Spor služebnictva", text: "Služebnictvo se pohádalo." },
  { max: 96, id: "posel", name: "Posel frakce", text: "Přišel posel frakce, kterou družina zná. PJ: nabídni práci nebo varování." },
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
