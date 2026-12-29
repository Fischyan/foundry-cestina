// Říše upíra – kontaminace a únava při odpočinku, který spustí sám hráč.
// Stupeň vede vlajka world.contam (makro „Kontaminace a Opar“). Tady se jen hlídá, co stupeň dělá.
const MOD = "rise-upira-pj";
const zapnuto = () => game.settings.get(MOD, "oparPravidla");
const stupen = (a) => Number(a?.getFlag?.("world", "contam") ?? 0) || 0;
const dnes = () => {
  const d = game.time.calendar?.days ?? {};
  return Math.floor(game.time.worldTime / ((d.hoursPerDay ?? 24) * (d.minutesPerHour ?? 60) * (d.secondsPerMinute ?? 60)));
};

// dnd5e posílá změny podle verze buď jako { "system.attributes…": x }, nebo vnořené (od 6.1). Umět obojí.
const najdi = (o, k) => {
  if (!o) return null;
  if (k in o) return [o, k];
  const c = k.split("."), z = c.pop();
  const v = c.reduce((x, y) => x?.[y], o);
  return v && z in v ? [v, z] : null;
};

export function initOpar() {
  game.settings.register(MOD, "oparPravidla", {
    name: "Kontaminace při odpočinku", scope: "world", config: true, type: Boolean, default: true,
    hint: "Od 2. stupně léčí kostky životů jen polovinu, od 3. dlouhý odpočinek nevrátí životy. Únava klesne za jednu noc jen jednou, i když odpočinek spustí hráč i makro Konec dne."
  });
  Hooks.on("dnd5e.rollHitDieV2", (_rolls, { subject, updates }) => {
    const k = "system.attributes.hp.value";
    const m = najdi(updates?.actor, k);
    const po = m?.[0][m[1]], pred = subject?.system?.attributes?.hp?.value;
    if (!zapnuto() || stupen(subject) < 2 || !(po > pred)) return;
    m[0][m[1]] = pred + Math.floor((po - pred) / 2);
  });
  Hooks.on("dnd5e.preRestCompleted", (actor, result, config) => {
    if (!zapnuto() || config?.type !== "long" || actor.type !== "character" || !actor.hasPlayerOwner) return;
    const hp = "system.attributes.hp.value", un = "system.attributes.exhaustion";
    const zivoty = najdi(result.updateData, hp);
    if (stupen(actor) >= 3 && zivoty && zivoty[0][zivoty[1]] > actor.system.attributes.hp.value) {
      zivoty[0][zivoty[1]] = actor.system.attributes.hp.value;
      if (result.deltas) result.deltas.hitPoints = 0;
      result.dhp = 0;
    }
    // Makro Konec dne posílá exhaustionDelta 0 a únavu počítá samo.
    if (!config.exhaustionDelta) return;
    const p = actor.getFlag("world", "preziti") ?? {};
    if (p.spanek === dnes() || p.odpocinek === dnes()) {
      const u = najdi(result.updateData, un);
      if (u) delete u[0][u[1]];
    } else if (result.updateData) result.updateData["flags.world.preziti.odpocinek"] = dnes();
  });
}
