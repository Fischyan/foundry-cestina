// Výchozí recepty. Svět je může přepsat vlajkou world.recipes na deníku s rolí "recipes".
// check: {tool:"herb"} nebo {skill:"arc"}; parts: suroviny podle názvu předmětu v inventáři;
// result: {pack, name} = zdrojový předmět, czName = český název vytvořeného předmětu.
// scroll: úroveň kouzla = svitek z kouzla, které si postava vybere (dnd5e createScrollFromSpell).
// Výroba nestojí mince: každý recept bere jen suroviny, které jdou koupit nebo nasbírat.
// Hodnota surovin ≈ polovina ceny výrobku (delerium u vzácných předmětů platí za dvojnásobek),
// jinak by šlo levně vyrábět a prodávat.
// risk: SO záchrany na Odolnost proti kontaminaci při práci s nestabilním deleriem.

export const DEFAULT_RECIPES = [
  // --- Běžné ---
  {
    id: "lecivy-lektvar", cat: "Běžné", name: "Léčivý lektvar",
    check: { tool: "herb" }, dc: 10, days: 1, time: "1 den",
    parts: [{ name: "Byliny (svazek)", qty: 5 }],
    result: { pack: "dnd5e.equipment24", name: "Potion of Healing", czName: "Léčivý lektvar", qty: 1 },
    note: "Byliny koupíš, nebo je nasbíráš v okolí."
  },
  {
    id: "protijed", cat: "Běžné", name: "Protijed",
    check: { tool: "alchemist" }, dc: 10, days: 1, time: "1 den",
    parts: [{ name: "Byliny (svazek)", qty: 2 }, { name: "Alchymistická sůl (dávka)", qty: 1 }],
    result: { pack: "dnd5e.equipment24", name: "Antitoxin", czName: "Protijed", qty: 1 },
    note: ""
  },
  {
    id: "alchymisticky-ohen", cat: "Běžné", name: "Alchymistický oheň",
    check: { tool: "alchemist" }, dc: 12, days: 1, time: "1 den",
    parts: [{ name: "Lampový olej (láhev)", qty: 1 }, { name: "Alchymistická sůl (dávka)", qty: 2 }],
    result: { pack: "dnd5e.equipment24", name: "Alchemist's Fire", czName: "Alchymistický oheň", qty: 1 },
    note: ""
  },
  {
    id: "kyselina", cat: "Běžné", name: "Lahvička kyseliny",
    check: { tool: "alchemist" }, dc: 12, days: 1, time: "1 den",
    parts: [{ name: "Alchymistická sůl (dávka)", qty: 1 }],
    result: { pack: "dnd5e.equipment24", name: "Acid", czName: "Kyselina (lahvička)", qty: 1 },
    note: ""
  },
  {
    id: "svecena-voda", cat: "Běžné", name: "Svěcená voda",
    check: { skill: "rel" }, dc: 12, days: 1, time: "1 den (modlitba a půst)",
    parts: [{ name: "Stříbrný prach (dávka)", qty: 1 }, { name: "Kadidlo (svazek)", qty: 1 }],
    result: { pack: "world.zbozi-rise-upira", name: "Svěcená voda (lahvička)", czName: "Svěcená voda (lahvička)", qty: 1 },
    note: "Jen věřící Jedné víry nebo s požehnáním kněze. Stříbro je nutné, jinak voda na krvežíznivé neúčinkuje."
  },
  {
    id: "jasanovy-kul", cat: "Běžné", name: "Jasanový kůl",
    check: { tool: "woodcarver" }, dc: 8, days: 0, time: "1 hodina",
    parts: [{ name: "Palivové dříví (1 noc)", qty: 1 }],
    result: { pack: "world.zbozi-rise-upira", name: "Jasanový kůl", czName: "Jasanový kůl", qty: 1 },
    note: "Bez řezbářských nástrojů jde i nožem, ale s nevýhodou."
  },
  {
    id: "lecitelska-souprava", cat: "Běžné", name: "Léčitelská souprava",
    check: { tool: "herb" }, dc: 10, days: 1, time: "1 den",
    parts: [{ name: "Byliny (svazek)", qty: 1 }],
    result: { pack: "dnd5e.equipment24", name: "Healer's Kit", czName: "Léčitelská souprava", qty: 1 },
    note: "Obvazy, masti a dlahy na deset použití."
  },
  {
    id: "utopencova-svice", cat: "Běžné", name: "Utopencova svíce",
    check: { skill: "rel" }, dc: 13, days: 1, time: "1 den (modlitba u vody)",
    parts: [{ name: "Svíce desátku", qty: 1 }, { name: "Kadidlo (svazek)", qty: 1 }, { name: "Stříbrný prach (dávka)", qty: 1 }],
    result: { pack: "world.zbozi-rise-upira", name: "Utopencova svíce", czName: "Utopencova svíce", qty: 1 },
    note: "Hoří i pod vodou."
  },

  // --- Delerium ---
  {
    id: "rafinovany-prach", cat: "Delerium", name: "Rafinovaný delerijní prach",
    check: { tool: "alchemist" }, dc: 15, days: 5, time: "5 dní",
    parts: [{ name: "Střep delerium", qty: 2 }],
    risk: { dc: 15, text: "Mletí delerium je nebezpečné. Mimo antimagické pole hoď záchranu na Odolnost, jinak získáš stupeň kontaminace." },
    result: { world: "Refined Delerium Dust", czName: "Rafinovaný delerijní prach", qty: 1 },
    note: "Ametystová akademie ho umí mlít bezpečně."
  },
  {
    id: "delerijni-sipy", cat: "Delerium", name: "Šíp s kaleným delerijním hrotem",
    check: { tool: "smith" }, dc: 15, days: 5, time: "5 dní",
    parts: [{ name: "Krystal delerium", qty: 2 }],
    risk: { dc: 12, text: "Opracování krystalu: záchrana na Odolnost, jinak stupeň kontaminace." },
    result: { world: "Hardened Delerium-tipped Arrows", czName: "Šíp s kaleným delerijním hrotem", qty: 10 },
    note: ""
  },
  {
    id: "aqua-delerium", cat: "Delerium", name: "Aqua Delerium",
    check: { tool: "alchemist" }, dc: 18, days: 10, time: "10 dní",
    parts: [{ name: "Střep delerium", qty: 2 }],
    risk: { dc: 15, text: "Rozpouštění střepu: záchrana na Odolnost, jinak stupeň kontaminace." },
    requires: "Sesílatel kouzel 5. úrovně nebo laboratoř Ametystové akademie.",
    result: { world: "Aqua Delerium", czName: "Aqua Delerium", qty: 1 },
    note: ""
  },
  {
    id: "delerijni-ohnisko", cat: "Delerium", name: "Delerijní ohnisko",
    check: { tool: "jeweler" }, dc: 18, days: 20, time: "20 dní",
    parts: [{ name: "Krystal delerium", qty: 2 }],
    requires: "Sesílatel kouzel 5. úrovně.",
    result: { world: "Delerium Crystal Focus", czName: "Delerijní ohnisko", qty: 1 },
    note: ""
  },
  {
    id: "delerijni-cepel", cat: "Delerium", name: "Čepel kovaná deleriem",
    check: { tool: "smith" }, dc: 18, days: 20, time: "20 dní",
    parts: [{ name: "Krystal delerium", qty: 2 }],
    requires: "Kovárna ve Spokes v Drakkenheimu nebo kovárna frakce.",
    result: { world: "Delerium-Forged Blade", czName: "Čepel kovaná deleriem", qty: 1 },
    note: ""
  },

  // --- Z nestvůr (suroviny se získají sběrem po boji, PJ panel → Výroba) ---
  {
    id: "mast-proti-oparu", cat: "Z nestvůr", name: "Mast proti Oparu",
    check: { tool: "herb" }, dc: 13, days: 1, time: "1 den",
    parts: [{ name: "Oparový výtažek", qty: 2 }, { name: "Byliny (svazek)", qty: 2 }],
    result: { pack: "world.zbozi-rise-upira", name: "Mast proti Oparu", czName: "Mast proti Oparu", qty: 1 },
    note: "Na 8 hodin výhoda na záchrany proti kontaminaci."
  },
  {
    id: "krysani-jed", cat: "Z nestvůr", name: "Krysaní jed",
    check: { tool: "pois" }, dc: 12, days: 1, time: "1 den",
    parts: [{ name: "Jedová žláza krysána", qty: 1 }, { name: "Byliny (svazek)", qty: 1 }],
    result: { pack: "world.zbozi-rise-upira", name: "Krysaní jed", czName: "Krysaní jed", qty: 2 },
    note: "Potřená zbraň dává 1 minutu +1k4 jedového zranění."
  },
  {
    id: "zakladni-jed", cat: "Z nestvůr", name: "Základní jed",
    check: { tool: "pois" }, dc: 14, days: 2, time: "2 dny",
    parts: [{ name: "Jedová žláza krysána", qty: 2 }, { name: "Byliny (svazek)", qty: 4 }, { name: "Alchymistická sůl (dávka)", qty: 2 }],
    result: { pack: "dnd5e.equipment24", name: "Poison, Basic", czName: "Základní jed", qty: 1 },
    note: "Potřená zbraň pálí. Kdo ho u tebe najde, bude se ptát."
  },
  {
    id: "popelovy-olej", cat: "Z nestvůr", name: "Popelový olej",
    check: { tool: "alchemist" }, dc: 15, days: 1, time: "1 den",
    parts: [{ name: "Upíří popel", qty: 1 }, { name: "Lampový olej (láhev)", qty: 1 }, { name: "Alchymistická sůl (dávka)", qty: 1 }],
    result: { pack: "world.zbozi-rise-upira", name: "Popelový olej", czName: "Popelový olej", qty: 1 },
    note: "Potřená zbraň 1 minutu plane: +1k6 ohnivého zranění nemrtvým."
  },
  {
    id: "chitinove-platy", cat: "Z nestvůr", name: "Chitinové pláty",
    check: { tool: "leatherworker" }, dc: 15, days: 3, time: "3 dny",
    parts: [{ name: "Zkřivená chitinová šupina", qty: 4 }, { name: "Zvířecí kůže", qty: 2 }, { name: "Alchymistická sůl (dávka)", qty: 2 }],
    result: { pack: "world.zbozi-rise-upira", name: "Chitinové pláty", czName: "Chitinové pláty", qty: 1 },
    note: "Střední zbroj, OČ 14 + Obr (max 2), bez nevýhody na Nenápadnost. Odolnost proti kontaminaci z dotyku delerium."
  },

  {
    id: "pohrebni-kadidlo", cat: "Z nestvůr", name: "Pohřební kadidlo",
    check: { skill: "rel" }, dc: 13, days: 1, time: "1 den (modlitba za mrtvé)",
    parts: [{ name: "Kadidlo (svazek)", qty: 1 }, { name: "Hrobový prach", qty: 2 }, { name: "Byliny (svazek)", qty: 1 }],
    result: { pack: "world.zbozi-rise-upira", name: "Pohřební kadidlo", czName: "Pohřební kadidlo", qty: 1 },
    note: "1 hodinu kruh 3 m, slabí nemrtví (ND 1 a nižší) do něj vstoupí jen po záchraně na Moudrost SO 12. Hrobový prach je ze sběru u kostlivců a zombií."
  },
  {
    id: "kozesinova-prikryvka", cat: "Z nestvůr", name: "Kožešinová přikrývka",
    check: { skill: "sur" }, dc: 12, days: 1, time: "1 den",
    parts: [{ name: "Zvířecí kůže", qty: 2 }],
    result: { pack: "world.zbozi-rise-upira", name: "Kožešinová přikrývka", czName: "Kožešinová přikrývka", qty: 1 },
    note: "Kůže ze sběru u zvířat. Kdo pod ní spí venku, má výhodu na záchrany proti mrazu."
  },
  {
    id: "kozene-rukavice", cat: "Z nestvůr", name: "Těžké kožené rukavice",
    check: { tool: "leatherworker" }, dc: 10, days: 1, time: "1 den",
    parts: [{ name: "Zvířecí kůže", qty: 1 }],
    result: { pack: "world.zbozi-rise-upira", name: "Těžké kožené rukavice", czName: "Těžké kožené rukavice", qty: 1 },
    note: "Chrání před dotykem delerium. Bez koženických nástrojů jde i hod Obratností."
  },

  // --- Písař (kaligrafické potřeby) ---
  {
    id: "delerijni-inkoust", cat: "Písař", name: "Delerijní inkoust",
    check: { tool: "calligrapher" }, dc: 13, days: 1, time: "1 den",
    parts: [{ name: "Zrnko delerium", qty: 1 }, { name: "Byliny (svazek)", qty: 1 }],
    risk: { dc: 10, text: "Drcení zrnka: záchrana na Odolnost, jinak stupeň kontaminace." },
    result: { pack: "world.zbozi-rise-upira", name: "Delerijní inkoust", czName: "Delerijní inkoust", qty: 1 },
    note: "Nutný na svitky kouzel 2. a 3. úrovně. Z bylin se bere šťáva z duběnek."
  },
  {
    id: "padelana-pecet", cat: "Písař", name: "Padělaná pečeť čistoty",
    check: { tool: "calligrapher" }, dc: 12, days: 1, time: "1 den",
    parts: [{ name: "Svíce desátku", qty: 1 }],
    result: { pack: "world.zbozi-rise-upira", name: "Padělaná pečeť čistoty", czName: "Padělaná pečeť čistoty", qty: 1 },
    note: "Vosk ze svíce, opsaný verš. Nemá žádný účinek. Kněz nebo sestra Inkvizice ji pozná (Vhled SO 15) a padělání je hřích, za který se platí krví."
  },
  {
    id: "svitek-trik", cat: "Písař", name: "Svitek kouzla – trik",
    check: { tool: "calligrapher" }, dc: 10, days: 1, time: "1 den",
    parts: [{ name: "Stříbrný inkoust (dávka)", qty: 1 }], scroll: 0,
    requires: "Kouzlo musí postava znát a mít připravené.",
    note: "Vybereš trik, který postava zná. Svitek pak sešle kdokoli, kdo umí kouzlit."
  },
  {
    id: "svitek-1", cat: "Písař", name: "Svitek kouzla – 1. úroveň",
    check: { tool: "calligrapher" }, dc: 12, days: 1, time: "1 den",
    parts: [{ name: "Stříbrný inkoust (dávka)", qty: 2 }], scroll: 1,
    requires: "Kouzlo musí postava znát a mít připravené.",
    note: "Vybereš kouzlo 1. úrovně, které postava zná."
  },
  {
    id: "svitek-2", cat: "Písař", name: "Svitek kouzla – 2. úroveň",
    check: { tool: "calligrapher" }, dc: 14, days: 3, time: "3 dny",
    parts: [{ name: "Stříbrný inkoust (dávka)", qty: 8 }, { name: "Delerijní inkoust", qty: 1 }], scroll: 2,
    requires: "Kouzlo musí postava znát a mít připravené.",
    note: "Opar v inkoustu drží silnější magii."
  },
  {
    id: "svitek-3", cat: "Písař", name: "Svitek kouzla – 3. úroveň",
    check: { tool: "calligrapher" }, dc: 15, days: 5, time: "5 dní",
    parts: [{ name: "Stříbrný inkoust (dávka)", qty: 12 }, { name: "Delerijní inkoust", qty: 1 }], scroll: 3,
    requires: "Kouzlo musí postava znát a mít připravené.",
    note: "Opar v inkoustu drží silnější magii."
  },

  // --- Magické předměty (obecně, PJ vybere předmět) ---
  {
    id: "magicky-neobvykly", cat: "Magické předměty", name: "Neobvyklý magický předmět",
    check: { skill: "arc" }, dc: 15, days: 10, time: "10 dní",
    parts: [{ name: "Úlomek delerium", qty: 2 }],
    requires: "Sesílatel kouzel 5. úrovně.",
    result: null, note: "PJ po úspěchu přidá vybraný předmět ručně."
  },
  {
    id: "magicky-vzacny", cat: "Magické předměty", name: "Vzácný magický předmět",
    check: { skill: "arc" }, dc: 18, days: 50, time: "50 dní",
    parts: [{ name: "Střep delerium", qty: 2 }],
    requires: "Sesílatel kouzel 5. úrovně.",
    result: null, note: "PJ po úspěchu přidá vybraný předmět ručně."
  },
  {
    id: "magicky-velmi-vzacny", cat: "Magické předměty", name: "Velmi vzácný magický předmět",
    check: { skill: "arc" }, dc: 21, days: 125, time: "125 dní",
    parts: [{ name: "Geoda delerium", qty: 2 }],
    requires: "Sesílatel kouzel 5. úrovně.",
    result: null, note: "PJ po úspěchu přidá vybraný předmět ručně."
  },
  {
    id: "magicky-legendarni", cat: "Magické předměty", name: "Legendární magický předmět",
    check: { skill: "arc" }, dc: 25, days: 250, time: "250 dní",
    parts: [{ name: "Geoda delerium", qty: 10 }],
    requires: "Sesílatel kouzel 5. úrovně a souhlas PJ.",
    result: null, note: "PJ po úspěchu přidá vybraný předmět ručně."
  }
];

/** Kde se surovina dá vzít. Okno Výroba to ukáže u toho, co postavě chybí. */
export const PART_SOURCES = {
  "Byliny (svazek)": "koupíš, nebo nasbíráš v okolí",
  "Alchymistická sůl (dávka)": "koupíš v obchodě",
  "Stříbrný inkoust (dávka)": "koupíš v obchodě",
  "Lampový olej (láhev)": "koupíš v obchodě",
  "Palivové dříví (1 noc)": "koupíš, nebo nasbíráš v lese",
  "Stříbrný prach (dávka)": "koupíš v obchodě",
  "Kadidlo (svazek)": "koupíš v obchodě",
  "Svíce desátku": "koupíš v kostele",
  "Delerijní inkoust": "vyrobíš ho z delerijního zrnka",
  "Zvířecí kůže": "z ulovených zvířat",
  "Hrobový prach": "z kostlivců a zombií",
  "Upíří popel": "z upírů",
  "Oparový výtažek": "z oparových nestvůr",
  "Jedová žláza krysána": "z krysánů",
  "Zkřivená chitinová šupina": "ze zkřivených nestvůr",
  "Zrnko delerium": "najdeš v Drakkenheimu",
  "Úlomek delerium": "najdeš v Drakkenheimu",
  "Střep delerium": "najdeš v Drakkenheimu",
  "Krystal delerium": "najdeš v Drakkenheimu",
  "Geoda delerium": "najdeš v Drakkenheimu"
};

/** Totéž zboží pod jiným jménem (z pravidel, z Plutonia). Počítá se jako naše surovina. */
export const PART_ALIASES = {
  "Lampový olej (láhev)": ["Olej", "Oil", "Oil (flask)", "Olej (láhev)"]
};
