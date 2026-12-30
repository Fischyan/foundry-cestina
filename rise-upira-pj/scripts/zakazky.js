// Říše upíra – zakázky u řemeslníků, objednávky u karavan, výprodej kořisti najednou a dluhy s termínem.
// Hráč jen řekne, co chce. Cenu i den potvrdí PJ a hráč ceny nikde nevidí dřív, než je PJ řekne.

import { zapnuto } from "./funkce.js";
import { pridej, naAkci, naZpravu, posli } from "./mista.js";
import { card, CARD_ACTIONS } from "./ui.js";
import { Svet } from "./svet.js";
import { PART_ALIASES } from "./recipes.js";
import { dep, Data, nexus, cisloDneOd, denPodleData, textDne, jeDelerium, cenaVykup, esc, cislo } from "./obchodnik.js";
import { Karavany, priZmeneDne } from "./karavany.js";

const MOD = "rise-upira-pj";
const W = "world";
const NEXUS = "augur-nexus";
const PJ = () => ChatMessage.getWhisperRecipients("GM");
const D2 = () => foundry.applications.api.DialogV2;
const zlVeci = (i) => ((Number(i?.system?.price?.value) || 0) * ({ pp: 1000, gp: 100, ep: 50, sp: 10, cp: 1 }[i?.system?.price?.denomination] ?? 100)) / 100;
const kusu = (i) => Math.max(0, Number(i?.system?.quantity ?? 1) || 0);

/* --- Suroviny v batohu --- */

const pod = (actor, nazev) => {
  const jm = [nazev, ...(PART_ALIASES[nazev] ?? [])].map((x) => x.toLowerCase());
  return actor.items.filter((i) => jm.includes(i.name.toLowerCase()));
};
export const ma = (actor, nazev) => pod(actor, nazev).reduce((s, i) => s + kusu(i), 0);
export async function uber(actor, nazev, kolik) {
  let zbyva = kolik;
  for (const i of pod(actor, nazev)) {
    if (zbyva <= 0) break;
    const q = kusu(i);
    if (q > zbyva) await i.update({ "system.quantity": q - zbyva });
    else await i.delete();
    zbyva -= Math.min(q, zbyva);
  }
}

/* ------------------------------------------------------------------ */
/* Zakázky a objednávky                                                 */
/* ------------------------------------------------------------------ */

export const Zakazky = {
  /** Co si tu postava může nechat vyrobit nebo objednat. Věci z neznámých surovin se neukážou vůbec. */
  nabidka(shopId, actor) {
    const d = Data.cti();
    const r = d.remesla[shopId];
    const out = [];
    if (r) {
      for (const x of dep().Crafting.recipes()) {
        const umi = (r.nastroje ?? []).includes(x.check?.tool) || (r.dovednosti ?? []).includes(x.check?.skill);
        if (!umi || !x.result || x.scroll != null || (r.krome ?? []).includes(x.id) || (r.kromeKat ?? []).includes(x.cat)) continue;
        const casti = x.parts ?? [];
        const chybi = casti.filter((p) => ma(actor, p.name) < p.qty);
        // Co se nedá koupit, musí přinést hráč. Kdo to nikdy neměl, o výrobku se nedozví.
        if (casti.some((p) => !d.koupit.includes(p.name) && ma(actor, p.name) < p.qty)) continue;
        out.push({ klic: `recept:${x.id}`, nazev: x.name, kusu: x.result.qty ?? 1, druh: "vyrobit", kdo: r.kdo, vlastni: !chybi.length, musi: casti.some((p) => !d.koupit.includes(p.name)), suroviny: casti.map((p) => `${p.qty}× ${p.name}`).join(", ") });
      }
      for (const z of r.zbozi ?? []) out.push({ klic: `vec:${z.uuid}`, nazev: z.nazev, kusu: 1, druh: "vyrobit", kdo: r.kdo });
    }
    for (const o of d.objednat) {
      const k = Karavany.seznam().find((x) => x.id === o.karavana);
      if (!k || Karavany.pristi(k) === null) continue;
      out.push({ klic: `karavana:${o.karavana}:${o.uuid}`, nazev: o.nazev, kusu: 1, druh: "objednat" });
    }
    return out.sort((a, b) => b.druh.localeCompare(a.druh) || a.nazev.localeCompare(b.nazev, "cs"));
  },

  /** Navržená cena a den. Cena je ceníková i s krajem a pověstí, s vlastními surovinami polovina. */
  async navrh(shop, actor, klic, pocet, suroviny) {
    const d = Data.cti();
    const [druh] = klic.split(":");
    const ted = cisloDneOd();
    let nazev, zaklad, den, na, prodejce = shop, recept = null, uuid = null, kdo = shop.name;
    if (druh === "recept") {
      recept = dep().Crafting.recipes().find((x) => x.id === klic.slice(7));
      const data = recept && (await dep().Crafting.resultData(recept, actor));
      if (!data) return null;
      nazev = recept.name;
      na = recept.result.qty ?? 1;
      zaklad = zlVeci(data) * na;
      den = ted + Math.max(1, recept.days ?? 1) * pocet;
      kdo = d.remesla[shop.id]?.kdo ?? kdo;
    } else {
      const karavana = druh === "karavana" ? klic.split(":")[1] : null;
      uuid = klic.slice(druh.length + 1 + (karavana ? karavana.length + 1 : 0));
      const vec = await fromUuid(uuid);
      const z = karavana ? d.objednat.find((x) => x.karavana === karavana && x.uuid === uuid) : d.remesla[shop.id]?.zbozi?.find((x) => x.uuid === uuid);
      if (!vec || !z) return null;
      nazev = z.nazev;
      na = 1;
      zaklad = z.zl ?? zlVeci(vec);
      if (karavana) {
        const k = Karavany.seznam().find((x) => x.id === karavana);
        den = k && Karavany.pristi(k);
        if (!den) return null;
        kdo = k.nazev;
        prodejce = (await nexus()).Store.getShop(karavana) ?? shop;
      } else {
        den = ted + (z.dni ?? Math.max(2, Math.min(30, Math.ceil(zaklad / 50)))) * pocet;
        kdo = d.remesla[shop.id]?.kdo ?? kdo;
      }
    }
    const kraj = d.mistni.includes(nazev) ? 1 : Number(prodejce.configuration?.customerPurchaseMultiplier ?? 1) || 1;
    const vztah = Svet.obchod(shop.id).k;
    const zl = Math.round(zaklad * pocet * kraj * vztah * (suroviny ? 0.5 : 1) * 100) / 100;
    return { klic, nazev, zl, den, kusu: na * pocet, recept: recept?.id ?? null, uuid, kdo, suroviny: suroviny ? (recept?.parts ?? []).map((p) => ({ name: p.name, qty: p.qty * pocet })) : [] };
  },

  /** Žádost hráče: PJ potvrdí cenu a den, peníze a suroviny se strhnou hned. */
  async zadost(msg, user) {
    if (!zapnuto("zakazky")) return;
    const actor = game.actors.get(msg.actorId);
    const n = await nexus();
    const shop = n?.Store.getShop(msg.shopId);
    if (!shop || !actor?.testUserPermission(user, "OWNER")) return;
    const v = this.nabidka(shop.id, actor).find((x) => x.klic === msg.klic);
    if (!v) return odpovez(user, "Tohle teď nikdo vyrobit ani přivézt neumí.");
    const pocet = Math.max(1, Math.min(10, Math.floor(Number(msg.pocet)) || 1));
    const suroviny = v.druh === "vyrobit" && msg.klic.startsWith("recept:") && (!!v.musi || !!msg.suroviny);
    const p = await this.navrh(shop, actor, msg.klic, pocet, suroviny);
    if (!p) return odpovez(user, "Tohle se objednat nepovedlo. Zkus to říct PJ.");
    if (p.suroviny.some((s) => ma(actor, s.name) < s.qty)) return odpovez(user, `Na ${p.kusu}× ${p.nazev} nemáš dost surovin.`);
    const r = await D2().wait({
      window: { title: `${v.druh === "objednat" ? "Objednávka" : "Zakázka"}: ${actor.name}`, icon: "fa-solid fa-hammer" },
      position: { width: 440 },
      classes: ["rup-offer"],
      content: `<p><strong>${esc(actor.name)}</strong> chce <strong>${p.kusu > 1 ? `${p.kusu}× ` : ""}${esc(p.nazev)}</strong>. ${v.druh === "objednat" ? `Přiveze: ${esc(p.kdo)}.` : `Vyrobí: ${esc(p.kdo)}.`} V měšci má ${cislo(dep().purseGp(actor))} zl.</p>
${p.suroviny.length ? `<p>Donese suroviny: ${p.suroviny.map((s) => `${s.qty}× ${esc(s.name)}`).join(", ")}. Proto platí polovinu.</p>` : ""}
<div class="form-group"><label>Cena celkem (zl)</label><input type="number" name="zl" value="${p.zl}" min="0" step="0.01"></div>
<div class="form-group"><label>Hotové</label><input type="text" name="den" value="${textDne(p.den)}"></div>
<p class="hint">Zaplatí hned. V ten den se věc sama objeví v batohu.</p>`,
      buttons: [
        { action: "ok", label: "Potvrdit", icon: "fa-solid fa-handshake", default: true, callback: (_e, b) => ({ zl: Math.max(0, Number(b.form.elements.zl.value) || 0), den: b.form.elements.den.value }) },
        { action: "ne", label: "Odmítnout", icon: "fa-solid fa-xmark", callback: () => null }
      ],
      rejectClose: false
    });
    if (typeof r?.zl !== "number") return odpovez(user, `${p.nazev}: tentokrát z toho nic nebude.`);
    // Mezi žádostí a potvrzením mohl hráč suroviny utratit jinde.
    if (p.suroviny.some((s) => ma(actor, s.name) < s.qty)) return odpovez(user, "Suroviny už u sebe nemáš, zakázka se nezapsala.");
    if (r.zl && !(await dep().changeMoney(actor, -r.zl))) {
      ui.notifications.warn(`${actor.name} na to nemá dost peněz. Nic se nezapsalo.`);
      return odpovez(user, "Na tohle nemáš dost peněz.");
    }
    for (const s of p.suroviny) await uber(actor, s.name, s.qty);
    const den = denPodleData(r.den) ?? p.den;
    await Data.uprav((d) => {
      // Vyřízené zakázky stačí pár posledních, ať deník nebobtná.
      d.zakazky = [...d.zakazky.filter((z) => z.stav === "bezi"), ...d.zakazky.filter((z) => z.stav !== "bezi").slice(-20)];
      d.zakazky.push({ id: foundry.utils.randomID(), actorId: actor.id, komu: actor.name, kdo: p.kdo, nazev: p.nazev, kusu: p.kusu, recept: p.recept, uuid: p.uuid, zl: r.zl, suroviny: p.suroviny, den, stav: "bezi" });
    });
    if (r.zl) await dep().Ledger.add({ amt: -r.zl, cat: "Nákup výbavy", who: actor.name, note: `${p.kdo}: zakázka ${p.nazev}` });
    await ChatMessage.create({ content: card({ kind: "ledger", icon: "fa-hammer", title: v.druh === "objednat" ? "Objednáno" : "Zakázka přijata", body: `<p><strong>${esc(actor.name)}</strong>: ${p.kusu > 1 ? `${p.kusu}× ` : ""}${esc(p.nazev)}. Hotové bude ${textDne(den)}.</p>` }) });
    prekresli();
  },

  async data(z) {
    if (z.recept) {
      const r = dep().Crafting.recipes().find((x) => x.id === z.recept);
      return r ? dep().Crafting.resultData(r, game.actors.get(z.actorId)) : null;
    }
    const v = await fromUuid(z.uuid);
    if (!v) return null;
    const data = v.toObject();
    delete data._id;
    if (data.flags) delete data.flags.plutonium;
    data.system.container = null;
    data.name = z.nazev;
    return data;
  },
  /** Hotové zakázky do batohu. Napřed se odškrtnou, teprve pak vydají, takže se nikdy nevydají dvakrát. */
  async vydej(t = game.time.worldTime, jen = null) {
    if (!zapnuto("zakazky")) return;
    const dnes = cisloDneOd(t);
    for (const z of Data.cti().zakazky.filter((x) => x.stav === "bezi" && (jen ? x.id === jen : x.den <= dnes))) {
      const actor = game.actors.get(z.actorId);
      const data = actor && (await this.data(z).catch(() => null));
      if (!data) {
        console.error(MOD, "Zakázku se nepodařilo vydat:", z);
        ui.notifications.error(`Zakázka ${z.nazev} (${z.komu}) je hotová, ale věc se nepodařilo najít. Dej ji do batohu ručně a zakázku zruš v Nástrojích.`);
        continue;
      }
      if (!(await this.odskrtni(z.id, "bezi", "hotovo"))) continue;
      data.system.quantity = z.kusu;
      foundry.utils.setProperty(data, "flags.world.rupZakazka", { kdo: z.kdo, at: dep().gameDate() });
      let ok = false;
      try {
        ok = !!(await actor.createEmbeddedDocuments("Item", [data]))?.length;
      } catch (e) {
        console.error(MOD, e);
      }
      if (!ok) {
        await this.odskrtni(z.id, "hotovo", "bezi");
        ui.notifications.error(`Zakázka ${z.nazev} (${z.komu}) se nepodařila vložit do batohu. Zkusí se to znovu příští den.`);
        continue;
      }
      await ChatMessage.create({ content: card({ kind: "craft", icon: "fa-hammer", title: "Je to hotové", body: `<p><strong>${esc(z.kdo)}</strong> to má: ${z.kusu > 1 ? `${z.kusu}× ` : ""}<strong>${esc(z.nazev)}</strong>. ${esc(z.komu)} to najde v batohu.</p>` }) });
    }
  },
  odskrtni(id, z, na) {
    return Data.uprav((d) => {
      const x = d.zakazky.find((y) => y.id === id && y.stav === z);
      if (x) x.stav = na;
      return !!x;
    });
  },
  async zrus(id) {
    const z = Data.cti().zakazky.find((x) => x.id === id && x.stav === "bezi");
    if (!z || !(await this.odskrtni(id, "bezi", "zruseno"))) return;
    const actor = game.actors.get(z.actorId);
    if (z.zl && actor) {
      await dep().changeMoney(actor, z.zl);
      await dep().Ledger.add({ amt: z.zl, cat: "Jiné", who: z.komu, note: `Zrušená zakázka: ${z.nazev}` });
    }
    ui.notifications.info(`Zakázka zrušena, ${z.komu} má zpátky ${cislo(z.zl)} zl.${z.suroviny?.length ? ` Suroviny vrať ručně: ${z.suroviny.map((s) => `${s.qty}× ${s.name}`).join(", ")}.` : ""}`);
  }
};

/* ------------------------------------------------------------------ */
/* Výprodej kořisti                                                     */
/* ------------------------------------------------------------------ */

const KRAMY = /otlučen|odřen|ohmatan|jantar|hedváb/i;
/** Co jde nabídnout ve výprodeji: nic nasazeného, osobního, kouzelného, příběhového ani surovinu do receptu. */
export function naProdej(actor, recepty = []) {
  const casti = new Set(recepty.flatMap((r) => (r.parts ?? []).flatMap((p) => [p.name, ...(PART_ALIASES[p.name] ?? [])])).map((x) => x.toLowerCase()));
  return actor.items
    .filter((i) => {
      if (!["weapon", "equipment", "loot", "tool"].includes(i.type) || i.system.equipped || i.system.attuned || !kusu(i) || !zlVeci(i)) return false;
      if (i.system.rarity || i.system.container || jeDelerium(i.name) || casti.has(i.name.toLowerCase())) return false;
      const w = i.flags?.world ?? {};
      return !w.osobni && !w.osobniZbran && !w.pribeh && !w.dulezite;
    })
    .map((i) => ({ id: i.id, nazev: i.name, kusu: kusu(i), kram: KRAMY.test(i.name) || (i.type === "loot" && ["gem", "art", "trade"].includes(i.system.type?.value)) }))
    .sort((a, b) => b.kram - a.kram || a.nazev.localeCompare(b.nazev, "cs"));
}

async function vyprodej(msg, user) {
  if (!zapnuto("prodej-kramu")) return;
  const actor = game.actors.get(msg.actorId);
  const n = await nexus();
  const shop = n?.Store.getShop(msg.shopId);
  if (!shop || !actor?.testUserPermission(user, "OWNER")) return;
  if (shop.configuration?.sellingEnabled === false) return odpovez(user, "Tady nic nevykupují.");
  const smi = new Set(naProdej(actor, dep().Crafting.recipes()).map((x) => x.id));
  const veci = (Array.isArray(msg.veci) ? msg.veci : []).filter((id) => smi.has(id)).map((id) => actor.items.get(id));
  if (!veci.length) return odpovez(user, "Není co prodat.");
  const sazba = Number(shop.configuration?.customerSaleMultiplier ?? 0.5);
  const k = Svet.obchod(shop.id).k;
  const cena = (i) => cenaVykup({ zaklad: zlVeci(i) * 100, nabidka: zlVeci(i) * 100 * sazba, k, sleva: !!i.getFlag(W, "rupSleva"), zaplaceno: Number(i.flags?.[NEXUS]?.shopProduct?.acquisitionPrice) || 0 }) / 100;
  const celkem = Math.round(veci.reduce((s, i) => s + cena(i) * kusu(i), 0) * 100) / 100;
  const pocty = new Map(veci.map((i) => [i.id, kusu(i)]));
  const r = await D2().wait({
    window: { title: `Výprodej: ${actor.name}`, icon: "fa-solid fa-sack-dollar" },
    position: { width: 440 },
    classes: ["rup-offer"],
    content: `<p><strong>${esc(actor.name)}</strong> · ${esc(shop.name)}</p>
<table class="rup-offer-table"><thead><tr><th>Věc</th><th>Kusů</th><th>Za kus (zl)</th></tr></thead><tbody>${veci.map((i) => `<tr><td>${esc(i.name)}</td><td>${kusu(i)}×</td><td>${cislo(cena(i))}</td></tr>`).join("")}</tbody></table>
<div class="form-group"><label>Dostane celkem (zl)</label><input type="number" name="zl" value="${celkem}" min="0" step="0.01"></div>`,
    buttons: [
      { action: "ok", label: "Koupit všechno", icon: "fa-solid fa-handshake", default: true, callback: (_e, b) => ({ zl: Math.max(0, Number(b.form.elements.zl.value) || 0) }) },
      { action: "ne", label: "Odmítnout", icon: "fa-solid fa-xmark", callback: () => null }
    ],
    rejectClose: false
  });
  if (typeof r?.zl !== "number") return odpovez(user, "Obchodník tuhle nabídku odmítl.");
  const porad = veci.every((i) => { const x = actor.items.get(i.id); return x && !x.system.equipped && kusu(x) === pocty.get(i.id); });
  if (!porad) {
    ui.notifications.warn("Mezitím se batoh změnil, nic se neprodalo.");
    return odpovez(user, "Batoh se mezitím změnil. Pošli nabídku znovu.");
  }
  const popis = veci.map((i) => `${kusu(i)}× ${i.name}`).join(", ");
  const prodane = veci.map((i) => i.toObject());
  await actor.deleteEmbeddedDocuments("Item", veci.map((i) => i.id));
  await dep().changeMoney(actor, r.zl);
  if (r.zl) await dep().Ledger.add({ amt: r.zl, cat: "Prodej kořisti", who: actor.name, note: `${shop.name}: ${popis}` });
  Hooks.callAll("riseUpira.prodano", { kdo: actor.name, obchod: shop.name, veci: prodane });
  odpovez(user, `Prodáno za ${cislo(r.zl)} zl: ${popis}.`);
}

/* ------------------------------------------------------------------ */
/* Dluhy                                                                */
/* ------------------------------------------------------------------ */

export const Dluhy = {
  kdoPlati: (d) => (d.kdo === "*" ? dep().partyActors() : [game.actors.get(d.kdo)].filter(Boolean)),
  jmeno: (d) => (d.kdo === "*" ? "Družina" : (game.actors.get(d.kdo)?.name ?? "Někdo")),
  pridej({ kdo, komu, zl, do: termin, veta }) {
    const den = denPodleData(termin);
    if (!den) return Promise.reject(new Error("Datum napiš jako 1. 12. 682."));
    if (!(zl > 0) || !komu) return Promise.reject(new Error("Chybí komu nebo kolik."));
    return Data.uprav((d) => void d.dluhy.push({ id: foundry.utils.randomID(), kdo, komu, zl, den, veta: veta ?? "", stav: "bezi" }));
  },
  /** V den splatnosti jedna karta. Připomene se jen jednou, dokud se dluh neodloží. */
  async pripomen(t = game.time.worldTime) {
    if (!zapnuto("dluhy")) return;
    const dnes = cisloDneOd(t);
    for (const d of Data.cti().dluhy.filter((x) => x.stav === "bezi" && x.den <= dnes && x.pripomenuto !== x.den)) {
      await Data.uprav((s) => { const x = s.dluhy.find((y) => y.id === d.id); if (x) x.pripomenuto = x.den; });
      await ChatMessage.create({
        whisper: PJ(),
        content: card({
          kind: "ledger", icon: "fa-scroll", title: "Dnes je splatný dluh", sub: textDne(d.den),
          body: `<p><strong>${esc(this.jmeno(d))}</strong> dluží ${cislo(d.zl)} zl. Komu: <strong>${esc(d.komu)}</strong>.</p>${d.veta ? `<p>Když nezaplatí: ${esc(d.veta)}</p>` : ""}`,
          buttons: [{ label: "Zaplatit", icon: "fa-coins", action: "obcDluhZaplat", arg: d.id }, { label: "Odložit o týden", icon: "fa-clock", action: "obcDluhOdloz", arg: d.id }]
        })
      });
    }
  },
  async zaplat(id) {
    const d = Data.cti().dluhy.find((x) => x.id === id && x.stav === "bezi");
    if (!d) return ui.notifications.info("Tenhle dluh už je vyřízený.");
    const kdo = this.kdoPlati(d);
    if (!kdo.length) return ui.notifications.warn("Dlužník ve hře není.");
    // Rozpočítání na měďáky, aby součet seděl přesně.
    const md = Math.round(d.zl * 100);
    const dil = kdo.map((_, i) => (Math.floor(md / kdo.length) + (i < md % kdo.length ? 1 : 0)) / 100);
    const chudy = kdo.find((a, i) => dep().purseGp(a) + 1e-9 < dil[i]);
    if (chudy) return ui.notifications.warn(`${chudy.name} nemá dost peněz. Dluh zůstal, můžeš ho odložit.`);
    const hotovo = await Data.uprav((s) => { const x = s.dluhy.find((y) => y.id === id && y.stav === "bezi"); if (x) x.stav = "zaplaceno"; return !!x; });
    if (!hotovo) return;
    for (const [i, a] of kdo.entries()) await dep().changeMoney(a, -dil[i]);
    const veritel = dep().partyActors().find((a) => a.name === d.komu);
    if (veritel) await dep().changeMoney(veritel, d.zl);
    else await dep().Ledger.add({ amt: -d.zl, cat: "Jiné", who: this.jmeno(d), note: `Splacený dluh: ${d.komu}` });
    await ChatMessage.create({ content: card({ kind: "ledger", icon: "fa-coins", title: "Dluh je splacený", body: `<p><strong>${esc(this.jmeno(d))}</strong> už nic nedluží. Věřitel: ${esc(d.komu)}, ${cislo(d.zl)} zl.</p>` }) });
  },
  odloz(id, dni = 7) {
    return Data.uprav((s) => { const x = s.dluhy.find((y) => y.id === id && y.stav === "bezi"); if (x) x.den = Math.max(x.den, cisloDneOd()) + dni; });
  },
  smaz: (id) => Data.uprav((s) => void (s.dluhy = s.dluhy.filter((x) => x.id !== id)))
};

/* ------------------------------------------------------------------ */
/* Panel PJ                                                             */
/* ------------------------------------------------------------------ */

const prekresli = () => void (dep().PJPanel?.instance?.rendered && dep().PJPanel.instance.render());
const tl = (akce, arg, ikona, text) => `<button type="button" class="rup-inline" data-action="misto" data-do="${akce}" data-arg="${esc(arg)}"><i class="fa-solid ${ikona}"></i> ${text}</button>`;

function zakazkyHtml() {
  const l = Data.cti().zakazky.filter((z) => z.stav === "bezi").sort((a, b) => a.den - b.den);
  if (!l.length) return "";
  return `<details class="rup-more" data-keep="obc-zakazky"><summary>Zakázky (${l.length})</summary><ul>${l.map((z) => `<li><strong>${esc(z.komu)}</strong>: ${z.kusu > 1 ? `${z.kusu}× ` : ""}${esc(z.nazev)}, ${esc(z.kdo)}, hotové ${textDne(z.den)} ${tl("obcZakazkaHned", z.id, "fa-check", "Vydat hned")} ${tl("obcZakazkaZrus", z.id, "fa-xmark", "Zrušit a vrátit peníze")}</li>`).join("")}</ul></details>`;
}
function dluhyHtml() {
  const l = Data.cti().dluhy.filter((d) => d.stav === "bezi").sort((a, b) => a.den - b.den);
  const lide = dep().partyActors();
  return `<details class="rup-more" data-keep="obc-dluhy"><summary>Dluhy${l.length ? ` (${l.length})` : ""}</summary>
${l.length ? `<ul>${l.map((d) => `<li><strong>${esc(Dluhy.jmeno(d))}</strong> dluží ${cislo(d.zl)} zl, komu: ${esc(d.komu)}, do ${textDne(d.den)} ${tl("obcDluhZaplat", d.id, "fa-coins", "Zaplatit")} ${tl("obcDluhOdloz", d.id, "fa-clock", "O týden později")} ${tl("obcDluhSmaz", d.id, "fa-trash", "Smazat")}</li>`).join("")}</ul>` : ""}
<div class="rup-form rup-grid"><label>Kdo dluží <select name="obcDluhKdo"><option value="*">Družina</option>${lide.map((a) => `<option value="${a.id}">${esc(a.name)}</option>`).join("")}</select></label>
<label>Komu <input type="text" name="obcDluhKomu" placeholder="jméno"></label>
<label>Kolik (zl) <input type="number" name="obcDluhZl" min="0" step="0.01"></label>
<label>Do kdy <input type="text" name="obcDluhDo" placeholder="${textDne(cisloDneOd() + 14)}"></label>
<label class="rup-wide">Co se stane, když nezaplatí <input type="text" name="obcDluhVeta"></label></div>
<div class="rup-buttons">${tl("obcDluhNovy", "", "fa-plus", "Zapsat dluh")}</div></details>`;
}

/* ------------------------------------------------------------------ */
/* Hráč                                                                 */
/* ------------------------------------------------------------------ */

const odpovez = (user, text) => posli("obcOdpoved", { komu: user.id, text });
const cekaji = new Map();
/** Dotaz na PJ s odpovědí. Bez odpovědi do 10 vteřin vrátí null. */
function zeptej(data) {
  const id = foundry.utils.randomID();
  return new Promise((ok) => {
    cekaji.set(id, ok);
    setTimeout(() => cekaji.delete(id) && ok(null), 10000);
    posli("obcNabidka", { ...data, dotaz: id });
  });
}
const mojePostava = () => game.user.character ?? game.actors.find((a) => a.type === "character" && a.isOwner) ?? null;
const chybiPJ = () => !game.users.activeGM && !!ui.notifications.warn("PJ teď není připojený.");

async function oknoZakazky(shop) {
  const actor = mojePostava();
  if (!actor || chybiPJ()) return;
  const l = await zeptej({ shopId: shop.id, actorId: actor.id });
  if (!l) return ui.notifications.warn("Obchodník neodpovídá. Zkus to za chvíli.");
  if (!l.length) return ui.notifications.info("Tady ti teď nikdo nic nevyrobí ani nepřiveze.");
  const skupina = (druh, nadpis) => { const x = l.filter((v) => v.druh === druh); return x.length ? `<optgroup label="${nadpis}">${x.map((v) => `<option value="${esc(v.klic)}">${esc(v.nazev)}${v.kusu > 1 ? ` (${v.kusu} ks)` : ""}</option>`).join("")}</optgroup>` : ""; };
  const r = await D2().wait({
    window: { title: "Nechat vyrobit nebo objednat", icon: "fa-solid fa-hammer" },
    position: { width: 420 },
    content: `<div class="form-group"><label>Co chceš</label><select name="klic">${skupina("vyrobit", "Vyrobí ti tady")}${skupina("objednat", "Přiveze příští karavana")}</select></div>
<div class="form-group"><label>Kolikrát</label><input type="number" name="pocet" value="1" min="1" max="10" step="1"></div>
<div class="form-group rup-zak-sur"><label>Dám na to svoje suroviny (bude to levnější)</label><input type="checkbox" name="suroviny"></div>
<p class="hint rup-zak-text"></p><p class="hint">Cenu a den ti řekne PJ.</p>`,
    render: (_e, dialog) => {
      const form = dialog.element.querySelector("form") ?? dialog.form;
      const zmena = () => {
        const v = l.find((x) => x.klic === form.elements.klic.value);
        const box = form.elements.suroviny;
        dialog.element.querySelector(".rup-zak-sur").hidden = !v?.suroviny;
        box.disabled = !v?.vlastni || v.musi;
        box.checked = !!v?.musi;
        dialog.element.querySelector(".rup-zak-text").textContent = v?.suroviny ? `Je na to potřeba: ${v.suroviny}.${v.vlastni ? "" : " Všechno u sebe nemáš, dodá to řemeslník."}` : "";
      };
      form.elements.klic.addEventListener("change", zmena);
      zmena();
    },
    buttons: [
      { action: "ok", label: "Zeptat se na cenu", icon: "fa-solid fa-paper-plane", default: true, callback: (_e, b) => ({ klic: b.form.elements.klic.value, pocet: Number(b.form.elements.pocet.value) || 1, suroviny: b.form.elements.suroviny.checked }) },
      { action: "ne", label: "Zavřít", callback: () => null }
    ],
    rejectClose: false
  });
  if (!r?.klic) return;
  posli("obcZakazka", { ...r, shopId: shop.id, actorId: actor.id });
  ui.notifications.info("Poslal jsi to PJ. Cenu si domluvíte u stolu.");
}

async function oknoVyprodeje(shop) {
  const actor = mojePostava();
  if (!actor || chybiPJ()) return;
  const l = naProdej(actor, dep().Crafting.recipes());
  if (!l.length) return ui.notifications.info("Nemáš nic, co by šlo prodat najednou.");
  const ids = await D2().wait({
    window: { title: "Nabídnout kořist najednou", icon: "fa-solid fa-sack-dollar" },
    position: { width: 420 },
    content: `<p>Odškrtni, co si chceš nechat.</p><div class="rup-checks">${l.map((v) => `<label><input type="checkbox" name="v" value="${v.id}" ${v.kram ? "checked" : ""}> ${v.kusu > 1 ? `${v.kusu}× ` : ""}${esc(v.nazev)}</label>`).join("<br>")}</div>`,
    buttons: [
      { action: "ok", label: "Nabídnout", icon: "fa-solid fa-paper-plane", default: true, callback: (_e, b) => [...b.form.querySelectorAll("[name=v]:checked")].map((x) => x.value) },
      { action: "ne", label: "Zavřít", callback: () => null }
    ],
    rejectClose: false
  });
  if (!Array.isArray(ids) || !ids.length) return;
  posli("obcKram", { shopId: shop.id, actorId: actor.id, veci: ids });
  ui.notifications.info("Nabídka odešla k PJ.");
}

/** Dvě tlačítka dole v okně obchodu. Jen pro hráče, PJ má seznam v Nástrojích. */
async function tlacitka(app) {
  if (game.user.isGM || !app.element) return;
  const n = await nexus();
  const shop = n?.Store.getShops().find((s) => s.name === app.title);
  const misto = app.element.querySelector(".nexus-shop-footer-actions") ?? app.element.querySelector(".nexus-shop-ledger")?.parentElement;
  if (!shop || !misto || misto.querySelector(".rup-obc")) return;
  const pridejTl = (ikona, text, fn) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "rup-obc";
    b.innerHTML = `<i class="fas ${ikona}"></i> ${text}`;
    b.addEventListener("click", async () => {
      b.disabled = true;
      try { await fn(shop); } finally { b.disabled = false; }
    });
    misto.prepend(b);
  };
  if (zapnuto("prodej-kramu") && shop.configuration?.sellingEnabled !== false) pridejTl("fa-sack-dollar", "Nabídnout kořist", oknoVyprodeje);
  if (zapnuto("zakazky")) pridejTl("fa-hammer", "Nechat vyrobit", oknoZakazky);
}

/* ------------------------------------------------------------------ */

export function initZakazky(_deps) {
  Hooks.on("renderShopApplication", (app) => void tlacitka(app).catch((e) => console.error(MOD, e)));
  priZmeneDne((t) => Zakazky.vydej(t));
  priZmeneDne((t) => Dluhy.pripomen(t));

  naZpravu("obcNabidka", (msg, user) => {
    const actor = game.actors.get(msg.actorId);
    const veci = zapnuto("zakazky") && actor?.testUserPermission(user, "OWNER") ? Zakazky.nabidka(msg.shopId, actor) : [];
    posli("obcSeznam", { komu: user.id, dotaz: msg.dotaz, veci });
  });
  naZpravu("obcSeznam", (msg) => {
    if (msg.komu !== game.user.id) return;
    cekaji.get(msg.dotaz)?.(msg.veci);
    cekaji.delete(msg.dotaz);
  }, "vsichni");
  naZpravu("obcOdpoved", (msg) => void (msg.komu === game.user.id && ui.notifications.info(String(msg.text))), "vsichni");
  naZpravu("obcZakazka", (msg, user) => Zakazky.zadost(msg, user));
  naZpravu("obcKram", vyprodej);

  naAkci("obcZakazkaHned", (_p, el) => Zakazky.vydej(game.time.worldTime, el.dataset.arg));
  naAkci("obcZakazkaZrus", (_p, el) => Zakazky.zrus(el.dataset.arg));
  naAkci("obcDluhZaplat", (_p, el) => Dluhy.zaplat(el.dataset.arg));
  naAkci("obcDluhOdloz", (_p, el) => Dluhy.odloz(el.dataset.arg));
  naAkci("obcDluhSmaz", (_p, el) => Dluhy.smaz(el.dataset.arg));
  naAkci("obcDluhNovy", async (panel) => {
    const v = (n) => panel.element.querySelector(`[name="${n}"]`)?.value ?? "";
    try {
      await Dluhy.pridej({ kdo: v("obcDluhKdo"), komu: v("obcDluhKomu").trim(), zl: Number(v("obcDluhZl")), do: v("obcDluhDo"), veta: v("obcDluhVeta").trim() });
      ui.notifications.info("Dluh je zapsaný. V ten den se připomene sám.");
    } catch (e) {
      ui.notifications.warn(e.message);
      return false;
    }
  });
  CARD_ACTIONS.obcDluhZaplat = (id) => Dluhy.zaplat(id);
  CARD_ACTIONS.obcDluhOdloz = async (id) => {
    await Dluhy.odloz(id);
    ui.notifications.info("Dluh je odložený o týden.");
  };
  pridej("nastroje", "zakazky", zakazkyHtml, 41);
  pridej("nastroje", "dluhy", dluhyHtml, 42);
  pridej("ceka", "dluhy", () => Data.cti().dluhy.filter((d) => d.stav === "bezi" && d.den <= cisloDneOd()).map((d) => ({ text: `Splatný dluh: ${d.komu}, ${cislo(d.zl)} zl`, icon: "fa-scroll", tab: "more" })), 60);
}
