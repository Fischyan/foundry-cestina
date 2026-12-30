// Říše upíra – obchodníci něco shánějí: karavana při příjezdu vyvěsí jednu poptávku. Kdo surovinu má, toho PJ uvidí v „Čeká na tebe“.
// Co kdo shání a čím platí, je jen v datech PJ (deník obchodu, pole poptavky).
import { zapnuto } from "./funkce.js";
import { pridej, naAkci } from "./mista.js";
import { card, CARD_ACTIONS } from "./ui.js";
import { dep, Data, esc, cislo } from "./obchodnik.js";
import { Karavany } from "./karavany.js";
import { ma, uber } from "./zakazky.js";

const MOD = "rise-upira-pj";
const ID = "poptavky";

export const Poptavky = {
  /** Poptávka k jedné návštěvě. Každý příjezd téže karavany shání něco jiného. */
  pro(k, v, d = Data.cti()) {
    const l = d.poptavky.filter((x) => x.karavana === k.id);
    if (!l.length || !v) return null;
    const i = Math.max(0, (k.kdy ?? []).findIndex(([od]) => od === v.od));
    return { ...l[i % l.length], klic: `${k.id}|${v.klic}`, kdo: k.nazev };
  },
  /** Co se shání právě teď a ještě to nikdo nepřinesl. */
  ted(d = Data.cti()) {
    return Karavany.seznam().map((k) => this.pro(k, Karavany.navsteva(k), d)).filter((p) => p && !d.stav.poptavky?.[p.klic]);
  },
  maji: (p) => dep().partyActors().map((a) => ({ a, n: ma(a, p.vec) })).filter((x) => x.n > 0).sort((x, y) => y.n - x.n),
  splneno(p) { return this.maji(p).reduce((s, x) => s + x.n, 0) >= p.kolik; },
  odmena: (p) => [p.zl ? `${cislo(p.zl)} zl` : "", p.odmena?.nazev ?? "", p.laskavost ? "laskavost" : ""].filter(Boolean).join(" a "),

  async vyves(klic) {
    const p = this.ted().find((x) => x.klic === klic);
    if (!p) return ui.notifications.info("Tuhle poptávku už nikdo nemá, nebo je splněná.");
    await ChatMessage.create({ content: card({ kind: "info", icon: "fa-thumbtack", title: `Shání se: ${esc(p.vec)}`, sub: esc(p.kdo), body: `<p>„${esc(p.veta)}“</p><p>Potřebují: <strong>${p.kolik}× ${esc(p.vec)}</strong>. Čím zaplatí, vám řeknou na místě.</p>` }) });
  },
  async odevzdej(klic) {
    const p = this.ted().find((x) => x.klic === klic);
    if (!p) return ui.notifications.info("Tahle poptávka už je vyřízená.");
    const lide = this.maji(p);
    if (!this.splneno(p)) return ui.notifications.warn(`Družina nemá ${p.kolik}× ${p.vec}.`);
    const r = await foundry.applications.api.DialogV2.wait({
      window: { title: `Odevzdat: ${p.vec}`, icon: "fa-solid fa-handshake" },
      position: { width: 420 },
      content: `<p>${esc(p.kdo)} chce <strong>${p.kolik}× ${esc(p.vec)}</strong>. Mají: ${lide.map((x) => `${esc(x.a.name)} ${x.n}×`).join(", ")}.</p>
<div class="form-group"><label>Odměnu dostane</label><select name="komu">${lide.map((x) => `<option value="${x.a.id}">${esc(x.a.name)}</option>`).join("")}</select></div>
<div class="form-group"><label>Peníze (zl)</label><input type="number" name="zl" value="${p.zl ?? 0}" min="0" step="0.01"></div>
${p.odmena ? `<p>Navíc: <strong>${esc(p.odmena.nazev)}</strong>.</p>` : ""}${p.laskavost ? `<p>Laskavost: ${esc(p.laskavost)} Zapíše se mezi ozvěny.</p>` : ""}`,
      buttons: [
        { action: "ok", label: "Odevzdat", icon: "fa-solid fa-handshake", default: true, callback: (_e, b) => ({ komu: b.form.elements.komu.value, zl: Math.max(0, Number(b.form.elements.zl.value) || 0) }) },
        { action: "ne", label: "Ještě ne", callback: () => null }
      ],
      rejectClose: false
    });
    if (typeof r?.zl !== "number") return;
    const komu = game.actors.get(r.komu);
    if (!komu || !this.splneno(p)) return ui.notifications.warn("Suroviny mezitím ubyly, nic se neodevzdalo.");
    const vec = p.odmena && (await fromUuid(p.odmena.uuid).catch(() => null));
    if (p.odmena && !vec) return ui.notifications.error(`Odměna ${p.odmena.nazev} se nenašla. Nic se neodevzdalo.`);
    // Nejdřív odškrtnout: druhé okno na telefonu pak už nic nevydá.
    const prvni = await Data.uprav((d) => { d.stav.poptavky ??= {}; if (d.stav.poptavky[p.klic]) return false; d.stav.poptavky[p.klic] = true; return true; });
    if (!prvni) return ui.notifications.info("Tahle poptávka už je vyřízená.");
    let zbyva = p.kolik;
    const poradi = [...lide].sort((x, y) => (y.a.id === komu.id) - (x.a.id === komu.id));
    for (const x of poradi) { const n = Math.min(x.n, zbyva); if (n > 0) await uber(x.a, p.vec, n); zbyva -= n; }
    if (r.zl) {
      await dep().changeMoney(komu, r.zl);
      await dep().Ledger.add({ amt: r.zl, cat: "Prodej kořisti", who: komu.name, note: `${p.kdo}: ${p.kolik}× ${p.vec}` });
    }
    if (vec) { const data = vec.toObject(); delete data._id; data.system.container = null; data.system.quantity = 1; await komu.createEmbeddedDocuments("Item", [data]); }
    if (p.laskavost) await dep().Svet.pridejOzveny([{ kdo: komu.name, co: `Přinesli ${p.kolik}× ${p.vec}.`, pamatuje: p.kdo, jak: p.laskavost, trvale: true }]);
    await ChatMessage.create({ content: card({ kind: "ledger", icon: "fa-handshake", title: "Dodáno", body: `<p><strong>${esc(komu.name)}</strong> přináší ${p.kolik}× ${esc(p.vec)}. ${esc(p.kdo)}: ${esc(this.odmena(p) || "díky")}.</p>` }) });
  },
  novyDen({ od, po }) {
    const d = Data.cti();
    const l = Karavany.zmeny(od, po).prijeli.map(({ k, v }) => this.pro(k, v, d)).filter((p) => p && !d.stav.poptavky?.[p.klic]);
    return l.length ? { html: `<h4>Shání se</h4><ul>${l.map((p) => `<li><strong>${esc(p.kdo)}</strong>: ${p.kolik}× ${esc(p.vec)}. <em>„${esc(p.veta)}“</em> Dají: ${esc(this.odmena(p))}.</li>`).join("")}</ul>`, buttons: l.map((p) => ({ label: `Vyvěsit: ${p.vec}`, icon: "fa-thumbtack", action: "popVyves", arg: p.klic })) } : "";
  },
  panel() {
    const l = this.ted();
    if (!l.length) return "";
    const tl = (akce, arg, ikona, text) => `<button type="button" class="rup-inline" data-action="misto" data-do="${akce}" data-arg="${esc(arg)}"><i class="fa-solid ${ikona}"></i> ${text}</button>`;
    return `<details class="rup-more" data-keep="poptavky"><summary>Shání se (${l.length})</summary><ul>${l.map((p) => `<li><strong>${esc(p.kdo)}</strong>: ${p.kolik}× ${esc(p.vec)}, dají ${esc(this.odmena(p))}. Družina má ${this.maji(p).reduce((s, x) => s + x.n, 0)}×.<span class="rup-radek">${tl("popVyves", p.klic, "fa-thumbtack", "Vyvěsit hráčům")}${this.splneno(p) ? tl("popOdevzdej", p.klic, "fa-handshake", "Odevzdat") : ""}</span></li>`).join("")}</ul></details>`;
  }
};

export function initPoptavky() {
  pridej("novyDen", ID, (x) => Poptavky.novyDen(x), 45);
  pridej("nastroje", ID, () => Poptavky.panel(), 40.5);
  pridej("ceka", ID, () => Poptavky.ted().filter((p) => Poptavky.splneno(p)).map((p) => ({ text: `Mají, co shání: ${p.kdo} (${p.vec})`, icon: "fa-handshake", do: "popOdevzdej", arg: p.klic })), 65);
  naAkci("popVyves", (_p, el) => Poptavky.vyves(el.dataset.arg));
  naAkci("popOdevzdej", (_p, el) => Poptavky.odevzdej(el.dataset.arg));
  const jen = (fn) => (arg) => (zapnuto(ID) ? fn(arg) : ui.notifications.warn("Poptávky jsou vypnuté."));
  CARD_ACTIONS.popVyves = jen((k) => Poptavky.vyves(k));
}
