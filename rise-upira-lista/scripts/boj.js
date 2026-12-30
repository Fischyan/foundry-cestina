/** Akce, bonusová akce, reakce a pohyb během boje. Každý hráč počítá jen svoje postavy. */

const KLIC = "rise-upira-lista.boj";
const novy = () => ({ akce: 0, navic: 0, bonus: 0, reakce: 0, utoky: 0, sprint: 0, uhyb: false });

let pamet = {};
const uloz = () => sessionStorage.setItem(KLIC, JSON.stringify(pamet));
function nacti() {
  try { pamet = JSON.parse(sessionStorage.getItem(KLIC)) ?? {}; } catch { pamet = {}; }
}

/** Uloží změny stavu z jiných souborů a promítne je do lišty. */
export function ulozStav() {
  uloz();
  prekresli();
}

export const vBoji = postava => !!game.combat?.started
  && game.combat.combatants.some(b => b.actor?.uuid === postava?.uuid);

export function stavPostavy(postava) {
  const klic = `${game.combat?.id}|${postava.uuid}`;
  return pamet[klic] ??= novy();
}

/** Kolik útoků zbraní je v jedné akci. */
export function utokuZaAkci(postava, zbran) {
  const znaky = new Set(Array.from(postava.items, p => p.system?.identifier).filter(Boolean));
  if (znaky.has("three-extra-attacks")) return 4;
  if (znaky.has("two-extra-attacks")) return 3;
  if (znaky.has("extra-attack")) return 2;
  if (znaky.has("thirsting-blade") && (!zbran || zbran.system?.attackType !== "ranged")) return 2;
  return 1;
}

/** Zapíše použití. druh: action | bonus | reaction */
export function pouzito(postava, druh, { utok = false, zbran = null } = {}) {
  if (!postava || !vBoji(postava)) return;
  const s = stavPostavy(postava);
  // Útok navíc z Mistra velkých zbraní stojí bonusovou akci.
  if (druh === "action" && utok && zbran && s.utokZaBonus === zbran.id) {
    s.bonus = 1;
    delete s.utokZaBonus;
  } else if (druh === "bonus") s.bonus = 1;
  else if (druh === "reaction") s.reakce = 1;
  else if (druh === "action") {
    if (utok && s.utoky > 0) s.utoky--;
    else {
      s.akce++;
      s.utoky = utok ? utokuZaAkci(postava, zbran) - 1 : 0;
    }
  } else return;
  uloz();
  prekresli();
}

export function sprint(postava) {
  if (!vBoji(postava)) return;
  stavPostavy(postava).sprint++;
  uloz();
  prekresli();
}

export function uhyb(postava) {
  if (!vBoji(postava)) return;
  stavPostavy(postava).uhyb = true;
  uloz();
}

const cislo = n => (Math.round(n * 10) / 10).toLocaleString("cs");

/** Zbývající a celkový pohyb v jednotkách mapy, nebo null, když se nedá počítat. */
export function pohyb(postava, figurka) {
  const data = postava?.system?.attributes?.movement;
  const rychlost = Number(data?.speeds?.walk ?? 0);
  if (!figurka || !rychlost) return null;
  const mapa = String(canvas.scene?.grid?.units ?? "").replace(/\W/g, "").toLowerCase();
  const nejvic = Math.max(rychlost, Number(data.speeds?.fly) || 0);
  let celkem = nejvic;
  const jednotky = CONFIG.DND5E.movementUnits ?? {};
  if (data.units && mapa !== data.units) {
    if (!jednotky[mapa] || !jednotky[data.units]) return null;
    celkem = dnd5e.utils.convertLength(nejvic, data.units, { to: mapa, legacy: false }).value;
  }
  celkem *= 1 + stavPostavy(postava).sprint;
  const usel = (figurka.document.movementHistory ?? []).reduce((soucet, bod) => soucet + (bod.action !== "displace" && Number.isFinite(bod.cost) ? bod.cost : 0), 0);
  return { celkem, zbyva: Math.max(0, celkem - usel), jednotky: mapa };
}

function prvekPohybu(postava, figurka) {
  const p = pohyb(postava, figurka);
  if (!p) return null;
  const obal = document.createElement("div");
  obal.className = "ru-pohyb";
  obal.dataset.bg3Ui = "true";
  obal.dataset.tooltip = `Pohyb: zbývá ${cislo(p.zbyva)} z ${cislo(p.celkem)} ${p.jednotky}`;
  const pruh = document.createElement("div");
  pruh.style.width = `${p.celkem ? (100 * p.zbyva) / p.celkem : 0}%`;
  const popis = document.createElement("span");
  popis.textContent = `${cislo(p.zbyva)} ${p.jednotky}`;
  obal.append(pruh, popis);
  return obal;
}

/** Původní řada filtrů, která navíc sama zhasíná použité akce. */
export function filtrSAkcemi(Puvodni) {
  return class FiltrSAkcemi extends Puvodni {
    getD5eFilters() {
      return super.getD5eFilters()
        .filter(f => f.id !== "feature")
        .map(f => (["action", "bonus", "reaction"].includes(f.id) ? { ...f, alwaysShow: true } : f));
    }

    async render() {
      // Jádro po překreslení drží odkazy na zaniklá tlačítka, políčka by zůstala zhasnutá.
      const rucne = this._used.map(t => t.data.id);
      this._used = [];
      const prvek = await super.render();
      if (!vBoji(this.actor)) for (const t of this.getAllFilterButtons()) if (rucne.includes(t.data.id)) this.used = t;
      this.ruSrovnej();
      this.updateCellFilterState();
      return prvek;
    }

    // Jádro zhasnuté značky vrací při každém tahu, reakce se ale obnoví až na začátku vlastního.
    resetUsedFilters() {
      super.resetUsedFilters();
      this.ruSrovnej();
    }

    async update() {
      await super.update();
      this.ruSrovnej();
    }

    ruSrovnej() {
      if (!this.actor || !this.element) return;
      this.element.querySelector(".ru-pohyb")?.remove();
      this.element.querySelector(".ru-utoky")?.remove();
      const boj = vBoji(this.actor);
      const s = boj ? stavPostavy(this.actor) : novy();
      const pouzite = { action: s.akce >= 1 + s.navic, bonus: !!s.bonus, reaction: !!s.reakce };
      for (const tlacitko of this.getAllFilterButtons()) {
        const ma = pouzite[tlacitko.data.id];
        // Mimo boj si hráč smí značky přepínat pravým tlačítkem sám.
        if (ma === undefined || (!boj && !this.ruBylBoj)) continue;
        if (ma !== this._used.includes(tlacitko)) this.used = tlacitko;
      }
      this.ruBylBoj = boj;
      document.getElementById("bg3-hotbar-container")?.classList.toggle("ru-dalsi-utok", boj && (s.utoky > 0 || !!s.utokZaBonus));
      if (!boj) return;
      if (s.utoky > 0) {
        const zbyva = document.createElement("span");
        zbyva.className = "ru-utoky";
        zbyva.textContent = `+${s.utoky}`;
        zbyva.dataset.tooltip = "Zbývající útoky z téhle akce";
        this.getAllFilterButtons().find(f => f.data.id === "action")?.element.append(zbyva);
      }
      const radek = prvekPohybu(this.actor, this.token);
      if (radek) this.element.append(radek);
    }
  };
}

export function prekresli() {
  ui.BG3HUD_APP?.components?.filters?.ruSrovnej?.();
}

function napisTahu(postava) {
  document.getElementById("ru-tvuj-tah")?.remove();
  const napis = document.createElement("div");
  napis.id = "ru-tvuj-tah";
  const velky = document.createElement("strong");
  velky.textContent = "Jsi na řadě";
  const maly = document.createElement("span");
  maly.textContent = postava.name;
  napis.append(velky, maly);
  document.body.append(napis);
  setTimeout(() => napis.remove(), 2600);
}

async function zacatekTahu(boj) {
  const postava = boj.combatant?.actor;
  if (!postava) return;
  const klic = `${boj.id}|${postava.uuid}`;
  const melUhyb = pamet[klic]?.uhyb;
  pamet[klic] = novy();
  uloz();
  prekresli();
  if (melUhyb && postava.isOwner) await postava.toggleStatusEffect("dodging", { active: false });
  if (game.user.isGM || !postava.isOwner) return;
  if (game.settings.get("rise-upira-lista", "vybratFigurku")) boj.combatant.token?.object?.control({ releaseOthers: true });
  if (game.settings.get("rise-upira-lista", "oznameniTahu")) napisTahu(postava);
}

export function registrujBoj() {
  nacti();
  // Midi použití bez označeného cíle zruší až dodatečně: vrátí pozici kouzla a smaže kartu ze zpráv.
  const vratitelne = new Map();
  Hooks.on("deleteChatMessage", zprava => {
    const pred = vratitelne.get(zprava.id);
    vratitelne.delete(zprava.id);
    if (!pred || !pamet[pred.klic] || Date.now() - pred.kdy > 10_000) return;
    pamet[pred.klic] = pred.stav;
    uloz();
    prekresli();
  });
  Hooks.on("dnd5e.postUseActivity", (aktivita, _volby, vysledek) => {
    const predmet = aktivita.item;
    if (vBoji(aktivita.actor) && vysledek?.message?.id) {
      vratitelne.set(vysledek.message.id, {
        klic: `${game.combat.id}|${aktivita.actor.uuid}`, stav: { ...stavPostavy(aktivita.actor) }, kdy: Date.now()
      });
    }
    pouzito(aktivita.actor, aktivita.activation?.type, {
      utok: aktivita.type === "attack" && predmet?.type === "weapon",
      zbran: predmet
    });
    if (predmet?.system?.identifier === "action-surge" && vBoji(aktivita.actor)) {
      stavPostavy(aktivita.actor).navic++;
      uloz();
      prekresli();
    }
  });
  let posledni = null;
  Hooks.on("updateCombat", (boj, zmena) => {
    if (boj !== game.combat || !boj.started || !("turn" in zmena || "round" in zmena)) return;
    const ted = `${boj.id}|${boj.round}|${boj.turn}`;
    if (ted === posledni) return;
    posledni = ted;
    zacatekTahu(boj).catch(chyba => console.error("rise-upira-lista | začátek tahu", chyba));
  });
  Hooks.on("deleteCombat", boj => {
    for (const klic of Object.keys(pamet)) if (klic.startsWith(`${boj.id}|`)) delete pamet[klic];
    uloz();
    prekresli();
  });
  const pohnulSe = dokument => {
    if (dokument.actor?.uuid === ui.BG3HUD_APP?.currentActor?.uuid) setTimeout(prekresli, 50);
  };
  Hooks.on("moveToken", pohnulSe);
  Hooks.on("updateToken", pohnulSe);
}
