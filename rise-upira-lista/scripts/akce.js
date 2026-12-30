import { pouzito, sprint, uhyb, vBoji } from "./boj.js";
import { ZARIDI, akceZaridi, soStrceni } from "./zasahy.js";
import { vcasnyUstup } from "./schopnosti.js";

/** Akce, které má každý. Texty jsou zkrácené a sedí s tahákem pro hráče. */
const AKCE = [
  { id: "sprint", jmeno: "Sprint", ikona: "fa-person-running", text: "Do konce tahu máš navíc tolik pohybu, kolik je tvoje rychlost." },
  { id: "odpoutani", jmeno: "Odpoutání", ikona: "fa-person-walking-arrow-right", text: "Do konce tahu tvůj pohyb nevyvolá příležitostné útoky." },
  { id: "uhyb", jmeno: "Úhyb", ikona: "fa-shield-halved", text: "Do začátku tvého dalšího tahu mají útoky na tebe nevýhodu, pokud útočníka vidíš, a ty máš výhodu na záchrany Obratnosti." },
  { id: "pomoc", jmeno: "Pomoc", ikona: "fa-handshake-angle", text: "Pomůžeš spojenci: dostane výhodu na příští ověření nebo na útok proti nepříteli, u kterého stojíš." },
  { id: "skryvani", jmeno: "Skrývání", ikona: "fa-user-ninja", text: "Hodíš si na Nenápadnost. Potřebuješ úkryt, kde tě nikdo nevidí. Jestli se to povedlo, řekne PJ." },
  { id: "hledani", jmeno: "Hledání", ikona: "fa-magnifying-glass", text: "Rozhlédneš se a hodíš si na Vnímání." },
  { id: "strceni", jmeno: "Strčit nebo chytit", ikona: "fa-hand-fist", utok: true, text: "Místo jednoho útoku cíl odstrčíš, srazíš na zem, nebo ho chytíš." },
  { id: "priprava", jmeno: "Příprava", ikona: "fa-hourglass-half", text: "Řekneš, na co čekáš a co pak uděláš. Až to nastane, provedeš to jako reakci." }
];

const bezpecne = text => foundry.utils.escapeHTML(String(text));

async function zprava(postava, figurka, akce, jakoBonus) {
  const navic = akce.id === "strceni"
    ? `<p>Cíl hází záchranu Síly nebo Obratnosti (vybere si) proti <strong>SO ${soStrceni(postava)}</strong>.</p>` : "";
  await ChatMessage.implementation.create({
    speaker: ChatMessage.implementation.getSpeaker({ actor: postava, token: figurka?.document }),
    content: `<div class="ru-akce-zprava"><h4><i class="fa-solid ${akce.ikona}"></i> ${bezpecne(akce.jmeno)}${jakoBonus ? " (bonusová akce)" : ""}</h4><p>${bezpecne(akce.text)}</p>${navic}</div>`
  });
}

export async function proved(postava, figurka, id, { bonus = false } = {}) {
  const akce = AKCE.find(a => a.id === id);
  if (!akce || !postava?.isOwner) return;
  if (await vcasnyUstup(postava, id, bonus)) bonus = true;
  const naMape = figurka?.document ?? postava.getActiveTokens?.(true, true)?.[0];
  if (ZARIDI[id] && akceZaridi() && naMape) {
    if (await ZARIDI[id](naMape)) pouzito(postava, bonus ? "bonus" : "action", { utok: !!akce.utok });
    return;
  }
  if (id === "skryvani" || id === "hledani") {
    const hod = await postava.rollSkill({ skill: id === "skryvani" ? "ste" : "prc" });
    if (!hod?.length) return; // hráč okno s hodem zavřel
  }
  await zprava(postava, figurka, akce, bonus);
  if (id === "sprint") sprint(postava);
  if (id === "uhyb") {
    const ucinek = await postava.toggleStatusEffect("dodging", { active: true });
    // Značka, podle které PJ úhyb uklidí i tehdy, když boj skončí dřív než další tah.
    if (ucinek?.setFlag) await ucinek.setFlag("rise-upira-lista", "druh", "uhyb");
    uhyb(postava);
  }
  pouzito(postava, bonus ? "bonus" : "action", { utok: !!akce.utok });
}

/** Sloupec společných akcí vedle zbraní. Rozhraní dané jádrem lišty: render() a destroy(). */
export class SpolecneAkce {
  constructor({ actor = null, token = null } = {}) {
    this.actor = actor;
    this.token = token;
    this.element = null;
  }

  async render() {
    this.element ??= Object.assign(document.createElement("div"), { className: "ru-spolecne-akce" });
    this.element.dataset.bg3Ui = "true";
    this.element.replaceChildren(...(this.actor ? AKCE.map(a => this.#tlacitko(a)) : []));
    return this.element;
  }

  #tlacitko(akce) {
    const tlacitko = document.createElement("button");
    tlacitko.type = "button";
    tlacitko.dataset.akce = akce.id;
    tlacitko.dataset.bg3Ui = "true";
    tlacitko.dataset.tooltip = `<strong>${akce.jmeno}</strong><br>${akce.text}<br><em>Pravé tlačítko: jako bonusová akce</em>`;
    tlacitko.dataset.tooltipDirection = "UP";
    tlacitko.setAttribute("aria-label", akce.jmeno);
    const ikona = document.createElement("i");
    ikona.className = `fa-solid ${akce.ikona}`;
    tlacitko.append(ikona);
    const klik = async (udalost, bonus) => {
      udalost.preventDefault();
      udalost.stopPropagation();
      if (tlacitko.disabled) return;
      tlacitko.disabled = true;
      try { await proved(this.actor, this.token, akce.id, { bonus }); }
      finally { tlacitko.disabled = false; }
    };
    tlacitko.addEventListener("click", u => klik(u, false));
    tlacitko.addEventListener("contextmenu", u => klik(u, true));
    return tlacitko;
  }

  destroy() {
    this.element?.remove();
    this.element = null;
  }
}

export { AKCE, vBoji };
