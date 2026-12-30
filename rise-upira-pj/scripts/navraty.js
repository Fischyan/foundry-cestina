// Říše upíra – věci, které se vracejí: co hráči prodali, si hra zapamatuje a za pár sezení to PJ nabídne zpátky do děje.
// Najednou se vrací nejvýš jedna věc. Připomene se jako běžná ozvěna a PJ ji může jedním klepnutím vložit do kořisti.
import { zapnuto } from "./funkce.js";
import { pridej, naAkci } from "./mista.js";

const MOD = "rise-upira-pj";
const W = "world";
const ID = "navraty";
const ROLE = "navraty-pj";
export const OD = 2;
export const DO = 4;
const NEJVYS = 12;
const esc = (s) => foundry.utils.escapeHTML(String(s ?? ""));
let D;

/** Jak se může vrátit, podle druhu věci. Bez jmen a míst, ta doplní PJ. */
export const NAPADY = {
  weapon: ["Má ji v ruce mrtvý, kterého najdou cestou. Zřejmě ji nestihl použít.", "Nosí ji někdo, kdo se bojí víc než oni, a nabídne ji zpátky za doprovod.", "Míří jí na ně někdo, kdo netuší, čí byla."],
  equipment: ["Má ji na sobě někdo, koho si nejdřív spletou s jedním z nich.", "Leží na hromadě věcí po lidech, kteří se nevrátili.", "Někdo v ní přišel poděkovat. Zachránila mu život."],
  tool: ["Někdo se s tím učí řemeslo a stydí se zeptat, jak se to drží.", "Je zastavené u lichváře i s dopisem, který v tom zůstal.", "Najdou to u opuštěného ohniště. Ještě je teplé."],
  consumable: ["Najdou prázdnou lahvičku u někoho, kdo díky ní přežil noc.", "Cizí brašna, jejich lahvička. Majitel brašny chybí.", "Někdo ji schoval na horší časy a teď ji nabídne jim."]
};
const cena = (i) => (Number(i.system?.price?.value) || 0) * ({ pp: 10, gp: 1, ep: 0.5, sp: 0.1, cp: 0.01 }[i.system?.price?.denomination] ?? 1);
/** Stojí věc za zapamatování? Suroviny, jídlo, munice a drobnosti ne. */
export function zajimava(i) {
  if (!NAPADY[i.type]) return false;
  if (i.type === "consumable") return ["potion", "poison"].includes(i.system?.type?.value);
  return i.type !== "weapon" || i.system?.type?.value !== "ammo";
}
const vaha = (i) => (i.system?.rarity ? 1000 : 0) + (i.type === "consumable" ? 0 : 100) + Math.min(99, cena(i));
const napad = (z) => { const l = NAPADY[z.typ]; return l[[...z.id].reduce((s, c) => s + c.codePointAt(0), 0) % l.length]; };

export const Navraty = {
  denik: () => D.findJournal(ROLE),
  /** [{ id, sez, kdo, obchod, nazev, typ, data, stav: "ceka" | "naplanovano" | "vlozeno", co }] */
  seznam() { try { return JSON.parse(this.denik()?.getFlag(W, "navraty") ?? "[]"); } catch { return []; } },
  async uloz(l) {
    const j = this.denik() ?? (await D.ensureJournal(ROLE, "PJ – Věci, které se vracejí (data panelu)", [], 0));
    await j.setFlag(W, "navraty", JSON.stringify(l.slice(-NEJVYS)));
  },
  _rada: Promise.resolve(),
  /** Zapíše z jednoho prodeje jedinou nejzajímavější věc. veci = [data předmětu]. */
  prodano({ kdo, obchod, veci }) {
    if (!zapnuto(ID)) return this._rada;
    this._rada = this._rada.then(async () => {
      const v = veci.filter(zajimava).sort((a, b) => vaha(b) - vaha(a))[0];
      if (!v) return;
      const data = foundry.utils.deepClone(v);
      for (const k of ["_id", "_stats", "sort", "folder", "ownership"]) delete data[k];
      data.system.quantity = 1;
      if ("equipped" in data.system) data.system.equipped = false;
      if ("attuned" in data.system) data.system.attuned = false;
      data.system.container = null;
      if (data.flags) delete data.flags["augur-nexus"];
      await this.uloz([...this.seznam(), { id: foundry.utils.randomID(), sez: D.Session.get().no || 0, kdo, obchod, nazev: v.name, typ: v.type, data, stav: "ceka" }]);
    }).catch((e) => console.error(MOD, "Prodaná věc se nezapamatovala:", e));
    return this._rada;
  },
  /** Čeká už nějaká ozvěna z prodané věci? */
  bezi(l = this.seznam()) {
    const oz = D.Svet.data().ozveny;
    return l.find((z) => z.stav === "naplanovano" && oz.some((o) => o.co === z.co && o.stav === "ceka")) ?? null;
  },
  /** Na konci sezení vybere nejstarší prodanou věc a zařadí ji mezi ozvěny. */
  async naplanuj(no) {
    const l = this.seznam();
    if (!D.Svet.denik() || this.bezi(l)) return null;
    const z = l.find((x) => x.stav === "ceka");
    if (!z) return null;
    z.co = `Prodáno: ${z.nazev} (${z.obchod}, sezení ${z.sez}).`;
    z.stav = "naplanovano";
    const kdy = Array.from({ length: DO - OD + 1 }, (_, i) => `S${no + OD + i}`).join(", ");
    await D.Svet.pridejOzveny([{ sez: no, kdo: z.kdo, co: z.co, pamatuje: z.obchod, kdy, jak: `${napad(z)} Věc vložíš do kořisti v Nástrojích, v části Boj.` }]);
    await this.uloz(l);
    return z;
  },
  /** Vloží věc vybrané figurce, ať ji hráči najdou jako běžnou kořist. */
  async vloz(id) {
    const z = this.seznam().find((x) => x.id === id);
    if (!z || z.stav === "vlozeno") return ui.notifications.info("Tahle věc už se vrátila.");
    const actor = canvas?.tokens?.controlled?.map((t) => t.actor).find((a) => a && !a.hasPlayerOwner);
    if (!actor) return ui.notifications.warn("Nejdřív na mapě vyber figurku, u které se má věc najít.");
    const data = foundry.utils.deepClone(z.data);
    data.system.description = { ...(data.system.description ?? {}), value: `${data.system.description?.value ?? ""}<p><em>Tohle už jste jednou drželi v ruce. Kdysi to patřilo: ${esc(z.kdo)}.</em></p>` };
    foundry.utils.setProperty(data, `flags.${W}.rupNavrat`, z.id);
    const [vec] = await actor.createEmbeddedDocuments("Item", [data]);
    if (!vec) return ui.notifications.error("Věc se nepodařilo vložit.");
    await this.uloz(this.seznam().map((x) => (x.id === id ? { ...x, stav: "vlozeno", kde: vec.uuid } : x)));
    ui.notifications.info(`${z.nazev} má teď u sebe: ${actor.name}.`);
  },
  async zpet(id) {
    const z = this.seznam().find((x) => x.id === id && x.stav === "vlozeno");
    if (!z) return;
    const vec = await fromUuid(z.kde).catch(() => null);
    if (vec?.actor?.hasPlayerOwner || !vec) return ui.notifications.info("Věc už si někdo vzal, zpátky ji nevezmu.");
    await vec.delete();
    await this.uloz(this.seznam().map((x) => (x.id === id ? { ...x, stav: "naplanovano", kde: "" } : x)));
  },
  async zapomen(id) {
    const z = this.seznam().find((x) => x.id === id);
    if (!z) return;
    if (z.co) { const d = D.Svet.data(), l = d.ozveny.filter((o) => !(o.co === z.co && o.stav === "ceka")); if (l.length !== d.ozveny.length) await D.Svet.uloz({ ...d, ozveny: l }); }
    await this.uloz(this.seznam().filter((x) => x.id !== id));
  },
  panel() {
    const l = this.seznam();
    if (!l.length) return "";
    const tl = (akce, id, ikona, text) => `<button type="button" class="rup-inline" data-action="misto" data-do="${akce}" data-arg="${esc(id)}"><i class="fa-solid ${ikona}"></i> ${text}</button>`;
    const stav = { ceka: "čeká", naplanovano: "může se vrátit", vlozeno: "vrátila se" };
    return `<details class="rup-more" data-keep="navraty"><summary>Věci, které se vracejí (${l.filter((z) => z.stav !== "vlozeno").length})</summary><ul>${l.map((z) => `<li><strong>${esc(z.nazev)}</strong>, ${esc(z.kdo)}, sezení ${z.sez}: ${stav[z.stav]}<span class="rup-radek">${z.stav === "vlozeno" ? tl("navZpet", z.id, "fa-rotate-left", "Vzít zpátky") : tl("navVloz", z.id, "fa-sack-xmark", "Vložit vybrané figurce")}${tl("navZapomen", z.id, "fa-trash", "Zapomenout")}</span></li>`).join("")}</ul></details>`;
  }
};

export function initNavraty(deps) {
  D = deps;
  Hooks.on("riseUpira.prodano", (x) => void Navraty.prodano(x));
  pridej("konec", ID, async (no) => { const z = await Navraty.naplanuj(no); return z ? `<p><strong>Něco se vrátí:</strong> ${esc(z.nazev)} (${esc(z.kdo)}). Připomenu ji mezi sezením ${no + OD} a ${no + DO}.</p>` : ""; }, 60);
  pridej("boj", ID, () => Navraty.panel(), 70);
  naAkci("navVloz", (_p, el) => Navraty.vloz(el.dataset.arg));
  naAkci("navZpet", (_p, el) => Navraty.zpet(el.dataset.arg));
  naAkci("navZapomen", (_p, el) => Navraty.zapomen(el.dataset.arg));
}
