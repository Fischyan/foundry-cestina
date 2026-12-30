// Říše upíra – mapa, která se mění: vrstvy (sníh, stany, zavřený krám…) se na mapu přidají a zase zmizí podle herního data.
// Stav se vždy počítá z data, nic se nepřičítá. Vrstva, která ještě neplatí, na mapě vůbec není, takže ji hráč nenajde ani v prohlížeči.
// Co kdy platí, je jen v deníku PJ (role „vesnice-pj“).
import { zapnuto } from "./funkce.js";
import { pridej, naAkci } from "./mista.js";
import { cisloDne } from "./svet.js";
import { datum } from "./obchodnik.js";

const MOD = "rise-upira-pj";
const W = "world";
const ID = "vesnice";
const ROLE = "vesnice-pj";
const ZNACKA = "rupVesnice";
const esc = (s) => foundry.utils.escapeHTML(String(s ?? ""));
let D;

const cti = (doc, klic, kdyz) => { try { return JSON.parse(doc?.getFlag(W, klic) ?? "null") ?? kdyz; } catch { return kdyz; } };
const vObdobi = (v, dnes) => (v.kdy ?? []).some(([od, po]) => dnes >= cisloDne(od) && (!po || dnes <= cisloDne(po)));

export const Vesnice = {
  denik: () => D.findJournal(ROLE),
  /** [{ id, nazev, scena, img, x, y, w, h, kdy: [[od, do]], veta, poradi, svetla: [id] }] */
  vrstvy() { return cti(this.denik(), "vesnice", []); },
  rucne() { return cti(this.denik(), "vesniceRucne", {}); },
  /** Platí vrstva? Ruční volba PJ má přednost, pak datum. */
  plati(v, t = game.time.worldTime, rucne = this.rucne()) {
    if (typeof rucne[v.id] === "boolean") return rucne[v.id];
    return vObdobi(v, datum(t));
  },
  /** Co začalo mezi dvěma časy a ještě trvá, podle data. */
  zacaly(od, po) {
    const [a, b] = [datum(od), datum(po)], r = this.rucne();
    return this.vrstvy().flatMap((v) => {
      const z = (v.kdy ?? []).map(([x]) => cisloDne(x)).filter((x) => x > a && x <= b).at(-1);
      return z && this.plati(v, po, r) ? [{ ...v, den: z }] : [];
    });
  },

  _rada: Promise.resolve(),
  /** Srovná mapy se dnem. Jen hlavní PJ, po jednom; když sedí, nic nezapíše. */
  srovnej() {
    this._rada = this._rada.then(() => this._srovnej()).catch((e) => console.error(MOD, "Vrstvy mapy se nesrovnaly:", e));
    return this._rada;
  },
  async _srovnej() {
    if (!game.users.activeGM?.isSelf || !this.denik()) return;
    const vse = this.vrstvy(), rucne = this.rucne(), zap = zapnuto(ID);
    for (const id of new Set(vse.map((v) => v.scena))) {
      const s = game.scenes.get(id);
      if (!s) continue;
      const chci = zap ? vse.filter((v) => v.scena === id && this.plati(v, undefined, rucne)) : [];
      const mam = s.tiles.filter((t) => t.getFlag(W, ZNACKA));
      const jsou = new Set(mam.map((t) => t.getFlag(W, ZNACKA)));
      const pryc = mam.filter((t) => !chci.some((v) => v.id === t.getFlag(W, ZNACKA))).map((t) => t.id);
      const nove = chci.filter((v) => v.img && !jsou.has(v.id)).map((v) => ({
        x: v.x, y: v.y, width: v.w, height: v.h, sort: v.poradi ?? 0, locked: true, hidden: false,
        texture: { src: v.img, anchorX: 0, anchorY: 0 }, flags: { [W]: { [ZNACKA]: v.id } }
      }));
      if (pryc.length) await s.deleteEmbeddedDocuments("Tile", pryc);
      if (nove.length) await s.createEmbeddedDocuments("Tile", nove);
      const svetla = [];
      for (const sid of new Set(vse.filter((v) => v.scena === id).flatMap((v) => v.svetla ?? []))) {
        const l = s.lights.get(sid), sviti = chci.some((v) => v.svetla?.includes(sid));
        // Světla se mění, jen když se změnila vrstva, jinak by se rušilo ruční zapálení ohně.
        const zmena = vse.some((v) => v.svetla?.includes(sid) && (cti(s, "vesniceSvetla", {})[sid] ?? false) !== sviti);
        if (l && zmena) { svetla.push([sid, sviti]); if (l.hidden === sviti) await l.update({ hidden: !sviti }); }
      }
      if (svetla.length) await s.setFlag(W, "vesniceSvetla", JSON.stringify({ ...cti(s, "vesniceSvetla", {}), ...Object.fromEntries(svetla) }));
    }
  },
  /** ano: true / false / null (podle data) */
  async nastav(id, ano) {
    const r = this.rucne();
    if (ano === null) delete r[id]; else r[id] = ano;
    await this.denik()?.setFlag(W, "vesniceRucne", JSON.stringify(r));
    await this.srovnej();
  },

  novyDen({ od, po }) {
    const l = this.zacaly(od, po);
    return l.length ? `<h4>Na mapě se změnilo</h4><ul>${l.map((v) => `<li><strong>${esc(v.nazev)}</strong>${v.veta ? `: ${esc(v.veta)}` : ""}</li>`).join("")}</ul>` : "";
  },
  panel() {
    const l = this.vrstvy();
    if (!l.length) return "";
    const r = this.rucne();
    const tl = (arg, ikona, text) => `<button type="button" class="rup-inline" data-action="misto" data-do="vesNastav" data-arg="${esc(arg)}"><i class="fa-solid ${ikona}"></i> ${text}</button>`;
    return `<details class="rup-more" data-keep="vesnice"><summary>Co je vidět na mapě vesnice</summary><ul>${l.map((v) => {
      const je = this.plati(v, undefined, r), rucni = typeof r[v.id] === "boolean";
      return `<li><strong>${esc(v.nazev)}</strong>: ${je ? "je vidět" : "není vidět"}${rucni ? " (nastaveno ručně)" : ""} ${je ? tl(`${v.id}|ne`, "fa-eye-slash", "Schovat") : tl(`${v.id}|ano`, "fa-eye", "Ukázat")}${rucni ? tl(`${v.id}|datum`, "fa-calendar", "Podle data") : ""}</li>`;
    }).join("")}</ul><p class="rup-hint">Mění se samo podle herního dne. Ručně to měň, jen když to u vás dopadlo jinak.</p></details>`;
  }
};

export function initVesnice(deps) {
  D = deps;
  let cekam = null;
  const brzy = () => { clearTimeout(cekam); cekam = setTimeout(() => Vesnice.srovnej(), 600); };
  Hooks.on("updateWorldTime", brzy);
  Hooks.once("ready", () => { if (game.user.isGM) brzy(); });
  Hooks.on("updateJournalEntry", (j) => { if (j.getFlag(W, "rupRole") === ROLE) brzy(); });
  for (const h of ["updateSetting", "createSetting"]) Hooks.on(h, (s) => { if (s.key === `${MOD}.funkce`) brzy(); });
  pridej("novyDen", ID, (x) => Vesnice.novyDen(x), 30);
  pridej("svet", ID, () => Vesnice.panel(), 40);
  naAkci("vesNastav", (_p, el) => { const [id, co] = String(el.dataset.arg).split("|"); return Vesnice.nastav(id, co === "datum" ? null : co === "ano"); });
}
