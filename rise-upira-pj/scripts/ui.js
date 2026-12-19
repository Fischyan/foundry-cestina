// Říše upíra – jednotný vzhled: karty do chatu, tlačítka v kartách, deníky ve stylu Říše.

export const MOD = "rise-upira-pj";

const escUi = (s) => foundry.utils.escapeHTML(String(s ?? ""));

/**
 * Karta do chatu ve stylu Říše upíra.
 * kind: "session" | "day" | "renown" | "ledger" | "craft" | "harvest" | "front" | "auto" | "info"
 * buttons: [{label, icon, action, arg}] – tlačítka funguji jen pro PJ (viz hook níže).
 */
export function card({ title, icon = "fa-chess-rook", kind = "info", sub = "", body = "", buttons = [] }) {
  const btns = buttons.length
    ? `<div class="rup-card-buttons">${buttons
        .map(
          (b) =>
            `<button type="button" data-rup-action="${escUi(b.action)}" data-rup-arg="${escUi(b.arg ?? "")}"><i class="fa-solid ${escUi(b.icon ?? "fa-play")}"></i> ${escUi(b.label)}</button>`
        )
        .join("")}</div>`
    : "";
  return `<div class="rup-card rup-card--${kind}">
<header class="rup-card-head"><i class="fa-solid ${icon}"></i><div><h3>${title}</h3>${sub ? `<span class="rup-card-sub">${sub}</span>` : ""}</div></header>
<div class="rup-card-body">${body}</div>${btns}</div>`;
}

/** Akce tlačítek v kartách. Ostatní soubory sem přidávají své akce. */
export const CARD_ACTIONS = {};

Hooks.on("renderChatMessageHTML", (message, html) => {
  const root = html instanceof HTMLElement ? html : html?.[0];
  if (!root) return;
  for (const b of root.querySelectorAll("[data-rup-action]")) {
    if (!game.user.isGM) {
      b.remove();
      continue;
    }
    b.addEventListener("click", async (ev) => {
      ev.preventDefault();
      const fn = CARD_ACTIONS[b.dataset.rupAction];
      if (!fn) return ui.notifications.warn("Tahle akce už není k dispozici.");
      b.disabled = true;
      try {
        await fn(b.dataset.rupArg, message);
      } catch (e) {
        console.error(MOD, e);
        ui.notifications.error(`Akce selhala: ${e.message}`);
      } finally {
        b.disabled = false;
      }
    });
  }
});

/* Deníky modulu (role rupRole) a deníky s vlajkou world.rupTheme dostanou vzhled Říše. */
function themeJournal(app) {
  try {
    if (!game.settings.get(MOD, "themeJournals")) return;
    const doc = app.document;
    const j = doc?.documentName === "JournalEntry" ? doc : doc?.parent;
    if (!j?.flags?.world) return;
    if (j.getFlag("world", "rupRole") || j.getFlag("world", "rupTheme")) app.element?.classList.add("rup-themed");
  } catch (e) {
    /* nic */
  }
}
Hooks.on("renderJournalEntrySheet", themeJournal);
Hooks.on("renderJournalEntryPageSheet", themeJournal);
