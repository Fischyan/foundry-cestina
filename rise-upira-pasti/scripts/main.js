import { ID, DRUHY, registrujNastaveni, zapojSocket, pastiSceny, bezpecne } from "./spolecne.js";
import { registrujChovani } from "./chovani.js";
import { initJadro, spust, odhal, nastraz, zneskodni, smaz } from "./jadro.js";
import { initHrac, initChat } from "./hrac.js";
import { initOkno, initTlacitko, otevri, poloz } from "./okno.js";
import { pripravBytost, vlastniKarta } from "./karty.js";

Hooks.once("init", () => { registrujNastaveni(); registrujChovani(); initTlacitko(); initChat(); });
Hooks.once("ready", () => {
  if (game.system.id !== "dnd5e" || !globalThis.MidiQOL) return;
  zapojSocket();
  for (const [jmeno, fn] of Object.entries({ initJadro, initHrac, initOkno })) { try { fn(); } catch (e) { console.error(`${ID} | ${jmeno}`, e); } }
  game.modules.get(ID).api = { DRUHY, otevri, poloz, pastiSceny, spust, odhal, nastraz, zneskodni, smaz, pripravBytost, vlastniKarta };
  if (game.user.isGM) bezpecne(async () => {
    const bez = game.settings.get("core", "noCanvas") === true;
    if ((game.user.getFlag(ID, "bezMapy") ?? false) !== bez) await game.user.setFlag(ID, "bezMapy", bez);
  })();
});
