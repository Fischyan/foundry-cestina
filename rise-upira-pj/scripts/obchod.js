// Říše upíra – obchody bez cen: hráč nabídne zboží, cenu řekne PJ. Ceny u zboží jdou hráčům zapnout přes prepni("ceny-videt", true). Navazuje na obchody Augur Nexus.
// Když se obchody v Nexusu změní, modul nic nepřepíše, jen to napíše do konzole a obchody zůstanou, jak byly.

import { Svet } from "./svet.js";
import { zapnuto } from "./funkce.js";
import { nexus as loadNexus, Data, trhPro, jeJidlo, jeDelerium, cenaNakup, cenaVykup, poSleve, procenta, ROLE } from "./obchodnik.js";

const MOD = "rise-upira-pj";
const NEXUS = "augur-nexus";
const HIDDEN = "cena ?";
const esc = (s) => foundry.utils.escapeHTML(String(s ?? ""));
const key = (l) => `${l?.providerId || ""}::${l?.productId || ""}`;
const zl = (copper) => Math.round(Number(copper) || 0) / 100;

/** Ceny hráčům u zboží: ve výchozím stavu vypnuté (Yancho 1. 1. 2027), zapne se jen výslovně. */
const cenyVidet = () => {
  try {
    return game.settings.get(MOD, "funkce")?.["ceny-videt"] === true;
  } catch {
    return false;
  }
};

export function registerShopSettings() {
  game.settings.register(MOD, "secretPrices", {
    name: "Obchody bez cen",
    hint: "Hráči v obchodech Nexusu ceny nevidí. Když chtějí koupit nebo prodat, PJ dostane okno, kde cenu potvrdí nebo přepíše.",
    scope: "world",
    config: true,
    type: Boolean,
    default: true,
    requiresReload: true
  });
}

export async function initShop() {
  if (!game.modules.get(NEXUS)?.active || !game.settings.get(MOD, "secretPrices")) return;
  try {
    const n = await loadNexus();
    if (!n) throw new Error("obchody Nexusu mají jinou podobu, než modul čeká");
    if (game.user.isGM) gmSide(n);
    else playerSide(n);
  } catch (e) {
    console.error(MOD, "Obchody bez cen se nezapnuly:", e);
    if (game.user.isGM) ui.notifications.warn("Obchody bez cen se nezapnuly, hráči uvidí ceny. Řekni to Claudovi.", { permanent: true });
  }
}

/* ---------------------------- Hráč ---------------------------- */

function playerSide(n) {
  const videt = cenyVidet();
  Hooks.on("renderShopApplication", (app) => tidyWindow(app.element, videt));
  if (zapnuto("okno-ceny")) pockejNaPJ(n);
  if (videt) {
    sledujSlevy();
    return cenyProHrace(n);
  }
  const noPrice = (q) => ({
    ...q,
    reason: q.allowed ? "" : q.reason,
    listedAmount: 0,
    basisAmount: 0,
    amount: 0,
    priceClass: q.allowed ? "is-price-standard" : q.priceClass
  });
  const buy = n.Quote.quoteCustomerPurchase;
  n.Quote.quoteCustomerPurchase = async (o, adapter) => {
    const q = await buy.call(n.Quote, o, adapter);
    // Zboží bez ceny Nexus neprodá. Tady ho prodat jde, cenu řekne PJ.
    const unpriced = !q.allowed && o?.product?.requiresPrice && o?.shop?.configuration?.buyingEnabled !== false && !adapter?.getPurchaseRestriction?.(o.product);
    return noPrice(unpriced ? { ...q, allowed: true } : q);
  };

  const adapter = n.Adapters.getActive();
  if (!adapter) return;
  const { formatPrice, getActorView, getInventoryItems } = adapter;
  adapter.formatPrice = function (amount) {
    return Number(amount) > 0 ? formatPrice.call(this, amount) : HIDDEN;
  };
  // Vlastní měšec hráč vidí vždy, i prázdný.
  adapter.getActorView = async function (actor) {
    const view = await getActorView.call(this, actor);
    if (view) view.wallet = formatPrice.call(this, view.walletValue);
    return view;
  };
  adapter.getInventoryItems = async function (...args) {
    const items = await getInventoryItems.apply(this, args);
    return items.map((i) => ({ ...i, baseAmount: 0, saleAmount: 0 }));
  };
  n.Quote.quoteCustomerSale = async (o) => {
    const open = o?.shop?.configuration?.sellingEnabled !== false;
    const allowed = open && !!o?.adapterQuote?.eligible;
    const reason = allowed ? "" : open ? o?.adapterQuote?.reason || "Tohle tu neprodáš." : "Tady nic nevykupují.";
    return { allowed, reason, listedAmount: 0, basisAmount: 0, amount: 0, disposition: "stock", priceClass: allowed ? "is-price-standard" : "is-price-rejected" };
  };
}

const idckaObchodu = new WeakMap();
const idObchodu = (app) => idckaObchodu.get(app) ?? "";
/** Okno Nexusu svůj obchod neprozradí. Při přípravě okna se ale na něj jako první zeptá skladu, tam se id zachytí. */
async function sledujOkna(n) {
  const App = await n.okno();
  const puvodni = App?.prototype?._prepareContext;
  if (typeof puvodni !== "function") throw new Error("okno obchodu Nexusu má jinou podobu, než modul čeká");
  let ptaSe = null;
  const getShop = n.Store.getShop;
  n.Store.getShop = function (id, ...dalsi) {
    const okno = ptaSe;
    ptaSe = null;
    const shop = getShop.call(this, id, ...dalsi);
    // Okno jde otevřít i přes id deníku, nákup ale zná jen vlastní id obchodu.
    if (okno && shop) idckaObchodu.set(okno, shop.id);
    return shop;
  };
  App.prototype._prepareContext = function (...args) {
    ptaSe = this;
    try {
      return puvodni.apply(this, args);
    } finally {
      ptaSe = null;
    }
  };
  Hooks.on("renderShopApplication", (app) => listaSlevy(app));
}
/** Když PJ změní slevu, otevřený obchod se hned překreslí. */
function sledujSlevy() {
  let okno = null;
  Hooks.on("renderShopApplication", (app) => (okno = app));
  Hooks.on("updateJournalEntry", (j, zmena) => {
    if (j.getFlag?.("world", "rupRole") === ROLE && foundry.utils.hasProperty(zmena, "flags.world.obchod") && okno?.rendered) okno.render();
  });
}
/** Lišta jen pro PJ v okně obchodu: vlastní sleva a návrat na původní cenu. */
function listaSlevy(app) {
  const id = idObchodu(app);
  const el = app.element;
  if (!id || !el || !zapnuto("sleva-pj")) return;
  el.querySelector(".rup-sleva")?.remove();
  const ted = procenta(Data.cti().slevy[id]);
  const d = document.createElement("div");
  d.className = "rup-sleva";
  d.innerHTML = `<label>Sleva v tomhle obchodě <input type="number" min="0" max="100" step="1" value="${ted || ""}" placeholder="0" inputmode="decimal" aria-label="Sleva pro hráče v procentech"> %</label>
<button type="button" data-sleva="nastav">Nastavit slevu</button><button type="button" data-sleva="zpet"${ted ? "" : " disabled"}>Původní cena</button>
<span>${ted ? `Při nákupu se ti předvyplní cena o ${ted} % nižší.` : "Platí původní ceny."}</span>`;
  const uloz = async (v) => {
    await Data.uprav((x) => void (x.slevy[id] = procenta(v)));
    listaSlevy(app);
  };
  const pole = d.querySelector("input");
  d.querySelector('[data-sleva="nastav"]').addEventListener("click", () => uloz(pole.value));
  d.querySelector('[data-sleva="zpet"]').addEventListener("click", () => uloz(0));
  pole.addEventListener("keydown", (ev) => {
    ev.stopPropagation();
    if (ev.key !== "Enter") return;
    ev.preventDefault();
    uloz(pole.value);
  });
  (el.querySelector(".window-content") ?? el).prepend(d);
}

/** Stejná částka, jakou PJ uvidí předvyplněnou ve svém okně: ceník, dění ve světě a pověst družiny. */
function cenyProHrace(n) {
  const { quoteCustomerPurchase: buy, quoteCustomerSale: sell } = n.Quote;
  const cena = (q, amount) => ({ ...q, listedAmount: amount, basisAmount: amount, amount, priceClass: "is-price-standard" });
  n.Quote.quoteCustomerPurchase = async (o, adapter) => {
    const q = await buy.call(n.Quote, o, adapter);
    // Zboží bez ceny Nexus neprodá. Tady ho prodat jde, cenu řekne PJ.
    if (!q.allowed && o?.product?.requiresPrice && o?.shop?.configuration?.buyingEnabled !== false && !adapter?.getPurchaseRestriction?.(o.product)) return { ...cena(q, 0), allowed: true, reason: "" };
    return q.allowed ? cena(q, cenaProHrace(o.shop, o.product, q.amount)) : q;
  };
  n.Quote.quoteCustomerSale = async (o, adapter) => {
    const q = await sell.call(n.Quote, o, adapter);
    return q.allowed ? cena(q, vykupProHrace(o, q.amount)) : q;
  };
  const adapter = n.Adapters.getActive();
  if (!adapter) return;
  const { formatPrice, getActorView } = adapter;
  adapter.formatPrice = function (amount) {
    return Number(amount) > 0 ? formatPrice.call(this, amount) : HIDDEN;
  };
  adapter.getActorView = async function (actor) {
    const view = await getActorView.call(this, actor);
    if (view) view.wallet = formatPrice.call(this, view.walletValue);
    return view;
  };
}
export function cenaProHrace(shop, product, cenik) {
  const trh = zapnuto("trh") ? trhPro({ name: product?.name, type: product?.sourceData?.type ?? "", shop: shop?.id }) : {};
  return poSleve(cenaNakup(cenik, { k: Svet.obchod(shop?.id).k, trh }), Data.cti().slevy[shop?.id]);
}
export function vykupProHrace({ shop, item, adapterQuote }, nabidka) {
  const k = Svet.obchod(shop?.id).k;
  if (!zapnuto("okno-ceny")) return Math.round(nabidka * (k < 1 ? 2 - k : 1));
  return cenaVykup({
    zaklad: Number(adapterQuote?.baseAmount) || 0, nabidka, k,
    delerium: jeDelerium(item?.name) ? (Data.cti().delerium[shop?.id] ?? 0.5) : null,
    sleva: !!item?.getFlag?.("world", "rupSleva"),
    zaplaceno: Number(item?.flags?.[NEXUS]?.shopProduct?.acquisitionPrice) || 0
  });
}

/** V okně obchodu schová přirážku, pokladnu a součty, které by cenu prozradily nebo by bez cen mátly. */
function tidyWindow(el, videt = false) {
  if (!el) return;
  for (const small of el.querySelectorAll("small")) if (/\d\s*%/.test(small.textContent)) {
    const till = small.previousElementSibling;
    if (till) till.textContent = till.textContent.split(" · ").slice(0, -1).join(" · ");
    small.remove();
  }
  if (!videt) for (const sum of el.querySelectorAll(".nexus-shop-ledger strong")) sum.textContent = sum.textContent.replace(` · ${HIDDEN}`, "×");
  const net = el.querySelector(".nexus-shop-net");
  if (net && !videt) net.textContent = "Cenu řekne obchodník";
  const button = el.querySelector('[data-action="completeTrade"]');
  const note = button?.parentElement?.querySelector("small");
  if (button) button.innerHTML = '<i class="fas fa-scale-balanced"></i> Poslat nabídku';
  if (note && button && !button.disabled) note.textContent = videt ? "Nabídka půjde k PJ. Platí cena u zboží, pokud si u stolu nedomluvíte jinou." : "Nabídka půjde k PJ. Cenu si domluvíte u stolu.";
  else if (note && /Click an item/i.test(note.textContent)) note.textContent = "Klikni na zboží, které chceš. Shift+klik vezme celý balík.";
}

/** Nexus po půl minutě hráči oznámí, že obchod vypršel, i když PJ teprve domlouvá cenu. Dostane na to čtvrt hodiny. */
function pockejNaPJ(n) {
  const zadej = n.Trade.requestTrade;
  if (typeof zadej !== "function") return;
  n.Trade.requestTrade = function (...args) {
    const puvodni = window.setTimeout;
    window.setTimeout = (fn, ms, ...x) => puvodni.call(window, fn, ms === 30000 ? 900000 : ms, ...x);
    try {
      return zadej.apply(n.Trade, args);
    } finally {
      window.setTimeout = puvodni;
    }
  };
}

/* ----------------------------- PJ ----------------------------- */

function gmSide(n) {
  sledujOkna(n).catch((e) => console.error(MOD, "Lišta se slevou v okně obchodu se nezapnula:", e));
  let incoming = null; // žádost hráče, kterou Nexus právě začíná zpracovávat
  let deal = null; // ceny potvrzené PJ pro právě probíhající obchod
  game.socket.prependAny((event, msg) => {
    if (event !== `module.${NEXUS}` || msg?.type !== "nexusShopTradeRequest") return;
    incoming = msg;
    queueMicrotask(() => (incoming = null));
  });

  const { quoteCustomerPurchase: buy, quoteCustomerSale: sell } = n.Quote;
  const priced = (amount, q) => ({ allowed: true, reason: "", listedAmount: q?.listedAmount ?? amount, basisAmount: amount, amount, disposition: q?.disposition ?? "stock", priceClass: "is-price-standard" });
  n.Quote.quoteCustomerPurchase = async (o, adapter) => {
    const q = await buy.call(n.Quote, o, adapter);
    const own = deal?.shopId === o?.shop?.id ? deal.buy.get(key(o?.row)) : undefined;
    return own === undefined ? q : priced(own, q);
  };
  n.Quote.quoteCustomerSale = async (o, adapter) => {
    const q = await sell.call(n.Quote, o, adapter);
    const own = deal?.shopId === o?.shop?.id && deal.inventory === o?.actor?.uuid ? deal.sell.get(o?.item?.id) : undefined;
    return own === undefined || !q.allowed ? q : priced(own, q);
  };

  const lock = n.Trade.withShopLock;
  n.Trade.withShopLock = function (shopId, operation) {
    const request = incoming;
    if (!request || request.shopId !== shopId) return lock.call(n.Trade, shopId, operation);
    incoming = null;
    return lock.call(n.Trade, shopId, async () => {
      const shop = n.Store.getShop(shopId);
      if (!shop || shop.processedTransactionIds.includes(request.transactionId)) return operation();
      const offer = await prepareOffer(n, shop, request, buy, sell);
      const prices = await askGM(offer);
      if (!prices) throw new Error("Obchodník tuhle nabídku odmítl.");
      deal = { shopId: shop.id, inventory: offer.inventoryUuid, ...prices };
      try {
        const vysledek = await operation();
        await poObchodu(offer, prices, request.transactionId);
        await zapisObchod(offer, prices);
        const prodane = offer.lines.filter((l) => l.dir === "sell" && l.data).map((l) => l.data);
        if (prodane.length) Hooks.callAll("riseUpira.prodano", { kdo: offer.who, obchod: offer.shop, veci: prodane });
        return vysledek;
      } catch (e) {
        if (/cannot afford/i.test(e?.message ?? "")) throw new Error("Na tohle nemáš dost peněz.");
        throw e;
      } finally {
        deal = null;
      }
    });
  };
}

/** Neobvyklé a vzácnější. Běžné a obyčejné věci nikoho nezajímají. */
const vzacnost = (r) => (["uncommon", "rare", "veryrare", "legendary", "artifact"].includes(String(r ?? "").toLowerCase()) ? String(r) : "");
/** Trvalý kouzelný předmět, ne lektvar nebo svitek. */
const kouzelna = (l) => !!l.rarity && l.type !== "consumable";

/** Věcem koupeným se slevou dá značku a započítá neobvyklé předměty. */
async function poObchodu(o, prices, transactionId) {
  if (!zapnuto("okno-ceny")) return;
  try {
    const drzitel = o.inventoryUuid && (await fromUuid(o.inventoryUuid));
    for (const l of o.lines.filter((x) => x.dir === "buy" && prices.buy.get(x.id) < x.amount)) {
      const vec = drzitel?.items.find((i) => { const p = i.flags?.[NEXUS]?.shopProduct; return p?.transactionId === transactionId && key(p) === l.id; });
      await vec?.setFlag("world", "rupSleva", true);
    }
    const kusu = o.lines.filter((l) => l.dir === "buy" && kouzelna(l)).reduce((s, l) => s + l.qty, 0);
    if (kusu) await Data.uprav((d) => void (d.neobvykle += kusu));
  } catch (e) {
    console.error(MOD, "Obchod proběhl, jen se nezapsala poznámka o slevě.", e);
  }
}

async function prepareOffer(n, shop, request, buy, sell) {
  const adapter = n.Adapters.getActive(shop);
  const wallet = await adapter?.resolveActor(request.walletUuid);
  const holder = await adapter?.resolveActor(request.inventoryUuid || request.walletUuid);
  const lines = [];
  for (const l of request.purchaseLines ?? []) {
    const row = shop.inventory.find((r) => key(r) === key(l));
    const product = row && (await n.Products.resolve(l.providerId, l.productId, { shop, row }));
    if (!product) continue;
    const q = await buy.call(n.Quote, { shop, row, product }, adapter);
    lines.push({ dir: "buy", id: key(l), name: product.name, qty: l.quantity, amount: q.amount, type: product.sourceData?.type ?? "", rarity: vzacnost(product.sourceData?.rarity) });
  }
  for (const l of request.saleLines ?? []) {
    const item = holder?.items.get(l.itemId);
    if (!item) continue;
    const adapterQuote = await adapter.getSaleQuote(item, { actor: holder, shop });
    const q = await sell.call(n.Quote, { shop, item, actor: holder, adapterQuote }, adapter);
    const nakup = item.flags?.[NEXUS]?.shopProduct;
    lines.push({
      dir: "sell", id: l.itemId, name: item.name, qty: l.quantity, amount: q.amount, zaklad: Number(adapterQuote?.baseAmount) || 0, data: item.toObject?.(), type: item.type, rarity: vzacnost(item.system?.rarity),
      zaplaceno: Number(nakup?.acquisitionPrice) || 0, sleva: !!item.getFlag?.("world", "rupSleva")
    });
  }
  return {
    lines,
    shop: shop.name,
    shopId: shop.id,
    who: wallet?.name ?? game.users.get(request.requestingUserId)?.name ?? "Hráč",
    purse: wallet ? zl(adapter.getWalletValue?.(wallet)) : null,
    inventoryUuid: holder?.uuid
  };
}

/** Proběhlý obchod do Pokladny družiny. Když se zápis nepovede, obchod platí dál. */
async function zapisObchod(o, prices) {
  try {
    const castka = (dir) => o.lines.filter((l) => l.dir === dir).reduce((s, l) => s + (prices[dir].get(l.id) ?? 0) * l.qty, 0);
    const co = (dir) => o.lines.filter((l) => l.dir === dir).map((l) => `${l.qty}× ${l.name}`).join(", ");
    const L = game.modules.get(MOD)?.api?.Ledger;
    if (castka("buy")) await L?.add({ amt: -zl(castka("buy")), cat: "Nákup výbavy", who: o.who, note: `${o.shop}: ${co("buy")}` });
    if (castka("sell")) await L?.add({ amt: zl(castka("sell")), cat: "Prodej kořisti", who: o.who, note: `${o.shop}: ${co("sell")}` });
  } catch (e) {
    console.error(MOD, "Obchod se nezapsal do Pokladny.", e);
  }
}

/** Na co má PJ myslet. Nic nezakazuje, číslo jde vždy přepsat. */
function upozorneni(o, data, hlida) {
  const p = [];
  const vety = new Map();
  for (const l of o.lines) {
    const jm = `<strong>${esc(l.name)}</strong>`;
    for (const x of [l.trh.nahoru, l.trh.dolu]) if (x) vety.set(x, [...(vety.get(x) ?? []), jm]);
    if (l.trh.zakaz) p.push(`${jm}: tohle dnes místní neprodají. „${esc(l.trh.zakaz.veta)}“`);
    if (!hlida) continue;
    if (l.delerium != null) p.push(`${jm}: tady dávají ${Math.round(l.delerium * 100)} % hodnoty. O delerium se nesmlouvá.`);
    else if (l.dir === "sell") {
      if (kouzelna(l)) p.push(`${jm}: kouzelné předměty za peníze nikdo nevykupuje, jen výměnou nebo za laskavost.`);
      if (l.sleva) p.push(`${jm}: koupili to se slevou, dostanou nejvýš polovinu ceníku.`);
      else if (l.zaplaceno && l.zaplaceno < l.amount) p.push(`${jm}: víc, než za to dali, nedostanou.`);
    }
  }
  for (const [x, jmena] of vety) p.unshift(`${jmena.join(", ")}: ${x.k > 1 ? "+" : "−"}${Math.round(Math.abs(x.k - 1) * 100)} %. Řekni: „${esc(x.veta)}“`);
  const novych = hlida ? o.lines.filter((l) => l.dir === "buy" && kouzelna(l)).reduce((s, l) => s + l.qty, 0) : 0;
  if (novych && data.neobvykle + novych > 2) p.push(`Tohle by byl ${data.neobvykle + novych}. neobvyklý předmět. Domluvený strop jsou dva.`);
  return p;
}

/** Okno pro PJ. Vrací ceny za kus v měďácích, nebo null, když PJ odmítne či okno zavře. */
async function askGM(o) {
  const cs = (v) => v.toLocaleString("cs-CZ", { maximumFractionDigits: 2 });
  let vztah = Svet.obchod(o.shopId);
  const hlida = zapnuto("okno-ceny");
  const data = Data.cti();
  const trhZap = zapnuto("trh");
  for (const l of o.lines) {
    l.trh = l.dir === "buy" && trhZap ? trhPro({ ...l, shop: o.shopId }, data.trh) : {};
    l.jidlo = l.dir === "buy" && (!hlida || jeJidlo(l.name, data.trh));
    l.delerium = hlida && l.dir === "sell" && jeDelerium(l.name) ? (data.delerium[o.shopId] ?? 0.5) : null;
  }
  // Sleva pomáhá hráči: při nákupu platí míň, při prodeji dostane víc. Slevy ani přirážky se nesčítají, vždy se počítá z ceníku.
  // Vlastní sleva PJ se počítá z původní ceny a platí jen pro nákup.
  let vlastni = zapnuto("sleva-pj") ? procenta(data.slevy[o.shopId]) : 0;
  const cena = (l, k, rezim = "") => {
    if (l.dir === "buy") return zl(poSleve(cenaNakup(l.amount, { k, trh: l.trh, jidlo: l.jidlo, rezim }), rezim === "cenik" ? 0 : vlastni));
    if (!hlida) return zl(l.amount * (k < 1 ? 2 - k : 1));
    return zl(cenaVykup({ zaklad: l.zaklad, nabidka: l.amount, k, delerium: l.delerium, sleva: l.sleva, zaplaceno: l.zaplaceno, rezim }));
  };
  const poznamky = upozorneni(o, data, hlida);
  const rows = o.lines
    .map(
      (l, i) => `<tr><td>${l.dir === "buy" ? "Kupuje" : "Prodává"}</td><td><strong>${esc(l.name)}</strong></td><td>${l.qty}×</td>
<td><input type="number" name="p${i}" value="${cena(l, vztah.k)}" min="0" step="0.01" inputmode="decimal" aria-label="Cena za kus: ${esc(l.name)}"></td></tr>`
    )
    .join("");
  const total = (form) => o.lines.reduce((s, l, i) => s + (l.dir === "buy" ? 1 : -1) * l.qty * (Number(form.elements[`p${i}`].value) || 0), 0);
  const say = (t) => (t >= 0 ? `Zaplatí celkem ${cs(t)} zl` : `Dostane celkem ${cs(-t)} zl`);
  const result = await foundry.applications.api.DialogV2.wait({
    window: { title: `Obchod: ${o.who}`, icon: "fa-solid fa-scale-balanced" },
    position: { width: 480 },
    classes: ["rup-offer"],
    content: `<p><strong>${esc(o.who)}</strong> · ${esc(o.shop)}${o.purse === null ? "" : ` · v měšci ${cs(o.purse)} zl`}</p>
<table class="rup-offer-table"><thead><tr><th></th><th>Zboží</th><th>Kusů</th><th>Cena za kus (zl)</th></tr></thead><tbody>${rows}</tbody></table>
${poznamky.length ? `<ul class="rup-offer-hlida">${poznamky.map((p) => `<li>${p}</li>`).join("")}</ul>` : ""}
<div class="rup-offer-rychle"><label>Vlastní sleva <input type="number" name="vlastni" min="0" max="100" step="1" value="${vlastni || ""}" placeholder="0" inputmode="decimal"> %</label>${[["sleva", "Použít slevu"], ["puvodni", "Původní cena"], ["cenik", "Čistý ceník"], ...(!hlida || o.lines.some((l) => l.jidlo) ? [["nouze", hlida ? "Nouze: jídlo +50 %" : "Nouze +50 %"]] : [])].map(([k, t]) => `<button type="button" data-kolik="${k}">${t}</button>`).join("")}</div>
<p class="rup-offer-povest"><label>Obchod patří k: <select name="frakce"><option value="">nikomu</option>${Svet.frakce().map((f) => `<option value="${esc(f.id)}"${f.id === vztah.fid ? " selected" : ""}>${esc(f.name)}</option>`).join("")}</select></label> <span class="rup-offer-vztah">${esc(vztah.text)}</span></p>
<p class="rup-offer-total"></p><p class="hint">Cena je z ceníku, už i s pověstí družiny a děním ve světě. Přepiš ji, na čem jste se dohodli. ${cenyVidet() ? "Hráč u zboží vidí tuhle cenu." : "Hráč ceník nevidí."}</p>`,
    render: (_ev, dialog) => {
      const form = dialog.element.querySelector("form") ?? dialog.form;
      const out = dialog.element.querySelector(".rup-offer-total");
      const update = () => (out.textContent = say(total(form)));
      const vypln = (k, rezim) => {
        o.lines.forEach((l, i) => (form.elements[`p${i}`].value = cena(l, k, rezim)));
        update();
      };
      form.addEventListener("input", update);
      for (const b of form.querySelectorAll("[data-kolik]"))
        b.addEventListener("click", () => {
          const co = b.dataset.kolik;
          vlastni = co === "sleva" ? procenta(form.elements.vlastni.value) : 0;
          form.elements.vlastni.value = vlastni || "";
          if (co === "sleva" || co === "puvodni") vypln(vztah.k);
          else vypln(co === "cenik" || !hlida ? 1 : vztah.k, co);
        });
      form.elements.vlastni.addEventListener("keydown", (ev) => {
        if (ev.key !== "Enter") return;
        ev.preventDefault();
        form.querySelector('[data-kolik="sleva"]').click();
      });
      form.elements.frakce?.addEventListener("change", async (ev) => {
        vztah = await Svet.priradObchod(o.shopId, ev.target.value);
        dialog.element.querySelector(".rup-offer-vztah").textContent = vztah.text;
        vypln(vztah.k);
      });
      update();
    },
    buttons: [
      {
        action: "ok",
        label: "Potvrdit obchod",
        icon: "fa-solid fa-handshake",
        default: true,
        callback: (_ev, button) => {
          const prices = { buy: new Map(), sell: new Map() };
          o.lines.forEach((l, i) => prices[l.dir].set(l.id, Math.max(0, Math.round((Number(button.form.elements[`p${i}`].value) || 0) * 100))));
          return prices;
        }
      },
      { action: "no", label: "Zrušit obchod", icon: "fa-solid fa-xmark", callback: () => null }
    ],
    rejectClose: false
  });
  return result?.buy ? result : null;
}
