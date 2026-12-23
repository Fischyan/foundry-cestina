// Okno „Plány a díla“ (Beaver's Crafting): české SO místo „dc“, čitelné české písmo a na začátku všechny plány.
Hooks.once("ready", () => {
  if (game.i18n.lang !== "cs" || !game.modules.get("beavers-crafting")?.active) return;

  // Modul má „:dc 12“ napsané přímo v kódu, překladem se změnit nedá.
  for (const druh of Object.values(globalThis.beaversSystemInterface?.testClasses ?? {})) {
    if (typeof druh?.create !== "function" || druh.ceskyPopis) continue;
    const create = druh.create;
    druh.create = function (...args) {
      const hod = create.apply(this, args);
      const render = hod?.render;
      if (typeof render === "function") hod.render = (...a) => String(render.apply(hod, a)).replace(/\s*:\s*dc\s*/i, " SO ");
      return hod;
    };
    druh.ceskyPopis = true;
  }

  const styl = document.createElement("style");
  styl.textContent = `
.beavers-crafting { --bc-font-display: "Signika", sans-serif; }
.beavers-crafting :is(h1, h2, h3, h4, .bc-n) { font-family: "Signika", sans-serif; }`;
  document.head.append(styl);
});

// Výchozí výběr „dostupné“ skryje plány, které postava ještě neumí. Hráč by viděl prázdné okno.
const otevrena = new WeakSet();
Hooks.on("render_CraftingApp", (app) => {
  if (game.i18n.lang !== "cs" || otevrena.has(app)) return;
  otevrena.add(app);
  if (Number(app.data?.filter) !== 1) return;
  app.data.filter = 2;
  app.render();
});
