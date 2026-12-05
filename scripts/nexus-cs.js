// Čeština pro okna modulu Augur: Nexus (modul nemá vlastní překlady, texty má natvrdo v angličtině).
// Překládá jen viditelné texty a popisky v oknech s třídou .augur-nexus / .augur-fantasy.
// Uživatelský obsah (editory, vstupní pole, texty deníků) nechává být.

const EXACT = {
  // Obchod
  "Trading Inventory": "Obchodní inventář",
  "Characters": "Postavy",
  "Vehicles": "Vozidla",
  "Dependents": "Další aktéři",
  "Purchases arrive here and sold items leave from here. You can also drop an owned Actor.": "Sem dorazí nákupy a odsud odchází prodané věci. Můžeš sem přetáhnout i vlastního aktéra.",
  "Choose an inventory": "Vyber inventář",
  "Pay and Receive Money With": "Platit a přijímat peníze z",
  "Prices reflect local and regional market conditions.": "Ceny odrážejí místní a regionální poměry na trhu.",
  "Your Inventory": "Tvůj inventář",
  "Click to offer one · Shift-click the whole stack": "Kliknutím nabídneš 1 kus · Shift+klik celý balík",
  "Equipped items are hidden. Unequip them to offer them for sale.": "Vybavené předměty jsou skryté. Když je chceš prodat, nejdřív je sundej.",
  "Choose a trading inventory to see its physical items.": "Vyber obchodní inventář a uvidíš jeho předměty.",
  "Shop Inventory": "Zboží obchodu",
  "Click to buy one · Shift-click the whole stack": "Kliknutím koupíš 1 kus · Shift+klik celý balík",
  "Buy local exports at their source price. Towns and cities pay more for goods their trade network cannot supply.": "Místní zboží koupíš za cenu u zdroje. Města platí víc za zboží, které jejich obchodní síť nedodá.",
  "Buying": "Nákup",
  "Selling": "Prodej",
  "Even trade": "Vyrovnaný obchod",
  "Complete Trade": "Dokončit obchod",
  "Choose an eligible wallet.": "Vyber platnou peněženku.",
  "Leave Shop": "Odejít z obchodu",
  "Choose trading inventory": "Vyber obchodní inventář",
  "Change wallet": "Změnit peněženku",
  "Open Shop Details and Connections": "Podrobnosti a vazby obchodu",
  "Configure Shop": "Nastavit obchod",
  "Stock": "Zboží",
  "Journal": "Deník",
  "Open Shop": "Otevřít obchod",
  "Drop actors, items, journals, or Nexus places to connect them.": "Přetáhni sem aktéry, předměty, deníky nebo místa Nexusu a propojíš je.",
  "Shop dossier tabs": "Karty obchodu",
  "Shop actions": "Akce obchodu",
  "Shop stock preview": "Náhled zboží",
  "Shop connections": "Vazby obchodu",
  "Marketplace": "Tržiště",
  "Shop": "Obchod",
  "Trade Lot": "Obchodní náklad",
  "This market buys trade goods only.": "Tento trh vykupuje jen obchodní zboží.",
  "This market does not buy cargo from travelers.": "Tento trh od cestujících náklad nevykupuje.",
  "Produced here and sold at its source price.": "Vyrábí se tady, prodává se za cenu u zdroje.",
  "Imported from beyond this trade network.": "Dovezeno z jiné obchodní sítě.",
  "This shop is not selling items to players.": "Tento obchod hráčům nic neprodává.",
  "This shop is not buying items from players.": "Tento obchod od hráčů nic nevykupuje.",

  // Spisy (postavy, místa, frakce)
  "Profile": "Profil",
  "Edit": "Upravit",
  "Personality": "Povaha",
  "Beliefs": "Přesvědčení",
  "Change": "Změna",
  "World Ties": "Vazby ve světě",
  "Factions": "Frakce",
  "People": "Lidé",
  "Places": "Místa",
  "Lives In": "Žije v",
  "Acquaintance": "Známý",
  "Faction Member": "Člen frakce",
  "Faction Leader": "Vůdce frakce",
  "Member": "Člen",
  "Leader": "Vůdce",
  "Agent": "Agent",
  "Lord": "Pán",
  "Visible to players (Global)": "Viditelné pro hráče (globálně)",
  "Hidden from players (Global)": "Skryté před hráči (globálně)",
  "Hidden from players": "Skryté před hráči",
  "Hidden from players (global default)": "Skryté před hráči (výchozí)",
  "Object hidden from players": "Objekt je skrytý před hráči",
  "Link Actor": "Propojit aktéra",
  "Link Scene": "Propojit scénu",
  "Connections": "Vazby",
  "Chronicle": "Kronika",
  "Compact dossier": "Zkrácený spis",
  "Dossier options": "Možnosti spisu",
  "Current Thread": "Aktuální nitka",
  "State": "Stav",
  "Readiness": "Připravenost",
  "Pressure": "Tlak",
  "Opportunity": "Příležitost",
  "Secret": "Tajemství",
  "Open Settlement Dossier": "Otevřít spis sídla",
  "← Back": "← Zpět",
  "Return to start": "Zpět na začátek",
  "Fit": "Přizpůsobit",
  "Graph": "Graf",
  "List": "Seznam",
  "Located At": "Nachází se v",
  "Ruler": "Vládce",
  "Seat of": "Sídlo",
  "Ruled by": "Vládne",
  "Contains": "Obsahuje",
  "Selected Place": "Vybrané místo",
  "Explore connections": "Prozkoumat vazby",
  "Open dossier ↗": "Otevřít spis ↗",
  "⋯ Connection actions": "⋯ Akce vazby",
  "Connection actions": "Akce vazby",
  "Object and connection actions": "Akce objektu a vazby",
  "New": "Nový",
  "Owned by": "Vlastník",
  "No faction controls this place": "Toto místo neovládá žádná frakce",
  "Notable People": "Významné osoby",
  "Economy": "Hospodářství",
  "Trade position": "Obchodní postavení",
  "Manage trade network": "Spravovat obchodní síť",
  "Drop a Location here": "Sem přetáhni místo",
  "No trade goods recorded.": "Žádné obchodní zboží.",
  "Establishments": "Podniky",
  "Parent organization": "Nadřazená organizace",
  "Seat of power": "Sídlo moci",
  "Members": "Členové",
  "Holdings": "Državy",
  "Established Holding": "Stálá država",
  "Linked Place": "Propojené místo",
  "Diplomacy": "Diplomacie",
  "Related Organization": "Spřízněná organizace",
  "Us": "My",
  "Them": "Oni",
  "Society": "Společnost",
  "Purpose": "Smysl",
  "The World": "Svět",
  "Location Owner": "Vlastník místa",
  "Independent": "Nezávislé",
  "No faction owner": "Bez frakce",
  "Favorable": "Příznivý",
  "Deeply Favorable": "Velmi příznivý",
  "Unfavorable": "Nepříznivý",
  "Deeply Unfavorable": "Velmi nepříznivý",
  "Hostile": "Nepřátelský",
  "Wary": "Ostražitý",
  "Neutral": "Neutrální",
  "Ally": "Spojenec",
  "Rival": "Soupeř",
  "Family": "Rodina",
  "Affiliation": "Příslušnost",
  "NPCs, factions, ships, locations, and sites can be dragged here to create connections.": "Sem přetáhni postavy, frakce, lodě, místa a lokace a vytvoříš vazby.",
  "NPCs can be dragged here to make them notable people.": "Přetáhni sem postavu a stane se významnou osobou.",
  "Places and Ships can be dragged here to make them faction holdings.": "Přetáhni sem místa nebo lodě a stanou se državami frakce.",
  "Right-drag to pan · Scroll to zoom · Double-click an object to explore its connections · Drag headers to arrange · Drop objects here to connect them.": "Pravým tahem posuneš · kolečkem přiblížíš · dvojklikem prozkoumáš vazby · záhlaví lze přesouvat · přetažením objektů je propojíš.",
  "Connection views and filters": "Zobrazení a filtry vazeb",
  "Connection categories": "Kategorie vazeb",
  "Find connections…": "Hledat vazby…",
  "Find connections": "Hledat vazby",
  "Zoom out": "Oddálit",
  "Zoom in": "Přiblížit",
  "Connections display": "Zobrazení vazeb",
  "Organizations": "Organizace",
  "Ownership and leadership": "Vlastnictví a vedení",
  "Add resident": "Přidat obyvatele",
  "Add faction member": "Přidat člena frakce",
  "Includes the leader": "Včetně vůdce",
  "Faction leader": "Vůdce frakce",
  "Person dossier tabs": "Karty spisu osoby",
  "Location dossier tabs": "Karty spisu místa",
  "Organization dossier tabs": "Karty spisu organizace",
  "Location connections": "Vazby místa",
  "Connection explorer controls": "Ovládání průzkumníka vazeb",
  "Create something at this Location": "Vytvořit něco na tomto místě",
  "Location visibility and Scene": "Viditelnost místa a scéna",
  "Person visibility and linked Actor": "Viditelnost osoby a propojený aktér",
  "World ties; scroll for all connections": "Vazby ve světě; posuň pro všechny",
  "Reroll Current Thread": "Znovu vylosovat nitku",

  // Typy míst
  "City - Settlement": "Město – sídlo",
  "Town - Settlement": "Městečko – sídlo",
  "Village - Settlement": "Vesnice – sídlo",
  "Logging Camp - Resource Site": "Dřevařský tábor – zdroj",
  "Clay Pit - Resource Site": "Hliniště – zdroj",
  "Mine - Resource Site": "Důl – zdroj",
  "Castle - Fortification": "Hrad – opevnění",
  "Stronghold - Fortification": "Pevnost – opevnění",

  // Postranní panel Nexusu
  "Nexus Scene": "Scéna Nexusu",
  "Go To Nexus": "Přejít do Nexusu",
  "Sites": "Lokace",
  "Journals": "Deníky",
  "Quests": "Úkoly",
  "Ships": "Lodě",
  "Player": "Hráč",
  "Scene": "Scéna",
  "Show all": "Zobrazit vše",
  "New Root Scene": "Nová kořenová scéna",
  "No scenes, sites, locations, or shops have been created yet.": "Zatím tu nejsou žádné scény, lokace, místa ani obchody.",
  "Open Campaign Nexus": "Otevřít Nexus kampaně",
  "Quests and pursuits": "Úkoly a cíle",
  "Set the current scene as the Nexus scene": "Nastavit aktuální scénu jako scénu Nexusu",
  "Nexus Settings": "Nastavení Nexusu",
  "Return to the parent scene": "Zpět na nadřazenou scénu",
  "Open Sites tool": "Otevřít nástroj lokací",
  "Open the Nexus scene": "Otevřít scénu Nexusu",
  "Nexus browser section": "Sekce prohlížeče Nexusu",
  "Search scenes, sites, locations, and shops": "Hledat scény, lokace, místa a obchody",
  "Clear search": "Vymazat hledání",
  "Group direct locations by organization": "Seskupit místa podle organizací",
  "Focus on current branch": "Zaměřit na aktuální větev",
  "Collapse all scenes": "Sbalit všechny scény",
  "Scene options": "Možnosti scény",
  "Open scene": "Otevřít scénu",
  "Show connections": "Zobrazit vazby",
  "Toggle nested places": "Přepnout vnořená místa",
  "Location options": "Možnosti místa",
  "Shop options": "Možnosti obchodu",
  "Open location scene": "Otevřít scénu místa",
  "Show icons": "Zobrazit ikony",
  "Include ordinary scenes and hidden entries": "Zahrnout běžné scény a skryté položky",
  "Show all scenes": "Zobrazit všechny scény",
  "About the focused Nexus view": "O zaměřeném zobrazení Nexusu",
  "Create a new root scene": "Vytvořit novou kořenovou scénu",

  // Povahové rysy
  "Kind": "Laskavý", "Just": "Spravedlivý", "Diligent": "Pracovitý", "Ambitious": "Ctižádostivý",
  "Gregarious": "Družný", "Arrogant": "Arogantní", "Paranoid": "Podezíravý", "Patient": "Trpělivý",
  "Cynical": "Cynický", "Calm": "Klidný", "Stubborn": "Tvrdohlavý", "Brave": "Statečný",
  "Generous": "Štědrý", "Wrathful": "Hněvivý", "Deceitful": "Prolhaný", "Shy": "Plachý",
  "Honest": "Poctivý", "Greedy": "Chamtivý"
};

// Obchodní zboží tržišť (katalog Nexusu)
Object.assign(EXACT, {
  "Wheat": "Pšenice", "Rice": "Rýže", "Orchard Produce": "Ovoce ze sadů", "Preserved Fish": "Nakládané ryby",
  "Cheese": "Sýr", "Salt": "Sůl", "Wool": "Vlna", "Hides": "Kůže", "Lumber": "Řezivo", "Charcoal": "Dřevěné uhlí",
  "Furs": "Kožešiny", "Coal": "Uhlí", "Copper Ore": "Měděná ruda", "Iron Ore": "Železná ruda", "Clay": "Hlína",
  "Iron Ingots": "Železné ingoty", "Copper Ingots": "Měděné ingoty", "Bricks": "Cihly", "Pottery": "Keramika",
  "Cloth Bolts": "Štůčky látky", "Tools": "Nářadí", "Leather Goods": "Kožené zboží", "Dyes": "Barviva", "Ale": "Pivo",
  "Wine": "Víno", "Spices": "Koření", "Silk": "Hedvábí", "Tobacco": "Tabák", "Water": "Voda", "Provisions": "Potraviny",
  "Luxury Goods": "Luxusní zboží", "Medical Supplies": "Léčivé zásoby"
});

// Přesvědčení (ideologie)
Object.assign(EXACT, {
  "Authority": "Autorita", "What legitimizes rule?": "Co ospravedlňuje vládu?",
  "How should inherited customs be treated?": "Jak zacházet se zděděnými zvyky?",
  "What does the individual owe society?": "Co dluží jednotlivec společnosti?",
  "Wealth": "Bohatství", "What is wealth for?": "K čemu je bohatství?",
  "How should land, nature, and resources be treated?": "Jak zacházet se zemí, přírodou a zdroji?",
  "Knowledge": "Vědění", "Who should control important knowledge?": "Kdo má mít v rukou důležité vědění?",
  "Conflict": "Konflikt", "How is security best achieved?": "Jak nejlépe zajistit bezpečí?",
  "What matters when existence is threatened?": "Na čem záleží, když jde o holé přežití?",
  "Established Order": "Zavedený řád",
  "Legitimate authority comes from recognized institutions, inherited obligations, and established rank.": "Oprávněná moc pochází z uznaných institucí, zděděných závazků a zavedeného postavení.",
  "They accept authority rooted in recognized institutions, inherited obligations, and established rank.": "Uznává moc, která stojí na uznaných institucích, zděděných závazcích a zavedeném postavení.",
  "Earned Authority": "Zasloužená autorita",
  "Leadership must be justified through ability, service, or achievement.": "Vedení se musí obhájit schopnostmi, službou nebo činy.",
  "They believe leaders must prove themselves through ability, service, or achievement.": "Věří, že vůdce se musí osvědčit schopnostmi, službou nebo činy.",
  "Sacred Tradition": "Posvátná tradice",
  "Inherited laws and customs carry the wisdom and authority of earlier generations.": "Zděděné zákony a zvyky nesou moudrost a autoritu předků.",
  "They trust inherited laws and customs to carry the wisdom of earlier generations.": "Důvěřuje zděděným zákonům a zvykům, v nichž je moudrost předků.",
  "Relentless Progress": "Neúprosný pokrok",
  "Old limits should be overcome through discovery, reform, or invention.": "Staré hranice je třeba překonat objevy, reformami a vynálezy.",
  "They seek to overcome old limits through discovery, reform, or invention.": "Snaží se překonat staré hranice objevy, reformami a vynálezy.",
  "Collective Duty": "Společná povinnost",
  "Individuals owe service and sacrifice to the greater community.": "Jednotlivec dluží službu a oběť celému společenství.",
  "They believe they owe service and sacrifice to the greater community.": "Věří, že dluží službu a oběť celému společenství.",
  "Personal Liberty": "Osobní svoboda",
  "Individuals must be free to choose their own lives and loyalties.": "Každý musí mít svobodu volit si život a věrnost.",
  "They insist on the freedom to choose their own life and loyalties.": "Trvá na svobodě volit si život a věrnost.",
  "Prosperity Is Virtue": "Blahobyt je ctnost",
  "Wealth, enterprise, and material success are signs of strength.": "Bohatství, podnikavost a hmotný úspěch jsou známkou síly.",
  "They see wealth, enterprise, and material success as signs of strength.": "Bohatství, podnikavost a hmotný úspěch považuje za známku síly.",
  "Shared Plenty": "Sdílená hojnost",
  "Resources should sustain the community rather than enrich a privileged few.": "Zdroje mají živit společenství, ne obohacovat pár vyvolených.",
  "They believe resources should sustain the community rather than enrich a privileged few.": "Věří, že zdroje mají živit společenství, ne obohacovat pár vyvolených.",
  "Stewardship": "Správcovství",
  "Power carries responsibility for the people, land, and worlds under one's care.": "Moc nese odpovědnost za lidi a zemi, které má člověk ve správě.",
  "They feel responsible for the people, land, and worlds placed in their care.": "Cítí odpovědnost za lidi a zemi, které má ve správě.",
  "Dominion": "Panství",
  "Nature, territory, and resources exist to be mastered and put to use.": "Příroda, území a zdroje jsou tu od toho, aby se ovládly a využily.",
  "They believe nature, territory, and resources exist to be mastered and put to use.": "Věří, že příroda, území a zdroje jsou tu od toho, aby se ovládly a využily.",
  "Open Knowledge": "Otevřené vědění",
  "Discovery becomes valuable when it is shared.": "Objev má cenu, teprve když se sdílí.",
  "They believe discoveries become valuable when shared with others.": "Věří, že objev má cenu, teprve když se sdílí.",
  "Guarded Knowledge": "Střežené vědění",
  "Dangerous or powerful knowledge belongs only in responsible hands.": "Nebezpečné či mocné vědění patří jen do odpovědných rukou.",
  "They believe dangerous or powerful knowledge should remain in responsible hands.": "Věří, že nebezpečné či mocné vědění má zůstat v odpovědných rukou.",
  "Martial Honor": "Válečnická čest",
  "Courage, discipline, and strength of arms are worthy and necessary.": "Odvaha, kázeň a síla zbraní jsou ctihodné i nutné.",
  "They prize courage, discipline, and strength of arms as worthy and necessary.": "Cení si odvahy, kázně a síly zbraní jako ctihodných a nutných.",
  "Peace Through Accord": "Mír skrze dohodu",
  "Lasting security comes through diplomacy, compromise, and mutual obligation.": "Trvalé bezpečí přináší diplomacie, kompromis a vzájemné závazky.",
  "They seek lasting security through diplomacy, compromise, and mutual obligation.": "Hledá trvalé bezpečí v diplomacii, kompromisu a vzájemných závazcích.",
  "Transcendent Purpose": "Vyšší poslání",
  "Life must serve a calling greater than comfort, wealth, or survival.": "Život musí sloužit poslání vyššímu než pohodlí, bohatství či přežití.",
  "They believe their life must serve a calling greater than comfort, wealth, or survival.": "Věří, že jeho život musí sloužit poslání vyššímu než pohodlí, bohatství či přežití.",
  "Survival Above Principle": "Přežití nad zásady",
  "Principles are meaningless if the faction does not endure.": "Zásady nemají smysl, pokud frakce nepřežije.",
  "They will set principle aside when necessary to survive.": "Když jde o přežití, zásady odloží stranou."
});

const OPINION = {
  "Deeply Favorable": "Velmi příznivý", "Favorable": "Příznivý", "Neutral": "Neutrální", "Wary": "Ostražitý",
  "Unfavorable": "Nepříznivý", "Deeply Unfavorable": "Velmi nepříznivý", "Hostile": "Nepřátelský", "Deeply Hostile": "Velmi nepřátelský"
};
const OP = Object.keys(OPINION).join("|");
const plural = (n, one, few, many) => {
  const x = Math.abs(Number(n));
  return x === 1 ? one : (x >= 2 && x <= 4) ? few : many;
};

const RULES = [
  [/^(\d+) items?$/, (m, n) => `${n} ${plural(n, "předmět", "předměty", "předmětů")}`],
  [/^(\d+) immediate connections?$/, (m, n) => `${n} ${plural(n, "přímá vazba", "přímé vazby", "přímých vazeb")}`],
  [/^(\d+) connections?$/, (m, n) => `${n} ${plural(n, "vazba", "vazby", "vazeb")}`],
  [/^All \((\d+)\)$/, (m, n) => `Vše (${n})`],
  [/^Buy one (.+) for (.+)$/, (m, a, b) => `Koupit 1× ${a} za ${b}`],
  [/^Sell one (.+) for (.+)$/, (m, a, b) => `Prodat 1× ${a} za ${b}`],
  [/^(.+), quantity (\d+)$/, (m, a, n) => `${a}, množství ${n}`],
  [/^(.+) · Treasury (.+)$/, (m, a, b) => `${a} · pokladna ${b}`],
  [/^Location Owner · (.+)$/, (m, a) => `Vlastník místa · ${a}`],
  [/^Location Owner — (.+)$/, (m, a) => `Vlastník místa — ${a}`],
  [/^Governed by (.+)$/, (m, a) => `Spravuje: ${a}`],
  [/^Owns (.+)\.$/, (m, a) => `Vlastní: ${a}.`],
  [/^Lives in (.+) while owning (.+)\.$/, (m, a, b) => `Žije v místě ${a} a vlastní ${b}.`],
  [/^Acts on behalf of (.+)\.$/, (m, a) => `Jedná jménem: ${a}.`],
  [/^Connection actions for (.+)$/, (m, a) => `Akce vazby: ${a}`],
  [/^Actions for (.+)$/, (m, a) => `Akce: ${a}`],
  [/^Open (.+)$/, (m, a) => `Otevřít: ${a}`],
  [/^Drag (.+)$/, (m, a) => `Přetáhnout: ${a}`],
  [/^Help: (.+)$/, (m, a) => `Nápověda: ${a}`],
  [/^(.+)'s opinion of this organization$/, (m, a) => `Názor na tuto organizaci: ${a}`],
  [/^(\d+) of (\d+) revealed — Player visibility options$/, (m, a, b) => `Odhaleno ${a} z ${b} — viditelnost pro hráče`],
  [/^(.+) — Hidden from players \(global default\) — (Click or right-click for player visibility options|Player visibility options)$/, (m, a) => `${a} — skryté před hráči (výchozí) — nastavit viditelnost`],
  [/^Why is this opinion ([+-]?\d+)\?$/, (m, a) => `Proč je názor ${a}?`],
  [new RegExp(`^(Our view: )?([+-]?\\d+) (${OP})(.*)$`), (m, our, n, op, rest) =>
    `${our ? "Náš pohled: " : ""}${n} ${OPINION[op]}${rest.replace(/[—;] [Ss]how opinion breakdown/, "— rozpis názoru")}`],
  [/^Show opinion breakdown$/, () => "Rozpis názoru"]
];

const CURRENCY = { gp: "zl", sp: "st", cp: "md", pp: "pl", ep: "el" };
const fixCurrency = s => s.replace(/(\d[\d\s.,]*)\s?(gp|sp|cp|pp|ep)\b/g, (m, n, c) => `${n.trimEnd()} ${CURRENCY[c]}`);

function translate(value) {
  if (!value || !/[A-Za-z]/.test(value)) return value;
  const t = value.trim();
  if (!t) return value;
  let out = EXACT[t];
  if (out === undefined) {
    for (const [re, fn] of RULES) {
      const m = t.match(re);
      if (m) { out = fn(...m); break; }
    }
  }
  const result = out === undefined ? value : value.replace(t, out);
  return fixCurrency(result);
}

const ROOT = ".augur-nexus, .augur-fantasy";
const SKIP = "input, textarea, select, [contenteditable], .ProseMirror, .editor-content, .journal-page-content, .prosemirror";
const ATTRS = ["title", "placeholder", "aria-label", "data-tooltip"];

function translateNode(node) {
  if (node.nodeType === Node.TEXT_NODE) {
    const parent = node.parentElement;
    if (!parent || !parent.closest(ROOT) || parent.closest(SKIP)) return;
    const next = translate(node.nodeValue);
    if (next !== node.nodeValue) node.nodeValue = next;
    return;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return;
  const el = node;
  if (!el.closest(ROOT) && !el.querySelector?.(ROOT)) return;
  const scope = el.closest(ROOT) ? [el] : Array.from(el.querySelectorAll(ROOT));
  for (const root of scope) {
    if (root.closest(SKIP)) continue;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = walker.nextNode())) {
      if (n.parentElement?.closest(SKIP)) continue;
      const next = translate(n.nodeValue);
      if (next !== n.nodeValue) n.nodeValue = next;
    }
    const els = [root, ...root.querySelectorAll("[title], [placeholder], [aria-label], [data-tooltip]")];
    for (const e of els) translateAttrs(e);
  }
}

function translateAttrs(e) {
  for (const a of ATTRS) {
    const v = e.getAttribute?.(a);
    if (!v || v.includes("<")) continue;
    const next = translate(v);
    if (next !== v) e.setAttribute(a, next);
  }
}

function start() {
  if (window.cestinaNexusObserver) return;
  if (game.i18n.lang !== "cs" || !game.modules.get("augur-nexus")?.active) return;
  translateNode(document.body);
  const observer = new MutationObserver(records => {
    for (const r of records) {
      if (r.type === "childList") r.addedNodes.forEach(translateNode);
      else if (r.type === "characterData") translateNode(r.target);
      else if (r.type === "attributes" && r.target.closest?.(ROOT)) translateAttrs(r.target);
    }
  });
  observer.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  window.cestinaNexusObserver = observer;
}

if (game.ready) start();
else Hooks.once("ready", start);
