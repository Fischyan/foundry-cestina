// Když postava hráče získá běžnou věc s anglickým jménem (nákup, kořist, přetažení z knihy),
// dostane rovnou české jméno. Mění jen jméno, hodnoty a účinky zůstávají.
import { ZBOZI } from "./zbozi.js";

const LOWER = new Map(Object.entries(ZBOZI).map(([en, cs]) => [en.toLowerCase(), cs]));

export function ceskyNazev(name) {
  if (typeof name !== "string") return null;
  const t = name.trim();
  const exact = LOWER.get(t.toLowerCase());
  if (exact) return exact;
  // „Longsword +1“ a „+1 Longsword“
  let m = t.match(/^(.+?),? \+([123])$/) ?? null;
  if (m) { const base = LOWER.get(m[1].toLowerCase()); return base ? `${base} +${m[2]}` : null; }
  m = t.match(/^\+([123]) (.+)$/);
  if (m) { const base = LOWER.get(m[2].toLowerCase()); return base ? `${base} +${m[1]}` : null; }
  // „Spell Scroll: Fireball“ – jméno kouzla necháme být
  m = t.match(/^Spell Scroll: (.+)$/i);
  if (m) return `Svitek: ${m[1]}`;
  return null;
}

const FYZICKE = new Set(["weapon", "equipment", "consumable", "tool", "loot", "container"]);

Hooks.on("preCreateItem", (item, data, options, userId) => {
  try {
    // Odbornost, kterou chtějí plány rychlé výroby: musí se jmenovat stejně jako v plánu.
    if (game.i18n.lang === "cs" && item.parent?.type === "character" && item.type === "feat" && item.name === "Crafter") return void item.updateSource({ name: "Řemeslník" });
    if (game.i18n.lang !== "cs" || item.parent?.type !== "character" || !FYZICKE.has(item.type)) return;
    const cs = ceskyNazev(item.name);
    if (cs && cs !== item.name) item.updateSource({ name: cs });
  } catch (err) {
    console.warn("cestina-fvtt | jméno předmětu se nepřeložilo", err);
  }
});
