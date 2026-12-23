// Skryje hráčům jména NPC a nestvůr v pořadí boje (boční panel) a ve zprávě o iniciativě. Jen vzhled u hráče, data se nemění. PJ vidí vše.
const NEZNAMA = "Neznámá bytost";
// Jméno smí hráč vidět u postav hráčů a u figurek, které mají jméno zobrazené všem.
const tajne = (combatant) => !combatant.hasPlayerOwner && !combatant.isOwner && ![CONST.TOKEN_DISPLAY_MODES.HOVER, CONST.TOKEN_DISPLAY_MODES.ALWAYS].includes(combatant.token?.displayName);
Hooks.on("renderCombatTracker", (app, html) => {
  if (game.user.isGM) return;
  const el = html instanceof HTMLElement ? html : html[0];
  for (const li of el.querySelectorAll("[data-combatant-id]")) {
    const c = app.viewed?.combatants.get(li.dataset.combatantId);
    if (!c || !tajne(c)) continue;
    const jmeno = li.querySelector(".name");
    if (jmeno) jmeno.textContent = NEZNAMA;
    const img = li.querySelector("img");
    if (img) img.alt = NEZNAMA;
  }
});
Hooks.on("renderChatMessageHTML", (message, html) => {
  if (game.user.isGM || !message.getFlag("core", "initiativeRoll")) return;
  const { scene, token, actor, alias } = message.speaker;
  const t = game.scenes.get(scene)?.tokens.get(token), a = t?.actor ?? game.actors.get(actor);
  if (a?.hasPlayerOwner || a?.isOwner || [30, 50].includes(t?.displayName)) return;
  const jmena = [...new Set([alias, t?.name, a?.name])].filter(Boolean).sort((x, y) => y.length - x.length);
  const projdi = document.createTreeWalker(html, NodeFilter.SHOW_TEXT);
  while (projdi.nextNode()) for (const j of jmena) projdi.currentNode.data = projdi.currentNode.data.replaceAll(j, NEZNAMA);
  for (const img of html.querySelectorAll("img[alt], img[title]")) { img.alt = NEZNAMA; img.removeAttribute("title"); }
});
