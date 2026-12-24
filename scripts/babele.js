// Registrace českých překladů kompendií pro modul Babele.
import { ZBOZI } from "./zbozi.js";

// Další jména, která se objevují ve výrobních plánech Beaver's Crafting.
const PLANY = {
  "Crafter": "Řemeslník",
  "Day of work": "Den práce",
  "Prepared spell": "Připravené kouzlo",
  "Gold (scribing)": "Zlaté (přepis)",
  "Gold (material components)": "Zlaté (suroviny kouzla)",
  "Proficient in Arcana or with Calligrapher's Supplies": "Zdatnost: Mystika nebo Kaligrafické potřeby",
  "Fast Crafting": "Rychlá výroba",
  "Tools": "Výroba s nářadím",
  "Requirements": "Podmínky",
};

export function jmenoVPlanu(en) {
  if (typeof en !== "string") return en;
  if (PLANY[en]) return PLANY[en];
  const nastroj = en.match(/^Proficient with (.+)$/);
  if (nastroj) return `Zdatnost: ${ZBOZI[nastroj[1]] ?? nastroj[1]}`;
  return ZBOZI[en] ?? en;
}

// Plán: přeloží jména surovin, nástrojů a výsledků. Beaver's je porovnává podle jména,
// proto musí být stejná jako jména věcí, které hráči opravdu mají.
export function prelozPlan(plan, preklad) {
  if (!plan || typeof plan !== "object") return plan;
  const kopie = JSON.parse(JSON.stringify(plan));
  for (const cast of ["required", "input", "output", "attendants", "ingredients", "results"]) {
    for (const skupina of Object.values(kopie[cast] ?? {})) {
      if (!skupina || typeof skupina !== "object") continue;
      if (typeof skupina.name === "string") { skupina.name = jmenoVPlanu(skupina.name); continue; }
      for (const vec of Object.values(skupina)) if (typeof vec?.name === "string") vec.name = jmenoVPlanu(vec.name);
    }
  }
  for (const a of Object.values(kopie.beaversTests?.ands ?? {})) for (const o of Object.values(a?.ors ?? {})) {
    if (typeof o?.data?.name === "string") o.data.name = jmenoVPlanu(o.data.name);
  }
  if (typeof kopie.folder === "string") kopie.folder = kopie.folder.split(".").map(jmenoVPlanu).join(".");
  if (preklad?.instruction) kopie.instruction = preklad.instruction;
  return kopie;
}

// Texty předmětu mimo hlavní popis: { "cesta.v.system": "český text" }
export function prelozSystem(puvodni, preklad) {
  if (!puvodni || !preklad || typeof preklad !== "object") return undefined;
  const vysledek = {};
  for (const [cesta, text] of Object.entries(preklad)) {
    if (typeof foundry.utils.getProperty(puvodni, cesta) === "string") foundry.utils.setProperty(vysledek, cesta, text);
  }
  return vysledek;
}

Hooks.once('babele.init', (babele) => {
  babele.registerConverters({
    "cestina-plan": (hodnota, preklad) => prelozPlan(hodnota, preklad),
    "cestina-system": (hodnota, preklad) => prelozSystem(hodnota, preklad),
  });
  babele.register({ module: 'cestina-fvtt', lang: 'cs', dir: 'compendium/cs' });
});
