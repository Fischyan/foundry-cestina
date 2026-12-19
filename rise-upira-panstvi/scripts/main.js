// Říše upíra – Základna družiny (Foundry v14, dnd5e 6.x)
// Společná základna družiny: stavby, příkazy, týdenní tahy, události, pokladna a sklad.
// Data: world setting "rise-upira-panstvi.state". Změny dělá jen aktivní PJ; hráči posílají žádosti přes socket.
import { RANKS, FACILITIES, EVENTS, MORALE } from "./data.js";
import { MOD, SOCKET, Who, warn, esc, num, daySeconds, period, gameDate, partyActors, roll, purseCp, changeMoney, kraje, GMNotes } from "./util.js";
import { Realm, RealmViews } from "./realm.js";

const { ApplicationV2 } = foundry.applications.api;

const FAC = Object.fromEntries(FACILITIES.map((f) => [f.id, f]));

/* ------------------------------------------------------------------ */
/* Základna – stav a pravidla                                           */
/* ------------------------------------------------------------------ */

const Base = {
  state() {
    return foundry.utils.deepClone(game.settings.get(MOD, "state") ?? {});
  },
  async save(st) {
    await game.settings.set(MOD, "state", st);
  },
  kraj(b) {
    return kraje()[b?.kraj] ?? { nazev: b?.kraj ?? "?", nasobek: 1 };
  },
  avgLevel() {
    const p = partyActors();
    if (!p.length) return 1;
    return p.reduce((s, a) => s + (Number(a.system.details?.level) || 1), 0) / p.length;
  },
  rank(b) {
    if (b?.rankOverride) return RANKS.find((r) => r.rank === b.rankOverride) ?? RANKS[0];
    const lvl = Math.floor(this.avgLevel());
    return [...RANKS].reverse().find((r) => lvl >= r.minLevel) ?? RANKS[0];
  },
  defenderCap(st) {
    let cap = this.rank(st.base).maxDefenders;
    for (const f of st.facilities ?? []) if (f.status === "hotovo") cap += FAC[f.type]?.passive?.defenderCap ?? 0;
    return cap;
  },
  has(st, key) {
    return (st.facilities ?? []).some((f) => f.status === "hotovo" && FAC[f.type]?.passive?.[key]);
  },
  attackDice(st) {
    let d = 6;
    for (const f of st.facilities ?? []) if (f.status === "hotovo") d += FAC[f.type]?.passive?.attackDice ?? 0;
    return Math.max(2, d);
  },
  upkeep(st) {
    const k = this.kraj(st.base).nasobek;
    let u = 0;
    for (const f of st.facilities ?? []) if (f.status === "hotovo") u += FAC[f.type]?.upkeep ?? 0;
    u += (st.base?.defenders ?? 0) * 1;
    return Math.round(u * k * 100) / 100;
  },
  buildCost(st, type) {
    return Math.round((FAC[type]?.cost ?? 0) * this.kraj(st.base).nasobek);
  },
  log(st, text, gm = false) {
    st.log ??= [];
    st.log.unshift({ t: game.time.worldTime, turn: st.base?.turnNo ?? 0, text, gm });
    st.log = st.log.slice(0, 200);
  },

  /* --- Akce (volá je jen aktivní PJ; hráči přes socket) --- */

  async found({ name, kraj, place }) {
    const st = this.state();
    if (st.base) return warn("Základna už existuje.");
    const store = await this.ensureStore(name);
    st.base = {
      name: name || "Základna družiny",
      kraj: kraj || "E",
      place: place || "",
      founded: game.time.worldTime,
      lastTurn: game.time.worldTime,
      turnNo: 0,
      treasury: 0,
      defenders: 0,
      morale: 3,
      unpaid: 0,
      storeId: store?.id ?? null,
      rankOverride: 0
    };
    st.facilities = [];
    this.log(st, `Družina založila základnu ${st.base.name}${place ? ` (${place})` : ""}.`);
    await this.save(st);
    await this.announce(`<p><strong>${esc(st.base.name)}</strong>: družina má vlastní základnu${place ? ` – ${esc(place)}` : ""}.</p>`);
    await Journal.update();
  },

  async ensureStore(name) {
    const st = this.state();
    let a = st.base?.storeId ? game.actors.get(st.base.storeId) : null;
    if (a) return a;
    a = game.actors.find((x) => x.getFlag(MOD, "store"));
    if (a) return a;
    return Actor.create({
      name: `Sklad – ${name || "základna"}`,
      type: "group",
      img: "icons/svg/chest.svg",
      ownership: { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER },
      flags: { [MOD]: { store: true } }
    });
  },

  async build({ type, userName }) {
    const st = this.state();
    const f = FAC[type];
    if (!st.base || !f) return;
    const rank = this.rank(st.base);
    if (f.rank > rank.rank) return warn(`${f.name}: základna musí být aspoň ${RANKS[f.rank - 1].name}.`);
    if ((st.facilities ?? []).length >= rank.slots) return warn("Základna nemá volné místo pro další stavbu.");
    const cost = this.buildCost(st, type);
    if (st.base.treasury < cost) return warn(`Na stavbu chybí peníze (${num(cost)} zl).`);
    st.base.treasury = Math.round((st.base.treasury - cost) * 100) / 100;
    st.facilities.push({
      id: foundry.utils.randomID(),
      type,
      name: f.name,
      status: "stavba",
      readyAt: game.time.worldTime + f.days * daySeconds(),
      order: null,
      repeat: true,
      damaged: 0
    });
    this.log(st, `Začala stavba: ${f.name} za ${num(cost)} zl (hotovo za ${f.days} dní)${userName ? `, rozhodl(a) ${userName}` : ""}.`);
    await this.save(st);
    await Journal.update();
  },

  async demolish({ id }) {
    const st = this.state();
    const f = st.facilities?.find((x) => x.id === id);
    if (!f) return;
    st.facilities = st.facilities.filter((x) => x.id !== id);
    this.log(st, `Stavba ${f.name} byla zrušena.`);
    await this.save(st);
    await Journal.update();
  },

  async order({ id, order, repeat }) {
    const st = this.state();
    const f = st.facilities?.find((x) => x.id === id);
    if (!f) return;
    const o = FAC[f.type]?.orders.find((x) => x.id === order);
    f.order = o ? o.id : null;
    if (repeat !== undefined) f.repeat = !!repeat;
    await this.save(st);
  },

  async deposit({ actorId, gp, userId }) {
    const st = this.state();
    const actor = game.actors.get(actorId);
    const user = game.users.get(userId) ?? game.user;
    gp = Math.round(Number(gp) * 100) / 100;
    if (!st.base || !actor || !(gp > 0) || !actor.testUserPermission(user, "OWNER")) return;
    if (!(await changeMoney(actor, -gp))) return warn(`${actor.name} nemá ${num(gp)} zl.`);
    st.base.treasury = Math.round((st.base.treasury + gp) * 100) / 100;
    this.log(st, `${actor.name} vložil(a) do pokladny základny ${num(gp)} zl.`);
    await this.save(st);
  },

  async withdraw({ actorId, gp, userId }) {
    const st = this.state();
    const actor = game.actors.get(actorId);
    const user = game.users.get(userId) ?? game.user;
    gp = Math.round(Number(gp) * 100) / 100;
    if (!st.base || !actor || !(gp > 0) || !actor.testUserPermission(user, "OWNER")) return;
    if (st.base.treasury < gp) return warn("V pokladně základny tolik není.");
    st.base.treasury = Math.round((st.base.treasury - gp) * 100) / 100;
    await changeMoney(actor, gp);
    this.log(st, `${actor.name} vybral(a) z pokladny základny ${num(gp)} zl.`);
    await this.save(st);
  },

  async adjust(patch) {
    const st = this.state();
    if (!st.base) return;
    const b = st.base;
    if (patch.treasury) b.treasury = Math.max(0, Math.round((b.treasury + Number(patch.treasury)) * 100) / 100);
    if (patch.defenders) b.defenders = Math.max(0, Math.min(this.defenderCap(st), b.defenders + Number(patch.defenders)));
    if (patch.morale) b.morale = Math.max(0, Math.min(5, b.morale + Number(patch.morale)));
    for (const k of ["name", "place", "kraj"]) if (patch[k] !== undefined) b[k] = patch[k];
    if (patch.rankOverride !== undefined) b.rankOverride = Number(patch.rankOverride) || 0;
    if (patch.note && !patch.gm) this.log(st, patch.note);
    await this.save(st);
    if (patch.note && patch.gm) await GMNotes.add(patch.note);
    if (patch.name || patch.place || patch.kraj) await Journal.update();
  },

  /* --- Výroba předmětu do skladu --- */

  async produce(out, qty) {
    const st = this.state();
    const store = game.actors.get(st.base?.storeId) ?? (await this.ensureStore(st.base?.name));
    if (!store) return;
    const existing = store.items.find((i) => i.name === out.czName);
    if (existing) {
      await existing.update({ "system.quantity": (Number(existing.system.quantity) || 0) + qty });
      return;
    }
    let data = null;
    const pack = game.packs.get(out.pack);
    if (pack) {
      const idx = await pack.getIndex();
      const e = idx.find((x) => x.name === out.name) ?? idx.find((x) => x.name === out.czName);
      if (e) {
        const doc = await pack.getDocument(e._id);
        data = doc.toObject();
        delete data._id;
        data.name = out.czName;
        foundry.utils.setProperty(data, "system.quantity", qty);
        foundry.utils.setProperty(data, "_stats.compendiumSource", doc.uuid);
      }
    }
    data ??= {
      name: out.czName,
      type: "loot",
      img: "icons/svg/item-bag.svg",
      system: { quantity: qty, price: { value: out.price ?? 0, denomination: "gp" } }
    };
    await store.createEmbeddedDocuments("Item", [data]);
  },

  /* --- Tah základny --- */

  async runTurn({ manual = false } = {}) {
    const st = this.state();
    const b = st.base;
    if (!b) return;
    b.turnNo = (b.turnNo ?? 0) + 1;
    const k = this.kraj(b);
    const pub = [];
    const gm = [];
    const now = game.time.worldTime;

    // 1) Dokončené stavby
    for (const f of st.facilities) {
      if (f.status === "stavba" && f.readyAt <= now) {
        f.status = "hotovo";
        pub.push(`Dokončena stavba: <strong>${esc(f.name)}</strong>.`);
      }
    }

    // 2) Výplaty a údržba
    const up = this.upkeep(st);
    if (up > 0) {
      if (b.treasury >= up) {
        b.treasury = Math.round((b.treasury - up) * 100) / 100;
        b.unpaid = 0;
        pub.push(`Výplaty a údržba: −${num(up)} zl.`);
      } else {
        b.unpaid = (b.unpaid ?? 0) + 1;
        if (b.unpaid >= 2) {
          b.morale = Math.max(0, b.morale - 1);
          pub.push(`Už ${b.unpaid}. týden nezbylo na výplaty (chybí ${num(up - b.treasury)} zl). Nálada služebnictva klesá.`);
        } else {
          pub.push(`Na výplaty tento týden nezbylo (chybí ${num(up - b.treasury)} zl). Služebnictvo počká, ale příště už bude reptat.`);
        }
      }
    }

    // 3) Příkazy
    let gold = 0;
    if (b.morale <= 0) {
      pub.push("Služebnictvo nepracuje, dokud se nezlepší nálada (zaplaťte výplaty, kaple, oslava).");
    } else {
      for (const f of st.facilities) {
        if (f.status !== "hotovo" || !f.order) continue;
        if (f.damaged) {
          pub.push(`${esc(f.name)}: opravuje se po útoku, tento týden nepracuje.`);
          f.damaged = 0;
          continue;
        }
        const o = FAC[f.type]?.orders.find((x) => x.id === f.order);
        if (!o) continue;
        const out = o.out;
        switch (out.kind) {
          case "gold": {
            const g = Math.round((await roll(out.formula)) * k.nasobek * 100) / 100;
            gold += g;
            pub.push(`${esc(f.name)} – ${esc(o.name)}: +${num(g)} zl.`);
            break;
          }
          case "item": {
            const q = typeof out.qty === "number" ? out.qty : await roll(out.qty);
            await this.produce(out, q);
            pub.push(`${esc(f.name)} – ${esc(o.name)}: ${q}× ${esc(out.czName)} do skladu.`);
            break;
          }
          case "defenders": {
            const n = await roll(out.formula);
            const before = b.defenders;
            b.defenders = Math.min(this.defenderCap(st), b.defenders + n);
            pub.push(`${esc(f.name)} – ${esc(o.name)}: obránců ${before} → ${b.defenders}.`);
            break;
          }
          case "morale":
            b.morale = Math.min(5, b.morale + 1);
            pub.push(`${esc(f.name)} – ${esc(o.name)}: nálada se zlepšila.`);
            break;
          case "inspire":
            await this.inspire();
            pub.push(`${esc(f.name)} – ${esc(o.name)}: všichni v družině mají hrdinskou inspiraci.`);
            break;
          case "intel":
            pub.push(`${esc(f.name)} – ${esc(o.name)}: přišly zvěsti (PJ vám je řekne).`);
            gm.push(`Zvěsti z ${esc(f.name)}: řekni hráčům jednu pravdivou zvěst. ${this.frontHint()}`);
            break;
          case "note":
            pub.push(`${esc(f.name)} – ${esc(o.name)}: hotovo.`);
            gm.push(`${esc(f.name)}: ${esc(out.text)}`);
            break;
        }
        if (!f.repeat) f.order = null;
      }
    }
    if (gold) b.treasury = Math.round((b.treasury + gold) * 100) / 100;

    // 4) Událost
    const d = await roll("1d100");
    const ev = EVENTS.find((e) => d <= e.max);
    let evText = esc(ev.text);
    switch (ev.id) {
      case "utok": {
        const dice = this.attackDice(st);
        const r = await new Roll(`${dice}d6`).evaluate();
        const ones = r.dice[0].results.filter((x) => x.result === 1).length;
        if (b.defenders > 0) {
          const lost = Math.min(b.defenders, ones);
          b.defenders -= lost;
          evText += ` Obránci útok odrazili${lost ? `, padli ${lost}` : " beze ztrát"} (${dice}k6, jedniček: ${ones}).`;
        } else {
          const built = st.facilities.filter((f) => f.status === "hotovo");
          const hit = built.length ? built[Math.floor(Math.random() * built.length)] : null;
          if (hit) hit.damaged = 1;
          evText += hit ? ` Základnu nikdo nebránil: ${esc(hit.name)} je poškozená a týden nepracuje.` : " Základnu nikdo nebránil, ale nebylo co poškodit.";
        }
        break;
      }
      case "nalez": {
        const g = (await roll("1d6")) * 10;
        b.treasury += g;
        evText += ` +${g} zl.`;
        break;
      }
      case "vydelek": {
        const g = (await roll("1d6")) * 5;
        b.treasury += g;
        evText += ` +${g} zl.`;
        break;
      }
      case "novacek":
        if (b.defenders < this.defenderCap(st)) {
          b.defenders += 1;
          evText += " Obránců +1.";
        } else evText += " (Na dalšího obránce už není místo.)";
        break;
      case "zlodeji":
        if (this.has(st, "noTheft")) evText += " Stráže zloděje chytily, nic nezmizelo.";
        else {
          const g = Math.min(b.treasury, (await roll("1d6")) * 5);
          b.treasury -= g;
          evText += g ? ` Zmizelo ${num(g)} zl.` : " Pokladna byla prázdná.";
        }
        break;
      case "spor":
        if (this.has(st, "moraleGuard")) evText += " Šenk nebo kaple spor urovnaly.";
        else {
          b.morale = Math.max(0, b.morale - 1);
          evText += " Nálada klesá.";
        }
        break;
      case "oslava":
        b.morale = Math.min(5, b.morale + 1);
        await this.inspire();
        break;
    }
    b.treasury = Math.round(b.treasury * 100) / 100;
    if (ev.id !== "klid") pub.push(`<em>Událost – ${esc(ev.name)}:</em> ${evText}`);

    // 5) Uložení a zprávy
    if (!manual) b.lastTurn = (b.lastTurn ?? now) + period();
    else b.lastTurn = now;
    const head = `${esc(b.name)} – týden ${b.turnNo} (${gameDate(now)})`;
    const summary = pub.length ? pub : ["Klidný týden, všechno běží."];
    this.log(st, `<strong>Týden ${b.turnNo}:</strong> ${summary.join(" ")}`);
    await this.save(st);
    if (gm.length) await GMNotes.add(`<strong>Základna, týden ${b.turnNo}:</strong> ${gm.join(" ")}`, b.turnNo);

    const stat = `Pokladna ${num(b.treasury)} zl · obránců ${b.defenders} · nálada ${MORALE[b.morale]}`;
    if (game.settings.get(MOD, "announce")) {
      await this.announce(`<h3>${head}</h3><ul>${summary.map((x) => `<li>${x}</li>`).join("")}</ul><p>${stat}</p>`);
    }
    if (gm.length || !game.settings.get(MOD, "announce")) {
      await ChatMessage.create({
        speaker: { alias: "Základna" },
        whisper: game.users.filter((u) => u.isGM).map((u) => u.id),
        content: `<h3>${head} – pro PJ</h3><ul>${[...gm, ...(game.settings.get(MOD, "announce") ? [] : summary)].map((x) => `<li>${x}</li>`).join("")}</ul><p>Hod na událost: ${d}. ${stat}</p>`
      });
    }
    await Journal.update();
  },

  async inspire() {
    for (const a of partyActors()) {
      if (foundry.utils.hasProperty(a, "system.attributes.inspiration")) await a.update({ "system.attributes.inspiration": true });
    }
  },

  frontHint() {
    try {
      const fr = game.settings.get("rise-upira-pj", "fronts") ?? [];
      const top = [...fr].sort((a, b) => b.value / b.max - a.value / a.max).slice(0, 2);
      if (!top.length) return "";
      return `Nejblíž k naplnění: ${top.map((c) => `${esc(c.name)} (${c.value}/${c.max})`).join(", ")}. Zvěst může naznačit, co se chystá.`;
    } catch (e) {
      return "";
    }
  },

  async announce(content) {
    await ChatMessage.create({ speaker: { alias: "Základna" }, content });
  },

  /* --- Hráč i PJ volají request(); PJ to provede, hráč pošle socket --- */

  async request(type, data = {}) {
    data.userId = game.user.id;
    data.userName = game.user.name;
    if (game.users.activeGM?.isSelf) return this.handle(type, data);
    if (!game.users.activeGM) return warn("Změny v základně potřebují přihlášeného PJ.");
    game.socket.emit(SOCKET, { type, data });
  },

  async handle(type, data) {
    const user = game.users.get(data.userId);
    const gmOnly = ["found", "demolish", "adjust", "turn", "realmFound", "unclaim", "terrain", "unblock", "role", "radjust", "rturn", "redraw"];
    if (gmOnly.includes(type) && !user?.isGM) return;
    Who.userId = data.userId ?? null;
    try {
      return await this._dispatch(type, data);
    } finally {
      Who.userId = null;
    }
  },

  async _dispatch(type, data) {
    const realmTypes = ["realmFound", "claim", "unclaim", "improve", "settle", "rbuild", "rturn", "radjust"];
    const out = await this._run(type, data);
    if (realmTypes.includes(type)) await Journal.update();
    return out;
  },

  async _run(type, data) {
    switch (type) {
      case "found": return this.found(data);
      case "build": return this.build(data);
      case "demolish": return this.demolish(data);
      case "order": return this.order(data);
      case "deposit": return this.deposit(data);
      case "withdraw": return this.withdraw(data);
      case "adjust": return this.adjust(data);
      case "turn": return this.runTurn({ manual: true });
      case "realmFound": return Realm.found(data);
      case "claim": return Realm.claim(data);
      case "unclaim": return Realm.unclaim(data);
      case "improve": return Realm.improve(data);
      case "terrain": return Realm.setTerrain(data);
      case "unblock": return Realm.unblock(data);
      case "settle": return Realm.foundSettlement(data);
      case "rbuild": return Realm.build(data);
      case "role": return Realm.setRole(data);
      case "queue": return Realm.queue(data);
      case "unqueue": return Realm.unqueue(data);
      case "radjust": return Realm.adjust(data);
      case "rturn": return Realm.runTurn({ manual: true });
      case "redraw": return Realm.redrawAll();
    }
  }
};

/* ------------------------------------------------------------------ */
/* Deník „Základna družiny“ (vidí hráči)                                */
/* ------------------------------------------------------------------ */

const Journal = {
  find() {
    return game.journal.find((j) => j.getFlag("world", "rupRole") === "zakladna");
  },
  async update() {
    if (!game.users.activeGM?.isSelf) return;
    const st = Base.state();
    if (!st.base) return;
    let j = this.find();
    if (!j) {
      j = await JournalEntry.create({
        name: "Základna družiny",
        ownership: { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER },
        flags: { world: { rupRole: "zakladna" } }
      });
    }
    const html = Views.overview(st, { journal: true }) + RealmViews.journal(st) + `<h2>Kronika</h2><ul>${(st.log ?? [])
      .filter((l) => !l.gm)
      .slice(0, 40)
      .map((l) => `<li>${gameDate(l.t)}: ${l.text}</li>`)
      .join("")}</ul>`;
    const p = j.pages.getName("Přehled");
    if (p) await p.update({ "text.content": html });
    else await j.createEmbeddedDocuments("JournalEntryPage", [{ name: "Přehled", type: "text", text: { content: html } }]);
  }
};

/* ------------------------------------------------------------------ */
/* Zobrazení                                                            */
/* ------------------------------------------------------------------ */

const Views = {
  overview(st, { journal = false } = {}) {
    const b = st.base;
    const rank = Base.rank(b);
    const k = Base.kraj(b);
    const next = (b.lastTurn ?? 0) + period();
    const rows = (st.facilities ?? [])
      .map((f) => {
        const def = FAC[f.type];
        const o = def?.orders.find((x) => x.id === f.order);
        const state = f.status === "stavba" ? `staví se, hotovo ${gameDate(f.readyAt)}` : f.damaged ? "poškozená" : "v provozu";
        return `<tr><td><i class="fa-solid ${def?.icon ?? "fa-house"}"></i> ${esc(f.name)}</td><td>${state}</td><td>${o ? esc(o.name) + (f.repeat ? " (opakovat)" : "") : "–"}</td></tr>`;
      })
      .join("");
    return `<h2>${esc(b.name)}</h2>
<p>${esc(rank.name)} v kraji <strong>${esc(k.nazev)}</strong>${b.place ? `, ${esc(b.place)}` : ""} · stavby ${(st.facilities ?? []).length}/${rank.slots}</p>
<p>Pokladna <strong>${num(b.treasury)} zl</strong> · obránců <strong>${b.defenders}</strong>/${Base.defenderCap(st)} · nálada <strong>${MORALE[b.morale]}</strong> · výplaty a údržba ${num(Base.upkeep(st))} zl týdně</p>
<p>Další tah základny: ${gameDate(next)}</p>
<table class="rup-table"><thead><tr><th>Stavba</th><th>Stav</th><th>Příkaz</th></tr></thead><tbody>${rows || `<tr><td colspan="3">Zatím žádné stavby.</td></tr>`}</tbody></table>`;
  }
};

/* ------------------------------------------------------------------ */
/* Okno                                                                 */
/* ------------------------------------------------------------------ */

const TABS = [
  ["prehled", "Přehled", "fa-house-flag"],
  ["stavby", "Stavby a příkazy", "fa-trowel-bricks"],
  ["pokladna", "Pokladna a sklad", "fa-coins"],
  ["kralovstvi", "Království", "fa-crown"],
  ["uzemi", "Území", "fa-map"],
  ["osady", "Osady", "fa-city"],
  ["kronika", "Kronika", "fa-scroll"]
];

class ZakladnaApp extends ApplicationV2 {
  static instance;
  page = "prehled";

  static DEFAULT_OPTIONS = {
    id: "rup-zakladna",
    classes: ["rup-panel", "rup-zakladna"],
    window: { title: "Panství družiny", icon: "fa-solid fa-house-flag", resizable: true },
    position: { width: 860, height: 700 },
    actions: {
      rupPage: ZakladnaApp.#onPage,
      found: ZakladnaApp.#onFound,
      build: ZakladnaApp.#onBuild,
      demolish: ZakladnaApp.#onDemolish,
      setOrder: ZakladnaApp.#onOrder,
      money: ZakladnaApp.#onMoney,
      adjust: ZakladnaApp.#onAdjust,
      turn: ZakladnaApp.#onTurn,
      saveBase: ZakladnaApp.#onSaveBase,
      openStore: ZakladnaApp.#onOpenStore,
      openJournal: ZakladnaApp.#onOpenJournal,
      realmFound: ZakladnaApp.#onRealmFound,
      realmClaim: ZakladnaApp.#onRealmClaim,
      realmUnclaim: ZakladnaApp.#onRealm,
      realmImprove: ZakladnaApp.#onRealmImprove,
      realmUnblock: ZakladnaApp.#onRealm,
      realmSettle: ZakladnaApp.#onRealmSettle,
      realmBuild: ZakladnaApp.#onRealmBuild,
      realmQueue: ZakladnaApp.#onRealmQueue,
      realmUnqueue: ZakladnaApp.#onRealm,
      realmTurn: ZakladnaApp.#onRealm,
      realmAdj: ZakladnaApp.#onRealmAdj,
      realmRedraw: ZakladnaApp.#onRealm,
      realmSave: ZakladnaApp.#onRealmSave
    }
  };

  static open() {
    this.instance ??= new ZakladnaApp();
    this.instance.render({ force: true });
    return this.instance;
  }

  async _renderHTML() {
    const st = Base.state();
    if (!st.base) return this._noBase();
    const nav = TABS.map(
      ([id, label, icon]) =>
        `<a class="rup-tab ${this.page === id ? "active" : ""}" data-action="rupPage" data-page="${id}"><i class="fa-solid ${icon}"></i> ${label}</a>`
    ).join("");
    let body = "";
    try {
      body = await this[`_page_${this.page}`](st);
    } catch (e) {
      console.error(MOD, e);
      body = `<p class="rup-err">Chyba: ${esc(e.message)}</p>`;
    }
    return `<nav class="rup-nav">${nav}</nav><section class="rup-body">${body}</section>`;
  }

  _replaceHTML(result, content) {
    content.innerHTML = result;
  }

  _onRender(context, options) {
    super._onRender?.(context, options);
    if (this._changeBound) return;
    this._changeBound = true;
    this.element.addEventListener("change", (ev) => {
      const el = ev.target.closest("[data-change]");
      if (!el) return;
      if (el.dataset.change === "realmRole") Base.request("role", { role: el.dataset.role, actorId: el.value });
      if (el.dataset.change === "realmTerrain") Base.request("terrain", { key: el.dataset.key, terrain: el.value });
    });
  }

  async _page_kralovstvi(st) {
    return RealmViews.page_kralovstvi(st, game.user.isGM);
  }
  async _page_uzemi(st) {
    return RealmViews.page_uzemi(st, game.user.isGM);
  }
  async _page_osady(st) {
    return RealmViews.page_osady(st, game.user.isGM);
  }

  _noBase() {
    if (!game.user.isGM) return `<section class="rup-body"><p>Družina zatím nemá vlastní základnu.</p></section>`;
    const opts = Object.entries(kraje())
      .map(([kod, k]) => `<option value="${esc(kod)}">${esc(k.nazev)} (×${k.nasobek})</option>`)
      .join("");
    return `<section class="rup-body"><h3>Založit základnu</h3>
<p class="rup-hint">Společné útočiště družiny: dům, hostinec, tvrz nebo statek. Roste s úrovní postav. Každý týden herního času proběhne tah: stavby pracují podle příkazů, platí se výplaty a hodí se na událost.</p>
<div class="rup-grid">
<label>Název <input type="text" name="name" placeholder="např. Mlýn u Brodu"></label>
<label>Kraj <select name="kraj">${opts}</select></label>
<label class="rup-wide">Místo <input type="text" name="place" placeholder="např. Emberwood, za kovárnou"></label>
</div>
<div class="rup-buttons"><button type="button" data-action="found"><i class="fa-solid fa-flag"></i> Založit</button></div></section>`;
  }

  async _page_prehled(st) {
    const gm = game.user.isGM;
    const b = st.base;
    let tools = "";
    if (gm) {
      const opts = Object.entries(kraje())
        .map(([kod, k]) => `<option value="${esc(kod)}" ${kod === b.kraj ? "selected" : ""}>${esc(k.nazev)} (×${k.nasobek})</option>`)
        .join("");
      const ropts = [`<option value="0">podle úrovně družiny</option>`, ...RANKS.map((r) => `<option value="${r.rank}" ${b.rankOverride === r.rank ? "selected" : ""}>${r.name}</option>`)].join("");
      tools = `<h3>Pro PJ</h3>
<div class="rup-buttons"><button type="button" data-action="turn"><i class="fa-solid fa-forward"></i> Tah základny teď</button>
<button type="button" data-action="adjust" data-k="defenders" data-v="1">Obránci +1</button><button type="button" data-action="adjust" data-k="defenders" data-v="-1">Obránci −1</button>
<button type="button" data-action="adjust" data-k="morale" data-v="1">Nálada +1</button><button type="button" data-action="adjust" data-k="morale" data-v="-1">Nálada −1</button></div>
<div class="rup-grid">
<label>Název <input type="text" name="bname" value="${esc(b.name)}"></label>
<label>Kraj <select name="bkraj">${opts}</select></label>
<label>Místo <input type="text" name="bplace" value="${esc(b.place)}"></label>
<label>Velikost <select name="brank">${ropts}</select></label>
</div>
<div class="rup-buttons"><button type="button" data-action="saveBase">Uložit</button></div>
<p class="rup-hint">Tah proběhne sám, když herní čas přejde přes další tah (${game.settings.get(MOD, "auto") ? "zapnuto" : "vypnuto"} v nastavení modulu). Po delší pauze proběhnou nejvýš 4 tahy najednou.</p>`;
    }
    const j = Journal.find();
    return `${Views.overview(st)}
<div class="rup-buttons">${j ? `<button type="button" data-action="openJournal"><i class="fa-solid fa-book"></i> Deník základny</button>` : ""}
<button type="button" data-action="openStore"><i class="fa-solid fa-box-open"></i> Sklad</button></div>${tools}`;
  }

  async _page_stavby(st) {
    const rank = Base.rank(st.base);
    const k = Base.kraj(st.base);
    const mine = (st.facilities ?? [])
      .map((f) => {
        const def = FAC[f.type];
        const opts = [`<option value="">– bez příkazu –</option>`, ...(def?.orders ?? []).map((o) => `<option value="${o.id}" ${o.id === f.order ? "selected" : ""}>${esc(o.name)}</option>`)].join("");
        const status = f.status === "stavba" ? `<em>staví se do ${gameDate(f.readyAt)}</em>` : f.damaged ? "<em>poškozená</em>" : "";
        return `<div class="rup-recipe"><div class="rup-row"><strong><i class="fa-solid ${def?.icon}"></i> ${esc(f.name)}</strong> ${status}
${game.user.isGM ? `<button type="button" data-action="demolish" data-id="${f.id}" style="width:auto" data-tooltip="Zrušit stavbu"><i class="fa-solid fa-trash"></i></button>` : ""}</div>
<p class="rup-hint">${esc(def?.text)}</p>
${def?.orders.length ? `<div class="rup-form"><label>Příkaz <select data-fac="${f.id}" name="order">${opts}</select></label>
<label><input type="checkbox" data-fac="${f.id}" name="repeat" ${f.repeat ? "checked" : ""}> opakovat každý týden</label>
<button type="button" data-action="setOrder" data-id="${f.id}" style="width:auto">Nastavit</button></div>` : ""}</div>`;
      })
      .join("");
    const free = rank.slots - (st.facilities ?? []).length;
    const catalog = FACILITIES.map((f) => {
      const cost = Base.buildCost(st, f.id);
      const lock = f.rank > rank.rank ? `od velikosti ${RANKS[f.rank - 1].name}` : "";
      const can = !lock && free > 0 && st.base.treasury >= cost;
      return `<tr class="${lock ? "rup-unknown" : ""}"><td><i class="fa-solid ${f.icon}"></i> ${esc(f.name)}</td><td class="rup-num">${num(cost)} zl</td><td class="rup-num">${f.days} dní</td><td class="rup-num">${num(f.upkeep * k.nasobek)} zl</td>
<td>${lock || `<button type="button" data-action="build" data-type="${f.id}" ${can ? "" : "disabled"} style="width:auto">Postavit</button>`}</td></tr>
<tr class="${lock ? "rup-unknown" : ""}"><td colspan="5" class="rup-hint">${esc(f.text)}${f.orders.length ? ` Příkazy: ${f.orders.map((o) => esc(o.name)).join(", ")}.` : ""}</td></tr>`;
    }).join("");
    return `<h3>Stavby základny (${(st.facilities ?? []).length}/${rank.slots})</h3>${mine || "<p>Zatím žádné.</p>"}
<h3>Postavit (platí se z pokladny základny, ceny ×${k.nasobek} podle kraje)</h3>
<table class="rup-table"><thead><tr><th>Stavba</th><th>Cena</th><th>Doba</th><th>Údržba/týden</th><th></th></tr></thead><tbody>${catalog}</tbody></table>`;
  }

  async _page_pokladna(st) {
    const mine = partyActors().filter((a) => a.isOwner);
    const opts = mine.map((a) => `<option value="${a.id}">${esc(a.name)} (${num(purseCp(a) / 100)} zl)</option>`).join("");
    const store = game.actors.get(st.base.storeId);
    const items = store
      ? store.items.map((i) => `<li>${esc(i.name)} ×${Number(i.system.quantity) || 1}</li>`).join("")
      : "";
    return `<p>V pokladně základny: <strong>${num(st.base.treasury)} zl</strong></p>
${mine.length ? `<div class="rup-form"><label>Postava <select name="actor">${opts}</select></label>
<label>Částka (zl) <input type="number" name="gp" min="0" step="1" value="10" style="width:80px"></label>
<button type="button" data-action="money" data-dir="in" style="width:auto"><i class="fa-solid fa-arrow-right-to-bracket"></i> Vložit</button>
<button type="button" data-action="money" data-dir="out" style="width:auto"><i class="fa-solid fa-arrow-right-from-bracket"></i> Vybrat</button></div>` : ""}
${game.user.isGM ? `<div class="rup-buttons"><button type="button" data-action="adjust" data-k="treasury" data-v="10">PJ: +10 zl</button><button type="button" data-action="adjust" data-k="treasury" data-v="100">PJ: +100 zl</button><button type="button" data-action="adjust" data-k="treasury" data-v="-10">PJ: −10 zl</button></div>` : ""}
<h3>Sklad základny</h3><ul>${items || "<li>Prázdný.</li>"}</ul>
<p class="rup-hint">Předměty si vezmete tak, že otevřete Sklad a přetáhnete je na svou postavu.</p>
<div class="rup-buttons"><button type="button" data-action="openStore"><i class="fa-solid fa-box-open"></i> Otevřít sklad</button></div>`;
  }

  async _page_kronika(st) {
    const gm = game.user.isGM;
    const rows = [...(st.log ?? []).filter((l) => !l.gm), ...(gm ? GMNotes.list() : [])]
      .sort((a, b) => b.t - a.t)
      .map((l) => `<li class="${l.gm ? "rup-warn" : ""}">${gameDate(l.t)}: ${l.text}</li>`)
      .join("");
    return `<ul>${rows || "<li>Zatím nic.</li>"}</ul>${gm ? `<p class="rup-hint">Oranžové řádky vidíš jen ty.</p>` : ""}`;
  }

  /* --- Akce --- */

  static #onPage(ev, el) {
    this.page = el.dataset.page;
    this.render();
  }
  static #val(app, name) {
    return app.element.querySelector(`[name="${name}"]`)?.value ?? "";
  }
  static async #onFound() {
    await Base.request("found", { name: ZakladnaApp.#val(this, "name").trim(), kraj: ZakladnaApp.#val(this, "kraj"), place: ZakladnaApp.#val(this, "place").trim() });
  }
  static async #onBuild(ev, el) {
    const f = FAC[el.dataset.type];
    const ok = await foundry.applications.api.DialogV2.confirm({
      window: { title: "Postavit" },
      content: `<p>Postavit <strong>${esc(f.name)}</strong> za ${num(Base.buildCost(Base.state(), f.id))} zl z pokladny základny?</p>`
    });
    if (ok) await Base.request("build", { type: f.id });
  }
  static async #onDemolish(ev, el) {
    const ok = await foundry.applications.api.DialogV2.confirm({ window: { title: "Zrušit stavbu" }, content: "<p>Opravdu zrušit tuto stavbu? Peníze se nevrací.</p>" });
    if (ok) await Base.request("demolish", { id: el.dataset.id });
  }
  static async #onOrder(ev, el) {
    const id = el.dataset.id;
    const order = this.element.querySelector(`select[data-fac="${id}"]`)?.value ?? "";
    const repeat = this.element.querySelector(`input[data-fac="${id}"]`)?.checked ?? true;
    await Base.request("order", { id, order, repeat });
  }
  static async #onMoney(ev, el) {
    const actorId = ZakladnaApp.#val(this, "actor");
    const gp = Number(ZakladnaApp.#val(this, "gp"));
    await Base.request(el.dataset.dir === "in" ? "deposit" : "withdraw", { actorId, gp });
  }
  static async #onAdjust(ev, el) {
    await Base.request("adjust", { [el.dataset.k]: Number(el.dataset.v) });
  }
  static async #onTurn() {
    await Base.request("turn");
  }
  static async #onSaveBase() {
    await Base.request("adjust", {
      name: ZakladnaApp.#val(this, "bname").trim() || "Základna družiny",
      kraj: ZakladnaApp.#val(this, "bkraj"),
      place: ZakladnaApp.#val(this, "bplace").trim(),
      rankOverride: Number(ZakladnaApp.#val(this, "brank"))
    });
  }
  static #onOpenStore() {
    const st = Base.state();
    game.actors.get(st.base?.storeId)?.sheet.render(true);
  }
  static #onOpenJournal() {
    Journal.find()?.sheet.render(true);
  }
  static #q(app, sel) {
    return app.element.querySelector(sel);
  }
  static async #onRealm(ev, el) {
    const map = { realmUnclaim: "unclaim", realmUnblock: "unblock", realmUnqueue: "unqueue", realmTurn: "rturn", realmRedraw: "redraw" };
    const type = map[el.dataset.action];
    if (type === "unclaim") {
      const ok = await foundry.applications.api.DialogV2.confirm({ window: { title: "Odebrat hex" }, content: "<p>Odebrat hex z panství (i s osadou)?</p>" });
      if (!ok) return;
    }
    await Base.request(type, { key: el.dataset.key, id: el.dataset.id });
  }
  static async #onRealmFound() {
    const t = RealmViews.partyToken();
    if (!t) return warn("Vyber token družiny na mapě.");
    await Base.request("realmFound", { ...t, name: ZakladnaApp.#val(this, "rname").trim(), capital: ZakladnaApp.#val(this, "rcapital").trim(), terrain: ZakladnaApp.#val(this, "rterrain") });
  }
  static async #onRealmClaim() {
    const t = RealmViews.partyToken();
    if (!t) return warn("Vyber token družiny na mapě.");
    await Base.request("claim", { ...t, terrain: ZakladnaApp.#val(this, "cterrain") });
  }
  static async #onRealmImprove(ev, el) {
    const key = el.dataset.key;
    const imp = ZakladnaApp.#q(this, `select[name="imp"][data-key="${key}"]`)?.value;
    if (imp) await Base.request("improve", { key, imp });
  }
  static async #onRealmSettle(ev, el) {
    const key = el.dataset.key;
    const name = ZakladnaApp.#q(this, `input[name="sname"][data-key="${key}"]`)?.value?.trim();
    if (!name) return warn("Napište název osady.");
    await Base.request("settle", { key, name });
  }
  static async #onRealmBuild(ev, el) {
    const sid = el.dataset.sid;
    const type = ZakladnaApp.#q(this, `select[name="bld"][data-sid="${sid}"]`)?.value;
    if (type) await Base.request("rbuild", { settlementId: sid, type });
  }
  static async #onRealmQueue() {
    await Base.request("queue", { act: ZakladnaApp.#val(this, "ract"), factionId: ZakladnaApp.#val(this, "rfaction") });
  }
  static async #onRealmAdj(ev, el) {
    if (el.dataset.k === "res") await Base.request("radjust", { res: { [el.dataset.r]: Number(el.dataset.v) } });
    else await Base.request("radjust", { [el.dataset.k]: Number(el.dataset.v) });
  }
  static async #onRealmSave() {
    await Base.request("radjust", { name: ZakladnaApp.#val(this, "rname2").trim(), color: ZakladnaApp.#val(this, "rcolor") });
  }
}

/* ------------------------------------------------------------------ */
/* Registrace                                                           */
/* ------------------------------------------------------------------ */

Hooks.once("init", () => {
  game.settings.register(MOD, "state", {
    scope: "world",
    config: false,
    type: Object,
    default: {},
    onChange: () => ZakladnaApp.instance?.rendered && ZakladnaApp.instance.render()
  });
  game.settings.register(MOD, "auto", {
    name: "Tahy základny samy",
    hint: "Když herní čas přejde přes další tah základny, tah proběhne sám (nejvýš 4 najednou).",
    scope: "world",
    config: true,
    type: Boolean,
    default: true
  });
  game.settings.register(MOD, "turnDays", {
    name: "Délka tahu základny (dny)",
    scope: "world",
    config: true,
    type: Number,
    default: 7
  });
  game.settings.register(MOD, "realmDays", {
    name: "Délka tahu království (dny)",
    scope: "world",
    config: true,
    type: Number,
    default: 30
  });
  game.settings.register(MOD, "announce", {
    name: "Oznamovat tahy hráčům",
    hint: "Shrnutí tahu se pošle do chatu všem. Poznámky jen pro PJ jdou vždy šeptem.",
    scope: "world",
    config: true,
    type: Boolean,
    default: true
  });
});

Hooks.on("getSceneControlButtons", (controls) => {
  const tokens = controls.tokens;
  if (!tokens?.tools) return;
  tokens.tools.rupZakladna = {
    name: "rupZakladna",
    title: "Panství a základna družiny",
    icon: "fa-solid fa-house-flag",
    order: Object.keys(tokens.tools).length + 1,
    button: true,
    visible: true,
    onChange: () => ZakladnaApp.open()
  };
});

let turnBusy = false;
Hooks.on("updateWorldTime", async (worldTime, dt) => {
  if (!game.users.activeGM?.isSelf || turnBusy || !(dt > 0)) return;
  if (!game.settings.get(MOD, "auto")) return;
  const st0 = Base.state();
  if (!st0.base) return;
  const due = Math.floor((worldTime - (st0.base.lastTurn ?? worldTime)) / period());
  const rdue = st0.realm ? Math.floor((worldTime - (st0.realm.lastTurn ?? worldTime)) / Realm.period()) : 0;
  if (due < 1 && rdue < 1) return;
  turnBusy = true;
  try {
    const runs = Math.min(Math.max(due, 0), 4);
    for (let i = 0; i < runs; i++) {
      try {
        await Base.runTurn();
      } catch (e) {
        console.error(MOD, e);
      }
    }
    const rruns = Math.min(Math.max(rdue, 0), 2);
    for (let i = 0; i < rruns; i++) {
      try {
        await Realm.runTurn();
      } catch (e) {
        console.error(MOD, e);
      }
    }
    const st = Base.state();
    if (due > runs) st.base.lastTurn += (due - runs) * period();
    if (rdue > rruns) st.realm.lastTurn += (rdue - rruns) * Realm.period();
    if (due > runs || rdue > rruns) await Base.save(st);
    if (rruns) await Journal.update();
  } catch (e) {
    console.error(MOD, e);
  } finally {
    turnBusy = false;
  }
});

Hooks.once("ready", () => {
  game.modules.get(MOD).api = { open: () => ZakladnaApp.open(), Base, Realm, Journal, GMNotes, FACILITIES, EVENTS };
  game.socket.on(SOCKET, async (msg) => {
    if (msg?.type === "warn") {
      if (msg.to === game.user.id) ui.notifications.warn(msg.text);
      return;
    }
    if (!game.users.activeGM?.isSelf || !msg?.type) return;
    try {
      await Base.handle(msg.type, msg.data ?? {});
    } catch (e) {
      console.error(MOD, e);
    }
  });
});

export { Base, Realm, ZakladnaApp };
