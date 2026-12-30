// Říše upíra – nepřítel, který přežil. PJ klikne „Utekl“, vybere jizvu a vznikne upravená kopie karty, která se po pár sezeních připomene.
// Koho z příběhu vynechat a kdo už utekl, je jen v kompendiu PJ (viz zapisnik.js). Tady žádná jména nejsou.
import { zapnuto } from "./funkce.js";
import { pridej, naAkci } from "./mista.js";
import { card, CARD_ACTIONS } from "./ui.js";
import { pjDenik, holeJmeno } from "./zapisnik.js";

const MOD = "rise-upira-pj";
const W = "world";
const ID = "mstitel";
const BALICEK = "stavba-1230/mstitel";
export const NEJVYS_ZIVY = 1;
export const NEJVYS_CELKEM = 3;
const OD = 2;
const DO = 4;
const esc = (s) => foundry.utils.escapeHTML(String(s ?? ""));
let D;

/**
 * Jizvy: jedna posila, jedna slabina. zmeny = [klíč, hodnota] na kartě kopie, zivoty = násobek nejvyšších životů, pj = co musí ohlídat PJ.
 * dv = typ zranění, který bolí dvojnásob (nenabídne se tomu, komu ten typ neubližuje). lide = jen pro humanoidy a nemrtvé.
 */
export const JIZVY = [
  { id: "popalenina", poznat: "s popálenou tváří", nazev: "Popálená tvář", posila: "zuřivější, na blízko bije o 3 víc", slabina: "oheň ho bolí dvojnásob", dv: "fire", zmeny: [["system.bonuses.mwak.damage", "3"]] },
  { id: "zlomena-zebra", poznat: "s ovázanými žebry", nazev: "Zlomená žebra", posila: "zocelený, má o čtvrtinu víc životů", slabina: "tupé rány ho bolí dvojnásob", dv: "bludgeoning", zivoty: 1.25 },
  { id: "zelezna-ruka", poznat: "s železnou rukou", nazev: "Železná ruka", posila: "na blízko bije o 4 víc", slabina: "blesk ho bolí dvojnásob, kov ho přitahuje", dv: "lightning", zmeny: [["system.bonuses.mwak.damage", "4"]], lide: true },
  { id: "chroma-noha", poznat: "s chromou nohou", nazev: "Chromá noha", posila: "obrnil se trpělivostí, má o čtvrtinu víc životů", slabina: "je o 3 metry pomalejší", zivoty: 1.25, zmeny: [["system.attributes.movement.bonus", "-3"]] },
  { id: "omrzle-prsty", poznat: "s černými prsty", nazev: "Omrzlé prsty", posila: "chlad mu skoro nevadí", slabina: "zbraň mu snadno vypadne", pj: "Kdo se ho pokusí odzbrojit, má na to výhodu.", zmeny: [["system.traits.dr.value", "cold"]], lide: true },
  { id: "useknute-ucho", poznat: "bez ucha", nazev: "Useknuté ucho", posila: "opatrnější, má o čtvrtinu víc životů", slabina: "zprava neslyší", pj: "Kdo se plíží zprava, má na to výhodu.", zivoty: 1.25 },
  { id: "bile-oko", poznat: "s bílým okem", nazev: "Bílé oko", posila: "na blízko bije o 3 víc", slabina: "do dálky nevidí", pj: "Na cíle dál než 9 metrů útočí s nevýhodou.", zmeny: [["system.bonuses.mwak.damage", "3"]] },
  { id: "sediny", poznat: "s vlasy bílými přes noc", nazev: "Přes noc šedivý", posila: "poučil se, má o čtvrtinu víc životů", slabina: "z toho, kdo ho zranil, má strach", pj: "Když je ten, kdo ho zranil, vedle něj, útočí s nevýhodou.", zivoty: 1.25 }
];

/** Tři jizvy na výběr. Napřed ty, které sedí k tomu, kdo ho zranil, zbytek podle jména, ať nejsou pokaždé stejné. */
export function nabidka(zdroj, prednost = []) {
  const t = zdroj.system?.traits ?? {};
  const imunni = (typ) => ["di", "dr", "dv"].some((k) => [...(t[k]?.value ?? [])].includes(typ));
  const typ = zdroj.system?.details?.type?.value;
  const jde = JIZVY.filter((j) => !(j.dv && imunni(j.dv)) && !(j.lide && !["humanoid", "undead"].includes(typ)) && !(j.id === "omrzle-prsty" && imunni("cold")));
  const posun = [...String(zdroj.name)].reduce((s, c) => s + c.codePointAt(0), 0) % Math.max(1, jde.length);
  const zbytek = [...jde.slice(posun), ...jde.slice(0, posun)];
  const napred = prednost.map((id) => jde.find((j) => j.id === id)).filter(Boolean);
  return [...new Set([...napred, ...zbytek])].slice(0, 3);
}

/** Kopie karty s jizvou. Původní karta se nemění. */
export function kopie(zdroj, jizva, { jmeno, kdo, slozka = null, zeton = null, sezeni = 0 }) {
  const o = foundry.utils.deepClone(zdroj);
  for (const k of ["_id", "_stats", "sort"]) delete o[k];
  const hp = o.system.attributes.hp;
  hp.max = Math.max(1, Math.round((Number(hp.max) || Number(hp.value) || 1) * (jizva.zivoty ?? 1)));
  Object.assign(hp, { value: hp.max, temp: null, tempmax: null });
  const zmeny = [...(jizva.zmeny ?? []), ...(jizva.dv ? [["system.traits.dv.value", jizva.dv]] : [])];
  const popis = `<p><strong>Jen pro PJ.</strong> Utekl v sezení ${sezeni}, zranil ho nejvíc: ${esc(kdo)}.</p><p><strong>Posila:</strong> ${esc(jizva.posila)}.<br><strong>Slabina:</strong> ${esc(jizva.slabina)}.${jizva.pj ? ` <em>${esc(jizva.pj)}</em>` : ""}</p>`;
  const bio = (o.system.details ??= {}).biography ?? {};
  o.system.details.biography = { ...bio, value: popis + (bio.value ?? ""), public: "" };
  const vlajky = { ...(o.flags?.[W] ?? {}) };
  for (const k of ["balicek", "rupPostava"]) delete vlajky[k];
  o.flags = { ...o.flags, [W]: { ...vlajky, balicek: BALICEK } };
  delete o.flags.core;
  const efekt = { name: jizva.nazev, img: "icons/svg/blood.svg", type: "base", transfer: false, disabled: false, description: popis, statuses: [], system: { changes: zmeny.map(([key, value]) => ({ key, value, type: "add", phase: "initial", priority: null })) } };
  // Zbylé stavy z boje (omráčení, soustředění…) se s ním nevrátí.
  o.effects = [...(o.effects ?? []).filter((e) => !(e.statuses?.length) && !e.origin), efekt];
  const p = { ...(o.prototypeToken ?? {}), ...(zeton ? { texture: zeton.texture, width: zeton.width, height: zeton.height } : {}) };
  for (const k of ["_id", "delta", "actorId", "flags"]) delete p[k];
  return { ...o, name: jmeno, folder: slozka, ownership: { default: 0 }, prototypeToken: { ...p, name: jmeno, actorLink: true, displayName: CONST.TOKEN_DISPLAY_MODES?.OWNER_HOVER ?? 20, disposition: -1 } };
}

/* --- Kdo koho zranil: porovnají se životy na začátku a na konci každého tahu. Jen v paměti prohlížeče PJ. --- */
let boj = null;
export let prezili = [];
const zivoty = (c) => Number(c.actor?.system?.attributes?.hp?.value) || 0;
const nepritel = (c) => c.actor?.type === "npc" && !c.actor.hasPlayerOwner && c.token?.disposition === CONST.TOKEN_DISPOSITIONS.HOSTILE;
export function sleduj(combat) {
  if (!boj || boj.id !== combat.id) boj = { id: combat.id, hp: new Map(), rany: new Map(), tah: null };
  for (const c of combat.combatants ?? []) {
    if (!nepritel(c)) continue;
    const ted = zivoty(c);
    const ztrata = (boj.hp.get(c.token.uuid) ?? ted) - ted;
    if (ztrata > 0 && boj.tah) {
      const r = boj.rany.get(c.token.uuid) ?? {};
      r[boj.tah] = (r[boj.tah] ?? 0) + ztrata;
      boj.rany.set(c.token.uuid, r);
    }
    boj.hp.set(c.token.uuid, ted);
  }
  const kdo = combat.combatant?.actor;
  boj.tah = kdo?.type === "character" && kdo.hasPlayerOwner ? kdo.id : null;
}
export const nejvicZranil = (uuid) => Object.entries(boj?.rany.get(uuid) ?? {}).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

let pracuje = false;
export const Mstitel = {
  async stav() {
    const j = await pjDenik();
    const s = j?.getFlag(W, "mstitel");
    return s ? { j, vyloucit: s.vyloucit ?? {}, hrdinove: s.hrdinove ?? {}, seznam: s.seznam ?? [] } : null;
  },
  zije(z) {
    const a = game.actors.get(z.actorId);
    return z.stav === "zije" && !!a && (Number(a.system.attributes.hp.value) || 0) > 0;
  },
  /** Proč z téhle postavy mstitel nebude. Prázdné = může. */
  procNe(actor, s) {
    if (!s) return "Chybí seznam hlavních postav, bez něj se mstitel nedělá.";
    if (!actor || actor.type !== "npc" || actor.hasPlayerOwner) return "Tohle není nepřítel.";
    const ids = [actor.id, actor.token?.actorId].filter(Boolean);
    const jm = holeJmeno(actor.name);
    const vNexusu = game.journal.some((j) => {
      const u = j.flags?.["augur-nexus"]?.campaignEntity?.projections?.actorUuid;
      return u && ids.some((i) => u === `Actor.${i}`);
    });
    if (vNexusu || s.vyloucit.id?.some((i) => ids.includes(i)) || s.vyloucit.jmena?.some((x) => jm === x || jm.startsWith(`${x} `) || jm.startsWith(`${x},`))) return "Tahle postava má v příběhu svoje místo. Jestli uteče, prostě uteče.";
    if (actor.getFlag(W, "balicek") === BALICEK) return "Tenhle už jednu jizvu má.";
    if (actor.system.details?.type?.swarm) return "Z hejna mstitel nebude.";
    if (s.seznam.length >= NEJVYS_CELKEM) return `Tři mstitelé za kampaň stačí. Tenhle ať zmizí navždy.`;
    if (s.seznam.some((z) => this.zije(z))) return "Jeden mstitel už po svém jde. Druhý by mu ubral na síle.";
    return "";
  },
  sezeni() {
    return D.Session.get().no || 0;
  },

  /** Okno se třemi jizvami. Vrací { jizva, kdo, kdoId, jmeno, skryt } nebo null. */
  async vyber(actor, s, uuid) {
    const hrdinove = D.partyActors();
    const nejvic = nejvicZranil(uuid);
    const zaklad = actor.name.replace(/\s*\([^)]*\)/g, "").trim();
    const radky = (id) => nabidka(actor, s.hrdinove[id] ?? []).map((j, i) => `<label class="rup-pick"><input type="radio" name="jizva" value="${j.id}"${i ? "" : " checked"}> <span><b>${esc(j.nazev)}</b> <small>${esc(j.posila)} · <em>${esc(j.slabina)}</em></small></span></label>`).join("");
    return foundry.applications.api.DialogV2.wait({
      window: { title: `Utekl: ${zaklad}`, icon: "fa-solid fa-person-running" },
      position: { width: 440 },
      content: `<label>Zranil ho nejvíc <select name="kdo"><option value="">celá družina</option>${hrdinove.map((a) => `<option value="${a.id}"${a.id === nejvic ? " selected" : ""}>${esc(a.name)}</option>`).join("")}</select></label>
<div data-jizvy>${radky(nejvic)}</div>
<label>Jak si nechá říkat <input type="text" name="jmeno" maxlength="60" placeholder="doplní se podle jizvy"></label>
<label class="rup-pick"><input type="checkbox" name="skryt" checked> <span>Schovat figurku z mapy</span></label>`,
      render: (_ev, dialog) => {
        const el = dialog?.element ?? dialog;
        el?.querySelector?.("[name=kdo]")?.addEventListener("change", (ev) => { el.querySelector("[data-jizvy]").innerHTML = radky(ev.target.value); });
      },
      buttons: [
        { action: "ano", label: "Vrátí se", icon: "fa-solid fa-skull", default: true, callback: (_ev, button) => {
          const f = button.form.elements;
          const jizva = JIZVY.find((j) => j.id === f.jizva.value) ?? nabidka(actor)[0];
          const a = hrdinove.find((x) => x.id === f.kdo.value);
          return { jizva, kdo: a?.name ?? "celá družina", kdoId: a?.id ?? "", jmeno: f.jmeno.value.trim() || `${zaklad}, ${jizva.nazev}`, skryt: f.skryt.checked };
        } },
        { action: "ne", label: "Nechat být", icon: "fa-solid fa-xmark", callback: () => null }
      ],
      rejectClose: false
    });
  },

  /** uuid figurky (nebo karty) nepřítele, který utekl. */
  async utekl(uuid) {
    if (!game.user.isGM || !zapnuto(ID) || pracuje) return null;
    pracuje = true;
    try {
      const doc = await fromUuid(uuid);
      const token = doc?.documentName === "Token" ? doc : null;
      const actor = token?.actor ?? doc;
      if (!actor) return ui.notifications.warn("Tahle figurka už na mapě není."), null;
      const ne = this.procNe(actor, await this.stav());
      if (ne) return ui.notifications.info(ne), null;
      const v = await this.vyber(actor, await this.stav(), uuid);
      if (!v?.jizva) return null;
      // Okno mohlo být otevřené dlouho a druhé zařízení mohlo být rychlejší.
      const s = await this.stav();
      const ted = this.procNe(actor, s);
      if (ted) return ui.notifications.info(ted), null;
      return await this.zaloz(actor, token, v, s);
    } finally {
      pracuje = false;
    }
  },
  async zaloz(actor, token, v, s) {
    const n = this.sezeni();
    const slozka = game.folders.find((f) => f.type === "Actor" && f.getFlag(W, "balicek") === BALICEK) ?? (await Folder.create({ name: "PJ – Kdo přežil", type: "Actor", flags: { [W]: { balicek: BALICEK } } }));
    const nova = await Actor.create(kopie(actor.toObject(), v.jizva, { jmeno: v.jmeno, kdo: v.kdo, slozka: slozka.id, sezeni: n, zeton: token ? { texture: foundry.utils.deepClone(token.toObject().texture), width: token.width, height: token.height } : null }));
    if (!nova) return null;
    const co = `Nechali utéct: ${v.jmeno}. Jizva: ${v.jizva.nazev.toLowerCase()}.`;
    const kdy = Array.from({ length: DO - OD + 1 }, (_, i) => `S${n + OD + i}`).join(", ");
    await D.Svet.pridejOzveny([{ sez: n, kdo: v.kdo, co, pamatuje: v.jmeno, kdy, jak: `Může se vrátit (karta ve složce „PJ – Kdo přežil“). Slabina: ${v.jizva.slabina}.${v.jizva.pj ? ` ${v.jizva.pj}` : ""}` }]);
    let skryty = "";
    if (token && v.skryt && !token.hidden) {
      await token.update({ hidden: true });
      skryty = token.uuid;
    }
    await s.j.setFlag(W, "mstitel.seznam", [...s.seznam, { actorId: nova.id, jmeno: v.jmeno, sez: n, stav: "zije", co, skryty, jizva: v.jizva.id }]);
    Hooks.callAll("riseUpira.mstitel");
    prezili = prezili.filter((x) => x.uuid !== token?.uuid);
    await ChatMessage.create({
      whisper: ChatMessage.getWhisperRecipients("GM"),
      content: card({
        kind: "auto", icon: "fa-skull", title: "Tenhle se vrátí", sub: "Vidíš to jen ty",
        body: `<p>@UUID[${nova.uuid}]{${esc(v.jmeno)}}: ${esc(v.jizva.posila)}, ale ${esc(v.jizva.slabina)}.${v.jizva.pj ? ` <em>${esc(v.jizva.pj)}</em>` : ""}</p><p>Připomene se mezi sezením ${n + OD} a ${n + DO}.</p>`,
        buttons: [{ label: "Vzít zpátky", icon: "fa-rotate-left", action: "mstVratit", arg: nova.id }]
      })
    });
    return nova;
  },

  /** Úplné vrácení: karta, ozvěna, figurka i místo v počtu tří. */
  async vrat(actorId) {
    if (!game.user.isGM) return false;
    const s = await this.stav();
    const z = s?.seznam.find((x) => x.actorId === actorId);
    if (!z) return ui.notifications.info("Tohle už je vrácené."), false;
    const a = game.actors.get(actorId);
    if (a?.getFlag(W, "balicek") === BALICEK) await a.delete();
    const d = D.Svet.data();
    const bez = d.ozveny.filter((o) => !(o.co === z.co && o.pamatuje === z.jmeno));
    if (bez.length !== d.ozveny.length) await D.Svet.uloz({ ...d, ozveny: bez });
    if (z.skryty) await (await fromUuid(z.skryty))?.update({ hidden: false });
    await s.j.setFlag(W, "mstitel.seznam", s.seznam.filter((x) => x !== z));
    Hooks.callAll("riseUpira.mstitel");
    ui.notifications.info(`Vráceno: ${z.jmeno} se nevrátí.`);
    return true;
  },
  /** Konec příběhu mstitele. Karta zůstává a do tří se počítá dál. */
  async konec(actorId) {
    if (!game.user.isGM || !zapnuto(ID)) return;
    const s = await this.stav();
    if (s) await s.j.setFlag(W, "mstitel.seznam", s.seznam.map((z) => (z.actorId === actorId ? { ...z, stav: "konec" } : z)));
    Hooks.callAll("riseUpira.mstitel");
  },

  /** Tlačítko na cizí kartu (Konec boje). arg = uuid figurky. */
  tlacitko: (uuid, jmeno) => ({ label: `Utekl: ${jmeno}`, icon: "fa-person-running", action: "mstUtekl", arg: uuid }),
  /** Kdo z boje přežil a může být mstitelem: [{uuid, jmeno}]. */
  async kandidati(combat = null) {
    const s = await this.stav();
    const l = combat ? prezivsi(combat) : prezili;
    return s ? l.filter((x) => { const a = fromUuidSync(x.uuid)?.actor; return a && !this.procNe(a, s); }) : [];
  },

  async panel() {
    const s = await this.stav();
    if (!s) return "";
    const zivy = s.seznam.find((z) => this.zije(z));
    const vybrane = (canvas?.tokens?.controlled ?? []).map((t) => ({ uuid: t.document.uuid, jmeno: t.document.name }));
    const zBoje = game.combat ? prezivsi(game.combat) : prezili;
    const l = [...new Map([...vybrane, ...zBoje].map((x) => [x.uuid, x])).values()].filter((x) => { const a = fromUuidSync(x.uuid)?.actor; return a && !this.procNe(a, s); }).slice(0, 6);
    if (!zivy && !l.length && !s.seznam.length && !game.combat) return "";
    const n = this.sezeni();
    const karta = zivy ? `<p><strong>${esc(zivy.jmeno)}</strong> utekl v sezení ${zivy.sez}. ${n >= zivy.sez + OD ? "Může se vrátit už dnes." : `Připomene se od sezení ${zivy.sez + OD}.`}</p><div class="rup-buttons">${tl("mstKarta", zivy.actorId, "fa-id-card", "Otevřít kartu")}${tl("mstKonec", zivy.actorId, "fa-skull", "Je po něm")}${tl("mstVratit", zivy.actorId, "fa-rotate-left", "Vzít zpátky")}</div>` : "";
    return `<details class="rup-more rup-mstitel" data-keep="mstitel"${l.length ? " open" : ""}><summary>Kdo přežil (${s.seznam.length} ze ${NEJVYS_CELKEM})</summary>${karta}${l.length ? `<div class="rup-buttons">${l.map((x) => tl("mstUtekl", x.uuid, "fa-person-running", `Utekl: ${x.jmeno}`)).join("")}</div>` : zivy ? "" : `<p class="rup-hint">Když někdo z boje uteče, označ jeho figurku a klepni tady na „Utekl“.</p>`}</details>`;
  }
};
export const prezivsi = (combat) => [...(combat.combatants ?? [])].filter((c) => nepritel(c) && !c.isDefeated && zivoty(c) > 0).map((c) => ({ uuid: c.token.uuid, jmeno: c.token.name }));
const tl = (akce, arg, icon, text) => `<button type="button" data-action="misto" data-do="${akce}" data-arg="${esc(arg)}"><i class="fa-solid ${icon}"></i> ${esc(text)}</button>`;

export function initMstitel(deps) {
  D = deps;
  pridej("boj", ID, () => Mstitel.panel(), 55);
  naAkci("mstUtekl", (_p, el) => Mstitel.utekl(el.dataset.arg));
  naAkci("mstVratit", (_p, el) => Mstitel.vrat(el.dataset.arg));
  naAkci("mstKonec", (_p, el) => Mstitel.konec(el.dataset.arg));
  naAkci("mstKarta", (_p, el) => {
    game.actors.get(el.dataset.arg)?.sheet.render(true);
    return false;
  });
  CARD_ACTIONS.mstUtekl = (uuid) => Mstitel.utekl(uuid);
  CARD_ACTIONS.mstVratit = (id) => Mstitel.vrat(id);
  const jen = (fn) => (...a) => { if (game.user.isGM && zapnuto(ID)) try { fn(...a); } catch (e) { console.error(MOD, e); } };
  Hooks.on("combatStart", jen((c) => sleduj(c)));
  Hooks.on("updateCombat", jen((c, zmena) => { if ("turn" in zmena || "round" in zmena) sleduj(c); }));
  Hooks.on("deleteCombat", jen((c) => { if (boj?.id === c.id) sleduj(c); prezili = prezivsi(c); }));
  Hooks.on("renderTokenHUD", async (hud, html) => {
    if (!game.user.isGM || !zapnuto(ID)) return;
    const root = html instanceof HTMLElement ? html : html?.[0];
    const t = hud.object?.document ?? hud.document;
    if (t?.disposition !== CONST.TOKEN_DISPOSITIONS.HOSTILE || Mstitel.procNe(t.actor, await Mstitel.stav()) || root.querySelector("[data-rup-mstitel]")) return;
    const b = document.createElement("button");
    b.type = "button";
    b.className = "control-icon";
    b.dataset.rupMstitel = t.uuid;
    b.dataset.tooltip = "Utekl a může se vrátit";
    b.setAttribute("aria-label", b.dataset.tooltip);
    b.innerHTML = `<i class="fa-solid fa-person-running"></i>`;
    b.addEventListener("click", (ev) => { ev.preventDefault(); ev.stopPropagation(); Mstitel.utekl(t.uuid); });
    (root.querySelector(".col.left") ?? root).append(b);
  });
}
