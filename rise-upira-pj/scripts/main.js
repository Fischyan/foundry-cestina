// Říše upíra – PJ panel (Foundry v14, dnd5e 6.x)
import { DEFAULT_RECIPES, PART_ALIASES } from "./recipes.js";
import { card, CARD_ACTIONS } from "./ui.js";
import { initAutomation, snapshot, Bundle, konecDne } from "./automation.js";
import { Notes, Phone } from "./notes.js";
import { Nahled } from "./nahled.js";
import { jump, toggleToc } from "./rozvrzeni.js";
import { registerShopSettings, initShop } from "./obchod.js";
import { initOpar } from "./opar.js";
import { Svet, initSvet } from "./svet.js";
import { Stul, initStul } from "./stul.js";
import { PoRuce, initPoRuce } from "./po-ruce.js";
import { Pravidla } from "./pravidla.js";
import { Boj, initBoj } from "./boj.js";
import { Kontrola } from "./kontrola.js";
import { Vyroba, hlidejVyrobu, nasob, viditelny } from "./vyroba.js";
import "./skryta-jmena.js";
import "./korist.js";
import { Obrazky } from "./obrazky.js";
import { initVrstvy } from "./vrstvy.js";
import { initZbrane } from "./zbrane.js";
import { initBojKlik } from "./boj-klik.js";
import { Figurky, initFigurky } from "./figurky.js";
import { Zapisnik, initZapisnik } from "./zapisnik.js";
import { Mstitel, initMstitel } from "./mstitel.js";
import { Karavany, initKaravany } from "./karavany.js";
import { Mezitim, initMezitim } from "./mezitim.js";
import { Vesnice, initVesnice } from "./vesnice.js";
import { Navraty, initNavraty } from "./navraty.js";
import { Poptavky, initPoptavky } from "./poptavky.js";
import { MstitelMapa, initMstitelMapa } from "./mstitel-mapa.js";
import { Zakazky, Dluhy, initZakazky } from "./zakazky.js";
import { Drazba, initDrazba } from "./drazba.js";
import { initVeci } from "./veci.js";
import { initScena } from "./scena.js";
import { initCas } from "./cas.js";
import { Efekty, initEfekty } from "./efekty.js";
import { initNovinky } from "./novinky.js";
import { initRezie } from "./rezie.js";
import { initDruzinaHod } from "./druzina-hod.js";
import { registrujFunkce, zapnuto, prepni } from "./funkce.js";
import { html as mistaHtml, spustAkci, prijmi, doKarty } from "./mista.js";

const MOD = "rise-upira-pj";
const W = "world";
const SOCKET = `module.${MOD}`;
const { ApplicationV2 } = foundry.applications.api;

/* ------------------------------------------------------------------ */
/* Pomocné funkce                                                       */
/* ------------------------------------------------------------------ */

const esc = (s) => foundry.utils.escapeHTML(String(s ?? ""));
/** 1 den, 2 dny, 5 dní. */
const dny = (n) => `${n} ${n === 1 ? "den" : n >= 2 && n <= 4 ? "dny" : "dní"}`;
const num = (n, d = 2) => {
  const v = Math.round(Number(n || 0) * 10 ** d) / 10 ** d;
  return v.toLocaleString("cs-CZ", { maximumFractionDigits: d });
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function gameDate(t = game.time.worldTime) {
  try {
    const c = game.time.calendar.timeToComponents(t);
    const mm = String(c.minute).padStart(2, "0");
    return `${c.dayOfMonth + 1}. ${c.month + 1}. ${c.year}, ${c.hour}:${mm}`;
  } catch (e) {
    return String(t);
  }
}

function realDate() {
  return new Date().toLocaleDateString("cs-CZ");
}

function partyActors() {
  return game.actors
    .filter((a) => a.type === "character" && a.hasPlayerOwner)
    .sort((a, b) => a.name.localeCompare(b.name, "cs"));
}

function findJournal(role) {
  return game.journal.find((j) => j.getFlag(W, "rupRole") === role);
}

async function ensureJournal(role, name, pages, defaultOwnership = 2) {
  let j = findJournal(role);
  if (j) return j;
  j = game.journal.getName(name);
  if (j) {
    await j.setFlag(W, "rupRole", role);
    return j;
  }
  return JournalEntry.create({
    name,
    ownership: { default: defaultOwnership },
    flags: { [W]: { rupRole: role } },
    pages: pages.map((p, i) => ({
      name: p.name,
      type: "text",
      sort: (i + 1) * 100000,
      text: { content: p.content ?? "" },
      ownership: p.ownership ?? { default: -1 }
    }))
  });
}

async function setPage(journal, name, html) {
  const p = journal.pages.getName(name);
  if (p) return p.update({ "text.content": html });
  return journal.createEmbeddedDocuments("JournalEntryPage", [
    { name, type: "text", text: { content: html } }
  ]);
}

/* --- Peníze (dnd5e currency) --- */

const RATE = { pp: 1000, gp: 100, ep: 50, sp: 10, cp: 1 };

function purseCp(actor) {
  const c = actor.system.currency ?? {};
  return Object.entries(RATE).reduce((s, [k, r]) => s + (Number(c[k]) || 0) * r, 0);
}

function purseGp(actor) {
  return purseCp(actor) / 100;
}

/** Připíše (kladné) nebo odepíše (záporné) částku ve zlatých. Vrací false, když nemá dost. */
async function changeMoney(actor, gp) {
  const delta = Math.round(gp * 100);
  if (!delta) return true;
  const c = foundry.utils.deepClone(actor.system.currency ?? {});
  for (const k of Object.keys(RATE)) c[k] = Number(c[k]) || 0;
  if (delta > 0) {
    c.gp += Math.floor(delta / 100);
    c.sp += Math.floor((delta % 100) / 10);
    c.cp += delta % 10;
  } else {
    const need = -delta;
    const total = purseCp(actor);
    if (total < need) return false;
    const loose = c.gp * 100 + c.ep * 50 + c.sp * 10 + c.cp;
    let rest;
    if (loose >= need) {
      rest = loose - need;
    } else {
      rest = total - need;
      c.pp = 0;
    }
    c.gp = Math.floor(rest / 100);
    c.ep = 0;
    c.sp = Math.floor((rest % 100) / 10);
    c.cp = rest % 10;
  }
  await actor.update({ "system.currency": c });
  return true;
}

/* --- Delerium v inventáři --- */

const DEL_SIZES = ["Zrnko", "Úlomek", "Střep", "Krystal", "Geoda"];
const DEL_RE = /^(Zrnko|Úlomek|Střep|Krystal|Geoda) delerium/i;

function deleriumOf(actor) {
  const out = { count: {}, value: 0 };
  for (const it of actor.items) {
    const m = it.name.match(DEL_RE);
    if (!m) continue;
    const size = DEL_SIZES.find((s) => s.toLowerCase() === m[1].toLowerCase());
    const q = kusu(it);
    if (!q) continue;
    out.count[size] = (out.count[size] ?? 0) + q;
    out.value += q * (Number(it.system.price?.value) || 0);
  }
  return out;
}

/** Kolik kusů předmět má. Nula je nula, jen chybějící údaj znamená jeden kus. */
function kusu(it) {
  const q = Number(it?.system?.quantity ?? 1);
  return Number.isFinite(q) ? Math.max(0, q) : 1;
}

/** Položka kompendia podle původního jména, i když ji čeština (Babele) přejmenovala. */
const vKompendiu = (pack, name) => pack?.index.find((e) => [e.name, e.originalName, e.flags?.babele?.originalName].includes(name));

/** Předměty postavy daného jména, i pod jiným jménem téhož zboží (Olej = Lampový olej). */
function itemsNamed(actor, name) {
  const names = [name, ...(PART_ALIASES[name] ?? [])].map((n) => n.toLowerCase());
  return actor.items.filter((i) => names.includes(i.name.toLowerCase()));
}
function itemQty(actor, name) {
  return itemsNamed(actor, name).reduce((s, i) => s + kusu(i), 0);
}
/** Cena jednoho kusu ve zlatých (stříbrné a měděné se přepočtou). */
function priceGp(item) {
  const p = item?.system?.price;
  return ((Number(p?.value) || 0) * ({ pp: 1000, gp: 100, ep: 50, sp: 10, cp: 1 }[p?.denomination] ?? 100)) / 100;
}
async function consumeItem(actor, name, qty) {
  let left = qty;
  for (const it of itemsNamed(actor, name)) {
    if (left <= 0) break;
    const q = kusu(it);
    if (!q) continue;
    if (q > left) {
      await it.update({ "system.quantity": q - left });
      left = 0;
    } else {
      left -= q;
      await it.delete();
    }
  }
}

/* ------------------------------------------------------------------ */
/* Reputace                                                             */
/* ------------------------------------------------------------------ */

const LEVELS = [
  [-6, "Nepřátelé"],
  [-2, "Protivníci"],
  [2, "Lhostejní"],
  [6, "Spojenci"],
  [Infinity, "Šampioni"]
];
const level = (v) => LEVELS.find(([max]) => v <= max)[1];

function nexusFactions() {
  return game.journal
    .filter((j) => j.flags?.["augur-nexus"]?.campaignEntity?.type === "faction")
    .sort((a, b) => a.name.localeCompare(b.name, "cs"));
}

const Renown = {
  journal() {
    return findJournal("renown");
  },
  state() {
    const j = this.journal();
    const st = foundry.utils.deepClone(j?.getFlag(W, "renown") ?? {});
    st.f ??= {};
    st.log ??= [];
    for (const fj of nexusFactions()) st.f[fj.id] ??= { value: 0, known: false };
    return st;
  },
  async save(st) {
    const j = this.journal();
    await j.setFlag(W, "renown", st);
    await this.render(st);
  },
  async render(st = this.state()) {
    const j = this.journal();
    if (!j) return;
    const rows = nexusFactions()
      .filter((fj) => st.f[fj.id]?.known)
      .map((fj) => {
        const v = st.f[fj.id].value;
        return `<tr><td>${esc(fj.name)}</td><td><strong>${level(v)}</strong></td><td>${v}</td></tr>`;
      })
      .join("");
    await setPage(
      j,
      "Přehled",
      `<h1>Reputace družiny u frakcí</h1>
<table><thead><tr><th>Frakce</th><th>Vztah</th><th>Body</th></tr></thead><tbody>${rows || '<tr><td colspan="3">Zatím žádná známá frakce.</td></tr>'}</tbody></table>
<p>Stupně: Nepřátelé (−6 a méně), Protivníci (−5 až −2), Lhostejní (−1 až +2), Spojenci (+3 až +6), Šampioni (+7 a více).</p>
<p><em>Aktualizováno ${realDate()} (herní čas ${gameDate()}).</em></p>`
    );
    const names = Object.fromEntries(nexusFactions().map((fj) => [fj.id, fj.name]));
    const items = st.log
      .slice()
      .reverse()
      .filter((l) => typeof l === "string" || (st.f[l.fid]?.known && !l.tise))
      .map((l) => {
        if (typeof l === "string") return `<li>${esc(l)}</li>`;
        const sign = l.delta > 0 ? "+" : "";
        return `<li>${esc(l.d)} – <strong>${esc(names[l.fid] ?? l.name)}</strong>: ${sign}${l.delta} (${l.before} → ${l.after})${l.r ? " – " + esc(l.r) : ""}</li>`;
      })
      .join("");
    await setPage(j, "Záznam", `<h1>Záznam změn</h1><ul>${items}</ul>`);
  },
  /** tise: změna i důvod zůstanou jen v záznamu pro PJ, na stránku pro hráče se nepíšou. */
  async change(fid, delta, reason, announce, { tise = false } = {}) {
    const st = this.state();
    const fj = game.journal.get(fid);
    const e = st.f[fid];
    const before = e.value;
    const after = Math.max(-10, Math.min(10, before + delta));
    e.value = after;
    // Skrytá frakce zůstává skrytá: body se vedou tajně a nic se neoznamuje.
    st.log.push({ d: gameDate(), real: Date.now(), fid, name: fj?.name, delta, before, after, r: reason || "", ...(tise ? { tise } : {}) });
    await this.save(st);
    if (announce && e.known) {
      const up = level(after) !== level(before);
      await ChatMessage.create({
        content: card({
          kind: "renown",
          icon: delta > 0 ? "fa-handshake" : "fa-hand-fist",
          title: esc(fj?.name),
          sub: delta > 0 ? "Vztah se zlepšil" : "Vztah se zhoršil",
          body: `${up ? `<p>Nyní: <strong>${level(after)}</strong></p>` : ""}${reason ? `<p><em>${esc(reason)}</em></p>` : ""}`
        })
      });
    }
    ui.notifications.info(`${fj?.name}: ${before} → ${after} (${level(after)})`);
    await Svet.poPovesti(fid, after - before, reason, { tise }).catch((x) => console.error(MOD, x));
  },
  async setKnown(fid, known) {
    const st = this.state();
    st.f[fid].known = known;
    await this.save(st);
  }
};

/* ------------------------------------------------------------------ */
/* Pokladna                                                             */
/* ------------------------------------------------------------------ */

const LEDGER_CATS = [
  "Odměna",
  "Prodej delerium",
  "Prodej kořisti",
  "Nákup výbavy",
  "Jídlo a ubytování",
  "Výroba",
  "Úplatky a dary",
  "Léčení a služby",
  "Jiné"
];

const Ledger = {
  async journal() {
    return ensureJournal("ledger", "Pokladna družiny", [
      { name: "Přehled", content: "" },
      { name: "Záznam", content: "" }
    ]);
  },
  async state() {
    const j = await this.journal();
    const st = foundry.utils.deepClone(j.getFlag(W, "ledger") ?? {});
    st.log ??= [];
    return st;
  },
  async add(entry) {
    const j = await this.journal();
    const st = await this.state();
    st.log.push({ d: gameDate(), real: Date.now(), ...entry });
    await j.setFlag(W, "ledger", st);
    await this.render(st);
  },
  async render(st) {
    const j = await this.journal();
    st ??= await this.state();
    const party = partyActors();
    const purse = party
      .map((a) => {
        const d = deleriumOf(a);
        const del = DEL_SIZES.filter((s) => d.count[s]).map((s) => `${s} ×${d.count[s]}`).join(", ");
        return `<tr><td>${esc(a.name)}</td><td>${num(purseGp(a))} zl</td><td>${del || "–"}</td><td>${num(d.value)} zl</td></tr>`;
      })
      .join("");
    const totGp = party.reduce((s, a) => s + purseGp(a), 0);
    const totDel = party.reduce((s, a) => s + deleriumOf(a).value, 0);
    const byCat = {};
    for (const l of st.log) {
      byCat[l.cat] ??= { inc: 0, exp: 0 };
      if (l.amt >= 0) byCat[l.cat].inc += l.amt;
      else byCat[l.cat].exp += -l.amt;
    }
    const catRows = Object.entries(byCat)
      .map(([c, v]) => `<tr><td>${esc(c)}</td><td>${num(v.inc)} zl</td><td>${num(v.exp)} zl</td></tr>`)
      .join("");
    const inc = st.log.filter((l) => l.amt > 0).reduce((s, l) => s + l.amt, 0);
    const exp = st.log.filter((l) => l.amt < 0).reduce((s, l) => s - l.amt, 0);
    await setPage(
      j,
      "Přehled",
      `<h1>Pokladna družiny</h1>
<h2>Měšce a delerium</h2>
<table><thead><tr><th>Postava</th><th>Peníze</th><th>Delerium</th><th>Hodnota delerium</th></tr></thead><tbody>${purse}</tbody>
<tfoot><tr><th>Celkem</th><th>${num(totGp)} zl</th><th></th><th>${num(totDel)} zl</th></tr></tfoot></table>
<h2>Příjmy a výdaje podle druhu</h2>
<table><thead><tr><th>Druh</th><th>Příjmy</th><th>Výdaje</th></tr></thead><tbody>${catRows || '<tr><td colspan="3">Zatím nic.</td></tr>'}</tbody>
<tfoot><tr><th>Celkem</th><th>${num(inc)} zl</th><th>${num(exp)} zl</th></tr></tfoot></table>
<p><em>Aktualizováno ${realDate()} (herní čas ${gameDate()}).</em></p>`
    );
    const rows = st.log
      .slice(-60)
      .reverse()
      .map(
        (l) =>
          `<tr><td>${esc(l.d)}</td><td>${esc(l.cat)}</td><td>${l.amt >= 0 ? "+" : "−"}${num(Math.abs(l.amt))} zl</td><td>${esc(l.who || "družina")}</td><td>${esc(l.note || "")}</td></tr>`
      )
      .join("");
    await setPage(
      j,
      "Záznam",
      `<h1>Záznam pokladny</h1><p>Posledních 60 položek, nejnovější nahoře.</p>
<table><thead><tr><th>Herní čas</th><th>Druh</th><th>Částka</th><th>Kdo</th><th>Poznámka</th></tr></thead><tbody>${rows}</tbody></table>`
    );
  }
};

/* ------------------------------------------------------------------ */
/* Výroba                                                               */
/* ------------------------------------------------------------------ */

const TOOL_CZ = {
  alchemist: "Alchymistické potřeby",
  brewer: "Pivovarnické potřeby",
  calligrapher: "Kaligrafické potřeby",
  carpenter: "Tesařské nástroje",
  cartographer: "Kartografické nástroje",
  cobbler: "Ševcovské nástroje",
  cook: "Kuchařské náčiní",
  glassblower: "Sklářské nástroje",
  herb: "Bylinkářská souprava",
  jeweler: "Klenotnické nástroje",
  leatherworker: "Koženické nástroje",
  mason: "Zednické nástroje",
  painter: "Malířské potřeby",
  pois: "Travičská souprava",
  potter: "Hrnčířské nástroje",
  smith: "Kovářské nástroje",
  tinker: "Dráteníkovy nástroje",
  weaver: "Tkalcovské nástroje",
  woodcarver: "Řezbářské nástroje"
};

const Crafting = {
  recipes() {
    const j = findJournal("recipes");
    const custom = j?.getFlag(W, "recipes");
    return Array.isArray(custom) && custom.length ? custom : DEFAULT_RECIPES;
  },
  checkLabel(r) {
    if (r.check?.tool) return TOOL_CZ[r.check.tool] ?? r.check.tool;
    if (r.check?.skill) return CONFIG.DND5E.skills[r.check.skill]?.label ?? r.check.skill;
    return "–";
  },
  toolName(key) {
    const t = CONFIG.DND5E.tools[key];
    if (!t?.id) return key;
    const uuid = t.id.includes(".") ? t.id : null;
    return uuid ? (fromUuidSync(uuid)?.name ?? key) : key;
  },
  async ensureJournal() {
    const j = await ensureJournal("recipes", "Výroba – recepty", [{ name: "Recepty", content: "" }]);
    await this.render(j);
    return j;
  },
  async render(j) {
    j ??= findJournal("recipes");
    if (!j) return;
    const videt = this.recipes().filter(viditelny); // hráči deník čtou, proto jen to, co smí vidět
    const cats = [...new Set(videt.map((r) => r.cat))];
    const html = cats
      .map((c) => {
        const rows = videt
          .filter((r) => r.cat === c)
          .map((r) => {
            const parts = (r.parts ?? []).map((p) => `${p.qty}× ${esc(p.name)}`).join(", ");
            return `<tr><td><strong>${esc(r.name)}</strong>${r.requires ? `<br><em>${esc(r.requires)}</em>` : ""}</td><td>${parts || "–"}</td><td>${esc(this.checkLabel(r))}, SO ${r.dc}</td><td>${esc(r.time)}</td></tr>`;
          })
          .join("");
        return `<h2>${esc(c)}</h2><table><thead><tr><th>Výrobek</th><th>Suroviny</th><th>Hod</th><th>Čas</th></tr></thead><tbody>${rows}</tbody></table>`;
      })
      .join("");
    await setPage(
      j,
      "Recepty",
      `<h1>Výroba</h1>
<p>Výrobu ohlaste vypravěči. Postava potřebuje jen čas (dny volna), nástroj a suroviny z receptu. Hází se jednou na konci, nástrojem nebo dovedností proti uvedenému SO.</p>
<ul><li><strong>Úspěch:</strong> suroviny se spotřebují a předmět je hotový.</li>
<li><strong>Neúspěch:</strong> ztratíš jen čas, suroviny ti zůstanou.</li>
<li><strong>Neúspěch o 5 a více:</strong> přijdeš i o suroviny.</li>
<li><strong>Kde suroviny vzít:</strong> byliny, alchymistickou sůl, stříbrný inkoust, olej, kadidlo a stříbrný prach koupíš. Byliny jde i nasbírat: den v okolí a hod na Přírodu SO 12 je jeden svazek. Kůže, popel a další věci jsou z nestvůr, delerium z Drakkenheimu.</li>
<li>Práce s nestabilním deleriem může přinést kontaminaci (záchrana na Odolnost).</li></ul>
${html}`
    );
  },
  /** Kouzla postavy, ze kterých jde napsat svitek dané úrovně. */
  scrollSpells(actor, r) {
    if (r?.scroll == null) return [];
    return actor.items
      .filter((i) => i.type === "spell" && Number(i.system.level) === Number(r.scroll))
      .sort((a, b) => a.name.localeCompare(b.name, "cs"));
  },
  status(actor, r) {
    const parts = (r.parts ?? []).map((p) => ({ ...p, have: itemQty(actor, p.name) }));
    const spells = this.scrollSpells(actor, r);
    const ok = parts.every((p) => p.have >= p.qty) && (r.scroll == null || spells.length > 0);
    return { parts, ok, spells };
  },
  /** Umí postava s nástrojem nebo dovedností z receptu? Bez toho je hod o dost těžší. */
  umi(actor, r) {
    if (r.check?.tool) return Number(actor.system.tools?.[r.check.tool]?.value) > 0;
    if (r.check?.skill) return Number(actor.system.skills?.[r.check.skill]?.value) > 0;
    return true;
  },
  /** HTML výběru kouzla pro svitek (prázdné, když recept není svitek). */
  spellSelect(actor, r, spellId) {
    if (r?.scroll == null) return "";
    const spells = this.scrollSpells(actor, r);
    if (!spells.length)
      return `<p class="rup-warn">Postava nezná žádné kouzlo ${r.scroll ? `${r.scroll}. úrovně` : "typu trik"}.</p>`;
    const opts = spells
      .map((sp) => `<option value="${sp.id}" ${sp.id === spellId ? "selected" : ""}>${esc(sp.name)}</option>`)
      .join("");
    return `<div class="rup-form"><label>Kouzlo na svitek <select name="craftSpell">${opts}</select></label></div>`;
  },
  /** Obrázek výrobku do seznamu, jen z rejstříku, nic se nenačítá. */
  img(r) {
    if (r.scroll != null) return "icons/sundries/scrolls/scroll-bound-brown-tan.webp";
    if (!r.result) return null;
    const obr = (r.result.world && game.items.getName(r.result.world)?.img) || vKompendiu(game.packs.get(r.result.pack), r.result.name)?.img;
    return obr || null;
  },
  async resultData(r, actor = null, opts = {}) {
    if (r.scroll != null) {
      const spell = actor?.items.get(opts.spellId) ?? this.scrollSpells(actor, r)[0];
      if (!spell) return null;
      const scroll = await CONFIG.Item.documentClass.createScrollFromSpell(spell, {}, { dialog: false });
      const data = scroll?.toObject?.() ?? scroll;
      if (!data) return null;
      delete data._id;
      data.system.quantity = 1;
      foundry.utils.setProperty(data, "flags.world.rupCrafted", { recipe: r.id, by: null, at: gameDate() });
      return data;
    }
    if (!r.result) return null;
    let src = null;
    if (r.result.world) src = game.items.getName(r.result.world);
    if (!src && r.result.pack) {
      const pack = game.packs.get(r.result.pack);
      const idx = vKompendiu(pack, r.result.name);
      if (idx) src = await pack.getDocument(idx._id);
    }
    if (!src) return null;
    const data = src.toObject();
    delete data._id;
    // Plutonium tiše zruší vytvoření předmětu, který nese jeho značky.
    if (data.flags) delete data.flags.plutonium;
    if (r.result.czName) data.name = r.result.czName;
    data.system.quantity = r.result.qty ?? 1;
    foundry.utils.setProperty(data, "flags.world.rupCrafted", { recipe: r.id, by: null, at: gameDate() });
    return data;
  },
  async roll(actor, r) {
    let rolls;
    try {
      if (r.check?.tool) {
        const has = !!actor.system.tools?.[r.check.tool];
        if (has) rolls = await actor.rollToolCheck({ tool: r.check.tool });
        else {
          const ability = CONFIG.DND5E.tools[r.check.tool]?.ability ?? "int";
          ui.notifications.warn(`${actor.name} nemá zdatnost s nástrojem – hází se jen ověření vlastnosti.`);
          rolls = await actor.rollAbilityCheck({ ability });
        }
      } else if (r.check?.skill) {
        rolls = await actor.rollSkill({ skill: r.check.skill });
      }
    } catch (e) {
      console.error(MOD, e);
    }
    const roll = Array.isArray(rolls) ? rolls[0] : rolls;
    return roll?.total ?? null;
  },
  /** Hod dělá ten, kdo vyrábí (hráč nebo PJ). Výsledek pak zpracuje PJ (u hráče přes socket). */
  async craft(actor, r, opts = {}) {
    const s = this.status(actor, r);
    if (!s.ok) {
      ui.notifications.warn(r.scroll != null && !s.spells.length ? "Postava nezná vhodné kouzlo." : "Chybí suroviny.");
      return;
    }
    if (r.scroll != null && !opts.spellId) opts.spellId = s.spells[0]?.id;
    const total = await this.roll(actor, r);
    if (total == null) {
      ui.notifications.warn("Hod se nepovedl vyhodnotit (zrušeno?).");
      return;
    }
    if (game.user.isGM) return this.apply(actor, r, total, opts);
    if (!game.users.activeGM) {
      ui.notifications.warn("Výrobu dokončí PJ – teď není připojený. Hod je v chatu.");
      return;
    }
    game.socket.emit(SOCKET, { type: "craft", actorId: actor.id, recipeId: r.id, total, userId: game.user.id, spellId: opts.spellId ?? null, kusu: r.kusu ?? 1 });
    return "odeslano";
  },
  /** Výsledky se zpracují po jednom: dva hody za sebou nesmí vzít tytéž suroviny dvakrát. */
  _rada: Promise.resolve(),
  apply(actor, r, total, opts = {}) {
    const beh = this._rada.then(() => this._apply(actor, r, total, opts));
    this._rada = beh.catch(() => {});
    return beh;
  },
  async _apply(actor, r, total, opts) {
    const stav = this.status(actor, r);
    if (!stav.ok) {
      ui.notifications.warn(`${actor.name}: ${r.name}, na výrobu už chybí suroviny. Nic se nezměnilo.`);
      return false;
    }
    const success = total >= r.dc;
    const badFail = !success && total <= r.dc - 5;
    let lines = [];
    let chyba = false;
    if (success) {
      // Cena výrobku = hodnota surovin, aby se nedal prodat se ziskem.
      let inputValue = 0;
      for (const p of r.parts ?? []) {
        const [src] = itemsNamed(actor, p.name);
        inputValue += priceGp(src) * p.qty;
      }
      // Nejdřív výrobek, až potom suroviny. Když se výrobek nepovede vložit, postava o nic nepřijde.
      const data = await this.resultData(r, actor, opts);
      if (data) {
        data.flags.world.rupCrafted.by = actor.name;
        const q = data.system.quantity || 1;
        data.system.price = { value: Math.round((inputValue / q) * 100) / 100, denomination: "gp" };
        const made = await actor.createEmbeddedDocuments("Item", [data]);
        if (made?.length) lines.push(`Hotovo: <strong>${esc(data.name)}</strong>${data.system.quantity > 1 ? ` ×${data.system.quantity}` : ""}.`);
        else chyba = true;
      } else if (r.result === null) lines.push("Hotovo. <em>Výrobek předá PJ.</em>");
      else chyba = true;
      if (chyba) lines.push("Hod se povedl, ale výrobek se nepodařilo vložit do batohu. Suroviny zůstaly, dořeší to PJ.");
      else for (const p of r.parts ?? []) await consumeItem(actor, p.name, p.qty);
    } else {
      if (badFail) for (const p of r.parts ?? []) await consumeItem(actor, p.name, p.qty);
      lines.push(
        badFail
          ? "Nevyšlo to, a hodně: čas i suroviny jsou pryč."
          : "Nevyšlo to: čas je pryč, suroviny zůstaly."
      );
    }
    if (r.risk && !chyba) lines.push(`${esc(r.risk.text)} [[/save ability=con dc=${r.risk.dc}]]`);
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: card({
        kind: success ? "craft" : "fail",
        icon: "fa-hammer",
        title: `Výroba: ${esc(r.name)}`,
        sub: `Hod ${total} proti SO ${r.dc} – ${success ? "úspěch" : "neúspěch"} · ${esc(r.time)}`,
        body: `<p>${lines.join("</p><p>")}</p>`
      })
    });
    return true;
  }
};

/* ------------------------------------------------------------------ */
/* Suroviny z nestvůr                                                   */
/* ------------------------------------------------------------------ */

const DEFAULT_HARVEST = [
  { id: "opar", name: "Oparové nestvůry (schránka, mátoha, kolos)", skill: "med", parts: [{ name: "Oparový výtažek", qty: "1d2" }] },
  { id: "vyvrhel", name: "Delerijní vyvrhel", skill: "sur", parts: [{ name: "Zkřivená chitinová šupina", qty: "1d3" }, { name: "Zrnko delerium", qty: "1d2-1" }] },
  { id: "krysan", name: "Krysán", skill: "nat", parts: [{ name: "Jedová žláza krysána", qty: "1" }] },
  { id: "upir", name: "Upír nebo hnusokrevný", skill: "rel", parts: [{ name: "Upíří popel", qty: "1" }] },
  { id: "zvire", name: "Zkřivené zvíře", skill: "sur", parts: [{ name: "Zkřivená chitinová šupina", qty: "1" }] },
  { id: "nemrtvy", name: "Kostlivec, zombie, ghúl (nemrtví)", skill: "rel", parts: [{ name: "Hrobový prach", qty: "1d2" }] },
  { id: "lov", name: "Zvíře (vlk, kanec, jelen…)", skill: "sur", parts: [{ name: "Zvířecí kůže", qty: "1" }, { name: "Zásoby (1 den)", qty: "1d4" }] },
  { id: "byliny", name: "Byliny v okolí (den sbírání)", skill: "nat", fail: "Tentokrát se nic použitelného nenašlo.", parts: [{ name: "Byliny (svazek)", qty: "1" }] }
];

/** Seznam sběru: svět ho může přepsat vlajkou world.harvest na deníku receptů. */
function harvestList() {
  const custom = findJournal("recipes")?.getFlag(W, "harvest");
  return Array.isArray(custom) && custom.length ? custom : DEFAULT_HARVEST;
}

const Harvest = {
  dc(cr) {
    return cr <= 2 ? 12 : cr <= 6 ? 15 : 18;
  },
  /** Podle vlajky world.sber, druhu a jména bytosti vybere, co se z ní dá získat. */
  guess(actor) {
    if (!actor) return null;
    const list = harvestList();
    const by = (id) => list.find((h) => h.id === id) ?? null;
    const rucne = actor.getFlag(W, "sber");
    if (rucne) return by(rucne); // „nic“ v seznamu není, takže vrátí null
    const name = `${actor.name} ${actor.prototypeToken?.name ?? ""}`.toLowerCase();
    const type = String(actor.system.details?.type?.value ?? "").toLowerCase();
    if (/krysán|krysí|ratling/.test(name)) return by("krysan");
    if (/up[ií]r|vampir|hnusokrev|spawn/.test(name)) return by("upir");
    if (/(^|[^a-zá-ž])opar|haze|husk|m[aá]toha|schr[aá]nka|kolos/.test(name)) return by("opar");
    if (/vyvrhel|delerium|deleri/.test(name)) return by("vyvrhel");
    if (type === "undead") return by("nemrtvy");
    if (type === "beast") return by("lov");
    if (type === "aberration" || type === "ooze") return by("vyvrhel");
    if (type === "monstrosity") return by("zvire");
    return null;
  },
  /** Cílová (targetovaná) nebo vybraná cizí bytost na scéně. */
  targetToken() {
    const t = [...game.user.targets][0];
    if (t) return t.document;
    const c = canvas.tokens?.controlled?.find((x) => !x.actor?.hasPlayerOwner);
    return c?.document ?? null;
  },
  async fromToken(actor, tokenDoc) {
    const target = tokenDoc?.actor;
    if (!target) return ui.notifications.warn("Zaměř (target) nebo vyber tělo nestvůry na scéně.");
    if (tokenDoc.getFlag(W, "rupHarvested")) return ui.notifications.warn(`Z ${tokenDoc.name} už se suroviny sebraly.`);
    const h = this.guess(target);
    if (!h) return ui.notifications.warn(`Z ${tokenDoc.name} se nedá nic použitelného získat (nebo vyber druh ručně).`);
    const cr = Number(target.system.details?.cr) || 0;
    const ok = await this.run(actor, h, cr, [30, 50].includes(tokenDoc.displayName) ? tokenDoc.name : "");
    if (ok !== null) await tokenDoc.setFlag(W, "rupHarvested", true);
  },
  async run(actor, h, cr, from = null) {
    const dc = this.dc(cr);
    let rolls;
    try {
      rolls = await actor.rollSkill({ skill: h.skill }, h.bezOkna ? { configure: false } : {});
    } catch (e) {
      console.error(MOD, e);
    }
    const roll = Array.isArray(rolls) ? rolls[0] : rolls;
    const total = roll?.total;
    if (total == null) return null;
    const lines = [];
    if (total >= dc) {
      const pack = game.packs.get("world.zbozi-rise-upira");
      for (const p of h.parts) {
        const q = Math.max(0, (await new Roll(String(p.qty)).evaluate()).total + (cr >= 7 ? 1 : 0));
        if (!q) continue;
        const idx = vKompendiu(pack, p.name);
        const src = idx ? await pack.getDocument(idx._id) : null;
        if (!src) {
          lines.push(`${q}× ${esc(p.name)} <em>(PJ přidá ručně)</em>`);
          continue;
        }
        const have = actor.items.find((i) => i.name === p.name);
        if (have) await have.update({ "system.quantity": kusu(have) + q });
        else {
          const data = src.toObject();
          delete data._id;
          data.system.quantity = q;
          await actor.createEmbeddedDocuments("Item", [data]);
        }
        lines.push(`${q}× ${esc(p.name)}`);
      }
    }
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: card({
        kind: total >= dc ? "harvest" : "fail",
        icon: "fa-skull",
        // Karta je v chatu pro všechny: skryté jméno nestvůry do ní nepatří.
        title: from === "" ? "Sběr surovin" : `Sběr surovin: ${esc(from ?? h.name)}`,
        sub: `Hod ${total} proti SO ${dc} – ${total >= dc ? "úspěch" : "neúspěch"}`,
        body: lines.length ? `<p>Získáno: ${lines.join(", ")}.</p>` : total >= dc ? "<p>Tentokrát nic použitelného.</p>" : `<p>${esc(h.fail ?? "Suroviny se znehodnotily.")}</p>`
      })
    });
    return total >= dc;
  }
};

/* ------------------------------------------------------------------ */
/* Okno výroby pro hráče                                                */
/* ------------------------------------------------------------------ */

class CraftApp extends ApplicationV2 {
  static instance;
  vyroba = Vyroba.stav();

  static DEFAULT_OPTIONS = {
    id: "rup-craft",
    classes: ["rup-panel"],
    window: { title: "Výroba", icon: "fa-solid fa-hammer", resizable: true },
    position: { width: 900, height: 680 },
    actions: { vyr: CraftApp.#onVyr }
  };

  /** PJ má výrobu v panelu, hráč v tomhle okně. */
  static open() {
    if (game.user.isGM) return PJPanel.openTab("craft");
    this.instance ??= new CraftApp();
    this.instance.render({ force: true });
    return this.instance;
  }

  async _renderHTML() {
    return `<section class="rup-body" data-tab="craft">${await Vyroba.render(this.vyroba)}</section>`;
  }
  _replaceHTML(result, content) {
    vymenVyrobu(content, () => (content.innerHTML = result), this.nahoru);
    this.nahoru = false;
  }
  _onRender(context, options) {
    super._onRender?.(context, options);
    Vyroba.bind(this.element, this.vyroba, () => this.render());
  }
  static async #onVyr(ev, target) {
    await spustVyrobu(this, target);
  }
}

/** Akce výroby pro obě okna: dvojklik ji nespustí podruhé a chyba nezůstane potichu. */
async function spustVyrobu(okno, target) {
  if (okno.vyrabi) return;
  okno.vyrabi = true;
  try {
    okno.nahoru = await Vyroba.action(okno.vyroba, target, () => okno.render());
  } catch (e) {
    console.error(MOD, e);
    ui.notifications.error(`Nepovedlo se: ${e.message}`);
  } finally {
    okno.vyrabi = false;
  }
  okno.render();
}

/** Překreslení výroby: seznam vlevo zůstane tam, kde byl, detail vpravo začne při nové volbě nahoře. */
function vymenVyrobu(content, vymen, detailNahoru) {
  const kde = [".rup-body", ".rup-vyr-seznam", ".rup-vyr-detail"];
  const cast = (el) => el.querySelector(".rup-vyroba")?.dataset.cast;
  const stara = cast(content);
  const y = kde.map((k) => content.querySelector(k)?.scrollTop ?? 0);
  const otevrene = [...content.querySelectorAll(".rup-vyroba details[data-keep][open]")].map((d) => d.dataset.keep);
  vymen();
  if (!stara || stara !== cast(content)) return;
  if (detailNahoru) y[2] = 0;
  kde.forEach((k, i) => {
    const el = content.querySelector(k);
    if (el) el.scrollTop = y[i];
  });
  for (const d of content.querySelectorAll(".rup-vyroba details[data-keep]")) if (otevrene.includes(d.dataset.keep)) d.open = true;
}

/* ------------------------------------------------------------------ */
/* Sezení, čas a počasí                                                 */
/* ------------------------------------------------------------------ */

/** Na konec sezení: co zbývá ve Frakcích a jak je na tom vlastní cech. */
function frakceNaKonci() {
  try {
    const x = frakceApi()?.prehled?.();
    if (!x) return "";
    const radky = [x.ceka ? `Na tvoje rozhodnutí čeká: ${x.ceka}` : "", x.naStole.length ? `Na stole leží: ${x.naStole.map(esc).join(", ")}` : "", x.cech ? `${esc(x.cech.jmeno)}: ${esc(x.cech.stupen)}, věhlas ${x.cech.vehlas}, v pokladně ${num(x.cech.pokladna)} zl` : ""].filter(Boolean);
    return radky.length ? `<h4>Frakce a cechy</h4><ul>${radky.map((r) => `<li>${r}</li>`).join("")}</ul>` : "";
  } catch (e) {
    console.error(MOD, e);
    return "";
  }
}

const Session = {
  get() {
    return game.settings.get(MOD, "session");
  },
  async set(v) {
    return game.settings.set(MOD, "session", v);
  },
  async start() {
    const s = foundry.utils.deepClone(this.get());
    s.no = (s.no || 0) + 1;
    s.started = Date.now();
    s.active = true;
    await this.set(s);
    // Po startu serveru bývá hra pozastavená a hráči by se žetony nepohnuli.
    if (game.paused) game.togglePause(false, { broadcast: true });
    const kraj = currentKraj();
    await ChatMessage.create({
      content: card({
        kind: "session",
        icon: "fa-moon",
        title: `Sezení ${s.no}`,
        sub: `${gameDate()} · ${partOfDay()}`,
        body: `<p class="rup-card-quote">${esc(randomOpening())}</p>${kraj ? `<p>Kraj: <strong>${esc(kraj.nazev)}</strong></p>` : ""}`
      })
    });
    const prep = findJournal("prep");
    const navic = await doKarty("zacatek", s.no);
    if (prep || navic.html || navic.buttons.length)
      await ChatMessage.create({
        whisper: ChatMessage.getWhisperRecipients("GM"),
        content: card({
          kind: "auto",
          icon: "fa-scroll",
          title: "Pro PJ: příprava",
          body: `${prep ? `<p>@UUID[${prep.uuid}]{${esc(prep.name)}}</p>` : ""}${frontWarnings()}${navic.html}`,
          buttons: navic.buttons
        })
      });
    await Svet.zacatek(s.no).catch((x) => console.error(MOD, x));
    if (game.settings.get(MOD, "weatherOnStart")) await Weather.regenerate();
    await Stul.sync();
  },
  async end() {
    const s = foundry.utils.deepClone(this.get());
    const since = s.started || 0;
    const rn = Renown.state().log.filter((l) => typeof l === "object" && l.real >= since);
    const lg = (await Ledger.state()).log.filter((l) => l.real >= since);
    const names = Object.fromEntries(nexusFactions().map((f) => [f.id, f.name]));
    const rnHtml = rn.length
      ? `<ul>${rn.map((l) => `<li>${esc(names[l.fid] ?? l.name)}: ${l.delta > 0 ? "+" : ""}${l.delta} (${l.after}, ${level(l.after)})${l.r ? " – " + esc(l.r) : ""}</li>`).join("")}</ul>`
      : "<p>Beze změn.</p>";
    const inc = lg.filter((l) => l.amt > 0).reduce((a, l) => a + l.amt, 0);
    const exp = lg.filter((l) => l.amt < 0).reduce((a, l) => a - l.amt, 0);
    s.active = false;
    await this.set(s);
    await Stul.sync({ end: true });
    const table = Stul.summary();
    const list = (items) => `<ul>${items.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`;
    const tableHtml = `${table.nezaznelo?.length ? `<h4>Tajemství, která nezazněla (${table.nezaznelo.length})</h4><p>Nabídnou se příště.</p>` : ""}${table.doresit.length ? `<h4>Dořešit</h4>${list(table.doresit)}` : ""}`;
    const navic = await doKarty("konec", s.no);
    await ChatMessage.create({
      whisper: ChatMessage.getWhisperRecipients("GM"),
      content: card({
        kind: "session",
        icon: "fa-flag-checkered",
        title: `Konec sezení ${s.no || ""}`,
        sub: gameDate(),
        body: `${navic.html}${tableHtml}${frakceNaKonci()}<h4>Reputace</h4>${rnHtml}<h4>Pokladna</h4><p>Příjmy ${num(inc)} zl, výdaje ${num(exp)} zl (${lg.length} záznamů).</p><h4>Co se blíží ve světě</h4><p>${Fronts.list().map((c) => `${esc(c.name)} ${c.value}/${c.max}`).join(" · ") || "–"}</p><p><em>Zápis a aktualizaci všeho udělá Claude z nahrávky. Události, kterým družina nezabránila, můžeš posunout tady:</em></p>`,
        buttons: [...navic.buttons, { label: "Co se blíží ve světě", icon: "fa-clock", action: "panel", arg: "fronts" }]
      })
    });
  }
};

const Weather = {
  async regenerate() {
    const kb = game.keybindings.actions.get("simple-weather.regenerate");
    if (!game.modules.get("simple-weather")?.active || !kb?.onDown) return false;
    try {
      await kb.onDown({});
      return true;
    } catch (e) {
      console.error(MOD, e);
      return false;
    }
  }
};

async function advance(seconds, weather = false) {
  await game.time.advance(seconds);
  await sleep(300);
  if (weather) await Weather.regenerate();
}

function secondsToMorning(hour = 7) {
  const c = game.time.calendar.timeToComponents(game.time.worldTime);
  const now = c.hour * 3600 + c.minute * 60 + c.second;
  let diff = hour * 3600 - now;
  if (diff <= 0) diff += 24 * 3600;
  return diff;
}

async function runMacro(name) {
  const m = game.macros.getName(name);
  if (!m) return ui.notifications.warn(`Makro „${name}“ nenalezeno.`);
  return m.execute();
}

/* ------------------------------------------------------------------ */
/* Fronty (hodiny velkého příběhu) – jen pro PJ                          */
/* ------------------------------------------------------------------ */

/* Fronty se ukládají do deníku jen pro PJ (role "fronts"). Nastavení světa (world settings) totiž
   dostávají i hráčské prohlížeče, takže názvy front by mohly prozradit tajemství. */
const Fronts = {
  journal() {
    return findJournal("fronts");
  },
  async ensureJournal() {
    return ensureJournal(
      "fronts",
      "PJ – Fronty (data panelu)",
      [{ name: "Fronty", content: "<p>Data pro PJ panel. Upravuj fronty v PJ panelu.</p>", ownership: { default: 0 } }],
      0
    );
  },
  legacy() {
    let l = foundry.utils.deepClone(game.settings.get(MOD, "fronts") ?? []);
    if (!l.length) {
      // Jednorázový převod z modulu Global Progress Clocks (data zůstávají i po jeho vypnutí).
      try {
        const old = game.settings.get("global-progress-clocks", "activeClocks") ?? {};
        l = Object.values(old)
          .filter((c) => c.type === "clock")
          .map((c) => ({ id: c.id, name: c.name, value: c.value || 0, max: c.max || 6, note: "" }));
      } catch (e) {
        /* modul není */
      }
    }
    return l;
  },
  list() {
    const j = this.journal();
    const l = j?.getFlag(W, "fronts");
    const out = Array.isArray(l) ? foundry.utils.deepClone(l) : this.legacy();
    for (const c of out) {
      c.tempo ??= 0;
      c.acc ??= 0;
      c.note ??= "";
    }
    return out;
  },
  /** Převod z nastavení světa do deníku jen pro PJ (spouští aktivní PJ při startu). */
  async migrate() {
    const j = await this.ensureJournal();
    if (!Array.isArray(j.getFlag(W, "fronts"))) {
      const l = this.legacy();
      await j.setFlag(W, "frontsBackupSetting", l);
      await j.setFlag(W, "fronts", l);
    }
    if ((game.settings.get(MOD, "fronts") ?? []).length) await game.settings.set(MOD, "fronts", []);
  },
  async save(l) {
    const j = this.journal() ?? (await this.ensureJournal());
    await j.setFlag(W, "fronts", l);
  },
  find(l, key) {
    if (!key) return null;
    const k = String(key).toLowerCase();
    return l.find((x) => x.id === key) ?? l.find((x) => x.name.toLowerCase() === k) ?? l.find((x) => x.name.toLowerCase().includes(k));
  },
  async step(id, d) {
    const l = this.list();
    const c = l.find((x) => x.id === id);
    if (!c) return;
    c.value = Math.max(0, Math.min(c.max, c.value + d));
    await this.save(l);
    if (c.value >= c.max) ui.notifications.warn(`Událost „${c.name}“ právě nastává, je naplněná.`);
  },
  async setTempo(id, tempo) {
    const l = this.list();
    const c = l.find((x) => x.id === id);
    if (!c) return;
    c.tempo = Math.max(0, Number(tempo) || 0);
    c.acc = 0;
    await this.save(l);
  },
  async add(name, max, tempo = 0) {
    const l = this.list();
    l.push({ id: foundry.utils.randomID(), name, value: 0, max, note: "", tempo, acc: 0 });
    await this.save(l);
  },
  async remove(id) {
    await this.save(this.list().filter((x) => x.id !== id));
  },
  /** Fronty s tempem se samy posouvají s herním časem: 1 dílek za „tempo“ dní. Vrací posunuté. */
  async tickDays(days) {
    if (days <= 0) return [];
    const l = this.list();
    const moved = [];
    for (const c of l) {
      if (!c.tempo || c.value >= c.max) continue;
      c.acc += days;
      let n = 0;
      while (c.acc >= c.tempo && c.value < c.max) {
        c.acc -= c.tempo;
        c.value += 1;
        n += 1;
      }
      if (n) moved.push({ name: c.name, n, value: c.value, max: c.max, full: c.value >= c.max });
    }
    await this.save(l);
    return moved;
  },
  svg(c, size = 32) {
    const r = 14, cx = 16, cy = 16;
    const full = c.value >= c.max;
    let out = `<svg class="rup-clock ${full ? "full" : ""}" width="${size}" height="${size}" viewBox="0 0 32 32"><circle cx="${cx}" cy="${cy}" r="${r}" class="rup-clock-face"/>`;
    for (let i = 0; i < c.max; i++) {
      const a0 = (i / c.max) * 2 * Math.PI - Math.PI / 2;
      const a1 = ((i + 1) / c.max) * 2 * Math.PI - Math.PI / 2;
      const x0 = cx + r * Math.cos(a0), y0 = cy + r * Math.sin(a0);
      const x1 = cx + r * Math.cos(a1), y1 = cy + r * Math.sin(a1);
      out += `<path d="M${cx},${cy} L${x0.toFixed(2)},${y0.toFixed(2)} A${r},${r} 0 0 1 ${x1.toFixed(2)},${y1.toFixed(2)} Z" class="${i < c.value ? "on" : "off"}"/>`;
    }
    return out + "</svg>";
  }
};

function frontWarnings() {
  const l = Fronts.list().filter((c) => c.max && c.value / c.max >= 0.75);
  if (!l.length) return "";
  return `<p class="rup-warn"><i class="fa-solid fa-triangle-exclamation"></i> Blízko konce: ${l.map((c) => `${esc(c.name)} (${c.value}/${c.max})`).join(", ")}</p>`;
}

/* ------------------------------------------------------------------ */
/* Kraj, denní doba, zásoby                                             */
/* ------------------------------------------------------------------ */

/** Aktuální kraj: vlajka world.aktualniKraj na aktivní scéně nebo na kterékoli scéně (hlavní mapa). */
function currentKraj() {
  const s = game.scenes.active?.getFlag(W, "aktualniKraj");
  if (s?.nazev) return s;
  for (const sc of game.scenes) {
    const k = sc.getFlag(W, "aktualniKraj");
    if (k?.nazev) return k;
  }
  return null;
}

function hourNow() {
  try {
    return game.time.calendar.timeToComponents(game.time.worldTime).hour;
  } catch (e) {
    return 12;
  }
}

function partOfDay(h = hourNow()) {
  if (h < 5) return "hluboká noc";
  if (h < 8) return "svítání";
  if (h < 12) return "dopoledne";
  if (h < 17) return "odpoledne";
  if (h < 20) return "soumrak";
  return "noc";
}

function secondsPerDay() {
  try {
    const d = game.time.calendar.days;
    return d.hoursPerDay * d.minutesPerHour * d.secondsPerMinute || 86400;
  } catch (e) {
    return 86400;
  }
}

const OPENINGS = [
  "Slunce je jen bledá skvrna za mraky. Ale den začíná.",
  "Mráz kreslí po okenicích. Kdesi v dálce vyje pes – nebo něco horšího.",
  "Svíce dohořívají, zbraně jsou nabroušené. Noc si nikdo nevybírá.",
  "Popel padá jako sníh. Cesta čeká.",
  "Ve vsi se zase šeptá o mrtvých, kteří chodí. Je čas vyrazit."
];
const randomOpening = () => OPENINGS[Math.floor(Math.random() * OPENINGS.length)];

/** Co je jídlo a voda na den. Stejný seznam začátků názvů má makro Konec dne, musí zůstat shodný. */
const JIDLO = ["ishaedhový chléb", "zásoby", "datle", "vydatné jídlo"];
const VODA = ["voda (1 den)"];
function suppliesOf(actor) {
  const dni = (zacatky) => actor.items.reduce((s, i) => s + (zacatky.some((z) => i.name.toLocaleLowerCase("cs").startsWith(z)) ? kusu(i) : 0), 0);
  return { food: dni(JIDLO), water: dni(VODA) };
}

/** Soustředění a stavy postavy, jak se jmenují ve hře. Únava má vlastní štítek. */
function stavy(a) {
  const jmena = new Set();
  for (const id of a.statuses ?? []) {
    if (["exhaustion", "concentrating"].includes(id)) continue;
    const s = CONFIG.statusEffects?.find?.((x) => x.id === id);
    if (s?.name) jmena.add(game.i18n.localize(s.name));
  }
  const kouzla = [...(a.concentration?.items ?? [])].map((i) => i.name);
  return { soustredeni: a.statuses?.has?.("concentrating") || kouzla.length ? kouzla.join(", ") || "ano" : "", stavy: [...jmena] };
}
/** Jedna věta, za co postava dostává inspiraci: vlastní text na kartě (vlajka world.rupInspirace), jinak ideál, pouto nebo zázemí. */
function zaCo(a) {
  const d = a.system.details ?? {};
  const text = (h) => (new DOMParser().parseFromString(String(h ?? ""), "text/html").body.textContent ?? "").replace(/\s+/g, " ").trim();
  const zazemi = typeof d.background === "string" ? d.background : (d.background?.name ?? "");
  const v = text(a.getFlag(W, "rupInspirace")) || text(d.ideal) || text(d.bond) || (zazemi ? `Čin, který sedí k zázemí ${zazemi}.` : "Dobrý nápad nebo silná scéna.");
  return v.length > 140 ? `${v.slice(0, 139)}…` : v;
}
/** Hvězdička: dá inspiraci, nebo ji vezme zpátky. Zprávu vidí hráč postavy a PJ. */
async function prepniInspiraci(actor) {
  if (!actor) return;
  const ma = !!actor.system.attributes.inspiration;
  await actor.update({ "system.attributes.inspiration": !ma });
  if (ma) return;
  await ChatMessage.create({
    whisper: game.users.filter((u) => u.isGM || actor.testUserPermission(u, "OWNER")).map((u) => u.id),
    content: card({ kind: "info", icon: "fa-star", title: "Heroická inspirace", sub: esc(actor.name), body: "<p>Za dobrý nápad nebo silnou scénu. Můžeš ji utratit a jednu kostku hodit znovu.</p>" })
  });
}

function weatherText() {
  // Simple Weather ukládá teplotu ve °F (lastWeatherData.temperature); zobrazíme °C.
  try {
    const d = game.settings.get("simple-weather", "lastWeatherData");
    if (typeof d?.temperature !== "number") return "";
    const c = Math.round(((d.temperature - 32) * 5) / 9);
    const feel = c <= -10 ? "krutý mráz" : c <= 0 ? "mráz" : c <= 8 ? "chladno" : c <= 18 ? "mírně" : c <= 27 ? "teplo" : "horko";
    return `${c} °C, ${feel}`;
  } catch (e) {
    return "";
  }
}

/** Denní doba, počasí a kraj jednou větou. */
function around() {
  const kraj = currentKraj();
  return [partOfDay(), weatherText(), kraj ? `${kraj.nazev} (ceny ×${num(kraj.nasobek ?? 1)})` : ""].filter(Boolean).join(" · ");
}

/* ------------------------------------------------------------------ */
/* Panel                                                                */
/* ------------------------------------------------------------------ */

/** Co je při hře pořád po ruce. Zbytek je pod „Nástroje“. */
const TABS = [
  ["stul", "Sezení", "fa-scroll"],
  ["efekty", "Efekty", "fa-masks-theater"],
  ["overview", "Družina", "fa-users"],
  ["frakce", "Frakce", "fa-flag"],
  ["rules", "Pravidla", "fa-scale-balanced"],
  ["notes", "Poznámky", "fa-book-open"],
  ["more", "Nástroje", "fa-toolbox"]
];

const MORE = [
  ["Při hře", [
    ["fight", "Boj", "fa-skull-crossbones", "Začít, skončit a jak bude těžký"],
    ["time", "Čas a počasí", "fa-cloud-sun", "Posunout čas, vylosovat počasí"],
    ["craft", "Výroba", "fa-hammer", "Běžné věci, velká díla, suroviny"],
    ["ledger", "Pokladna", "fa-coins", "Kdo má kolik, příjmy a výdaje"]
  ]],
  ["Mezi sezeními", [
    ["check", "Kontrola přípravy", "fa-clipboard-check", "Je všechno připravené?"],
    ["fronts", "Co se blíží ve světě", "fa-clock", "Události, které běží i bez hráčů"],
    ["renown", "Reputace", "fa-flag", "Co si o družině myslí frakce"],
    ["session", "Mapy a číslo sezení", "fa-map", "Přepnout mapu mimo scény"],
    ["auto", "Zápis po sezení", "fa-gears", "Jen pro Clauda, nic tu nemusíš"]
  ]]
];
/** Stůl, frakce a panství z modulu Panství. Bez něj (nebo se starším) zůstávají záložky Reputace a Co se blíží ve světě. */
const frakceApi = () => {
  const m = game.modules.get("rise-upira-panstvi");
  return m?.api?.vPanelu ? m.api : null;
};
/** Kam se přestěhovalo, co je teď ve Frakcích. */
const VE_FRAKCICH = { fronts: "svet", renown: "frakce" };
const MORE_TABS = new Map(MORE.flatMap(([, tabs]) => tabs.map((t) => [t[0], t])));

const KLIDNE = new Set(["read", "secret", "todoAdd", "todoDone", "cast", "komu"]);
/** Pole se stejným jménem (příkazy staveb, osady) rozliší i jejich data-*. */
const klicPole = (x) => JSON.stringify([x.name, { ...x.dataset }]);

class PJPanel extends ApplicationV2 {
  static instance;
  tab = "stul";
  stul = { prep: null, page: null };
  rule = { q: "", id: null };
  boj = { items: [], q: "" };
  check = { id: null };
  vyroba = Vyroba.stav();
  showHidden = false;
  note = { j: null, p: null, q: "" };

  static DEFAULT_OPTIONS = {
    id: "rup-pj-panel",
    classes: ["rup-panel"],
    window: { title: "Říše upíra – panel vypravěče", icon: "fa-solid fa-chess-rook", resizable: true },
    position: { width: 1000, height: 800 },
    actions: {
      rupTab: PJPanel.#onTab,
      stul: function (ev, t) {
        // Přepnutí mapy a hudby trvá. Číst, odškrtávat a zapisovat jde i mezitím.
        return (KLIDNE.has(t.dataset.do) ? PJPanel.klidne : PJPanel.guard((panel, el) => Stul.action(panel, el))).call(this, ev, t);
      },
      // Karty „Po ruce“ se mění vedle textu. Nic jiného se nepřekresluje, rozečtené místo zůstane stát.
      ruka: function (ev, t) {
        return PoRuce.klik(this, t);
      },
      casti: function (ev, t) {
        PoRuce.rozbal(this, t);
      },
      obrazek: () => Obrazky.open(),
      rule: PJPanel.guard((panel, t) => Pravidla.action(panel, t)),
      boj: PJPanel.guard((panel, t) => Boj.action(panel, t)),
      check: PJPanel.guard((panel, t) => Kontrola.action(panel, t)),
      inspirace: PJPanel.guard(async (panel, t) => {
        await prepniInspiraci(game.actors.get(t.dataset.id));
        await panel.render();
      }),
      misto: PJPanel.guard((panel, t) => spustAkci(panel, t)),
      sessionStart: PJPanel.#onSessionStart,
      sessionEnd: PJPanel.#onSessionEnd,
      sceneView: PJPanel.#onSceneView,
      sceneActivate: PJPanel.#onSceneActivate,
      openSheet: PJPanel.#onOpenSheet,
      advance: PJPanel.jednou(PJPanel.#onAdvance),
      morning: PJPanel.jednou(PJPanel.#onMorning),
      weather: PJPanel.#onWeather,
      macro: PJPanel.#onMacro,
      renown: PJPanel.jednou(PJPanel.#onRenown),
      known: PJPanel.#onKnown,
      openJournal: PJPanel.#onOpenJournal,
      ledgerAdd: PJPanel.jednou(PJPanel.#onLedgerAdd),
      ledgerRefresh: PJPanel.#onLedgerRefresh,
      vyr: function (ev, t) {
        return spustVyrobu(this, t);
      },
      refresh: PJPanel.#onRefresh,
      sessionNo: PJPanel.#onSessionNo,
      openPrep: PJPanel.#onOpenPrep,
      gmScreen: PJPanel.#onGmScreen,
      front: PJPanel.jednou(PJPanel.#onFront),
      frontAdd: PJPanel.#onFrontAdd,
      frontDel: PJPanel.#onFrontDel,
      showHidden: PJPanel.#onShowHidden,
      openCraft: () => CraftApp.open(),
      openRealm: () => game.modules.get("rise-upira-panstvi")?.api?.open?.(),
      bundleCheck: PJPanel.#onBundleCheck,
      bundleApply: PJPanel.#onBundleApply,
      bundleUndo: PJPanel.#onBundleUndo,
      snapshotCopy: PJPanel.#onSnapshotCopy,
      jump: function (ev, t) {
        jump(this, t);
      },
      tocToggle: function () {
        toggleToc(this);
      },
      noteGo: PJPanel.#onNoteGo,
      noteSearch: PJPanel.#onNoteSearch,
      notePin: PJPanel.#onNotePin,
      noteSheet: (ev, t) => fromUuidSync(t.dataset.uuid)?.sheet?.render(true),
      noteShow: (ev, t) => Notes.show(t.dataset.uuid),
      phoneZoom: function (ev, t) {
        Phone.zoomBy(Number(t.dataset.d));
      },
      phonePassword: () => Phone.passwordDialog(),
      phoneFull: function () {
        this.close();
      }
    }
  };

  /** Dvojklik nesmí přeskočit scénu: dokud akce běží, další se nespustí. */
  static guard(fn) {
    return async function (ev, target) {
      if (this.busy) return;
      this.busy = true;
      try {
        await fn(this, target);
      } catch (e) {
        console.error(MOD, e);
        ui.notifications.error(`Nepovedlo se: ${e.message}`);
      } finally {
        this.busy = false;
      }
    };
  }

  static async klidne(ev, t) {
    if (this.busyCteni) return;
    this.busyCteni = true;
    try {
      await Stul.action(this, t);
    } catch (e) {
      console.error(MOD, e);
      ui.notifications.error(`Nepovedlo se: ${e.message}`);
    } finally {
      this.busyCteni = false;
    }
  }
  /** Totéž pro starší akce, které pracují s this. */
  static jednou(fn) {
    return PJPanel.guard((panel, t) => fn.call(panel, null, t));
  }

  static open(tab = null, page = null) {
    if (!game.user?.isGM) {
      ui.notifications.warn("Tenhle panel je jen pro PJ.");
      return null;
    }
    this.instance ??= new PJPanel();
    if (tab) this.instance.show(tab, page);
    else this.instance.render({ force: true });
    return this.instance;
  }

  /** Otevře panel rovnou na záložce, u Frakcí i na stránce (stul, frakce, svet, panstvi, kronika). */
  static openTab(tab, page = null) {
    return this.open(tab, page);
  }
  show(tab, page = null) {
    if (frakceApi() && VE_FRAKCICH[tab]) [tab, page] = ["frakce", VE_FRAKCICH[tab]];
    if (tab === "frakce" && !frakceApi()) tab = "renown";
    if (tab === "frakce" && page) this.frakce().page = page;
    if (tab !== this.tab || page) this.scrollTo = "top";
    this.tab = tab;
    return this.render({ force: true });
  }
  /** Obsah záložky Frakce. Stará se o něj modul Panství, panel mu jen půjčuje místo. */
  frakce() {
    return frakceApi().vPanelu(() => {
      if (this.tab !== "frakce" || !this.rendered) return;
      const v = frakceApi().vPanelu();
      const misto = `${v.page}/${v.sub}`;
      if (this._frakceMisto && this._frakceMisto !== misto) this.scrollTo = "top";
      this._frakceMisto = misto;
      return this.render();
    });
  }

  /** Pro zkratku v Sezení: kolik záležitostí čeká a kolik leží na stole. null = bez modulu Panství. */
  pocetFrakci() {
    try {
      return frakceApi() ? this.frakce().pocty() : null;
    } catch (e) {
      console.error(MOD, e);
      return null;
    }
  }

  async _renderHTML() {
    const sub = MORE_TABS.get(this.tab);
    const ceka = this.pocetFrakci()?.ceka ?? 0;
    const nav = TABS.filter(([id]) => id !== "frakce" || frakceApi())
      .map(
        ([id, label, icon]) =>
          `<a class="rup-tab ${this.tab === id || (id === "more" && sub) ? "active" : ""}" data-action="rupTab" data-tab="${id}"><i class="fa-solid ${icon}"></i> <span>${label}</span>${id === "frakce" && ceka ? ` <b class="rup-pocet" aria-label="čeká na tebe: ${ceka}">${ceka}</b>` : ""}</a>`
      )
      .join("");
    let body = "";
    try {
      body = await this[`_tab_${this.tab}`]();
    } catch (e) {
      console.error(MOD, e);
      body = `<p class="rup-err">Chyba: ${esc(e.message)}</p>`;
    }
    if (sub) body = `<div class="rup-note-crumbs"><a data-action="rupTab" data-tab="more"><i class="fa-solid fa-chevron-left"></i> Nástroje</a> › <span>${sub[1]}</span></div>${body}`;
    // Na telefonu je vidět jen panel, proto se nedá schovat (načíst znovu je v Nástrojích).
    const tail = document.body.classList.contains("rup-phone")
      ? ""
      : `<a class="rup-refresh" data-action="refresh" data-tooltip="Načíst panel znovu"><i class="fa-solid fa-rotate"></i></a>`;
    return `<nav class="rup-nav">${nav}${tail}</nav><section class="rup-body" data-tab="${this.tab}">${body}</section>`;
  }

  /** Překreslení nesmí odskočit nahoru ani zavřít, co je rozbalené, ani smazat rozepsaný text. */
  _replaceHTML(result, content) {
    const old = content.querySelector(".rup-body");
    const same = old?.dataset.tab === this.tab;
    const top = same ? old.scrollTop : 0;
    const sideTop = same ? (old.querySelector(".rup-side .rup-toc")?.scrollTop ?? 0) : 0;
    // Rozbalené části platí, i když si PJ mezitím odskočí na jinou stránku nebo záložku.
    const strana = (el) => el?.querySelector(".rup-read [data-strana]")?.dataset.strana;
    const odkud = old?.dataset.tab === "stul" ? strana(old) : null;
    if (odkud) {
      // Kolik z otevřené stránky už je přečtené. Po návratu se otevře na stejném místě.
      const y = old.querySelector(".rup-read").getBoundingClientRect().top - old.getBoundingClientRect().top;
      (this.cteni ??= new Map())[y < 0 ? "set" : "delete"](odkud, y);
    }
    const kartaTop = old?.querySelector(".rup-ruka-karta")?.scrollTop ?? 0;
    this.opened ??= new Set();
    for (const d of old?.querySelectorAll("details[data-keep]") ?? []) this.opened[d.open ? "add" : "delete"](d.dataset.keep);
    const stranka = (el) => el?.querySelector(".rise-vlozene")?.dataset.page;
    const pole = same && stranka(old) ? [stranka(old), [...old.querySelectorAll(".rise-vlozene :is(input, textarea, select)[name]")].filter((x) => x._rupPsane).map((x) => [klicPole(x), x.type === "checkbox" ? x.checked : x.value])] : null;
    const typed = same ? (old.querySelector('input[name="todo"]')?.value ?? "") : "";
    if (same && this.tab === "craft" && !this.scrollTo) {
      const nahoru = this.nahoru;
      this.nahoru = false;
      return vymenVyrobu(content, () => (content.innerHTML = result), nahoru);
    }
    // Obsah rozbalený na telefonu se nesmí zavřít jen proto, že se panel mezitím sám překreslil.
    const shownKey = (el) => JSON.stringify({ ...el?.querySelector(".rup-toc .rup-step.shown")?.dataset });
    const tocOpen = same && !this.scrollTo && old.querySelector(".rup-toc:not(.closed)") ? shownKey(old) : null;
    content.innerHTML = result;
    const body = content.querySelector(".rup-body");
    if (!body) return;
    if (tocOpen && tocOpen === shownKey(body)) body.querySelector(".rup-toc")?.classList.remove("closed");
    for (const d of body.querySelectorAll("details[data-keep]")) d.open = this.opened.has(d.dataset.keep);
    if (pole && pole[0] === stranka(body)) {
      const psane = new Map(pole[1]);
      for (const x of body.querySelectorAll(".rise-vlozene [name]")) {
        if (!psane.has(klicPole(x))) continue;
        x[x.type === "checkbox" ? "checked" : "value"] = psane.get(klicPole(x));
        x._rupPsane = true;
      }
    }
    const todo = body.querySelector('input[name="todo"]');
    if (todo && typed) todo.value = typed;
    const side = body.querySelector(".rup-side .rup-toc");
    if (side) side.scrollTop = sideTop;
    const karta = body.querySelector(".rup-ruka-karta");
    if (karta) karta.scrollTop = kartaTop;
    const goal = this.scrollTo;
    this.scrollTo = null;
    const kam = strana(body);
    const misto = goal && this.tab === "stul" && kam !== odkud && zapnuto("mistoCteni") ? this.cteni?.get(kam) : undefined;
    if (misto !== undefined) body.scrollTop = body.querySelector(".rup-read").getBoundingClientRect().top - body.getBoundingClientRect().top + body.scrollTop - misto;
    else if (goal === "top") body.scrollTop = 0;
    else if (goal) {
      body.scrollTop = top;
      const el = body.querySelector(goal);
      if (el) body.scrollTop += el.getBoundingClientRect().top - body.getBoundingClientRect().top - 8;
    } else body.scrollTop = top;
  }

  /* --- Záložky --- */

  async _tab_stul() {
    return Stul.render(this);
  }
  async _tab_efekty() {
    return Efekty.zalozka();
  }
  async _tab_rules() {
    return Pravidla.render(this);
  }
  async _tab_fight() {
    return (await mistaHtml("boj", this)) + (await Boj.render(this));
  }
  async _tab_check() {
    return Kontrola.render(this);
  }

  async _tab_frakce() {
    const v = this.frakce();
    this._frakceMisto = `${v.page}/${v.sub}`;
    return v.html({ svet: v.page === "svet" ? `<h2>Hlavní události</h2>${await this._tab_fronts()}${await mistaHtml("svet", this)}` : "" });
  }

  async _tab_more() {
    const groups = MORE.map(
      ([title, tabs]) =>
        `<h3>${title}</h3><div class="rup-menu">${tabs.filter(([id]) => !(frakceApi() && VE_FRAKCICH[id])).map(([id, label, icon, hint]) => `<button type="button" data-action="rupTab" data-tab="${id}"><i class="fa-solid ${icon}"></i><span>${label}<small>${hint}</small></span></button>`).join("")}${title === "Mezi sezeními" && frakceApi() ? `<button type="button" data-action="rupTab" data-tab="frakce" data-page="panstvi"><i class="fa-solid fa-house-flag"></i><span>Panství družiny<small>Založit základnu, stavby a území</small></span></button>` : title === "Při hře" ? `<button type="button" data-action="obrazek"><i class="fa-solid fa-image"></i><span>Ukázat obrázek<small>Vložíš odkaz a hráči ho hned uvidí</small></span></button>` : ""}</div>`
    ).join("");
    const extra = [
      !frakceApi() && game.modules.get("rise-upira-panstvi")?.active ? `<button type="button" data-action="openRealm"><i class="fa-solid fa-house-flag"></i> Panství</button>` : "",
      game.modules.get("gm-screen")?.active ? `<button type="button" data-action="gmScreen"><i class="fa-solid fa-table-columns"></i> Zástěna vypravěče</button>` : ""
    ].join("");
    const phone = document.body.classList.contains("rup-phone")
      ? `<h3>Telefon</h3><div class="rup-buttons"><button type="button" data-action="phoneZoom" data-d="-1"><i class="fa-solid fa-magnifying-glass-minus"></i> Menší písmo</button><button type="button" data-action="phoneZoom" data-d="1"><i class="fa-solid fa-magnifying-glass-plus"></i> Větší písmo</button><button type="button" data-action="refresh"><i class="fa-solid fa-rotate"></i> Načíst panel znovu</button></div>`
      : "";
    return `${groups}${await mistaHtml("nastroje", this)}${extra ? `<h3>Jiná okna</h3><div class="rup-buttons">${extra}</div>` : ""}${phone}`;
  }

  async _tab_notes() {
    return Notes.render(this.note, Stul.prep());
  }

  /** Otevřít v Poznámkách deník nebo stránku – používá se i z odkazů v textu. */
  showNote(doc) {
    if (!doc) return false;
    // Dnešní příprava má jediné místo, záložku Sezení. Poznámky by ji ukázaly podruhé a jinak.
    const prep = Stul.prep();
    if (prep && (doc === prep || doc.parent === prep)) {
      this.tab = "stul";
      Object.assign(this.stul, { prep: prep.id, page: doc === prep ? null : doc.id });
      this.scrollTo = ".rup-read";
      this.render({ force: true });
      return true;
    }
    if (doc.documentName === "JournalEntryPage") this.note = { j: doc.parent.id, p: doc.id, q: this.note.q };
    else if (doc.documentName === "JournalEntry")
      this.note = { j: doc.id, p: doc.pages.size === 1 ? doc.pages.contents[0].id : null, q: this.note.q };
    else return false;
    this.tab = "notes";
    this.render({ force: true });
    return true;
  }

  async _tab_overview() {
    const karticky = await Promise.all(partyActors()
      .map(async (a) => {
        const hp = a.system.attributes.hp;
        const pct = hp.max ? Math.max(0, Math.min(100, Math.round((hp.value / hp.max) * 100))) : 0;
        const exh = a.system.attributes.exhaustion ?? 0;
        const con = Number(a.getFlag(W, "contam") ?? 0);
        const sup = suppliesOf(a);
        const state = [exh ? `<b class="exh">Únava ${exh}</b>` : "", con ? `<b class="con">Kontaminace ${con}</b>` : ""].filter(Boolean).join(" ") || `<span class="rup-ok">bez únavy i kontaminace</span>`;
        const st = zapnuto("stavyDruziny") ? stavy(a) : { soustredeni: "", stavy: [] };
        const dalsi = `${st.soustredeni ? `<b class="con">Soustředění: ${esc(st.soustredeni)}</b>` : ""}${st.stavy.map((x) => `<b class="exh">${esc(x)}</b>`).join("")}`;
        const insp = !!a.system.attributes.inspiration;
        const hvezda = zapnuto("hvezdicka") ? `<button type="button" class="rup-hvezda ${insp ? "on" : ""}" aria-pressed="${insp}" data-action="inspirace" data-id="${a.id}" aria-label="${insp ? "Má inspiraci, vzít zpátky" : "Dát inspiraci"}: ${esc(a.name)}" data-tooltip="${insp ? "Má inspiraci. Klik ji vezme zpátky." : "Dát heroickou inspiraci"}"><i class="fa-${insp ? "solid" : "regular"} fa-star"></i></button>` : "";
        return `<div class="rup-pc">
<div class="rup-pc-hlava"><a class="rup-pc-name" data-action="openSheet" data-uuid="${a.uuid}"><img src="${esc(a.img)}" alt=""> ${esc(a.name)}</a>${hvezda}</div>
${hvezda && !insp ? `<small class="rup-pc-zaco">Inspirace: ${esc(zaCo(a))}</small>` : ""}
<div class="rup-hp ${pct <= 25 ? "low" : ""}"><span style="width:${pct}%"></span><em>${hp.value}/${hp.max}</em></div>
<div class="rup-pc-row rup-pc-state">${state}</div>${dalsi ? `<div class="rup-pc-row rup-pc-state">${dalsi}</div>` : ""}
<div class="rup-pc-row rup-pc-stats"><span>${num(purseGp(a))} zl</span><span class="${sup.food < 2 ? "rup-warn" : ""}">jídlo: ${dny(sup.food)}</span><span class="${sup.water < 2 ? "rup-warn" : ""}">voda: ${dny(sup.water)}</span></div>
${await mistaHtml("postava", a)}</div>`;
      }));
    const party = karticky.join("");
    const alerts = this.alerts().filter((a) => a.lvl !== "info");
    const fronts = Fronts.list()
      .sort((a, b) => b.value / b.max - a.value / a.max)
      .slice(0, 3)
      .map(
        (c) => `<div class="rup-front ${c.value >= c.max ? "full" : ""}" data-tooltip="${esc(c.note || c.name)}">${Fronts.svg(c, 44)}<span>${esc(c.name)}</span><small>${c.value}/${c.max}${c.tempo ? ` · samo po ${dny(c.tempo)}` : ""}</small>
<div class="rup-btns"><button type="button" data-action="front" data-id="${c.id}" data-d="-1" aria-label="O dílek zpět" data-tooltip="O dílek zpět">−</button><button type="button" data-action="front" data-id="${c.id}" data-d="1" aria-label="O dílek blíž" data-tooltip="O dílek blíž">+</button></div></div>`
      )
      .join("");
    const tile = (action, icon, label, extra = "") =>
      `<button type="button" class="rup-tile" data-action="${action}" ${extra}><i class="fa-solid ${icon}"></i><span>${label}</span></button>`;
    return `
${Phone.needsPassword() ? `<p class="rup-alerts"><button type="button" class="rup-primary" data-action="phonePassword"><i class="fa-solid fa-lock"></i> Zamknout tenhle účet heslem (hráči ho pak nevyberou)</button></p>` : ""}
<div class="rup-top"><div><strong>${gameDate()}</strong><small>${esc(around())}</small></div></div>
<div class="rup-tiles">
${tile("advance", "fa-clock", "Uběhla hodina", 'data-s="3600"')}
${tile("macro", "fa-biohazard", "Opar: kontaminace postav", 'data-name="Kontaminace a Opar"')}
</div>
${alerts.length ? `<ul class="rup-alerts">${alerts.map((a) => `<li class="${a.lvl}"><i class="fa-solid ${a.icon}"></i> ${a.text}</li>`).join("")}</ul>` : ""}
<div class="rup-party">${party || "<p>Žádná hráčská postava.</p>"}</div>
${await mistaHtml("druzina", this)}
<h3>Když jdou spát</h3><ol class="rup-night">
<li><button type="button" data-action="macro" data-name="Konec dne – přežití"><i class="fa-solid fa-bowl-food"></i> ${konecDne().label}</button></li>
${konecDne().nove ? "" : `<li><span>Hráči si na své kartě dají Dlouhý odpočinek</span></li>`}
<li><button type="button" data-action="morning"><i class="fa-solid fa-sun"></i> ${konecDne().nove ? "Nebo jen posunout čas do rána, bez jídla a spánku" : "Posunout čas do rána"}</button></li></ol>
<h3>Co se blíží ve světě</h3><div class="rup-fronts">${fronts || '<p class="rup-hint">Zatím nic.</p>'}</div>`;
  }

  /** Upozornění, na které by PJ neměl zapomenout. Počítají se samy. */
  alerts() {
    const out = [];
    for (const c of Fronts.list()) {
      if (c.value >= c.max) out.push({ lvl: "bad", icon: "fa-skull", text: `<strong>${esc(c.name)}</strong>: právě se to děje.` });
      else if (c.max && c.max - c.value === 1) out.push({ lvl: "warn", icon: "fa-hourglass-end", text: `<strong>${esc(c.name)}</strong>: zbývá poslední dílek.` });
    }
    const hungry = [];
    const thirsty = [];
    for (const a of partyActors()) {
      const exh = a.system.attributes.exhaustion ?? 0;
      const hp = a.system.attributes.hp;
      const sup = suppliesOf(a);
      if (sup.food < 1) hungry.push(a.name);
      if (sup.water < 1) thirsty.push(a.name);
      if (exh >= 3) out.push({ lvl: "bad", icon: "fa-bed", text: `${esc(a.name)} má únavu ${exh}.` });
      if (hp.value <= 0) out.push({ lvl: "bad", icon: "fa-heart-crack", text: `${esc(a.name)} je v bezvědomí.` });
    }
    if (hungry.length) out.push({ lvl: "warn", icon: "fa-bread-slice", text: `Bez jídla na další den: ${esc(hungry.join(", "))}.` });
    if (thirsty.length) out.push({ lvl: "warn", icon: "fa-droplet", text: `Bez vody na další den: ${esc(thirsty.join(", "))}.` });
    const hist = game.modules.get(MOD)?.api?.Bundle?.lastSummary?.();
    if (hist) out.push({ lvl: "info", icon: "fa-gears", text: `Poslední automatická aktualizace: ${esc(hist)}` });
    return out;
  }

  async _tab_auto() {
    const api = game.modules.get(MOD)?.api;
    const hist = api?.Bundle?.history?.() ?? [];
    const rows = hist
      .slice()
      .reverse()
      .slice(0, 8)
      .map((h) => `<li><strong>${esc(h.title || "Balíček")}</strong> – ${esc(new Date(h.at).toLocaleString("cs-CZ"))}${h.undone ? " <em>(vráceno)</em>" : ""}<br><small>${esc((h.lines ?? []).slice(0, 4).join(" · "))}</small></li>`)
      .join("");
    return `
<p class="rup-hint">Tady se po sezení použije <strong>balíček změn</strong>, který připraví Claude ze zápisu (reputace, události ve světě, pokladna, stránky deníků, číslo sezení, nová příprava). Obvykle ho Claude použije sám – sem se díváš jen pro kontrolu. Každý balíček jde vrátit.</p>
<textarea name="bundle" rows="8" placeholder='{"title":"Po sezení 2","reputation":[{"faction":"Zakuklení lucerníci","delta":1,"reason":"…"}]}'></textarea>
<div class="rup-buttons">
<button type="button" data-action="bundleCheck"><i class="fa-solid fa-magnifying-glass"></i> Jen ukázat, co se změní</button>
<button type="button" class="rup-primary" data-action="bundleApply"><i class="fa-solid fa-wand-magic-sparkles"></i> Zapsat změny do hry</button>
<button type="button" data-action="bundleUndo"><i class="fa-solid fa-rotate-left"></i> Vrátit poslední změny</button>
<button type="button" data-action="snapshotCopy"><i class="fa-solid fa-copy"></i> Zkopírovat stav kampaně pro Clauda</button>
</div>
<div class="rup-preview">${this.preview ?? ""}</div>
<h3>Automaticky běží</h3>
<ul>
<li>Nový herní den: karta pro PJ v chatu s tlačítky (konec dne – jídlo a voda, nové počasí) ${game.settings.get(MOD, "dayCard") ? "✔" : "– vypnuto v nastavení"}</li>
<li>Události s tempem se posouvají samy s herním časem ${game.settings.get(MOD, "frontsAuto") ? "✔" : "– vypnuto v nastavení"}</li>
<li>Upozornění v Sezení a u Družiny: plné kruhy událostí, únava, hlad a žízeň, bezvědomí ✔</li>
<li>Deníky panelu ve vzhledu Říše ${game.settings.get(MOD, "themeJournals") ? "✔" : "– vypnuto v nastavení"}</li>
</ul>
<h3>Historie balíčků</h3><ul>${rows || "<li>Zatím žádný.</li>"}</ul>`;
  }

  async _tab_session() {
    const s = Session.get();
    const scenes = game.scenes
      .filter((sc) => sc.navigation || sc.active)
      .sort((a, b) => (a.navOrder ?? 0) - (b.navOrder ?? 0))
      .map(
        (sc) =>
          `<li class="${sc.active ? "active" : ""}"><span>${esc(sc.navName || sc.name)}${sc.active ? " <em>(aktivní)</em>" : ""}</span>
<button type="button" data-action="sceneView" data-id="${sc.id}" ><i class="fa-solid fa-eye"></i> Jen mně</button>
<button type="button" data-action="sceneActivate" data-id="${sc.id}" ><i class="fa-solid fa-users"></i> Všem</button></li>`
      )
      .join("");
    return `
<div class="rup-row"><div><strong>Sezení ${s.no || 0}</strong>${s.active ? " – <em>probíhá</em>" : ""}<br>Herní čas: <strong>${gameDate()}</strong></div>
<div class="rup-buttons">${s.active ? `<button type="button" data-action="sessionEnd"><i class="fa-solid fa-flag-checkered"></i> Konec sezení</button>` : `<button type="button" data-action="sessionStart"><i class="fa-solid fa-play"></i> Začít sezení</button>`}</div></div>
<div class="rup-form"><label>Poslední odehrané sezení <input type="number" name="sessionNo" min="0" step="1" value="${s.no || 0}" style="width:60px"></label>
<button type="button" data-action="sessionNo" style="width:auto">Opravit číslo</button></div>
<p class="rup-hint">„Začít sezení“ zvýší číslo o 1, oznámí hráčům datum a vylosuje počasí. „Konec sezení“ ti pošle shrnutí a zbylá tajemství schová na příště.</p>
${findJournal("prep") ? `<div class="rup-buttons"><button type="button" data-action="openPrep"><i class="fa-solid fa-scroll"></i> Otevřít přípravu jako deník</button></div>` : ""}
<h3>Mapy</h3><p class="rup-hint">„Jen mně“: uvidíš ji jen ty. „Všem“: mapa se hned přepne i hráčům.</p><ul class="rup-scenes">${scenes}</ul>`;
  }

  async _tab_time() {
    const auto = game.settings.get(MOD, "weatherOnDay");
    return `
<p>Herní čas: <strong>${gameDate()}</strong></p>
<div class="rup-buttons">
<button type="button" data-action="advance" data-s="600">Uběhlo 10 minut</button>
<button type="button" data-action="advance" data-s="3600">Uběhla hodina</button>
<button type="button" data-action="advance" data-s="14400">Uběhly 4 hodiny</button>
<button type="button" data-action="advance" data-s="28800">Uběhlo 8 hodin</button>
<button type="button" data-action="morning"><i class="fa-solid fa-sun"></i> Posunout čas do rána (7:00)</button>
<button type="button" data-action="advance" data-s="86400" data-w="1">Uběhl celý den</button>
</div>
<p class="rup-hint">Posouvá se jen čas, postavy si tím neodpočinou. Ráno a celý den ${auto ? "zároveň vylosují nové počasí" : "počasí nemění"}.</p>
<h3>Počasí</h3>
<div class="rup-buttons"><button type="button" data-action="weather"><i class="fa-solid fa-cloud-showers-heavy"></i> Vylosovat nové počasí</button></div>
<h3>Přežití a Opar</h3>
<div class="rup-buttons">
<button type="button" data-action="macro" data-name="Konec dne – přežití"><i class="fa-solid fa-bowl-food"></i> ${konecDne().label}</button>
<button type="button" data-action="macro" data-name="Kontaminace a Opar"><i class="fa-solid fa-biohazard"></i> Opar: kontaminace postav</button>
</div>`;
  }

  async _tab_fronts() {
    const l = Fronts.list();
    const rows = l
      .map(
        (c) => `<tr><td>${Fronts.svg(c)}</td><td>${esc(c.name)}</td><td class="rup-num">${c.value}/${c.max}</td>
<td><select data-front-tempo="${c.id}" data-tooltip="Samo se posune o 1 dílek za tolik herních dní">${[0, 1, 2, 3, 5, 7, 10, 14, 30].map((t) => `<option value="${t}" ${t === c.tempo ? "selected" : ""}>${t ? `po ${dny(t)}` : "jen ručně"}</option>`).join("")}</select></td>
<td><div class="rup-btns"><button type="button" data-action="front" data-id="${c.id}" data-d="-1" data-tooltip="O dílek zpět">−1</button><button type="button" data-action="front" data-id="${c.id}" data-d="1" data-tooltip="O dílek blíž">+1</button><button type="button" data-action="frontDel" data-id="${c.id}" data-tooltip="Smazat událost" aria-label="Smazat událost"><i class="fa-solid fa-trash"></i></button></div></td></tr>`
      )
      .join("");
    return `
<p class="rup-hint">Hodiny velkého příběhu. Vidíš je jen ty. Na konci každého sezení posuň o 1 dílek ty události, kterým družina nezabránila. Plný kruh = událost proběhne (co přesně, je v deníku Tajemství PJ).</p>
<table class="rup-table"><thead><tr><th></th><th>Událost</th><th>Stav</th><th>Posune se samo</th><th>Změna</th></tr></thead><tbody>${rows || '<tr><td colspan="5">Zatím nic.</td></tr>'}</tbody></table>
<p class="rup-hint">„Posune se samo“: o dílek za tolik herních dní. „Jen ručně“: pohne se, jen když ťukneš.</p>
<h3>Nová událost</h3>
<div class="rup-form"><label>Název <input type="text" name="frontName" placeholder="např. Bandité chystají přepad"></label>
<label>Dílků <select name="frontMax"><option>4</option><option selected>6</option><option>8</option></select></label>
<button type="button" data-action="frontAdd" style="width:auto"><i class="fa-solid fa-plus"></i> Přidat</button></div>`;
  }

  async _tab_renown() {
    const st = Renown.state();
    const j = Renown.journal();
    if (!j) return `<p>Deník „Reputace u frakcí“ nenalezen.</p>`;
    const all = nexusFactions();
    const hidden = all.filter((fj) => !st.f[fj.id].known).length;
    const rows = all
      .filter((fj) => this.showHidden || st.f[fj.id].known)
      .map((fj) => {
        const e = st.f[fj.id];
        const btn = (d) =>
          `<button type="button" data-action="renown" data-id="${fj.id}" data-d="${d}">${d > 0 ? "+" : ""}${d}</button>`;
        return `<tr class="${e.known ? "" : "rup-unknown"}"><td>${esc(fj.name)}</td>
<td><input type="checkbox" data-action="known" data-id="${fj.id}" ${e.known ? "checked" : ""} data-tooltip="Družina frakci zná (hráči ji vidí)"></td>
<td class="rup-num">${e.value}</td><td>${level(e.value)}</td><td><div class="rup-btns">${[-4, -2, -1, 1, 2, 3].map(btn).join("")}</div></td></tr>`;
      })
      .join("");
    return `
<div class="rup-form"><label>Důvod <input type="text" name="reason" placeholder="např. vynesli zásoby z Hendrixova statku"></label>
<label><input type="checkbox" name="announce" checked> Oznámit hráčům v chatu</label></div>
<table class="rup-table"><thead><tr><th>Frakce</th><th>Hráči vidí</th><th>Body</th><th>Vztah</th><th>Změna</th></tr></thead><tbody>${rows}</tbody></table>
<div class="rup-buttons"><button type="button" data-action="showHidden">${this.showHidden ? "Skrýt frakce, které družina nezná" : `Ukázat i frakce, které družina nezná (${hidden})`}</button></div>
<p class="rup-hint">+1 laskavost, +2 mise, +3 velká mise · −1 urážka, −2 práce proti frakci, −4 zrada. Šedé frakce hráči nevidí: body se u nich vedou tajně a nic se neoznamuje. Odhalíš je zaškrtnutím „Hráči vidí“.</p>
<div class="rup-buttons"><button type="button" data-action="openJournal" data-uuid="${j.uuid}"><i class="fa-solid fa-book"></i> Otevřít deník reputace</button></div>`;
  }

  async _tab_ledger() {
    const st = await Ledger.state();
    const j = await Ledger.journal();
    const party = partyActors();
    const rows = party
      .map((a) => {
        const d = deleriumOf(a);
        const del = DEL_SIZES.filter((s) => d.count[s]).map((s) => `${s} ×${d.count[s]}`).join(", ");
        return `<tr><td>${esc(a.name)}</td><td class="rup-num">${num(purseGp(a))} zl</td><td>${del || "–"}</td><td class="rup-num">${num(d.value)} zl</td></tr>`;
      })
      .join("");
    const opts = [`<option value="">— jen zapsat, peníze nechat —</option>`, `<option value="*">Rozdělit rovným dílem</option>`]
      .concat(party.map((a) => `<option value="${a.id}">${esc(a.name)}</option>`))
      .join("");
    const last = st.log
      .slice(-8)
      .reverse()
      .map((l) => `<li>${esc(l.d)} – ${esc(l.cat)}: ${l.amt >= 0 ? "+" : "−"}${num(Math.abs(l.amt))} zl (${esc(l.who || "družina")})${l.note ? " – " + esc(l.note) : ""}</li>`)
      .join("");
    return `
<table class="rup-table"><thead><tr><th>Postava</th><th>Peníze</th><th>Delerium</th><th>Hodnota</th></tr></thead><tbody>${rows}</tbody></table>
<h3>Nový záznam</h3>
<div class="rup-form rup-grid">
<label>Částka (zl) <input type="number" name="amt" step="0.01" min="0" value="0"></label>
<label>Směr <select name="dir"><option value="">Vyber…</option><option value="1">Příjem</option><option value="-1">Výdaj</option></select></label>
<label>Druh <select name="cat">${LEDGER_CATS.map((c) => `<option>${c}</option>`).join("")}</select></label>
<label>Peníze postavě <select name="who">${opts}</select></label>
<label class="rup-wide">Poznámka <input type="text" name="note" placeholder="např. výkup 2 úlomků u Gainsburyho"></label>
</div>
<div class="rup-buttons"><button type="button" data-action="ledgerAdd"><i class="fa-solid fa-plus"></i> Zapsat do pokladny</button>
<button type="button" data-action="ledgerRefresh"><i class="fa-solid fa-rotate"></i> Obnovit stránku pro hráče</button>
<button type="button" data-action="openJournal" data-uuid="${j.uuid}"><i class="fa-solid fa-book"></i> Otevřít Pokladnu</button></div>
<p class="rup-hint">Když vybereš postavu, peníze se jí rovnou připíšou nebo odepíšou. Výdaj bez dost peněz se nezapíše.</p>
<h3>Poslední záznamy</h3><ul>${last || "<li>Zatím nic.</li>"}</ul>`;
  }

  async _tab_craft() {
    return Vyroba.render(this.vyroba);
  }

  _onRender(context, options) {
    super._onRender?.(context, options);
    const el = this.element;
    if (this.tab === "frakce") {
      this.frakce().pripoj(el.querySelector(".rise-vlozene"));
      Svet.doplnFrakce(el);
    }
    if (this.tab === "stul") {
      Stul.bind(el);
      PoRuce.bind(el, this);
      Svet.pripojFormular(el, () => this.render());
    }
    else if (this.tab === "notes") Notes.bind(el, this);
    else if (this.tab === "rules") Pravidla.bind(el, this);
    else if (this.tab === "fight") Boj.bind(el, this);
    else if (this.tab === "check") Kontrola.bind(el, this);
    el.querySelector('input[name="todo"]')?.addEventListener("keydown", (ev) => {
      if (ev.key !== "Enter") return;
      ev.preventDefault();
      el.querySelector('[data-do="todoAdd"]')?.click();
    });
    // Poznámky: Enter v hledání, odkazy na deníky zůstanou v panelu, nová stránka začne nahoře.
    el.querySelector('input[name="noteQ"]')?.addEventListener("keydown", (ev) => {
      if (ev.key !== "Enter") return;
      ev.preventDefault();
      this.note = { j: null, p: null, q: ev.target.value };
      this.render();
    });
    for (const page of el.querySelectorAll(".rup-note-page")) {
      page.addEventListener(
        "click",
        (ev) => {
          const a = ev.target.closest("a.content-link[data-uuid]");
          if (!a || a.dataset.uuid.startsWith("Compendium.")) return;
          const doc = fromUuidSync(a.dataset.uuid);
          if (doc && ["JournalEntry", "JournalEntryPage"].includes(doc.documentName)) {
            ev.preventDefault();
            ev.stopPropagation();
            // Rozcestník slouží k přecházení. Jinde se odkaz ukáže v náhledu a rozečtená stránka zůstane otevřená.
            if (this.tab === "notes" && game.journal.get(this.note.j)?.getFlag(W, "rupRole") === "hub") this.showNote(doc);
            else Nahled.open(a, { pin: true, go: (d) => this.showNote(d) });
          }
          // Mapa: nejdřív nabídnout, jestli jen pro mě, nebo pro všechny.
          else if (Nahled.handles(a) && doc?.documentName === "Scene") {
            ev.preventDefault();
            ev.stopPropagation();
            Nahled.open(a, { pin: true });
          }
        },
        true
      );
    }
    Nahled.listen(el.ownerDocument);
    const key = `${this.tab}/${this.note.j}/${this.note.p}/${this.note.q}`;
    if (this.tab === "notes" && this._noteKey !== key) el.querySelector(".rup-body")?.scrollTo(0, 0);
    this._noteKey = key;
    if (this.tab === "craft") Vyroba.bind(el, this.vyroba, () => this.render());
    for (const sel of el.querySelectorAll("select[data-front-tempo]"))
      sel.addEventListener("change", async (ev) => {
        await Fronts.setTempo(sel.dataset.frontTempo, ev.target.value);
        this.render();
      });
  }

  val(name) {
    const e = this.element.querySelector(`[name="${name}"]`);
    if (!e) return null;
    return e.type === "checkbox" ? e.checked : e.value;
  }

  /* --- Akce --- */

  static #onTab(ev, target) {
    const tab = target.dataset.tab;
    // Druhé ťuknutí na otevřenou záložku ji vrátí na začátek.
    if (tab === this.tab) {
      if (tab === "stul") {
        this.stul.page = null;
        this.cteni?.clear();
      }
      if (tab === "rules") this.rule = { q: "", id: null };
      if (tab === "notes") this.note = { j: null, p: null, q: "" };
      if (tab === "frakce") this.frakce().page = "stul";
      this.scrollTo = "top";
    }
    this.show(tab, target.dataset.page);
  }
  static #onRefresh() {
    this.render();
  }
  static #onNoteGo(ev, target) {
    const prep = Stul.prep();
    if (prep && target.dataset.j === prep.id) return this.showNote(prep.pages.get(target.dataset.p) ?? prep);
    this.note = { j: target.dataset.j || null, p: target.dataset.p || null, q: this.note.q };
    if (!this.note.j && !target.dataset.keepq) this.note.q = "";
    // Deník s jedinou stránkou rovnou otevřít (kromě návratu přes drobečkovou navigaci).
    const j = this.note.j ? game.journal.get(this.note.j) : null;
    if (j && !this.note.p && j.pages.size === 1 && !target.closest(".rup-note-crumbs")) this.note.p = j.pages.contents[0].id;
    this.render();
  }
  static #onNoteSearch() {
    this.note = { j: null, p: null, q: this.val("noteQ") ?? "" };
    this.render();
  }
  static async #onNotePin(ev, target) {
    await Notes.togglePin(game.journal.get(target.dataset.j));
    this.render();
  }
  static async #onSessionStart() {
    const ok = await foundry.applications.api.DialogV2.confirm({
      window: { title: "Začít sezení" },
      content: `<p>Začít sezení ${(Session.get().no || 0) + 1}? Hráčům se oznámí datum a vylosuje se počasí.</p>`,
      yes: { label: "Ano, začínáme" },
      no: { label: "Ještě ne" },
      rejectClose: false
    });
    if (!ok) return;
    await Session.start();
    this.render();
  }
  static async #onSessionEnd() {
    const sure = await foundry.applications.api.DialogV2.confirm({
      window: { title: "Ukončit sezení?" },
      content: "<p>Dohráli jste pro dnešek? Přijde ti shrnutí a nevyřčená tajemství se schovají na příště.</p>",
      yes: { label: "Ano, dohráli jsme" },
      no: { label: "Ještě hrajeme", default: true },
      rejectClose: false
    });
    if (!sure) return;
    await Session.end();
    this.render();
  }
  static async #onSceneView(ev, target) {
    await game.scenes.get(target.dataset.id)?.view();
  }
  static async #onSceneActivate(ev, target) {
    await game.scenes.get(target.dataset.id)?.activate();
    this.render();
  }
  static #onOpenSheet(ev, target) {
    fromUuidSync(target.dataset.uuid)?.sheet?.render(true);
  }
  static async #onAdvance(ev, target) {
    await advance(Number(target.dataset.s), target.dataset.w === "1" && game.settings.get(MOD, "weatherOnDay"));
    this.render();
  }
  static async #onMorning() {
    await advance(secondsToMorning(7), game.settings.get(MOD, "weatherOnDay"));
    this.render();
  }
  static async #onWeather() {
    const ok = await Weather.regenerate();
    if (!ok) ui.notifications.warn("Počasí se nezměnilo, doplněk na počasí je vypnutý. Hraj dál.");
  }
  static async #onMacro(ev, target) {
    await runMacro(target.dataset.name);
  }
  static async #onRenown(ev, target) {
    await Renown.change(target.dataset.id, Number(target.dataset.d), this.val("reason"), this.val("announce"));
    this.render();
  }
  static async #onKnown(ev, target) {
    await Renown.setKnown(target.dataset.id, target.checked);
    this.render();
  }
  static #onOpenJournal(ev, target) {
    fromUuidSync(target.dataset.uuid)?.sheet?.render(true);
  }
  static async #onLedgerAdd() {
    const raw = Number(this.val("amt"));
    if (!raw || raw < 0) return ui.notifications.warn("Zadej kladnou částku.");
    if (!this.val("dir")) return ui.notifications.warn("Vyber, jestli je to příjem, nebo výdaj.");
    const amt = raw * Number(this.val("dir"));
    const cat = this.val("cat");
    const note = this.val("note");
    const who = this.val("who");
    let whoName = "";
    if (who === "*") {
      const party = partyActors();
      const share = Math.floor((amt / party.length) * 100) / 100;
      const poor = share < 0 ? party.filter((a) => purseGp(a) < -share) : [];
      if (poor.length) return ui.notifications.warn(`Nemá dost peněz: ${poor.map((a) => a.name).join(", ")}.`);
      for (const a of party) await changeMoney(a, share);
      whoName = "rovným dílem";
    } else if (who) {
      const a = game.actors.get(who);
      if (!(await changeMoney(a, amt))) return ui.notifications.warn(`${a.name} nemá dost peněz.`);
      whoName = a.name;
    }
    await Ledger.add({ amt, cat, who: whoName, note });
    ui.notifications.info(`Zapsáno: ${amt > 0 ? "+" : ""}${num(amt)} zl (${cat}).`);
    this.render();
  }
  static async #onLedgerRefresh() {
    await Ledger.render();
    ui.notifications.info("Pokladna přepočítána.");
  }
  static async #onSessionNo() {
    const n = Math.max(0, Math.floor(Number(this.val("sessionNo")) || 0));
    const s = foundry.utils.deepClone(Session.get());
    s.no = n;
    await Session.set(s);
    ui.notifications.info(`Uloženo. Příští „Začít sezení“ bude sezení ${n + 1}.`);
    this.render();
  }
  static #onOpenPrep() {
    const prep = findJournal("prep");
    if (!prep) return;
    if (document.body.classList.contains("rup-phone")) this.showNote(prep);
    else prep.sheet?.render(true);
  }
  static #onGmScreen() {
    try {
      game.modules.get("gm-screen")?.api?.toggleGmScreenVisibility?.();
    } catch (e) {
      console.error(MOD, e);
    }
  }
  static async #onFront(ev, target) {
    await Fronts.step(target.dataset.id, Number(target.dataset.d));
    this.render();
  }
  static async #onFrontAdd() {
    const name = String(this.val("frontName") || "").trim();
    if (!name) return ui.notifications.warn("Zadej název události.");
    await Fronts.add(name, Number(this.val("frontMax")) || 6);
    this.render();
  }
  static async #onFrontDel(ev, target) {
    const c = Fronts.list().find((x) => x.id === target.dataset.id);
    const ok = await foundry.applications.api.DialogV2.confirm({
      window: { title: "Smazat událost?" },
      content: `<p>Smazat událost „${esc(c?.name)}“? Vrátit to nejde.</p>`
    });
    if (ok) await Fronts.remove(target.dataset.id);
    this.render();
  }
  static bundleText() {
    const raw = String(this.val("bundle") || "").trim();
    if (!raw) throw new Error("Vlož balíček (JSON).");
    return JSON.parse(raw);
  }
  static async #onBundleCheck() {
    const api = game.modules.get(MOD).api;
    try {
      const r = await api.Bundle.apply(PJPanel.bundleText.call(this), { dryRun: true });
      this.preview = api.Bundle.previewHtml(r);
    } catch (e) {
      this.preview = `<p class="rup-err">${esc(e.message)}</p>`;
    }
    const keep = this.val("bundle");
    await this.render();
    const ta = this.element.querySelector('[name="bundle"]');
    if (ta) ta.value = keep;
  }
  static async #onBundleApply() {
    const api = game.modules.get(MOD).api;
    try {
      const r = await api.Bundle.apply(PJPanel.bundleText.call(this));
      this.preview = api.Bundle.previewHtml(r);
    } catch (e) {
      this.preview = `<p class="rup-err">${esc(e.message)}</p>`;
    }
    this.render();
  }
  static async #onBundleUndo() {
    const ok = await foundry.applications.api.DialogV2.confirm({
      window: { title: "Vrátit poslední změny?" },
      content: "<p>Vrátit reputaci, události ve světě, pokladnu, číslo sezení a upravené stránky do stavu před posledním balíčkem?</p>"
    });
    if (!ok) return;
    const B = game.modules.get(MOD).api.Bundle;
    const pozdejsi = await B.changedSince();
    if (pozdejsi.length) {
      const jo = await foundry.applications.api.DialogV2.confirm({
        window: { title: "Od té doby se hrálo" },
        content: `<p>Po balíčku se ještě změnilo: <strong>${pozdejsi.map(esc).join(", ")}</strong>. Vrácení smaže i tyhle novější změny.</p>`,
        yes: { label: "Přesto vrátit" },
        no: { label: "Nechat být", default: true },
        rejectClose: false
      });
      if (!jo) return;
    }
    const r = await B.undo({ force: true });
    this.preview = `<p>${esc(r)}</p>`;
    this.render();
  }
  static async #onSnapshotCopy() {
    const snap = game.modules.get(MOD).api.snapshot();
    await game.clipboard.copyPlainText(JSON.stringify(snap, null, 2));
    ui.notifications.info("Stav kampaně je ve schránce.");
  }
  static #onShowHidden() {
    this.showHidden = !this.showHidden;
    this.render();
  }
}

/* ------------------------------------------------------------------ */
/* Registrace                                                           */
/* ------------------------------------------------------------------ */

export {
  PJPanel, CraftApp, Renown, Ledger, Crafting, Harvest, Session, Weather, Fronts, changeMoney,
  findJournal, ensureJournal, setPage, partyActors, gameDate, esc, num, level, purseGp, deleriumOf, itemQty,
  nexusFactions, currentKraj, partOfDay, suppliesOf, secondsPerDay, weatherText, runMacro, advance, MOD, W
};

initStul({ findJournal, ensureJournal, gameDate, around, session: () => Session.get(), sessionNo: () => (Session.get().no || 0) + (Session.get().active ? 0 : 1) });
initBoj({ partyActors });
Vyroba.init({
  Crafting, Harvest, harvestList, partyActors, itemQty, findJournal, toolName: (k) => TOOL_CZ[k] ?? k,
  otevriPJ: (stav) => {
    const p = PJPanel.open();
    if (p) Object.assign(p.vyroba, stav);
    return p?.show("craft");
  }
});
hlidejVyrobu(() => [CraftApp.instance, PJPanel.instance?.tab === "craft" ? PJPanel.instance : null]);

// Odškrtnutí na telefonu se hned ukáže i na počítači (a naopak).
let redraw = null;
Hooks.on("updateJournalEntry", (j) => {
  if (!["stul", "prep", "svet-pj", "hraci-pj"].includes(j.getFlag(W, "rupRole"))) return;
  clearTimeout(redraw);
  redraw = setTimeout(() => {
    const p = PJPanel.instance;
    if (p?.rendered && !p.busy && ["stul", "rules"].includes(p.tab) && !p.element.contains(document.activeElement?.closest?.("input"))) p.render();
  }, 250);
});

/** Stejné závislosti dostane každý soubor. Popis je v ZÁVISLOSTI.md u stavby 1.16. */
const D = {
  Stul, PJPanel, Renown, Ledger, Session, Fronts, Weather, Crafting, Boj, Svet, Vyroba, Notes, Nahled, Obrazky,
  changeMoney, findJournal, ensureJournal, setPage, partyActors, gameDate, partOfDay, advance, around, runMacro,
  esc, num, level, purseGp, deleriumOf, suppliesOf, currentKraj, nexusFactions, secondsPerDay, MOD, W
};
initSvet(D);
initPoRuce(D);
initAutomation(D);
initVrstvy();
initZbrane();
initBojKlik(D);
initFigurky(D);
initZapisnik(D);
initMstitel(D);
initKaravany(D);
initZakazky(D);
initDrazba(D);
initVeci();
initScena(D);
initCas(D);
initEfekty(D);
initNovinky(D);
initRezie(D);
initDruzinaHod(D);
initVesnice(D);
initMezitim(D);
initNavraty(D);
initPoptavky();
initMstitelMapa();

Hooks.once("init", () => {
  registrujFunkce();
  registerShopSettings();
  initOpar();
  game.settings.register(MOD, "session", {
    scope: "world",
    config: false,
    type: Object,
    default: { no: 0, started: 0, active: false }
  });
  game.settings.register(MOD, "fronts", {
    scope: "world",
    config: false,
    type: Array,
    default: []
  });
  game.settings.register(MOD, "weatherOnStart", {
    name: "Počasí na začátku sezení",
    hint: "Při „Začít sezení“ vygenerovat nové počasí (Simple Weather).",
    scope: "world",
    config: true,
    type: Boolean,
    default: true
  });
  game.settings.register(MOD, "dayCard", {
    name: "Karta „Nový den“ pro PJ",
    hint: "Když herní čas přejde na další den, pošle PJ do chatu kartu s tlačítky (konec dne – jídlo a voda, počasí) a s posunem front.",
    scope: "world",
    config: true,
    type: Boolean,
    default: true
  });
  game.settings.register(MOD, "frontsAuto", {
    name: "Události ve světě se posouvají s časem",
    hint: "Události s nastaveným tempem se samy posunou o 1 dílek za zvolený počet herních dní.",
    scope: "world",
    config: true,
    type: Boolean,
    default: true
  });
  game.settings.register(MOD, "themeJournals", {
    name: "Deníky ve vzhledu Říše upíra",
    hint: "Deníky PJ panelu (reputace, pokladna, recepty, příprava…) dostanou tmavý gotický vzhled.",
    scope: "world",
    config: true,
    type: Boolean,
    default: true
  });
  game.settings.register(MOD, "openOnStart", {
    name: "Otevřít panel po načtení hry",
    hint: "PJ uvidí po načtení světa rovnou záložku Sezení.",
    scope: "client",
    config: true,
    type: Boolean,
    default: true
  });
  game.settings.register(MOD, "phoneScale", {
    name: "Velikost písma na telefonu",
    hint: "Násobek velikosti panelu na telefonu (1 = základ). Mění se i lupami v liště panelu.",
    scope: "client",
    config: true,
    type: Number,
    default: 1.15
  });
  game.settings.register(MOD, "phoneNoCanvas", { scope: "client", config: false, type: Boolean, default: false }); // mapu vypnul panel, ne uživatel
  game.settings.register(MOD, "phoneMode", {
    name: "Režim pro telefon",
    hint: "Na telefonu se PJ panel otevře přes celou obrazovku a mapa se na tom zařízení vypne. Automaticky = telefon se pozná sám.",
    scope: "client",
    config: true,
    type: String,
    choices: { auto: "Automaticky", on: "Vždy zapnuto", off: "Vypnuto" },
    default: "auto"
  });
  game.settings.register(MOD, "weatherOnDay", {
    name: "Počasí při posunu na další den",
    hint: "Tlačítka „Do rána“ a „+1 den“ zároveň vygenerují nové počasí.",
    scope: "world",
    config: true,
    type: Boolean,
    default: true
  });
});

CARD_ACTIONS.panel = (tab) => PJPanel.openTab(tab);
CARD_ACTIONS.macro = (name) => runMacro(name);
CARD_ACTIONS.weather = async () => {
  if (!(await Weather.regenerate())) ui.notifications.warn("Počasí se nezměnilo, doplněk na počasí je vypnutý. Hraj dál.");
};

Hooks.on("getSceneControlButtons", (controls) => {
  const tokens = controls.tokens;
  if (!tokens?.tools) return;
  tokens.tools.rupCraft = {
    name: "rupCraft",
    title: "Výroba",
    icon: "fa-solid fa-hammer",
    order: Object.keys(tokens.tools).length + 1,
    button: true,
    visible: true,
    onChange: () => CraftApp.open()
  };
  if (!game.user?.isGM) return;
  tokens.tools.rupPanel = {
    name: "rupPanel",
    title: "PJ panel – Říše upíra",
    icon: "fa-solid fa-chess-rook",
    order: Object.keys(tokens.tools).length + 1,
    button: true,
    visible: true,
    onChange: () => PJPanel.open()
  };
});

Hooks.once("ready", async () => {
  const mod = game.modules.get(MOD);
  mod.api = {
    open: () => PJPanel.open(), openTab: (tab, page) => PJPanel.openTab(tab, page), craft: () => CraftApp.open(),
    Renown, Ledger, Crafting, Harvest, Session, Weather, Fronts, changeMoney, gameDate, currentKraj,
    // Pro Clauda: celý stav kampaně jedním voláním a balíček změn po sezení (jde vrátit).
    Svet, Notes, Phone, Nahled, Stul, Pravidla, Boj, Kontrola, Obrazky, PoRuce,
    Figurky, Zapisnik, Mstitel, Karavany, Zakazky, Dluhy, Drazba, Mezitim, Vesnice, Navraty, Poptavky, MstitelMapa, zapnuto, prepni,
    snapshot, Bundle, applyBundle: (b, o) => Bundle.apply(b, o), undoBundle: (o) => Bundle.undo(o)
  };
  initShop();
  if (game.user.isGM) Nahled.listen(document);
  // Simple Weather měří podle nastavení každého prohlížeče: vždy chceme stupně Celsia.
  if (game.settings.settings.has("simple-weather.useCelsius") && !game.settings.get("simple-weather", "useCelsius")) {
    await game.settings.set("simple-weather", "useCelsius", true);
  }
  game.socket.on(SOCKET, async (msg, odesilatel) => {
    // Kdo zprávu poslal, doplňuje Foundry. Tomu, co o sobě tvrdí zpráva, se věří jen bez něj.
    const kdo = typeof odesilatel === "string" ? odesilatel : msg?.userId;
    if (msg?.type === "craftHotovo" && msg.userId === game.user.id) {
      const o = CraftApp.instance;
      if (!o) return;
      o.vyroba.odeslano = null;
      if (msg.chyba) ui.notifications.error("Výroba se nedokončila. Řekni PJ, ať zkontroluje tvůj batoh.");
      else if (!msg.ok) ui.notifications.warn("Na výrobu už chybí suroviny, nic se nezměnilo.");
      return o.rendered && o.render();
    }
    await prijmi(msg, odesilatel);
    if (!game.users.activeGM?.isSelf) return;
    if (msg?.type === "craft") {
      const actor = game.actors.get(msg.actorId);
      const r = nasob(Crafting.recipes().find((x) => x.id === msg.recipeId), msg.kusu);
      const user = game.users.get(kdo);
      if (!actor || !r || !user || !actor.testUserPermission(user, "OWNER")) return;
      let ok = false;
      let chyba = true;
      try {
        ok = await Crafting.apply(actor, r, Number(msg.total), { spellId: msg.spellId ?? null });
        chyba = false;
      } finally {
        game.socket.emit(SOCKET, { type: "craftHotovo", userId: user.id, ok, chyba });
      }
    }
  });
  if (await Phone.restoreMap()) return;
  // Telefon: jakýkoli PJ (i pomocný) dostane panel přes celou obrazovku.
  if (game.user.isGM && Phone.active()) {
    if (!Phone.apply(() => PJPanel.open())) return; // stránka se jednou obnoví kvůli vypnutí mapy
    PJPanel.open();
    if (!game.users.activeGM?.isSelf) return;
  }
  if (!game.user.isGM || !game.users.activeGM?.isSelf) return;
  try {
    await Ledger.journal();
    await Crafting.ensureJournal();
    await Fronts.migrate();
    await Stul.ensureJournal();
    await Stul.sync();
  } catch (e) {
    console.error(MOD, e);
  }
  // Panel se otevře, i kdyby se něco z přípravy nepovedlo.
  if (game.settings.get(MOD, "openOnStart")) PJPanel.open();
});
