import { ID, registrujVypinace, zapojSocket } from "./spolecne.js";
import { nanecisto, zapis, vrat, initZapis, KNIHOVNA, VERZE } from "./zapis.js";
import { initPoZasahu } from "./pozasahu.js";
import { initPlochy } from "./plochy.js";
import { initOdvety } from "./odvety.js";
import { initStul } from "./stul.js";
import { initDalsi } from "./dalsi.js";
import { initSvetla } from "./svetla.js";
import { initPrilezitost } from "./prilezitost.js";
import { initLegendy } from "./legendy.js";
import { initKontaminace } from "./kontaminace.js";

Hooks.once("init", registrujVypinace);
Hooks.once("ready", () => {
  if (game.system.id !== "dnd5e" || !globalThis.MidiQOL) return;
  zapojSocket();
  for (const [jmeno, fn] of Object.entries({ initZapis, initPoZasahu, initPlochy, initOdvety, initStul, initDalsi, initSvetla, initPrilezitost, initLegendy, initKontaminace })) {
    try { fn(); } catch (e) { console.error(`${ID} | ${jmeno}`, e); }
  }
  game.modules.get(ID).api = { nanecisto, zapis, vrat, KNIHOVNA, VERZE };
});
