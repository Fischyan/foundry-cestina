// Říše upíra – obchody bez cen: hráč nabídne zboží, cenu řekne PJ. Navazuje na obchody Augur Nexus.
// Když se obchody v Nexusu změní, modul nic nepřepíše, jen to napíše do konzole a obchody zůstanou, jak byly.

import { Svet } from "./svet.js";

const MOD = "rise-upira-pj";
const NEXUS = "augur-nexus";
const HIDDEN = "cena ?";
const esc = (s) => foundry.utils.escapeHTML(String(s ?? ""));
const key = (l) => `${l?.providerId || ""}::${l?.productId || ""}`;
const zl = (copper) => Math.round(Number(copper) || 0) / 100;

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

/** Otevře obchodní část Nexusu ze stejné adresy, ze které ji načetla hra (jinak by vznikla druhá kopie). */
async function loadNexus() {
  const main = [...(game.modules.get(NEXUS)?.esmodules ?? [])][0];
  if (!main) return null;
  const base = new URL(main, `${window.location.origin}${foundry.utils.getRoute("/")}`).href.replace(/[^/]+$/, "");
  const svc = (f) => import(`${base}features/shops/services/${f}.js`);
  const [q, t, a, p, s] = await Promise.all(
    ["ShopQuoteService", "ShopTransactionService", "ShopSystemAdapterRegistry", "ShopProductProviderRegistry", "ShopStore"].map(svc)
  );
  const n = {
    Quote: q.ShopQuoteService,
    Trade: t.ShopTransactionService,
    Adapters: a.ShopSystemAdapterRegistry,
    Products: p.ShopProductProviderRegistry,
    Store: s.ShopStore
  };
  const ok =
    typeof n.Quote?.quoteCustomerPurchase === "function" &&
    typeof n.Quote?.quoteCustomerSale === "function" &&
    typeof n.Trade?.withShopLock === "function" &&
    typeof n.Adapters?.getActive === "function" &&
    typeof n.Products?.resolve === "function" &&
    typeof n.Store?.getShop === "function";
  return ok ? n : null;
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
  Hooks.on("renderShopApplication", (app) => tidyWindow(app.element));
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

/** V okně obchodu schová přirážku, pokladnu a součty, které by cenu prozradily nebo by bez cen mátly. */
function tidyWindow(el) {
  if (!el) return;
  for (const small of el.querySelectorAll("small")) if (/\d\s*%/.test(small.textContent)) {
    const till = small.previousElementSibling;
    if (till) till.textContent = till.textContent.split(" · ").slice(0, -1).join(" · ");
    small.remove();
  }
  for (const sum of el.querySelectorAll(".nexus-shop-ledger strong")) sum.textContent = sum.textContent.replace(` · ${HIDDEN}`, "×");
  const net = el.querySelector(".nexus-shop-net");
  if (net) net.textContent = "Cenu řekne obchodník";
  const button = el.querySelector('[data-action="completeTrade"]');
  const note = button?.parentElement?.querySelector("small");
  if (button) button.innerHTML = '<i class="fas fa-scale-balanced"></i> Poslat nabídku';
  if (note && button && !button.disabled) note.textContent = "Nabídka půjde k PJ. Cenu si domluvíte u stolu.";
  else if (note && /Click an item/i.test(note.textContent)) note.textContent = "Klikni na zboží, které chceš. Shift+klik vezme celý balík.";
}

/* ----------------------------- PJ ----------------------------- */

function gmSide(n) {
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
        await zapisObchod(offer, prices);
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
    lines.push({ dir: "buy", id: key(l), name: product.name, qty: l.quantity, amount: q.amount });
  }
  for (const l of request.saleLines ?? []) {
    const item = holder?.items.get(l.itemId);
    if (!item) continue;
    const adapterQuote = await adapter.getSaleQuote(item, { actor: holder, shop });
    const q = await sell.call(n.Quote, { shop, item, actor: holder, adapterQuote }, adapter);
    lines.push({ dir: "sell", id: l.itemId, name: item.name, qty: l.quantity, amount: q.amount });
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

/** Okno pro PJ. Vrací ceny za kus v měďácích, nebo null, když PJ odmítne či okno zavře. */
async function askGM(o) {
  const cs = (v) => v.toLocaleString("cs-CZ", { maximumFractionDigits: 2 });
  let vztah = Svet.obchod(o.shopId);
  // Sleva pomáhá hráči: při nákupu platí míň, při prodeji dostane víc. Slevy se nesčítají, vždy se počítá z ceníku.
  const cena = (l, k) => Math.round(zl(l.amount) * (l.dir === "buy" ? k : k < 1 ? 2 - k : 1) * 100) / 100;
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
<div class="rup-offer-rychle">${[["1", "Ceník"], ["0.9", "Sleva 10 %"], ["0.8", "Sleva 20 %"], ["1.5", "Nouze +50 %"]].map(([k, t]) => `<button type="button" data-kolik="${k}">${t}</button>`).join("")}</div>
<p class="rup-offer-povest"><label>Obchod patří k: <select name="frakce"><option value="">nikomu</option>${Svet.frakce().map((f) => `<option value="${esc(f.id)}"${f.id === vztah.fid ? " selected" : ""}>${esc(f.name)}</option>`).join("")}</select></label> <span class="rup-offer-vztah">${esc(vztah.text)}</span></p>
<p class="rup-offer-total"></p><p class="hint">Cena je z ceníku, už i s pověstí družiny. Přepiš ji, na čem jste se dohodli. Hráč ceník nevidí.</p>`,
    render: (_ev, dialog) => {
      const form = dialog.element.querySelector("form") ?? dialog.form;
      const out = dialog.element.querySelector(".rup-offer-total");
      const update = () => (out.textContent = say(total(form)));
      const vypln = (k) => {
        o.lines.forEach((l, i) => (form.elements[`p${i}`].value = cena(l, k)));
        update();
      };
      form.addEventListener("input", update);
      for (const b of form.querySelectorAll("[data-kolik]"))
        b.addEventListener("click", () => {
          vypln(Number(b.dataset.kolik));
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
