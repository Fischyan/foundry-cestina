// Říše upíra – PJ panel (Foundry v14, dnd5e 6.x)
import { DEFAULT_RECIPES } from "./recipes.js";

const MOD = "rise-upira-pj";
const W = "world";
const SOCKET = `module.${MOD}`;
const { ApplicationV2 } = foundry.applications.api;

/* ------------------------------------------------------------------ */
/* Pomocné funkce                                                       */
/* ------------------------------------------------------------------ */

const esc = (s) => foundry.utils.escapeHTML(String(s ?? ""));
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
    const q = Number(it.system.quantity ?? 1) || 1;
    out.count[size] = (out.count[size] ?? 0) + q;
    out.value += q * (Number(it.system.price?.value) || 0);
  }
  return out;
}

function itemQty(actor, name) {
  const lower = name.toLowerCase();
  return actor.items
    .filter((i) => i.name.toLowerCase() === lower)
    .reduce((s, i) => s + (Number(i.system.quantity ?? 1) || 1), 0);
}

async function consumeItem(actor, name, qty) {
  const lower = name.toLowerCase();
  let left = qty;
  for (const it of actor.items.filter((i) => i.name.toLowerCase() === lower)) {
    if (left <= 0) break;
    const q = Number(it.system.quantity ?? 1) || 1;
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
      .filter((l) => typeof l === "string" || st.f[l.fid]?.known)
      .map((l) => {
        if (typeof l === "string") return `<li>${esc(l)}</li>`;
        const sign = l.delta > 0 ? "+" : "";
        return `<li>${esc(l.d)} – <strong>${esc(names[l.fid] ?? l.name)}</strong>: ${sign}${l.delta} (${l.before} → ${l.after})${l.r ? " – " + esc(l.r) : ""}</li>`;
      })
      .join("");
    await setPage(j, "Záznam", `<h1>Záznam změn</h1><ul>${items}</ul>`);
  },
  async change(fid, delta, reason, announce) {
    const st = this.state();
    const fj = game.journal.get(fid);
    const e = st.f[fid];
    const before = e.value;
    const after = Math.max(-10, Math.min(10, before + delta));
    e.value = after;
    // Skrytá frakce zůstává skrytá: body se vedou tajně a nic se neoznamuje.
    st.log.push({ d: gameDate(), real: Date.now(), fid, name: fj?.name, delta, before, after, r: reason || "" });
    await this.save(st);
    if (announce && e.known) {
      const up = level(after) !== level(before);
      await ChatMessage.create({
        content: `<p><strong>${esc(fj?.name)}</strong>: ${delta > 0 ? "vztah se zlepšil" : "vztah se zhoršil"}${up ? ` – nyní <strong>${level(after)}</strong>` : ""}.</p>${reason ? `<p><em>${esc(reason)}</em></p>` : ""}`
      });
    }
    ui.notifications.info(`${fj?.name}: ${before} → ${after} (${level(after)})`);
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
    const cats = [...new Set(this.recipes().map((r) => r.cat))];
    const html = cats
      .map((c) => {
        const rows = this.recipes()
          .filter((r) => r.cat === c)
          .map((r) => {
            const parts = [r.gold ? `${num(r.gold)} zl` : null, ...(r.parts ?? []).map((p) => `${p.qty}× ${esc(p.name)}`)]
              .filter(Boolean)
              .join(", ");
            return `<tr><td><strong>${esc(r.name)}</strong>${r.requires ? `<br><em>${esc(r.requires)}</em>` : ""}</td><td>${parts || "–"}</td><td>${esc(this.checkLabel(r))}, SO ${r.dc}</td><td>${esc(r.time)}</td></tr>`;
          })
          .join("");
        return `<h2>${esc(c)}</h2><table><thead><tr><th>Výrobek</th><th>Suroviny a cena</th><th>Hod</th><th>Čas</th></tr></thead><tbody>${rows}</tbody></table>`;
      })
      .join("");
    await setPage(
      j,
      "Recepty",
      `<h1>Výroba</h1>
<p>Výrobu ohlaste vypravěči. Postava musí mít čas (dny volna), suroviny a peníze. Hází se ověření s nástrojem nebo dovedností proti uvedenému SO.</p>
<ul><li><strong>Úspěch:</strong> suroviny a peníze se spotřebují a předmět je hotový.</li>
<li><strong>Neúspěch:</strong> čas je ztracen a polovina peněz také. Suroviny zůstanou.</li>
<li><strong>Neúspěch o 5 a více:</strong> navíc se zničí delerium a další suroviny.</li>
<li>Práce s nestabilním deleriem může přinést kontaminaci (záchrana na Odolnost).</li></ul>
${html}`
    );
  },
  status(actor, r) {
    const parts = (r.parts ?? []).map((p) => ({ ...p, have: itemQty(actor, p.name) }));
    const money = purseGp(actor);
    const ok = parts.every((p) => p.have >= p.qty) && money >= (r.gold || 0);
    return { parts, money, ok };
  },
  async resultData(r) {
    if (!r.result) return null;
    let src = null;
    if (r.result.world) src = game.items.getName(r.result.world);
    if (!src && r.result.pack) {
      const pack = game.packs.get(r.result.pack);
      const idx = pack?.index.find((e) => e.name === r.result.name);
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
  async craft(actor, r) {
    const s = this.status(actor, r);
    if (!s.ok) {
      ui.notifications.warn("Chybí suroviny nebo peníze.");
      return;
    }
    const total = await this.roll(actor, r);
    if (total == null) {
      ui.notifications.warn("Hod se nepovedl vyhodnotit (zrušeno?).");
      return;
    }
    if (game.user.isGM) return this.apply(actor, r, total);
    if (!game.users.activeGM) {
      ui.notifications.warn("Výrobu dokončí PJ – teď není připojený. Hod je v chatu.");
      return;
    }
    game.socket.emit(SOCKET, { type: "craft", actorId: actor.id, recipeId: r.id, total, userId: game.user.id });
    ui.notifications.info("Hotovo, PJ zpracovává výsledek…");
  },
  async apply(actor, r, total) {
    const success = total >= r.dc;
    const badFail = !success && total <= r.dc - 5;
    let lines = [];
    if (success) {
      // Cena výrobku = hodnota vstupů (peníze + suroviny), aby se nedal prodat se ziskem.
      let inputValue = r.gold || 0;
      for (const p of r.parts ?? []) {
        const src = actor.items.find((i) => i.name.toLowerCase() === p.name.toLowerCase());
        inputValue += (Number(src?.system.price?.value) || 0) * p.qty;
      }
      for (const p of r.parts ?? []) await consumeItem(actor, p.name, p.qty);
      if (r.gold) await changeMoney(actor, -r.gold);
      const data = await this.resultData(r);
      if (data) {
        data.flags.world.rupCrafted.by = actor.name;
        const q = data.system.quantity || 1;
        data.system.price = { value: Math.round((inputValue / q) * 100) / 100, denomination: "gp" };
        const made = await actor.createEmbeddedDocuments("Item", [data]);
        if (!made?.length) lines.push(`<em>Předmět se nepodařilo vložit do inventáře, přidej ho ručně.</em>`);
        else lines.push(`Hotovo: <strong>${esc(data.name)}</strong>${data.system.quantity > 1 ? ` ×${data.system.quantity}` : ""}.`);
      } else {
        lines.push(`Hotovo. <em>PJ přidá výrobek ručně.</em>`);
      }
      if (r.gold) await Ledger.add({ amt: -r.gold, cat: "Výroba", who: actor.name, note: r.name });
    } else {
      const lost = (r.gold || 0) / 2;
      if (lost) await changeMoney(actor, -lost);
      if (badFail) for (const p of r.parts ?? []) await consumeItem(actor, p.name, p.qty);
      lines.push(
        badFail
          ? `Nezdar o 5 a více: ztráta ${num(lost)} zl a všech surovin.`
          : `Nezdar: čas je ztracen a ${num(lost)} zl také. Suroviny zůstaly.`
      );
      if (lost) await Ledger.add({ amt: -lost, cat: "Výroba", who: actor.name, note: `${r.name} (nezdar)` });
    }
    if (r.risk) lines.push(`${esc(r.risk.text)} [[/save ability=con dc=${r.risk.dc}]]`);
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<h3>Výroba: ${esc(r.name)}</h3><p>Hod ${total} proti SO ${r.dc} – <strong>${success ? "úspěch" : "neúspěch"}</strong>. Doba práce: ${esc(r.time)}.</p><p>${lines.join("</p><p>")}</p>`
    });
    PJPanel.instance?.rendered && PJPanel.instance.render();
    CraftApp.instance?.rendered && CraftApp.instance.render();
  }
};

/* ------------------------------------------------------------------ */
/* Suroviny z nestvůr                                                   */
/* ------------------------------------------------------------------ */

const HARVEST = [
  { id: "opar", name: "Oparové nestvůry (schránka, mátoha, kolos)", skill: "med", parts: [{ name: "Oparový výtažek", qty: "1d2" }] },
  { id: "vyvrhel", name: "Delerijní vyvrhel", skill: "sur", parts: [{ name: "Zkřivená chitinová šupina", qty: "1d3" }, { name: "Zrnko delerium", qty: "1d2-1" }] },
  { id: "krysan", name: "Krysán", skill: "nat", parts: [{ name: "Jedová žláza krysána", qty: "1" }] },
  { id: "upir", name: "Upír nebo hnusokrevný", skill: "rel", parts: [{ name: "Upíří popel", qty: "1" }] },
  { id: "zvire", name: "Zkřivené zvíře", skill: "sur", parts: [{ name: "Zkřivená chitinová šupina", qty: "1" }] }
];

const Harvest = {
  dc(cr) {
    return cr <= 2 ? 12 : cr <= 6 ? 15 : 18;
  },
  async run(actor, h, cr) {
    const dc = this.dc(cr);
    let rolls;
    try {
      rolls = await actor.rollSkill({ skill: h.skill });
    } catch (e) {
      console.error(MOD, e);
    }
    const roll = Array.isArray(rolls) ? rolls[0] : rolls;
    const total = roll?.total;
    if (total == null) return;
    const lines = [];
    if (total >= dc) {
      const pack = game.packs.get("world.zbozi-rise-upira");
      for (const p of h.parts) {
        const q = Math.max(0, (await new Roll(String(p.qty)).evaluate()).total + (cr >= 7 ? 1 : 0));
        if (!q) continue;
        const idx = pack?.index.find((e) => e.name === p.name);
        const src = idx ? await pack.getDocument(idx._id) : null;
        if (!src) {
          lines.push(`${q}× ${esc(p.name)} <em>(PJ přidá ručně)</em>`);
          continue;
        }
        const have = actor.items.find((i) => i.name === p.name);
        if (have) await have.update({ "system.quantity": (Number(have.system.quantity) || 1) + q });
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
      content: `<h3>Sběr surovin: ${esc(h.name)}</h3><p>Hod ${total} proti SO ${dc} – <strong>${total >= dc ? "úspěch" : "neúspěch"}</strong>.</p>${lines.length ? `<p>Získáno: ${lines.join(", ")}.</p>` : total >= dc ? "<p>Tentokrát nic použitelného.</p>" : "<p>Suroviny se znehodnotily.</p>"}`
    });
  }
};

/* ------------------------------------------------------------------ */
/* Okno výroby pro hráče                                                */
/* ------------------------------------------------------------------ */

class CraftApp extends ApplicationV2 {
  static instance;
  actorId = null;
  recipeId = null;

  static DEFAULT_OPTIONS = {
    id: "rup-craft",
    classes: ["rup-panel"],
    window: { title: "Výroba", icon: "fa-solid fa-hammer", resizable: true },
    position: { width: 520, height: 560 },
    actions: { craftDo: CraftApp.#onCraft, openRecipes: CraftApp.#onRecipes }
  };

  static open() {
    this.instance ??= new CraftApp();
    this.instance.render({ force: true });
    return this.instance;
  }

  actors() {
    return game.user.isGM ? partyActors() : game.actors.filter((a) => a.type === "character" && a.isOwner);
  }

  async _renderHTML() {
    const actors = this.actors();
    if (!actors.length) return `<section class="rup-body"><p>Nemáš žádnou postavu.</p></section>`;
    const actor = game.actors.get(this.actorId) ?? game.user.character ?? actors[0];
    const recipes = Crafting.recipes().filter((x) => x.result !== null || game.user.isGM);
    const r = recipes.find((x) => x.id === this.recipeId) ?? recipes[0];
    this.actorId = actor.id;
    this.recipeId = r.id;
    const s = Crafting.status(actor, r);
    const aOpts = actors.map((a) => `<option value="${a.id}" ${a.id === actor.id ? "selected" : ""}>${esc(a.name)}</option>`).join("");
    const cats = [...new Set(recipes.map((x) => x.cat))];
    const rOpts = cats
      .map((c) => `<optgroup label="${esc(c)}">${recipes.filter((x) => x.cat === c).map((x) => `<option value="${x.id}" ${x.id === r.id ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</optgroup>`)
      .join("");
    const parts = s.parts.map((p) => `<li class="${p.have >= p.qty ? "ok" : "bad"}">${p.qty}× ${esc(p.name)} (máš ${p.have})</li>`).join("");
    const gold = r.gold ? `<li class="${s.money >= r.gold ? "ok" : "bad"}">${num(r.gold)} zl (máš ${num(s.money)} zl)</li>` : "";
    return `<section class="rup-body">
<div class="rup-form rup-grid">
<label>Postava <select name="craftActor">${aOpts}</select></label>
<label>Recept <select name="craftRecipe">${rOpts}</select></label>
</div>
<div class="rup-recipe">
<h3>${esc(r.name)}</h3>
<p><strong>Hod:</strong> ${esc(Crafting.checkLabel(r))}, SO ${r.dc} · <strong>Doba:</strong> ${esc(r.time)}</p>
${r.requires ? `<p><strong>Podmínka:</strong> ${esc(r.requires)}</p>` : ""}
<ul class="rup-parts">${gold}${parts || (gold ? "" : "<li>Bez surovin.</li>")}</ul>
${r.risk ? `<p class="rup-warn"><i class="fa-solid fa-biohazard"></i> ${esc(r.risk.text)} (SO ${r.risk.dc})</p>` : ""}
${r.note ? `<p class="rup-hint">${esc(r.note)}</p>` : ""}
</div>
<div class="rup-buttons"><button type="button" data-action="craftDo" ${s.ok ? "" : "disabled"}><i class="fa-solid fa-hammer"></i> Vyrobit</button>
<button type="button" data-action="openRecipes"><i class="fa-solid fa-book"></i> Všechny recepty</button></div>
<p class="rup-hint">Výrobu ohlas PJ: potřebuješ volný čas (dny volna). Úspěch: suroviny a peníze se spotřebují a předmět je v inventáři. Neúspěch: ztratíš polovinu peněz, o 5 a víc i suroviny.</p>
</section>`;
  }

  _replaceHTML(result, content) {
    content.innerHTML = result;
  }

  _onRender(context, options) {
    super._onRender?.(context, options);
    const el = this.element;
    el.querySelector('select[name="craftActor"]')?.addEventListener("change", (ev) => {
      this.actorId = ev.target.value;
      this.render();
    });
    el.querySelector('select[name="craftRecipe"]')?.addEventListener("change", (ev) => {
      this.recipeId = ev.target.value;
      this.render();
    });
  }

  static async #onCraft() {
    const actor = game.actors.get(this.actorId);
    const r = Crafting.recipes().find((x) => x.id === this.recipeId);
    if (!actor || !r) return;
    await Crafting.craft(actor, r);
    this.render();
  }
  static #onRecipes() {
    findJournal("recipes")?.sheet?.render(true);
  }
}

/* ------------------------------------------------------------------ */
/* Sezení, čas a počasí                                                 */
/* ------------------------------------------------------------------ */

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
    await ChatMessage.create({
      content: `<h2>Sezení ${s.no}</h2><p>Herní čas: <strong>${gameDate()}</strong>.</p>`
    });
    if (game.settings.get(MOD, "weatherOnStart")) await Weather.regenerate();
    try {
      const gm = game.modules.get("gm-screen");
      if (gm?.active) gm.api?.toggleGmScreenVisibility?.(true);
    } catch (e) {
      /* nic */
    }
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
    await ChatMessage.create({
      whisper: ChatMessage.getWhisperRecipients("GM"),
      content: `<h2>Konec sezení ${s.no || ""}</h2><p>Herní čas: ${gameDate()}.</p><h3>Reputace</h3>${rnHtml}<h3>Pokladna</h3><p>Příjmy ${num(inc)} zl, výdaje ${num(exp)} zl (${lg.length} záznamů).</p><h3>Fronty</h3><p>${Fronts.list().map((c) => `${esc(c.name)} ${c.value}/${c.max}`).join(" · ") || "–"}</p><p><em>Posuň fronty v PJ panelu (záložka Fronty).</em></p>`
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

const Fronts = {
  list() {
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
  async save(l) {
    await game.settings.set(MOD, "fronts", l);
  },
  async step(id, d) {
    const l = this.list();
    const c = l.find((x) => x.id === id);
    if (!c) return;
    c.value = Math.max(0, Math.min(c.max, c.value + d));
    await this.save(l);
    if (c.value >= c.max) ui.notifications.warn(`Fronta „${c.name}“ je naplněná – nastává její událost.`);
  },
  async add(name, max) {
    const l = this.list();
    l.push({ id: foundry.utils.randomID(), name, value: 0, max, note: "" });
    await this.save(l);
  },
  async remove(id) {
    await this.save(this.list().filter((x) => x.id !== id));
  },
  svg(c) {
    const r = 14, cx = 16, cy = 16;
    let out = `<svg width="32" height="32" viewBox="0 0 32 32"><circle cx="${cx}" cy="${cy}" r="${r}" fill="#eee" stroke="#222"/>`;
    for (let i = 0; i < c.max; i++) {
      const a0 = (i / c.max) * 2 * Math.PI - Math.PI / 2;
      const a1 = ((i + 1) / c.max) * 2 * Math.PI - Math.PI / 2;
      const x0 = cx + r * Math.cos(a0), y0 = cy + r * Math.sin(a0);
      const x1 = cx + r * Math.cos(a1), y1 = cy + r * Math.sin(a1);
      const fill = i < c.value ? "#b3202a" : "none";
      out += `<path d="M${cx},${cy} L${x0.toFixed(2)},${y0.toFixed(2)} A${r},${r} 0 0 1 ${x1.toFixed(2)},${y1.toFixed(2)} Z" fill="${fill}" stroke="#222" stroke-width="1"/>`;
    }
    return out + "</svg>";
  }
};

/* ------------------------------------------------------------------ */
/* Panel                                                                */
/* ------------------------------------------------------------------ */

const TABS = [
  ["session", "Sezení", "fa-users"],
  ["time", "Čas a počasí", "fa-cloud-sun"],
  ["fronts", "Fronty", "fa-clock"],
  ["renown", "Reputace", "fa-flag"],
  ["ledger", "Pokladna", "fa-coins"],
  ["craft", "Výroba", "fa-hammer"]
];

class PJPanel extends ApplicationV2 {
  static instance;
  tab = "session";
  craftActor = null;
  craftRecipe = null;
  showHidden = false;

  static DEFAULT_OPTIONS = {
    id: "rup-pj-panel",
    classes: ["rup-panel"],
    window: { title: "PJ panel – Říše upíra", icon: "fa-solid fa-chess-rook", resizable: true },
    position: { width: 760, height: 680 },
    actions: {
      rupTab: PJPanel.#onTab,
      sessionStart: PJPanel.#onSessionStart,
      sessionEnd: PJPanel.#onSessionEnd,
      sceneView: PJPanel.#onSceneView,
      sceneActivate: PJPanel.#onSceneActivate,
      openSheet: PJPanel.#onOpenSheet,
      advance: PJPanel.#onAdvance,
      morning: PJPanel.#onMorning,
      weather: PJPanel.#onWeather,
      macro: PJPanel.#onMacro,
      renown: PJPanel.#onRenown,
      known: PJPanel.#onKnown,
      openJournal: PJPanel.#onOpenJournal,
      ledgerAdd: PJPanel.#onLedgerAdd,
      ledgerRefresh: PJPanel.#onLedgerRefresh,
      craft: PJPanel.#onCraft,
      refresh: PJPanel.#onRefresh,
      sessionNo: PJPanel.#onSessionNo,
      openPrep: PJPanel.#onOpenPrep,
      gmScreen: PJPanel.#onGmScreen,
      front: PJPanel.#onFront,
      frontAdd: PJPanel.#onFrontAdd,
      frontDel: PJPanel.#onFrontDel,
      showHidden: PJPanel.#onShowHidden,
      harvest: PJPanel.#onHarvest
    }
  };

  static open() {
    this.instance ??= new PJPanel();
    this.instance.render({ force: true });
    return this.instance;
  }

  async _renderHTML() {
    const nav = TABS.map(
      ([id, label, icon]) =>
        `<a class="rup-tab ${this.tab === id ? "active" : ""}" data-action="rupTab" data-tab="${id}"><i class="fa-solid ${icon}"></i> ${label}</a>`
    ).join("");
    let body = "";
    try {
      body = await this[`_tab_${this.tab}`]();
    } catch (e) {
      console.error(MOD, e);
      body = `<p class="rup-err">Chyba: ${esc(e.message)}</p>`;
    }
    return `<nav class="rup-nav">${nav}<a class="rup-refresh" data-action="refresh" data-tooltip="Obnovit"><i class="fa-solid fa-rotate"></i></a></nav><section class="rup-body">${body}</section>`;
  }

  _replaceHTML(result, content) {
    content.innerHTML = result;
  }

  /* --- Záložky --- */

  async _tab_session() {
    const s = Session.get();
    const party = partyActors()
      .map((a) => {
        const hp = a.system.attributes.hp;
        const exh = a.system.attributes.exhaustion ?? 0;
        const con = a.getFlag(W, "contam") ?? 0;
        return `<tr><td><a data-action="openSheet" data-uuid="${a.uuid}">${esc(a.name)}</a></td><td>${hp.value}/${hp.max}</td><td>${exh}</td><td>${con}</td><td>${num(purseGp(a))} zl</td></tr>`;
      })
      .join("");
    const scenes = game.scenes
      .filter((sc) => sc.navigation || sc.active)
      .sort((a, b) => (a.navOrder ?? 0) - (b.navOrder ?? 0))
      .map(
        (sc) =>
          `<li class="${sc.active ? "active" : ""}"><span>${esc(sc.navName || sc.name)}${sc.active ? " <em>(aktivní)</em>" : ""}</span>
<button type="button" data-action="sceneView" data-id="${sc.id}" data-tooltip="Jen pro mě"><i class="fa-solid fa-eye"></i></button>
<button type="button" data-action="sceneActivate" data-id="${sc.id}" data-tooltip="Přepnout všem hráčům"><i class="fa-solid fa-bullseye"></i></button></li>`
      )
      .join("");
    return `
<div class="rup-row"><div><strong>Sezení ${s.no || 0}</strong>${s.active ? " – <em>probíhá</em>" : ""}<br>Herní čas: <strong>${gameDate()}</strong></div>
<div class="rup-buttons"><button type="button" data-action="sessionStart"><i class="fa-solid fa-play"></i> Začít sezení</button>
<button type="button" data-action="sessionEnd"><i class="fa-solid fa-flag-checkered"></i> Konec sezení</button></div></div>
<div class="rup-form"><label>Poslední odehrané sezení <input type="number" name="sessionNo" min="0" step="1" value="${s.no || 0}" style="width:60px"></label>
<button type="button" data-action="sessionNo" style="width:auto">Uložit číslo</button></div>
<div class="rup-buttons">${findJournal("prep") ? `<button type="button" data-action="openPrep"><i class="fa-solid fa-scroll"></i> Příprava sezení</button>` : ""}
${game.modules.get("gm-screen")?.active ? `<button type="button" data-action="gmScreen"><i class="fa-solid fa-book-open"></i> GM Screen</button>` : ""}</div>
<p class="rup-hint">„Začít sezení“ zvýší číslo o 1, oznámí herní čas, vygeneruje počasí a otevře GM Screen. „Konec sezení“ ti pošle shrnutí změn reputace a pokladny.</p>
<h3>Družina</h3>
<table class="rup-table"><thead><tr><th>Postava</th><th>Životy</th><th>Únava</th><th>Kontaminace</th><th>Peníze</th></tr></thead><tbody>${party}</tbody></table>
<h3>Scény</h3><ul class="rup-scenes">${scenes}</ul>`;
  }

  async _tab_time() {
    const auto = game.settings.get(MOD, "weatherOnDay");
    return `
<p>Herní čas: <strong>${gameDate()}</strong></p>
<div class="rup-buttons">
<button type="button" data-action="advance" data-s="600">+10 min</button>
<button type="button" data-action="advance" data-s="3600">+1 hodina</button>
<button type="button" data-action="advance" data-s="14400">+4 hodiny</button>
<button type="button" data-action="advance" data-s="28800">+8 hodin (odpočinek)</button>
<button type="button" data-action="morning"><i class="fa-solid fa-sun"></i> Do rána (7:00)</button>
<button type="button" data-action="advance" data-s="86400" data-w="1">+1 den</button>
</div>
<p class="rup-hint">„Do rána“ a „+1 den“ ${auto ? "zároveň vygenerují nové počasí" : "počasí nemění (lze zapnout v nastavení modulu)"}.</p>
<h3>Počasí</h3>
<div class="rup-buttons"><button type="button" data-action="weather"><i class="fa-solid fa-cloud-showers-heavy"></i> Nové počasí</button></div>
<h3>Přežití a Opar</h3>
<div class="rup-buttons">
<button type="button" data-action="macro" data-name="Konec dne – přežití"><i class="fa-solid fa-bowl-food"></i> Konec dne – jídlo a voda</button>
<button type="button" data-action="macro" data-name="Kontaminace a Opar"><i class="fa-solid fa-biohazard"></i> Kontaminace a Opar</button>
</div>`;
  }

  async _tab_fronts() {
    const l = Fronts.list();
    const rows = l
      .map(
        (c) => `<tr><td>${Fronts.svg(c)}</td><td>${esc(c.name)}</td><td class="rup-num">${c.value}/${c.max}</td>
<td><div class="rup-btns"><button type="button" data-action="front" data-id="${c.id}" data-d="-1">−1</button><button type="button" data-action="front" data-id="${c.id}" data-d="1">+1</button><button type="button" data-action="frontDel" data-id="${c.id}" data-tooltip="Smazat"><i class="fa-solid fa-trash"></i></button></div></td></tr>`
      )
      .join("");
    return `
<p class="rup-hint">Hodiny velkého příběhu. Vidíš je jen ty. Na konci každého sezení posuň o 1 ty fronty, kterým družina nezabránila. Plná hodina = událost proběhne (popis v deníku Tajemství PJ, stránka Fronty a hodiny).</p>
<table class="rup-table"><thead><tr><th></th><th>Fronta</th><th>Stav</th><th>Změna</th></tr></thead><tbody>${rows || '<tr><td colspan="4">Žádné fronty.</td></tr>'}</tbody></table>
<h3>Nová fronta</h3>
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
<table class="rup-table"><thead><tr><th>Frakce</th><th>Zná</th><th>Body</th><th>Vztah</th><th>Změna</th></tr></thead><tbody>${rows}</tbody></table>
<div class="rup-buttons"><button type="button" data-action="showHidden">${this.showHidden ? "Skrýt frakce, které družina nezná" : `Ukázat i frakce, které družina nezná (${hidden})`}</button></div>
<p class="rup-hint">+1 laskavost, +2 mise, +3 velká mise · −1 urážka, −2 práce proti frakci, −4 zrada. Šedé frakce hráči nevidí: body se u nich vedou tajně a nic se neoznamuje. Odhalíš je zaškrtnutím „Zná“.</p>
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
    const opts = [`<option value="">— jen zapsat —</option>`, `<option value="*">Rozdělit rovným dílem</option>`]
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
<label>Směr <select name="dir"><option value="1">Příjem</option><option value="-1">Výdaj</option></select></label>
<label>Druh <select name="cat">${LEDGER_CATS.map((c) => `<option>${c}</option>`).join("")}</select></label>
<label>Peníze postavě <select name="who">${opts}</select></label>
<label class="rup-wide">Poznámka <input type="text" name="note" placeholder="např. výkup 2 úlomků u Gainsburyho"></label>
</div>
<div class="rup-buttons"><button type="button" data-action="ledgerAdd"><i class="fa-solid fa-plus"></i> Zapsat</button>
<button type="button" data-action="ledgerRefresh"><i class="fa-solid fa-rotate"></i> Přepočítat stránku pro hráče</button>
<button type="button" data-action="openJournal" data-uuid="${j.uuid}"><i class="fa-solid fa-book"></i> Otevřít Pokladnu</button></div>
<p class="rup-hint">Když vybereš postavu, peníze se jí rovnou připíšou nebo odepíšou. Výdaj bez dost peněz se nezapíše.</p>
<h3>Poslední záznamy</h3><ul>${last || "<li>Zatím nic.</li>"}</ul>`;
  }

  async _tab_craft() {
    const party = partyActors();
    const recipes = Crafting.recipes();
    const actor = game.actors.get(this.craftActor) ?? party[0];
    const r = recipes.find((x) => x.id === this.craftRecipe) ?? recipes[0];
    if (!actor) return "<p>Žádná hráčská postava.</p>";
    this.craftActor = actor.id;
    this.craftRecipe = r.id;
    const s = Crafting.status(actor, r);
    const aOpts = party.map((a) => `<option value="${a.id}" ${a.id === actor.id ? "selected" : ""}>${esc(a.name)}</option>`).join("");
    const cats = [...new Set(recipes.map((x) => x.cat))];
    const rOpts = cats
      .map(
        (c) =>
          `<optgroup label="${esc(c)}">${recipes
            .filter((x) => x.cat === c)
            .map((x) => `<option value="${x.id}" ${x.id === r.id ? "selected" : ""}>${esc(x.name)}</option>`)
            .join("")}</optgroup>`
      )
      .join("");
    const parts = s.parts
      .map((p) => `<li class="${p.have >= p.qty ? "ok" : "bad"}">${p.qty}× ${esc(p.name)} (má ${p.have})</li>`)
      .join("");
    const gold = r.gold
      ? `<li class="${s.money >= r.gold ? "ok" : "bad"}">${num(r.gold)} zl (má ${num(s.money)} zl)</li>`
      : "";
    const rj = findJournal("recipes");
    return `
<div class="rup-form rup-grid">
<label>Postava <select name="craftActor">${aOpts}</select></label>
<label>Recept <select name="craftRecipe">${rOpts}</select></label>
</div>
<div class="rup-recipe">
<h3>${esc(r.name)}</h3>
<p><strong>Hod:</strong> ${esc(Crafting.checkLabel(r))}, SO ${r.dc} · <strong>Doba:</strong> ${esc(r.time)}</p>
${r.requires ? `<p><strong>Podmínka:</strong> ${esc(r.requires)}</p>` : ""}
<ul class="rup-parts">${gold}${parts || (gold ? "" : "<li>Bez surovin.</li>")}</ul>
${r.risk ? `<p class="rup-warn"><i class="fa-solid fa-biohazard"></i> ${esc(r.risk.text)} (SO ${r.risk.dc})</p>` : ""}
${r.note ? `<p class="rup-hint">${esc(r.note)}</p>` : ""}
</div>
<div class="rup-buttons"><button type="button" data-action="craft" ${s.ok ? "" : "disabled"}><i class="fa-solid fa-hammer"></i> Vyrobit (hodit a spotřebovat)</button>
${rj ? `<button type="button" data-action="openJournal" data-uuid="${rj.uuid}"><i class="fa-solid fa-book"></i> Recepty pro hráče</button>` : ""}</div>
<p class="rup-hint">Úspěch: spotřebuje suroviny a peníze, předmět dá postavě a výdaj zapíše do pokladny. Neúspěch: ztráta poloviny peněz, o 5 a víc i surovin. Hráči mají vlastní okno Výroba (kladivo na levé liště).</p>
<h3>Sběr surovin z nestvůr</h3>
<div class="rup-form rup-grid">
<label>Nestvůra <select name="harvest">${HARVEST.map((h) => `<option value="${h.id}">${esc(h.name)}</option>`).join("")}</select></label>
<label>Nebezpečnost (ND) <select name="harvestCr"><option value="1">0–2 (SO 12)</option><option value="4">3–6 (SO 15)</option><option value="8">7 a víc (SO 18)</option></select></label>
</div>
<div class="rup-buttons"><button type="button" data-action="harvest"><i class="fa-solid fa-skull"></i> Sběr (hází vybraná postava)</button></div>
<p class="rup-hint">Po boji: postava stráví 10 minut nad tělem a hodí dovedností podle nestvůry. Suroviny se přičtou do inventáře a jdou do receptů Z nestvůr.</p>`;
  }

  _onRender(context, options) {
    super._onRender?.(context, options);
    const el = this.element;
    el.querySelector('select[name="craftActor"]')?.addEventListener("change", (ev) => {
      this.craftActor = ev.target.value;
      this.render();
    });
    el.querySelector('select[name="craftRecipe"]')?.addEventListener("change", (ev) => {
      this.craftRecipe = ev.target.value;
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
    this.tab = target.dataset.tab;
    this.render();
  }
  static #onRefresh() {
    this.render();
  }
  static async #onSessionStart() {
    const ok = await foundry.applications.api.DialogV2.confirm({
      window: { title: "Začít sezení" },
      content: `<p>Začít sezení ${(Session.get().no || 0) + 1}? Oznámí se herní čas a vygeneruje počasí.</p>`
    });
    if (!ok) return;
    await Session.start();
    this.render();
  }
  static async #onSessionEnd() {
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
    if (!ok) ui.notifications.warn("Simple Weather není aktivní.");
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
    findJournal("prep")?.sheet?.render(true);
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
    if (!name) return ui.notifications.warn("Zadej název fronty.");
    await Fronts.add(name, Number(this.val("frontMax")) || 6);
    this.render();
  }
  static async #onFrontDel(ev, target) {
    const c = Fronts.list().find((x) => x.id === target.dataset.id);
    const ok = await foundry.applications.api.DialogV2.confirm({
      window: { title: "Smazat frontu" },
      content: `<p>Smazat frontu „${esc(c?.name)}“?</p>`
    });
    if (ok) await Fronts.remove(target.dataset.id);
    this.render();
  }
  static async #onHarvest() {
    const actor = game.actors.get(this.craftActor);
    const h = HARVEST.find((x) => x.id === this.val("harvest"));
    if (!actor || !h) return;
    await Harvest.run(actor, h, Number(this.val("harvestCr")) || 1);
    this.render();
  }
  static #onShowHidden() {
    this.showHidden = !this.showHidden;
    this.render();
  }
  static async #onCraft() {
    const actor = game.actors.get(this.craftActor);
    const r = Crafting.recipes().find((x) => x.id === this.craftRecipe);
    if (!actor || !r) return;
    await Crafting.craft(actor, r);
    this.render();
  }
}

/* ------------------------------------------------------------------ */
/* Registrace                                                           */
/* ------------------------------------------------------------------ */

export { PJPanel, CraftApp, Renown, Ledger, Crafting, Harvest, Session, Weather, Fronts, changeMoney };

Hooks.once("init", () => {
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
  game.settings.register(MOD, "weatherOnDay", {
    name: "Počasí při posunu na další den",
    hint: "Tlačítka „Do rána“ a „+1 den“ zároveň vygenerují nové počasí.",
    scope: "world",
    config: true,
    type: Boolean,
    default: true
  });
});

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
  mod.api = { open: () => PJPanel.open(), craft: () => CraftApp.open(), Renown, Ledger, Crafting, Harvest, Session, Weather, Fronts, changeMoney, gameDate };
  game.socket.on(SOCKET, async (msg) => {
    if (!game.users.activeGM?.isSelf) return;
    if (msg?.type === "craft") {
      const actor = game.actors.get(msg.actorId);
      const r = Crafting.recipes().find((x) => x.id === msg.recipeId);
      const user = game.users.get(msg.userId);
      if (!actor || !r || !user || !actor.testUserPermission(user, "OWNER")) return;
      await Crafting.apply(actor, r, Number(msg.total));
    }
  });
  if (!game.user.isGM || !game.users.activeGM?.isSelf) return;
  try {
    await Ledger.journal();
    await Crafting.ensureJournal();
  } catch (e) {
    console.error(MOD, e);
  }
});
