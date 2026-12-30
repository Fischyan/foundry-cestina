import { prelozNastaveni, sledujTexty, prelozVykreslovacPopisku, prelozOkno } from "./cesky.js";
import { registrujBoj, filtrSAkcemi } from "./boj.js";
import { SpolecneAkce } from "./akce.js";
import { registrujNastaveniAkci, registrujZasahy } from "./zasahy.js";
import { registrujNastaveniSchopnosti, registrujSchopnosti } from "./schopnosti.js";
import { upravVyberCile } from "./cile.js";
import { upravPanel } from "./panel.js";
import { sVysvetlenim } from "./dovednosti.js";
import { umisti, umistiBrzy } from "./umisteni.js";
import { naplnit, naplnitKdyzPrazdna } from "./naplneni.js";

export const ID = "rise-upira-lista";
const JADRO = "bg3-hud-core";
const DND = "bg3-hud-dnd5e";

/** Každé zvýšení potřebuje vlastní krok ve vychoziNastaveni, aby nepřepsalo, co si hráč nastavil sám. */
const VERZE_NASTAVENI = 2;

const VZHLED = {
  "--bg3-border-color": "#6b5636",
  "--bg3-border-color-hover": "#c9a463",
  "--bg3-background-color": "#1b1613",
  "--bg3-background-color-hover": "#33281f",
  "--bg3-tertiary-color": "#231c17",
  "--bg3-tertiary-color-hover": "#3b2e23",
  "--bg3-text-color": "#e6d9bf",
  "--bg3-text-color-hover": "#fff3d6",
  "--bg3-text-secondary-color": "#cdb98f",
  "--bg3-tooltip-component-color": "#b9a57e",
  "--bg3-container-border-radius": "6px",
  "--bg3-border-radius": "5px"
};

const jeZapnuto = () => game.modules.get(JADRO)?.active && game.modules.get(DND)?.active;

/** Vlastní postava hráče na otevřené mapě. */
export function mojeFigurka() {
  if (game.user.isGM || !canvas?.ready) return null;
  const moje = canvas.tokens.placeables.filter(t => t.actor?.isOwner && t.actor.type === "character");
  return moje.find(t => t.actor.id === game.user.character?.id) ?? (moje.length === 1 ? moje[0] : null);
}

async function vyberMojiFigurku() {
  // Dokud se lišta staví, výběr by její stavbu spustil podruhé a obě by se popletly.
  if (!ui.BG3HUD_APP?.rendered || !game.settings.get(ID, "vybratFigurku") || !game.settings.get(JADRO, "uiEnabled")) return;
  const figurka = canvas.tokens.controlled[0] ?? mojeFigurka();
  if (!figurka) return;
  await naplnitKdyzPrazdna(figurka.actor);
  if (!canvas.tokens.controlled.length) figurka.control({ releaseOthers: true });
}

/**
 * Schová původní lištu Foundry a Token Action HUD, dokud je nová lišta zapnutá.
 * Kdyby se nová lišta nepostavila, hráč by zůstal bez obojího, proto se napřed ověří, že je.
 */
function schovejStare() {
  const lista = ui.BG3HUD_APP;
  const stoji = !!lista?.element?.isConnected && (!lista.currentToken || !!lista.components?.hotbar);
  document.body.classList.toggle("ru-lista-bg3", stoji && !!game.settings.get(JADRO, "uiEnabled"));
}

/**
 * Při pomalém načtení jádro na část pro D&D nečeká déle než dvě vteřiny a postaví lištu bez ní,
 * takže portrét nemá životy. Jakmile je část pro D&D hotová, lišta se postaví znovu.
 */
let dostaveni = null;
let pokusu = 0;
function dostavListu() {
  clearTimeout(dostaveni);
  dostaveni = setTimeout(async () => {
    const lista = ui.BG3HUD_APP;
    const Portret = ui.BG3HOTBAR?.api?.getNamedHudPart("portrait");
    const portret = lista?.components?.portrait;
    if (!Portret || !portret || portret instanceof Portret || pokusu >= 3) return;
    if (!lista.components.controls || lista.element.classList.contains("bg3-hud-building")) return dostavListu();
    pokusu++;
    await lista.refresh({ forceFull: true });
    // Bez části pro D&D se předměty na lištu převést nedaly, takže první naplnění nemělo z čeho.
    setTimeout(vyberMojiFigurku, 300);
  }, 400);
}

async function vychoziNastaveni() {
  const mam = game.settings.get(ID, "verzeNastaveni");
  if (mam >= VERZE_NASTAVENI) return;
  const zapis = async (modul, klic, hodnota) => {
    if (!game.settings.settings.has(`${modul}.${klic}`)) return;
    try { await game.settings.set(modul, klic, hodnota); }
    catch (chyba) { console.warn(`${ID} | nastavení ${modul}.${klic}`, chyba); }
  };
  // Verze 2: obrana a rychlost u portrétu pryč, hráči je tam nechtějí.
  await zapis(JADRO, "showPortraitData", false);
  if (mam >= 1) return void await game.settings.set(ID, "verzeNastaveni", VERZE_NASTAVENI);
  await zapis(JADRO, "uiEnabled", !game.user.isGM);
  await zapis(JADRO, "collapseMacrobar", "whenHudVisible");
  await zapis(JADRO, "themeGeneral", VZHLED);
  // Vlastní výpočet jádra dělá na běžném notebooku políčka sotva 30 bodů velká, a to se nedá číst.
  // Kdyby se s ní lišta nevešla, umisteni.js zvedne seznam hráčů, a když je třeba, zmenší ji.
  const velikost = (innerHeight / 850) * 100;
  await zapis(JADRO, "autoScale", false);
  await zapis(JADRO, "uiScale", Math.round(Math.clamp(velikost, 70, 120) / 5) * 5);
  await zapis(JADRO, "borderPortraitPreferences", "simple");
  await zapis(JADRO, "showFilters", true);
  await zapis(JADRO, "lockSettings", { deselect: true, opacity: false, dragDrop: false });
  await zapis(JADRO, "masterLockEnabled", !game.user.isGM);
  // Klik na útok nebo kouzlo a pak klik na cíl. Bez cíle by Midi použití zrušilo.
  await zapis(JADRO, "enableTargetSelector", true);
  await zapis(DND, "showItemNames", false);
  await zapis(DND, "showItemUses", true);
  await zapis(DND, "showHPControls", false);
  await zapis(DND, "defaultPortraitImageSource", "token");
  await game.settings.set(ID, "verzeNastaveni", VERZE_NASTAVENI);
}

/** Nestvůrám se lišta nezakládá, zbytečně by se jim zapisovala data. */
async function nastaveniSveta() {
  if (!game.user.isActiveGM || game.settings.get(ID, "svetNastaven")) return;
  for (const klic of ["autoPopulateEnabled", "autoPopulatePassivesEnabled"]) await game.settings.set(DND, klic, false);
  await game.settings.set(ID, "svetNastaven", true);
}

Hooks.once("init", () => {
  game.settings.register(ID, "verzeNastaveni", { scope: "client", config: false, type: Number, default: 0 });
  game.settings.register(ID, "svetNastaven", { scope: "world", config: false, type: Boolean, default: false });
  game.settings.register(ID, "vybratFigurku", {
    name: "Vybrat mou figurku",
    hint: "Po otevření mapy a na začátku tvého tahu se vybere tvoje figurka, takže máš lištu hned před sebou.",
    scope: "client", config: true, type: Boolean, default: true
  });
  game.settings.register(ID, "oznameniTahu", {
    name: "Oznámit můj tah",
    hint: "Když na tebe v boji přijde řada, ukáže se přes obrazovku krátký nápis.",
    scope: "client", config: true, type: Boolean, default: true
  });
  registrujNastaveniAkci();
  registrujNastaveniSchopnosti();
  game.modules.get(ID).api = { naplnit, mojeFigurka };
});

Hooks.once("setup", async () => {
  if (!jeZapnuto()) return;
  prelozNastaveni();
  await vychoziNastaveni();
});

// Jádro hlásí připravenost až po registraci všech částí pro D&D.
Hooks.on("bg3HudRegistrationComplete", () => {
  const api = ui.BG3HOTBAR?.api;
  if (!api || api.ruListaHotova) return;
  api.ruListaHotova = true;
  const Filtr = api.getNamedHudPart("filter");
  if (Filtr) api.registerNamedHudParts({ filter: filtrSAkcemi(Filtr) });
  const Okno = api.getNamedHudPart("characterInfo");
  if (Okno) api.registerNamedHudParts({ characterInfo: sVysvetlenim(Okno) });
  api.registerContainer("ruSpolecneAkce", SpolecneAkce, { region: "left", order: 5 });
  prelozVykreslovacPopisku(api);
  upravVyberCile();
  upravPanel();
  dostavListu();
});

Hooks.once("ready", async () => {
  registrujZasahy();
  if (!jeZapnuto()) {
    if (game.user.isGM) ui.notifications.warn("Lišta jako v Baldur's Gate 3 potřebuje zapnuté moduly BG3 Inspired HUD – Core a D&D5e.");
    return;
  }
  registrujBoj();
  registrujSchopnosti();
  sledujTexty(() => {
    upravVyberCile();
    upravPanel();
    schovejStare();
    umistiBrzy();
    setTimeout(vyberMojiFigurku, 300);
  }, () => {
    // Lišta se po načtení staví po částech, a teprve teď může být celá.
    schovejStare();
    umistiBrzy();
    dostavListu();
  });
  addEventListener("resize", umistiBrzy);
  await nastaveniSveta();
});

Hooks.on("clientSettingChanged", klic => {
  if (klic === `${JADRO}.uiEnabled`) schovejStare();
  if (klic.startsWith(`${JADRO}.`)) umistiBrzy();
});
for (const udalost of ["collapseSidebar", "renderPlayers", "activateChatLog", "changeSidebarTab"]) {
  Hooks.on(udalost, () => { if (jeZapnuto()) setTimeout(umistiBrzy, 400); });
}
Hooks.on("canvasReady", () => { if (game.ready && jeZapnuto()) setTimeout(vyberMojiFigurku, 300); });
Hooks.on("controlToken", (figurka, vybrana) => {
  if (jeZapnuto()) setTimeout(() => { schovejStare(); umisti(); }, 1500);
  if (vybrana && jeZapnuto() && game.settings.get(JADRO, "uiEnabled")) setTimeout(() => naplnitKdyzPrazdna(figurka.actor), 600);
});
Hooks.on("renderApplicationV2", (okno, prvek) => { if (jeZapnuto()) prelozOkno(okno, prvek); });
Hooks.on("getSceneControlButtons", ovladani => {
  const nastroj = ovladani.tokens?.tools?.toggleBG3UI;
  if (nastroj) nastroj.title = "Lišta jako v Baldur's Gate 3 (H)";
});
