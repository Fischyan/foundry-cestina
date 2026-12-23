// Stav, který do hry přidává jiný modul jen anglicky. Mění se pouze zobrazené jméno, id stavu zůstává.
const JMENA = [[/^Invisible \(until it attacks/i, "Neviditelný (dokud neudělá útok, kouzlo nebo zranění)"]];

Hooks.once("ready", () => {
  if (game.i18n.lang !== "cs") return;
  for (const stav of Object.values(CONFIG.statusEffects ?? {})) {
    for (const klic of ["name", "label"]) {
      if (typeof stav?.[klic] !== "string") continue;
      const nove = JMENA.find(([vzor]) => vzor.test(stav[klic]))?.[1];
      if (nove) stav[klic] = nove;
    }
  }
});
