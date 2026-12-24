// Okno „Plány a díla“ (Beaver's Crafting): české SO místo „dc“, čitelné české písmo na začátku všechny plány a jen naše díla.
// Modul má „:dc 12“ napsané přímo v kódu, překladem se změnit nedá. Druhy hodů se
// zaregistrují až po načtení hry, proto se úprava opakuje i při otevření okna. Vrací, zda něco změnila.
function ceskeSO() {
  let zmena = false;
  for (const druh of Object.values(globalThis.beaversSystemInterface?.testClasses ?? {})) {
    if (typeof druh?.create !== "function" || druh.ceskyPopis) continue;
    const create = druh.create;
    druh.create = function (...args) {
      const hod = create.apply(this, args);
      const render = hod?.render;
      if (typeof render === "function") hod.render = (...a) => String(render.apply(hod, a)).replace(/\s*:\s*dc\s*/i, " SO ");
      return hod;
    };
    druh.ceskyPopis = zmena = true;
  }
  return zmena;
}

// Obecné plány z modulu stojí mince a jen by se pletly mezi naše díla. Běžná výroba je v panelu vypravěče.
// Modul bere plány jen z viditelných kompendií, proto se to jeho skryje i vypravěči.
Hooks.once("setup", () => {
  const plany = game.packs.get("beavers-crafting.dnd5e-tool-recipes");
  if (game.i18n.lang === "cs" && plany) Object.defineProperty(plany, "visible", { get: () => false, configurable: true });
});

Hooks.once("ready", () => {
  if (game.i18n.lang !== "cs" || !game.modules.get("beavers-crafting")?.active) return;

  ceskeSO();
  for (const ms of [1000, 5000, 15000]) setTimeout(ceskeSO, ms);

  const styl = document.createElement("style");
  styl.textContent = `
.beavers-crafting { --bc-font-display: "Signika", sans-serif; }
.beavers-crafting :is(h1, h2, h3, h4, .bc-n) { font-family: "Signika", sans-serif; }
/* Plán bez surovin: bez prázdného sloupce a šipky vlevo. */
.beavers-crafting .bc-flow:not(:has(> .bc-col:first-child *)) { grid-template-columns: 1fr; }
.beavers-crafting .bc-flow > .bc-col:first-child:not(:has(*)), .beavers-crafting .bc-flow > .bc-col:first-child:not(:has(*)) + .bc-arrow { display: none; }`;
  document.head.append(styl);
});

// Výchozí výběr „dostupné“ skryje plány, které postava ještě neumí. Hráč by viděl prázdné okno.
const otevrena = new WeakSet();
Hooks.on("render_CraftingApp", (app) => {
  if (game.i18n.lang !== "cs" || otevrena.has(app)) return;
  otevrena.add(app);
  let znovu = ceskeSO();
  if (Number(app.data?.filter) === 1) {
    app.data.filter = 2;
    znovu = true;
  }
  // Během vykreslování by se další vykreslení ztratilo, proto až po něm.
  if (znovu) setTimeout(() => app.render(), 50);
});
