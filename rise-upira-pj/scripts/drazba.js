// Říše upíra – dražba: každý hráč pošle tajnou nabídku, PJ otočí karty a peníze i věc se převedou samy.
// Co se draží a kdo ji vede, je v datech PJ ve hře.

import { zapnuto } from "./funkce.js";
import { pridej, naAkci, naZpravu, posli } from "./mista.js";
import { card, CARD_ACTIONS } from "./ui.js";
import { dep, Data, esc, cislo } from "./obchodnik.js";

const PJ = () => ChatMessage.getWhisperRecipients("GM");

/** Nabídky soupeřů: každý má svůj strop kolem ceny. Kdo se nedostane ani na vyvolávací cenu, nepřihazuje. */
export function souperi(jmena, od, nahoda = Math.random) {
  return (jmena ?? []).map((jmeno) => ({ jmeno, zl: Math.round((od * (0.7 + nahoda() * 0.9)) / 5) * 5 })).filter((x) => x.zl >= od);
}
/** Kdo vyhrál. Při shodě má hrdina přednost před soupeřem a dřívější nabídka před pozdější. */
export function vitez(nabidky, souperi) {
  const vse = [...nabidky.map((n, i) => ({ ...n, hrdina: true, i })), ...souperi.map((s, i) => ({ ...s, hrdina: false, i: 100 + i }))].filter((x) => x.zl > 0);
  return vse.sort((a, b) => b.zl - a.zl || a.i - b.i)[0] ?? null;
}

export const Drazba = {
  /** Právě vyvolaný kus, nebo null. */
  ted(d = Data.cti()) {
    const b = d.drazba;
    const x = b?.id && d.drazby.find((y) => y.id === b.id);
    return x && b.i < x.kusy.length ? { drazba: x, kus: x.kusy[b.i], stav: b } : null;
  },
  async vec(kus) {
    const v = await fromUuid(kus.uuid);
    if (!v) throw new Error(`${kus.nazev}: věc se ve hře nenašla.`);
    return v;
  },
  async zacni(id) {
    await Data.uprav((d) => void (d.drazba = { id, i: 0, klic: "", nabidky: [], hotovo: false }));
    const { drazba } = this.ted();
    await ChatMessage.create({ content: card({ kind: "session", icon: "fa-gavel", title: esc(drazba.nazev), body: `<p>${esc(drazba.uvod ?? "")}</p>` }) });
    return this.vyvolej();
  },
  /** Ukáže kus všem a otevře hráčům okno na tajnou nabídku. */
  async vyvolej() {
    const t = this.ted();
    if (!t) return;
    const { kus } = t;
    const v = await this.vec(kus);
    const klic = foundry.utils.randomID();
    await Data.uprav((d) => void Object.assign(d.drazba, { klic, nabidky: [], hotovo: false }));
    const popis = `<p style="display:flex;gap:.5rem;align-items:center"><img src="${esc(v.img)}" width="40" height="40" alt="">${esc(kus.popis ?? "")}</p>`;
    if (kus.laskavost) {
      await ChatMessage.create({ content: card({ kind: "session", icon: "fa-gavel", title: esc(kus.nazev), sub: "Tenhle kus není za mince", body: `${popis}<p>„${esc(kus.laskavost)}“</p>` }) });
      return ChatMessage.create({
        whisper: PJ(),
        content: card({ kind: "session", icon: "fa-gavel", title: "Komu to připadne?", body: "<p>Nech je mluvit. Vyber toho, kdo slíbil nejlíp.</p>", buttons: [...dep().partyActors().map((a) => ({ label: a.name, icon: "fa-hand", action: "obcLaskavost", arg: `${klic}|${a.id}` })), { label: "Nikomu", icon: "fa-xmark", action: "obcLaskavost", arg: `${klic}|` }] })
      });
    }
    await ChatMessage.create({ content: card({ kind: "session", icon: "fa-gavel", title: esc(kus.nazev), sub: `Vyvolává se od ${cislo(kus.od)} zl`, body: `${popis}<p>Každý napíše jednu tajnou nabídku.</p>` }) });
    posli("obcDrazba", { klic, nazev: kus.nazev, od: kus.od });
    await ChatMessage.create({
      whisper: PJ(),
      content: card({ kind: "session", icon: "fa-gavel", title: "Nabídky běží", body: "<p>Až budou mít všichni napsáno, otoč karty. Kdo nabídku nepošle, nedraží.</p>", buttons: [{ label: "Otočit karty", icon: "fa-eye", action: "obcOtoc", arg: klic }] })
    });
  },
  async nabidka(msg, user) {
    const actor = game.actors.get(msg.actorId);
    if (!zapnuto("drazba") || !actor?.testUserPermission(user, "OWNER")) return;
    const zl = Math.floor((Number(msg.zl) || 0) * 100) / 100;
    const kus = this.ted()?.kus;
    if (!kus || zl < kus.od || dep().purseGp(actor) + 1e-9 < zl) return;
    await Data.uprav((d) => {
      const b = d.drazba;
      if (!b || b.klic !== msg.klic || b.hotovo) return;
      b.nabidky = [...b.nabidky.filter((x) => x.actorId !== actor.id), { actorId: actor.id, jmeno: actor.name, zl }];
    });
    ui.notifications.info(`Nabídka od: ${actor.name}.`);
  },
  /** Zavře kus přesně jednou. Vrací jeho stav, nebo null, když už je zavřený. */
  zavri(klic) {
    return Data.uprav((d) => {
      if (!d.drazba || d.drazba.klic !== klic || d.drazba.hotovo) return null;
      d.drazba.hotovo = true;
      return foundry.utils.deepClone(d.drazba);
    });
  },
  async otoc(klic) {
    const t = this.ted();
    const b = await this.zavri(klic);
    if (!t || !b) return ui.notifications.info("Tenhle kus už je vydražený.");
    const { kus, drazba } = t;
    const prot = souperi(drazba.souperi, kus.od);
    // Kdo mezitím utratil peníze, ten nabídku nesplní a platí další v pořadí.
    let nabidky = b.nabidky;
    let v = vitez(nabidky, prot);
    let actor = null;
    while (v?.hrdina) {
      actor = game.actors.get(v.actorId);
      if (actor && (await dep().changeMoney(actor, -v.zl))) break;
      nabidky = nabidky.filter((x) => x.actorId !== v.actorId);
      actor = null;
      v = vitez(nabidky, prot);
    }
    if (actor) {
      try {
        await this.predej(actor, kus);
      } catch (e) {
        await dep().changeMoney(actor, v.zl);
        await Data.uprav((d) => void (d.drazba.hotovo = false));
        throw e;
      }
      await dep().Ledger.add({ amt: -v.zl, cat: "Nákup výbavy", who: actor.name, note: `${drazba.nazev}: ${kus.nazev}` });
    }
    const radky = [...nabidky, ...prot].sort((a, c) => c.zl - a.zl).map((x) => `<li>${esc(x.jmeno)}: ${cislo(x.zl)} zl</li>`).join("");
    await ChatMessage.create({ content: card({ kind: "session", icon: "fa-gavel", title: v ? `${esc(kus.nazev)}: ${esc(v.jmeno)}` : `${esc(kus.nazev)}: bez kupce`, sub: v ? `za ${cislo(v.zl)} zl` : "", body: `<ul>${radky || "<li>Nikdo nepřihodil.</li>"}</ul>` }) });
    await this.dal();
  },
  async laskavost(arg) {
    const [klic, id] = String(arg).split("|");
    const t = this.ted();
    if (!t || !(await this.zavri(klic))) return ui.notifications.info("O tomhle kuse už je rozhodnuto.");
    const actor = id && game.actors.get(id);
    if (actor) {
      await this.predej(actor, t.kus);
      await ChatMessage.create({ content: card({ kind: "session", icon: "fa-gavel", title: `${esc(t.kus.nazev)}: ${esc(actor.name)}`, body: "<p>Laskavost je slíbená. Jednou si o ni řeknou.</p>" }) });
    }
    await this.dal();
  },
  async predej(actor, kus) {
    const data = (await this.vec(kus)).toObject();
    delete data._id;
    if (data.flags) delete data.flags.plutonium;
    data.system.quantity = 1;
    data.system.container = null;
    if (!(await actor.createEmbeddedDocuments("Item", [data]))?.length) throw new Error(`${kus.nazev} se nepodařilo vložit do batohu.`);
    if (data.system.rarity && data.type !== "consumable") await Data.uprav((d) => void (d.neobvykle += 1));
  },
  /** Nabídne další kus, nebo dražbu ukončí. */
  async dal() {
    const zbyva = await Data.uprav((d) => {
      d.drazba.i += 1;
      const x = d.drazby.find((y) => y.id === d.drazba.id);
      const n = x.kusy.length - d.drazba.i;
      if (n <= 0) x.probehla = dep().gameDate();
      return n;
    });
    await ChatMessage.create({ whisper: PJ(), content: card({ kind: "session", icon: "fa-gavel", title: zbyva > 0 ? "Může přijít další kus" : "Dražba skončila", body: "", buttons: zbyva > 0 ? [{ label: "Vyvolat další kus", icon: "fa-gavel", action: "obcDalsiKus", arg: "" }] : [] }) });
  }
};

/** Okno hráče s tajnou nabídkou. */
async function oknoNabidky(msg) {
  if (game.user.isGM || !zapnuto("drazba")) return;
  const actor = game.user.character ?? game.actors.find((a) => a.type === "character" && a.isOwner);
  if (!actor) return;
  const mam = dep().purseGp(actor);
  const zl = await foundry.applications.api.DialogV2.wait({
    window: { title: `Dražba: ${msg.nazev}`, icon: "fa-solid fa-gavel" },
    position: { width: 380 },
    content: `<p>Vyvolává se od ${cislo(msg.od)} zl. V měšci máš ${cislo(mam)} zl.</p><div class="form-group"><label>Tajná nabídka (zl)</label><input type="number" name="zl" min="${Number(msg.od) || 0}" max="${mam}" step="1" autofocus></div><p class="hint">Píšeš jen jednou. Ostatní ji uvidí, až PJ otočí karty.</p>`,
    buttons: [
      { action: "ok", label: "Poslat nabídku", icon: "fa-solid fa-gavel", default: true, callback: (_e, b) => Number(b.form.elements.zl.value) || 0 },
      { action: "ne", label: "Nedražím", callback: () => null }
    ],
    rejectClose: false
  });
  if (typeof zl !== "number") return;
  if (zl < msg.od) return ui.notifications.warn("To je pod vyvolávací cenou, nabídka neodešla.");
  if (zl > mam) return ui.notifications.warn("Tolik nemáš, nabídka neodešla.");
  posli("obcDrazbaNabidka", { klic: msg.klic, actorId: actor.id, zl });
  ui.notifications.info("Nabídka odeslaná.");
}

function panelHtml() {
  const d = Data.cti();
  if (!d.drazby.length) return "";
  const t = Drazba.ted(d);
  return `<details class="rup-more" data-keep="obc-drazba"><summary>Dražba</summary>${t ? `<p>Běží <strong>${esc(t.drazba.nazev)}</strong>, na řadě je ${esc(t.kus.nazev)}. Nabídky: ${t.stav.nabidky?.map((x) => esc(x.jmeno)).join(", ") || "zatím žádné"}.</p><div class="rup-buttons"><button type="button" data-action="misto" data-do="obcVyvolej"><i class="fa-solid fa-gavel"></i> Vyvolat tenhle kus</button></div>` : ""}
<ul>${d.drazby.map((x) => `<li><strong>${esc(x.nazev)}</strong>${x.kdy ? ` (${esc(x.kdy)})` : ""}: ${x.kusy.map((k) => esc(k.nazev)).join(", ")} ${x.probehla ? "– už proběhla" : t ? "" : `<button type="button" class="rup-inline" data-action="misto" data-do="obcDrazbaZacni" data-arg="${esc(x.id)}"><i class="fa-solid fa-gavel"></i> Začít</button>`}</li>`).join("")}</ul></details>`;
}

export function initDrazba(_deps) {
  pridej("nastroje", "drazba", panelHtml, 43);
  naAkci("obcDrazbaZacni", (_p, el) => Drazba.zacni(el.dataset.arg));
  naAkci("obcVyvolej", () => Drazba.vyvolej());
  naZpravu("obcDrazba", oknoNabidky, "vsichni");
  naZpravu("obcDrazbaNabidka", (msg, user) => Drazba.nabidka(msg, user));
  CARD_ACTIONS.obcOtoc = (klic) => Drazba.otoc(klic);
  CARD_ACTIONS.obcLaskavost = (arg) => Drazba.laskavost(arg);
  CARD_ACTIONS.obcDalsiKus = () => Drazba.vyvolej();
}
