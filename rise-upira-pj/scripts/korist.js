// Kořist po boji (moduly Easy Loot 5e a Oh You Dead!): prázdná truhla nezůstane na mapě, truhla ani hláška o smrti neprozradí hráčům jméno nestvůry a dvojklik na truhlu otevře okno s kořistí.
import { zapnuto } from "./funkce.js";
const EL = "easy-loot", OYD = "oh-you-dead", NEZNAMA = "Neznámá bytost", JMENO = "Kořist";
const jeTruhla = (actor) => !!actor?.flags?.[EL]?.pile?.episodeId;
const pracuje = () => game.users.activeGM?.isSelf;
const jePrazdna = (actor) => !actor.items.size && !Object.values(actor.system.currency ?? {}).some((n) => n > 0);

Hooks.on("preCreateActor", (actor) => {
  if (jeTruhla(actor)) actor.updateSource({ name: JMENO, "prototypeToken.name": JMENO });
});
Hooks.on("preCreateToken", (token) => {
  if (jeTruhla(token.actor)) token.updateSource({ name: JMENO });
});

async function uklid(actor) {
  // Figurka s vlastní kopií karty: smaže se jen ona, společná karta zůstane.
  if (actor.isToken) return actor.token?.delete();
  for (const scene of game.scenes) {
    const ids = scene.tokens.filter((t) => t.actorId === actor.id).map((t) => t.id);
    if (ids.length) await scene.deleteEmbeddedDocuments("Token", ids);
  }
  if (game.actors.has(actor.id)) await actor.delete();
}

// Nová truhla: Easy Loot si ji poznamená k padlému až ve chvíli, kdy je naplněná.
Hooks.on("updateToken", async (token, changes) => {
  const g = changes.flags?.[EL]?.generated;
  if (!g?.pileUuid || !pracuje()) return;
  const truhla = (await fromUuid(g.pileUuid))?.actor;
  if (!jeTruhla(truhla) || !jePrazdna(truhla)) return;
  await uklid(truhla);
  const api = game.modules.get(OYD)?.api;
  const smrt = api?.listEvents?.().find((e) => e.type === "death" && e.episodeId === g.episodeId);
  // Počkat, než Easy Loot dopíše svou část hlášky, a pak ji nahradit.
  if (smrt) setTimeout(() => api.compileDeathAlertContent(smrt, { moduleId: EL, title: JMENO, bodyHtml: "<p>Nic u sebe nemá.</p>", buttons: [], visibility: "inherit", order: 500 }), 1000);
});

// Vybraná truhla po chvíli zmizí. Prodleva je kvůli novému hodu na kořist, který věci na okamžik smaže.
const ceka = new Set();
function zkontroluj(actor) {
  if (!pracuje() || !jeTruhla(actor) || ceka.has(actor.id) || !jePrazdna(actor)) return;
  ceka.add(actor.id);
  setTimeout(async () => {
    ceka.delete(actor.id);
    if (game.actors.has(actor.id) && jePrazdna(actor)) await uklid(actor);
  }, 5000);
}
Hooks.on("deleteItem", (item) => zkontroluj(item.parent));
Hooks.on("updateActor", (actor, changes) => { if (changes.system?.currency) zkontroluj(actor); });

Hooks.on("renderChatMessageHTML", (message, html) => {
  const f = message.flags?.[OYD];
  if (f?.kind !== "death") return;
  const penize = html.querySelector(".easy-loot-currency");
  if (penize) penize.textContent = penize.textContent.replace(/\bgp\b/g, "zl").replace(/\bsp\b/g, "st").replace(/\bcp\b/g, "md");
  if (game.user.isGM) return;
  // Druh kořisti napoví, kdo to byl, a tlačítka PJ hráč nepotřebuje.
  html.querySelector(".easy-loot-status + p:not([class])")?.remove();
  for (const b of html.querySelectorAll('[data-easy-loot-action="reroll"], [data-easy-loot-action="hoard"], [data-easy-loot-action="retry"], [data-action="attributeKill"]')) b.remove();
  let a = null;
  try { a = fromUuidSync(f.actorUuid); } catch { /* scéna nebo figurka už není */ }
  const videt = a?.hasPlayerOwner || a?.isOwner || [30, 50].includes(a?.token?.displayName);
  const nadpis = html.querySelector(".oh-you-dead-actor-name");
  if (nadpis && !videt) {
    const jmeno = nadpis.textContent;
    nadpis.textContent = NEZNAMA;
    const zpet = html.querySelector(".oh-you-dead-revival");
    if (zpet?.lastChild) zpet.lastChild.textContent = zpet.lastChild.textContent.replace(jmeno, NEZNAMA);
  }
  const vrah = html.querySelector(".oh-you-dead-attribution-copy strong");
  if (!vrah) return;
  const jmeno = vrah.textContent.trim();
  const figurky = game.scenes.contents.flatMap((s) => s.tokens.contents).filter((t) => t.name === jmeno);
  const hrac = game.actors.some((x) => x.hasPlayerOwner && x.name === jmeno) || figurky.some((t) => t.actor?.hasPlayerOwner || [30, 50].includes(t.displayName));
  if (!hrac && (figurky.length || game.actors.getName(jmeno))) vrah.textContent = NEZNAMA;
});

Hooks.once("setup", () => {
  const proto = CONFIG.Token.objectClass.prototype, puvodni = proto._onClickLeft2;
  proto._onClickLeft2 = function (event) {
    const main = [...(game.modules.get(EL)?.esmodules ?? [])][0];
    if (!main || !jeTruhla(this.actor)) return puvodni.call(this, event);
    import(new URL("integrations/piles.js", new URL(main, location.origin + foundry.utils.getRoute("/"))).href).then((m) => m.openPile(this.document.uuid)).catch((e) => {
      console.error("rise-upira-pj | Okno s kořistí se neotevřelo", e);
      puvodni.call(this, event);
    });
  };
});

/** Umí easy-loot kartu upravit? Čeká seznam TABS, který jde procházet a znovu zapsat. */
export function jdeUpravit(trida) {
  const tabs = trida.TABS;
  if (tabs != null && typeof tabs[Symbol.iterator] !== "function") return false;
  for (let t = trida; t && t !== Function.prototype; t = Object.getPrototypeOf(t)) {
    const p = Object.getOwnPropertyDescriptor(t, "TABS");
    if (p) return "value" in p ? !!p.writable : !!p.set;
  }
  return true;
}
// easy-loot při startu přidává záložku kartám nestvůr. Na kartě s jinak uloženými TABS spadne a přeskočí i dorovnání kořisti po boji.
// Takovou kartu označíme jeho vlastní značkou „hotovo“, ostatní necháme být.
Hooks.once("setup", () => {
  try {
    if (!game.modules.get(EL)?.active || !zapnuto("easyLootKarty")) return;
    const znacka = Symbol.for("EasyLootNpcSheetPatched");
    // Foundry zapíše karty do sheetClasses až po setup, karty z Tidy proto bereme i přímo od něj.
    const tidy = Object.entries(CONFIG.TIDY5E?.applications?.actor ?? {}).filter(([n]) => /npc/i.test(n)).map(([, c]) => c);
    for (const cls of new Set([...Object.values(CONFIG.Actor?.sheetClasses?.npc ?? {}).map((x) => x.cls), ...tidy]))
      if (typeof cls === "function" && !cls[znacka] && Object.isExtensible(cls) && !jdeUpravit(cls)) Object.defineProperty(cls, znacka, { value: true, configurable: true });
  } catch (e) {
    console.error("rise-upira-pj | Karty pro easy-loot se neoznačily", e);
  }
});

/** Záznamy easy-loot o kořisti, jejíž hromádka už na žádné mapě není: vrátí opravenou kopii, nebo null, když není co měnit. */
export function bezZmizelychHromadek(zaznamy, sceny) {
  const mapy = new Map((sceny ?? []).map((s) => [s._id, s.tokens]));
  let zmena = false;
  const out = Object.fromEntries(Object.entries(zaznamy ?? {}).map(([k, z]) => {
    const [, scena, token] = /^Scene\.([^.]+)\.Token\.([^.]+)$/.exec(z?.pileUuid ?? "") ?? [];
    if (!token || z.status !== "complete") return [k, z];
    const figurky = mapy.get(scena);
    // Mapa bez seznamu figurek = nevíme, raději nechat být. Smazaná mapa = hromádka je pryč.
    if (mapy.has(scena) && (!Array.isArray(figurky) || figurky.some((t) => t._id === token))) return [k, z];
    zmena = true;
    return [k, { ...z, pileUuid: null }];
  }));
  return zmena ? out : null;
}
// easy-loot při každém přihlášení PJ znovu vyrobí hromádku, kterou hráči vybrali nebo ji PJ smazal. Než záznamy projde, odkaz na zmizelou hromádku zrušíme.
// Mění se jen kopie v paměti, hned a bez čekání na server. Na disk se dostane, až easy-loot příště zapíše svoje záznamy.
Hooks.once("setup", () => {
  try {
    if (!game.user?.isGM || !game.modules.get(EL)?.active || !zapnuto("koristZnovu") || !Array.isArray(game.data?.scenes) || !game.data.scenes.length) return;
    const nove = bezZmizelychHromadek(game.settings.get(EL, "receipts"), game.data.scenes);
    if (!nove) return;
    const doc = game.settings.storage.get("world")?.find((s) => s.key === `${EL}.receipts`);
    doc?.updateSource({ value: JSON.stringify(nove) });
    if (bezZmizelychHromadek(game.settings.get(EL, "receipts"), game.data.scenes)) {
      console.warn("rise-upira-pj | Kopie v paměti se nezměnila, záznamy o kořisti opravuji zápisem na server");
      void game.settings.set(EL, "receipts", nove);
    }
  } catch (e) {
    console.error("rise-upira-pj | Záznamy o kořisti se neopravily", e);
  }
});
