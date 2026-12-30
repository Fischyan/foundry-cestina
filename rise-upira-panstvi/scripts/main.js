// Říše upíra – Panství a frakce (Foundry v14, dnd5e 6.x)
// Okno se záložkami Stůl, Frakce, Panství, Kronika a PJ. Vzhled inspirovaný modulem Ultimate Kingdom Manager (MIT).
// Společná základna družiny: stavby, příkazy, týdenní tahy, události, pokladna a sklad.
// Data: world setting "rise-upira-panstvi.state". Změny dělá jen aktivní PJ; hráči posílají žádosti přes socket.
import { RANKS, SIDLA, FACILITIES, EVENTS, MORALE, JEDNOU } from "./data.js";
import { MOD, SOCKET, Who, warn, esc, num, daySeconds, period, gameDate, partyActors, roll, purseCp, changeMoney, kraje, GMNotes, napovedaSveta } from "./util.js";
import { Realm, RealmViews } from "./realm.js";
import { Frakce } from "./frakce.js";
import * as Okno from "./frakce-okno.js";
import * as Cech from "./spolek-okno.js";
import { renderPanorama } from "./panorama.js";
import { STUPNE_CECHU, stupenCechu } from "./spolek.js";
import { ukazka } from "./ukazka.js";

const { ApplicationV2 } = foundry.applications.api;

const FAC = Object.fromEntries(FACILITIES.map((f) => [f.id, f]));
const jednou = (o) => JEDNOU.includes(o?.out.kind);
/** Co dělá nová stavba, než jí někdo dá příkaz. Stráže se samy nenabírají, protože stojí peníze. */
const prvniPrikaz = (type) => FAC[type]?.orders.find((o) => !jednou(o))?.id ?? null;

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
  /** Druh sídla dá první stavbu hned, výhoda cechu dá jednu další zdarma. */
  zdarma(st) {
    return Frakce.maVyhodu("dum") && !st.base?.cechStavba;
  },
  buildCost(st, type) {
    if (this.zdarma(st)) return 0;
    return Math.round((FAC[type]?.cost ?? 0) * this.kraj(st.base).nasobek);
  },
  log(st, text, gm = false) {
    st.log ??= [];
    st.log.unshift({ t: game.time.worldTime, turn: st.base?.turnNo ?? 0, text, gm });
    st.log = st.log.slice(0, 200);
  },

  /* --- Akce (volá je jen aktivní PJ; hráči přes socket) --- */

  async found({ name, kraj, place, druh }) {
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
      rankOverride: 0,
      druh: SIDLA[druh] ? druh : null
    };
    st.facilities = SIDLA[druh] ? [this.stavba(SIDLA[druh].stavba, "hotovo")] : [];
    this.log(st, `Družina založila základnu ${st.base.name}${place ? ` (${place})` : ""}.`);
    await this.save(st);
    await this.announce(`<p><strong>${esc(st.base.name)}</strong>: družina má vlastní základnu${place ? ` – ${esc(place)}` : ""}.</p>`);
    await Journal.update();
  },

  /** Zruší základnu i území, jako by nikdy nevznikly. Sklad s věcmi zůstává. */
  async zrusit() {
    const st = this.state();
    if (!st.base) return;
    const jmeno = st.realm?.name ?? st.base.name;
    for (const h of st.realm?.hexes ?? []) {
      const sc = game.scenes.get(h.sceneId);
      if (h.drawingId && sc?.drawings?.get(h.drawingId)) await sc.deleteEmbeddedDocuments("Drawing", [h.drawingId]);
    }
    this.log(st, `Založení se zrušilo: ${esc(jmeno)}.`);
    await this.save({ log: st.log });
    const p = Journal.find()?.pages.getName("Přehled");
    if (p) await p.update({ "text.content": "<p>Družina teď žádnou základnu nemá.</p>" });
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

  stavba(type, status, readyAt = game.time.worldTime) {
    const f = FAC[type];
    return { id: foundry.utils.randomID(), type, name: f.name, status, readyAt, order: status === "hotovo" ? prvniPrikaz(type) : null, repeat: true, damaged: 0 };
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
    if (this.zdarma(st)) st.base.cechStavba = true;
    st.facilities.push(this.stavba(type, "stavba", game.time.worldTime + f.days * daySeconds()));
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
    if (order !== undefined) {
      f.order = o ? o.id : null;
      delete f.receno;
    }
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
      const e = idx.find((x) => [x.name, x.originalName, x.flags?.babele?.originalName].includes(out.name)) ?? idx.find((x) => x.name === out.czName);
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
        f.order ??= prvniPrikaz(f.type);
        if (FAC[f.type]?.pj) gm.push(`${esc(f.name)}: ${esc(FAC[f.type].pj)}`);
        pub.push(`Dokončena stavba: <strong>${esc(f.name)}</strong>.`);
      }
    }

    // 2) Výplaty a údržba
    const up = this.upkeep(st);
    if (up > 0) {
      if (b.treasury >= up) {
        b.treasury = Math.round((b.treasury - up) * 100) / 100;
        b.unpaid = 0;
        // Rozpad není past: po vyplacené mzdě se lidé vrátí k práci.
        if (b.morale <= 0) {
          b.morale = 1;
          pub.push("Služebnictvo dostalo zaplaceno a vrací se k práci.");
        }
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

    // 3) Opravy po útoku (i bez příkazu) a příkazy
    let gold = 0;
    const opravene = new Set();
    for (const f of st.facilities) {
      if (f.status !== "hotovo" || !f.damaged) continue;
      f.damaged = 0;
      opravene.add(f.id);
      pub.push(`${esc(f.name)}: opravuje se po útoku, tento týden nepracuje.`);
    }
    if (b.morale <= 0) {
      pub.push("Služebnictvo nepracuje, dokud se nezlepší nálada (zaplaťte výplaty, kaple, oslava).");
    } else {
      for (const f of st.facilities) {
        if (f.status !== "hotovo" || !f.order) continue;
        if (opravene.has(f.id)) continue;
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
            const before = b.defenders;
            if (before >= this.defenderCap(st)) {
              pub.push(`${esc(f.name)} – ${esc(o.name)}: na další obránce už není místo.`);
              break;
            }
            const n = await roll(out.formula);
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
            // Stejná připomínka nechodí každý týden, jen po zadání příkazu.
            if (f.receno === o.id) break;
            f.receno = o.id;
            pub.push(`${esc(f.name)} – ${esc(o.name)}: práce běží, co přináší, ví PJ.`);
            gm.push(`${esc(f.name)}: ${esc(out.text)}`);
            break;
        }
        if (!f.repeat || jednou(o)) f.order = null;
      }
    }
    if (gold) b.treasury = Math.round((b.treasury + gold) * 100) / 100;

    // 4) Událost
    const d = await roll("1d100");
    const ev = EVENTS.find((e) => d <= e.max);
    let evText = esc(ev.text);
    switch (ev.id) {
      case "utok":
      case "zlodeji":
        if (ev.id === "zlodeji" && this.has(st, "noTheft")) {
          evText += " Stráže zloděje chytily, nic nezmizelo.";
          break;
        }
        // Zlá zpráva není trest za smůlu: jak to dopadne, řekne PJ.
        (b.ceka ??= []).push({ id: foundry.utils.randomID(), co: ev.id, t: now });
        evText += " Jak to dopadne, se teprve ukáže.";
        gm.push(`${esc(ev.name)} čeká na tebe v záložce Frakce, na Stole.`);
        break;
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
    if (ev.pj) gm.push(`${esc(ev.name)}: ${esc(ev.pj)}`);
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

  /** Útok nebo zloději: PJ řekne, jestli to družina odvrátila, nebo to zaplatí. */
  async udalost({ id, plati }) {
    const st = this.state();
    const b = st.base;
    const u = b?.ceka?.find((x) => x.id === id);
    if (!u) return;
    b.ceka = b.ceka.filter((x) => x !== u);
    let text = u.co === "utok" ? "Útok na základnu družina odvrátila." : "Zloděje družina chytila.";
    if (plati && u.co === "utok") {
      const dice = this.attackDice(st);
      const r = await new Roll(`${dice}d6`).evaluate();
      const ones = r.dice[0].results.filter((x) => x.result === 1).length;
      if (b.defenders > 0) {
        const lost = Math.min(b.defenders, ones);
        b.defenders -= lost;
        text = `Obránci útok odrazili${lost ? `, padli ${lost}` : " beze ztrát"} (${dice}k6, jedniček: ${ones}).`;
      } else {
        const built = st.facilities.filter((f) => f.status === "hotovo");
        const hit = built.length ? built[Math.floor(Math.random() * built.length)] : null;
        if (hit) hit.damaged = 1;
        text = `Základnu při útoku nikdo nebránil${hit ? `: ${esc(hit.name)} je poškozená a týden nepracuje` : ", ale nebylo co poškodit"}.`;
      }
    } else if (plati) {
      const g = Math.min(b.treasury, (await roll("1d6")) * 5);
      b.treasury = Math.round((b.treasury - g) * 100) / 100;
      text = g ? `Zloději odnesli z pokladny ${num(g)} zl.` : "Zloději našli jen prázdnou pokladnu.";
    }
    this.log(st, text);
    await this.save(st);
    await this.announce(`<p><strong>${esc(b.name)}:</strong> ${text}</p>`);
    await Journal.update();
  },

  async inspire() {
    for (const a of partyActors()) {
      if (foundry.utils.hasProperty(a, "system.attributes.inspiration")) await a.update({ "system.attributes.inspiration": true });
    }
  },

  frontHint: napovedaSveta,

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

  /** Změny jdou jedna po druhé. Každá čte celý stav a zapisuje ho zpátky, dvě najednou by se přepsaly. */
  _rada: Promise.resolve(),
  poRade(fn) {
    const beh = this._rada.then(fn);
    this._rada = beh.catch(() => {});
    return beh;
  },
  handle(type, data) {
    return this.poRade(() => this._handle(type, data));
  },
  async _handle(type, data) {
    const user = game.users.get(data.userId);
    const gmOnly = ["found", "zrusit", "demolish", "adjust", "turn", "udalost", "realmFound", "unclaim", "terrain", "unblock", "role", "radjust", "rturn", "redraw"];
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
      case "zrusit": return this.zrusit();
      case "build": return this.build(data);
      case "demolish": return this.demolish(data);
      case "order": return this.order(data);
      case "deposit": return this.deposit(data);
      case "withdraw": return this.withdraw(data);
      case "adjust": return this.adjust(data);
      case "udalost": return this.udalost(data);
      case "turn": return this.runTurn({ manual: true });
      case "realmFound": return Realm.found(data);
      case "claim": return Realm.claim({ ...data, free: false, settlement: null }); // zdarma jen při vyhlášení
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
        const state = f.status === "stavba" ? `staví se, hotovo s tahem po ${gameDate(f.readyAt)}` : f.damaged ? "poškozená" : "v provozu";
        return `<tr><td><i class="fa-solid ${def?.icon ?? "fa-house"}"></i> ${esc(f.name)}</td><td>${state}</td><td>${o ? esc(o.name) + (f.repeat && !jednou(o) ? " (opakovat)" : "") : "–"}</td></tr>`;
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

const PODSTRANY = [
  ["prehled", "Přehled", "fa-house-flag"],
  ["stavby", "Stavby", "fa-trowel-bricks"],
  ["pokladna", "Pokladna", "fa-coins"],
  ["kralovstvi", "Vláda", "fa-crown"],
  ["osady", "Osady", "fa-city"],
  ["uzemi", "Území", "fa-map"]
];

class ZakladnaApp extends ApplicationV2 {
  static instance;
  page = "stul";
  sub = "prehled";
  /** Jen pro PJ: ukázat okno tak, jak ho vidí hráči. */
  ocimaHracu = false;
  /** Jen pro PJ: vymyšlené panství na prohlédnutí, nikam se neukládá. */
  ukazka = false;
  ui = { filtr: "vse", nova: "", novaKarta: "", otevrene: new Set() };

  static DEFAULT_OPTIONS = {
    id: "rup-rise",
    classes: ["rup-rise"],
    window: { title: "Říše upíra", icon: "fa-solid fa-chess-rook", resizable: true },
    position: { width: 880, height: 760 },
    actions: {
      ...Okno.akce,
      ...Cech.akce,
      rupPage: ZakladnaApp.#onPage,
      rupSub: ZakladnaApp.#onSub,
      rupOci: ZakladnaApp.#onOci,
      rupUkazka: ZakladnaApp.#onUkazka,
      rupPanel: () => game.modules.get("rise-upira-pj")?.api?.open?.(),
      found: ZakladnaApp.#onFound,
      zrusit: ZakladnaApp.#onZrusit,
      build: ZakladnaApp.#onBuild,
      demolish: ZakladnaApp.#onDemolish,
      money: ZakladnaApp.#onMoney,
      adjust: ZakladnaApp.#onAdjust,
      turn: ZakladnaApp.#onTurn,
      baseUdalost: (ev, el) => Base.request("udalost", { id: el.dataset.id, plati: el.dataset.plati === "1" }),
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

  /** PJ má všechno v PJ panelu, hráči (a PJ bez panelu) v tomhle okně. */
  static open(page) {
    const panel = panelPJ();
    if (panel) return panel.openTab("frakce", Vlozene.strana(page));
    return this.okno({ ...(page ? { page } : {}) });
  }
  static okno(stav = {}) {
    this.instance ??= new ZakladnaApp();
    Object.assign(this.instance, stav);
    this.instance.render({ force: true });
    return this.instance;
  }
  static obnov() {
    if (this.instance?.rendered) this.instance.render();
    Vlozene.obnov();
  }

  get pj() {
    return game.user.isGM && !this.ocimaHracu;
  }

  async _renderHTML() {
    const pj = this.pj;
    const st = this.ukazka ? ukazka() : Base.state();
    const D = Frakce.pohled(pj);
    const cekaPJ = pj ? Okno.ceka(D) + (this.ukazka ? 0 : (st.base?.ceka?.length ?? 0)) : 0;
    const zalozky = [
      ["stul", "Stůl", D.karty.length],
      ["frakce", "Frakce", 0],
      ...(pj || D.spolek || D.spolekNabidka ? [["cech", "Náš cech", Cech.pocet(D)]] : []),
      ...(st.base ? [["panstvi", "Panství", 0]] : []),
      ["kronika", "Kronika", 0],
      ...(pj ? [["pj", "PJ", cekaPJ]] : [])
    ];
    // Ukázka je vymyšlené panství. Ostatní záložky by z ní měnily skutečnou hru.
    if (this.ukazka) zalozky.splice(0, zalozky.length, ["panstvi", "Panství", 0]);
    if (!zalozky.some(([id]) => id === this.page)) this.page = zalozky[0][0];
    const nav = zalozky
      .map(([id, t, n]) => `<button type="button" class="rise-zalozka ${this.page === id ? "vybrana" : ""}" data-action="rupPage" data-page="${id}" ${this.page === id ? 'aria-current="page"' : ""}>${t}${n ? ` <b>${n}</b>` : ""}</button>`)
      .join("");
    let body = "";
    try {
      if (this.page === "stul") body = Okno.stul(D, pj);
      else if (this.page === "frakce") body = Okno.frakce(D, pj, this.ui);
      else if (this.page === "cech") body = Cech.cech(D, pj, this.ui);
      else if (this.page === "kronika") body = Okno.kronika(D, pj, [...(st.log ?? []).filter((l) => !l.gm), ...(pj ? GMNotes.list() : [])]);
      else if (this.page === "pj") body = cekaZakladna(st) + Okno.pjStrana(D, this.ui) + this._pjPanstvi(st);
      else body = await this._panstvi(st);
    } catch (e) {
      console.error(MOD, e);
      body = `<p class="rise-pozor">Chyba: ${esc(e.message)}</p>`;
    }
    return `${this._hlavicka(st, D, pj)}<nav class="rise-nav">${nav}</nav>
${this.ocimaHracu ? `<p class="rise-pruh">Takhle to vidí hráči. <button type="button" data-action="rupOci">Zpět do pohledu PJ</button></p>` : ""}
${this.ukazka ? `<p class="rise-pruh">Ukázka vymyšleného panství. Nic se neukládá. <button type="button" data-action="rupUkazka">Ukončit ukázku</button></p>` : ""}
<section class="rise-obsah" data-page="${this.page}">${body}</section>`;
  }

  /** Barevná hlavička: znak, jméno, den, co čeká; s panstvím i území, pokladna a neklid. */
  _hlavicka(st, D, pj) {
    const R = st.realm;
    const skupina = game.actors.find((a) => a.type === "group" && !a.getFlag(MOD, "store"));
    const jmeno = R?.name ?? st.base?.name ?? D.spolek?.jmeno ?? "Říše upíra";
    const u = (t, v) => `<span><b>${t}</b> ${v}</span>`;
    const lhuty = D.karty.filter((k) => k.stav === "stul").map((k) => Math.max(0, Math.ceil((k.do - game.time.worldTime) / daySeconds())));
    const udaje = [u("Den", gameDate()), u("Na stole", D.karty.length), lhuty.length ? u("Nejbližší lhůta", `${Math.min(...lhuty)} d.`) : ""];
    if (R) udaje.unshift(u("Velikost", R.hexes.length), u("Pokladna", `${num(st.base.treasury)} zl`), u("Neklid", R.unrest));
    else if (st.base) udaje.unshift(u("Pokladna", `${num(st.base.treasury)} zl`));
    const fr = pj ? Okno.fronty(D) : [];
    const obr = D.spolek && !this.ukazka ? Cech.erbCechu(D.spolek, "") : skupina?.img && !/mystery-man|\.(webm|mp4)$/i.test(skupina.img) ? `<img src="${esc(skupina.img)}" alt="">` : `<i class="fa-solid fa-chess-rook"></i>`;
    return `<header class="rise-hlava"><div class="rise-erb">${obr}</div><div class="rise-udaje"><h1>${esc(jmeno)}</h1><p>${udaje.join("")}</p>
${fr.length ? `<div class="rise-pruhy">${fr.map((c) => `<span><b>${esc(c.name)}</b><i><em style="width:${Math.min(100, (c.value / c.max) * 100)}%"></em></i>${c.value}/${c.max}</span>`).join("")}</div>` : ""}</div>
${game.user.isGM && !this.ocimaHracu ? `<button type="button" class="rise-oko" data-action="rupOci"><i class="fa-solid fa-eye"></i> Jak to vidí hráči</button>` : ""}
<div class="rise-uroven"><small>Úroveň</small>${Math.floor(Base.avgLevel())}</div></header>`;
  }

  async _panstvi(st) {
    const strany = PODSTRANY.filter(([id]) => st.realm || !["osady", "uzemi"].includes(id));
    if (!strany.some(([id]) => id === this.sub)) this.sub = "prehled";
    const pod = strany.map(([id, t, i]) => `<button type="button" class="${this.sub === id ? "vybrane" : ""}" data-action="rupSub" data-sub="${id}"><i class="fa-solid ${i}"></i> ${t}</button>`).join("");
    const telo = await this[`_page_${this.sub}`](st);
    return `<div class="rise-lista">${pod}</div><div ${this.ukazka ? "inert" : ""}>${telo}</div>`;
  }

  /** Panství, dokud ho družina nemá: co to je, ukázka a založení. Vidí jen PJ. */
  _pjPanstvi(st) {
    if (st.base) return "";
    return `<h2>Vlastní panství družiny</h2>
<p>Nejdřív družina získá základnu: dům, hostinec, tvrz nebo statek. Stavby vydělávají a dávají výhody. Když si pak zabere i okolní půdu, vznikne z ní panství s osadami.</p>
<p class="rise-mala">V kampani se s ním počítá po Drakkenheimu. Hráči o něm zatím nic nevidí.</p>
<div class="rise-tl"><button type="button" data-action="rupUkazka"><i class="fa-solid fa-eye"></i> Prohlédnout ukázku</button></div>
<div class="rise-ram"><h3>Založit základnu</h3>${this._noBase()}</div>`;
  }

  _replaceHTML(result, content) {
    const y = content.querySelector(".rise-obsah")?.scrollTop ?? 0;
    const strana = `${this.page}/${this.sub}`;
    const klic = (x) => JSON.stringify([x.name, { ...x.dataset }]);
    const pole = ":is(input, select, textarea)[name]";
    const psane = this._strana === strana ? new Map([...content.querySelectorAll(pole)].filter((x) => x._rupPsane).map((x) => [klic(x), x.type === "checkbox" ? x.checked : x.value])) : new Map();
    content.innerHTML = result;
    for (const x of content.querySelectorAll(pole)) {
      if (!psane.has(klic(x))) continue;
      x[x.type === "checkbox" ? "checked" : "value"] = psane.get(klic(x));
      x._rupPsane = true;
    }
    const o = content.querySelector(".rise-obsah");
    if (o && this._strana === strana) o.scrollTop = y;
    this._strana = strana;
  }

  _onRender(context, options) {
    super._onRender?.(context, options);
    if (this._changeBound === this.element) return;
    this._changeBound = this.element;
    this.element.addEventListener("change", (ev) => {
      const el = ev.target.closest("[data-change]");
      if (!el) return;
      if (el.dataset.change === "realmRole") Base.request("role", { role: el.dataset.role, actorId: el.value });
      else if (el.dataset.change === "realmTerrain") Base.request("terrain", { key: el.dataset.key, terrain: el.value });
      else if (el.dataset.change === "order") Base.request("order", { id: el.dataset.fac, ...(el.type === "checkbox" ? { repeat: el.checked } : { order: el.value }) });
    });
    // „Potichu“ platí pro všechny frakce, dokud ho PJ zase nevypne.
    this.element.addEventListener("change", (ev) => {
      if (ev.target.matches?.("[data-tise]")) this.ui.tise = ev.target.checked;
    });
    // Rozbalené frakce zůstanou rozbalené i po překreslení.
    this.element.addEventListener("toggle", (ev) => {
      const d = ev.target;
      if (d.dataset?.frakce) d.open ? this.ui.otevrene.add(d.dataset.frakce) : this.ui.otevrene.delete(d.dataset.frakce);
      else if (d.dataset?.ui) this.ui[d.dataset.ui] = d.open;
    }, true);
  }

  async _page_kralovstvi(st) {
    return RealmViews.page_kralovstvi(st, this.pj);
  }
  async _page_uzemi(st) {
    return RealmViews.page_uzemi(st, this.pj);
  }
  async _page_osady(st) {
    return RealmViews.page_osady(st, this.pj);
  }

  _noBase() {
    const tady = aktualniKraj();
    const opts = Object.entries(kraje())
      .map(([kod, k]) => `<option value="${esc(kod)}" ${kod === tady ? "selected" : ""}>${esc(k.nazev)} (ceny ×${num(k.nasobek)})</option>`)
      .join("");
    return `
<div class="rup-grid">
<label>Název <input type="text" name="name" placeholder="např. Mlýn u Brodu"></label>
<label>Kraj <select name="kraj">${opts}</select></label>
<label class="rup-wide">Místo <input type="text" name="place" placeholder="např. za kovárnou"></label>
</div>
<h4>Co je to za místo?</h4><div class="rise-obory" role="radiogroup">${Object.entries(SIDLA).map(([id, x], i) => `<label class="rise-obor"><input type="radio" name="druh" data-o="${id}" value="${id}" ${i === 0 ? "checked" : ""}><i class="fa-solid ${x.ikona}"></i><strong>${x.nazev}</strong><small>hned má: ${FAC[x.stavba].name}</small></label>`).join("")}</div>
<div class="rup-buttons"><button type="button" class="rup-primary" data-action="found"><i class="fa-solid fa-flag"></i> Založit základnu</button></div>
<p class="rup-hint">Nejdřív se zeptám, jestli to myslíš vážně. Omyl jde vrátit tlačítkem Zrušit základnu.</p>`;
  }

  async _page_prehled(st) {
    const gm = this.pj;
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
<p class="rup-hint">Tah proběhne sám, když herní čas přejde přes další tah (${game.settings.get(MOD, "auto") ? "zapnuto" : "vypnuto"} v nastavení modulu). Po delší pauze proběhnou nejvýš 4 tahy najednou.</p>
<div class="rup-buttons rise-pryc"><button type="button" data-action="zrusit"><i class="fa-solid fa-trash"></i> Zrušit základnu</button></div>`;
    }
    const j = Journal.find();
    return `${sidlo(st)}${this._prvniKroky(st)}${Views.overview(st)}
<div class="rup-buttons">${j ? `<button type="button" data-action="openJournal"><i class="fa-solid fa-book"></i> Deník základny</button>` : ""}
<button type="button" data-action="openStore"><i class="fa-solid fa-box-open"></i> Sklad</button></div>${tools}`;
  }

  /** Po založení: tři kroky, aby bylo jasné, co dál. Po splnění zmizí. */
  _prvniKroky(st) {
    const f = st.facilities ?? [];
    const nejmin = Math.min(...FACILITIES.map((x) => Base.buildCost(st, x.id)));
    const kroky = [
      [`Vložte do pokladny aspoň ${num(nejmin)} zl na další stavbu`, "pokladna", st.base.treasury >= nejmin || f.length > 1],
      ["Postavte další stavbu", "stavby", f.length > 1],
      ["Dejte stavbě příkaz, co má dělat", "stavby", f.some((x) => x.order)]
    ];
    if (kroky.every((k) => k[2])) return "";
    const ted = kroky.findIndex((k) => !k[2]);
    return `<div class="rise-ram rise-kroky1"><h3>Co teď</h3><ol>${kroky.map(([t, sub, ok], i) => `<li class="${ok ? "ok" : ""}">${ok ? `<i class="fa-solid fa-check"></i> ${t}` : i === ted ? `<button type="button" data-action="rupSub" data-sub="${sub}">${t}</button>` : t}</li>`).join("")}</ol></div>`;
  }

  async _page_stavby(st) {
    const rank = Base.rank(st.base);
    const k = Base.kraj(st.base);
    const mine = (st.facilities ?? [])
      .map((f) => {
        const def = FAC[f.type];
        const opts = [`<option value="">– bez příkazu –</option>`, ...(def?.orders ?? []).map((o) => `<option value="${o.id}" ${o.id === f.order ? "selected" : ""}>${esc(o.name)}</option>`)].join("");
        const status = f.status === "stavba" ? `<em>staví se, hotovo s tahem po ${gameDate(f.readyAt)}</em>` : f.damaged ? "<em>poškozená</em>" : "";
        return `<div class="rup-recipe"><div class="rup-row"><strong><i class="fa-solid ${def?.icon}"></i> ${esc(f.name)}</strong> ${status}
${this.pj ? `<button type="button" data-action="demolish" data-id="${f.id}" style="width:auto" data-tooltip="Zrušit stavbu"><i class="fa-solid fa-trash"></i></button>` : ""}</div>
<p class="rup-hint">${esc(def?.text)}</p>
${def?.orders.length ? `<div class="rup-form"><label>Co dělá <select name="order" data-change="order" data-fac="${f.id}">${opts}</select></label>
${jednou(def.orders.find((o) => o.id === f.order)) ? `<span class="rup-hint">provede se jednou, příští týden</span>` : `<label><input type="checkbox" name="repeat" data-change="order" data-fac="${f.id}" ${f.repeat ? "checked" : ""}> opakovat každý týden</label>`}</div>` : ""}</div>`;
      })
      .join("");
    const free = rank.slots - (st.facilities ?? []).length;
    const catalog = FACILITIES.map((f) => {
      const cost = Base.buildCost(st, f.id);
      const lock = f.rank > rank.rank ? `od velikosti ${RANKS[f.rank - 1].name}` : "";
      const can = !lock && free > 0 && st.base.treasury >= cost;
      return `<tr class="${lock ? "rup-unknown" : ""}"><td><i class="fa-solid ${f.icon}"></i> ${esc(f.name)}</td><td class="rup-num">${num(cost)} zl</td><td class="rup-num">${f.days} dní</td><td class="rup-num">${num(f.upkeep * k.nasobek)} zl</td>
<td>${lock || `<button type="button" data-action="build" data-type="${f.id}" ${can ? "" : "disabled"} style="width:auto">Postavit</button>${can ? "" : ` <small>${free > 0 ? `chybí ${num(cost - st.base.treasury)} zl` : "není volné místo"}</small>`}`}</td></tr>
<tr class="${lock ? "rup-unknown" : ""}"><td colspan="5" class="rup-hint">${esc(f.text)}${f.orders.length ? ` Příkazy: ${f.orders.map((o) => esc(o.name)).join(", ")}.` : ""}</td></tr>`;
    }).join("");
    return `${this._prvniKroky(st)}<h3>Stavby základny (${(st.facilities ?? []).length}/${rank.slots})</h3>${mine || "<p>Zatím žádné.</p>"}
<h3>Postavit (platí se z pokladny základny, ceny ×${k.nasobek} podle kraje)</h3>
${Base.zdarma(st) ? `<p class="rise-volny">Díky výhodě Cechovní dům je příští stavba zdarma.</p>` : ""}<p>V pokladně <strong>${num(st.base.treasury)} zl</strong>, volná místa pro stavby: <strong>${Math.max(0, free)}</strong>.</p>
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
${this.pj ? `<div class="rup-buttons"><button type="button" data-action="adjust" data-k="treasury" data-v="10">PJ: +10 zl</button><button type="button" data-action="adjust" data-k="treasury" data-v="100">PJ: +100 zl</button><button type="button" data-action="adjust" data-k="treasury" data-v="-10">PJ: −10 zl</button></div>` : ""}
<h3>Sklad základny</h3><ul>${items || "<li>Prázdný.</li>"}</ul>
<p class="rup-hint">Předměty si vezmete tak, že otevřete Sklad a přetáhnete je na svou postavu.</p>
<div class="rup-buttons"><button type="button" data-action="openStore"><i class="fa-solid fa-box-open"></i> Otevřít sklad</button></div>`;
  }

  /* --- Akce --- */

  static #onPage(ev, el) {
    this.page = el.dataset.page;
    this.render();
  }
  static #onSub(ev, el) {
    this.sub = el.dataset.sub;
    this.render();
  }
  static #onOci() {
    // Z PJ panelu se pohled hráčů otevře ve vlastním okně a tlačítkem Zpět zase zmizí.
    if (this instanceof Vlozene) return ZakladnaApp.okno({ page: "stul", ocimaHracu: true, ukazka: false });
    if (this.ocimaHracu && panelPJ()) {
      this.ocimaHracu = false;
      return this.close();
    }
    this.ocimaHracu = !this.ocimaHracu;
    this.render();
  }
  static #onUkazka() {
    if (this instanceof Vlozene) return ZakladnaApp.okno({ page: "panstvi", sub: "osady", ocimaHracu: false, ukazka: true });
    if (this.ukazka && panelPJ()) {
      this.ukazka = false;
      return this.close();
    }
    this.ukazka = !this.ukazka;
    this.page = this.ukazka ? "panstvi" : "pj";
    this.sub = this.ukazka ? "osady" : "prehled";
    this.render();
  }
  static #val(app, name) {
    return app.element.querySelector(`[name="${name}"]`)?.value ?? "";
  }
  static async #onFound() {
    const name = ZakladnaApp.#val(this, "name").trim();
    if (!name) return warn("Napiš, jak se základna jmenuje.");
    const kraj = ZakladnaApp.#val(this, "kraj");
    const place = ZakladnaApp.#val(this, "place").trim();
    const druh = this.element.querySelector('[name="druh"]:checked')?.value;
    const ok = await foundry.applications.api.DialogV2.confirm({
      window: { title: "Založit základnu?" },
      content: `<p>Založit <strong>${esc(name)}</strong>${place ? ` (${esc(place)})` : ""}, kraj ${esc(kraje()[kraj]?.nazev ?? kraj)}?</p><p>Hráčům přijde zpráva do chatu a v jejich okně přibude záložka Panství.</p>`,
      yes: { label: "Založit" },
      no: { label: "Ještě ne", default: true },
      rejectClose: false
    });
    if (!ok) return;
    this.sub = "prehled";
    this.page = "panstvi";
    await Base.request("found", { name, kraj, place, druh });
    this.render();
  }
  static async #onZrusit() {
    const st = Base.state();
    if (!st.base) return;
    const ok = await foundry.applications.api.DialogV2.confirm({
      window: { title: "Zrušit základnu?" },
      content: `<p>Zrušit <strong>${esc(st.base.name)}</strong>? Zmizí ${st.facilities?.length ? `stavby (${st.facilities.length}), ` : ""}pokladna (${num(st.base.treasury)} zl)${st.realm ? ` i celé panství ${esc(st.realm.name)}` : ""}. Vrátit to nejde. Věci ve skladu zůstanou.</p>`,
      yes: { label: "Ano, zrušit" },
      no: { label: "Ne, nechat", default: true },
      rejectClose: false
    });
    if (!ok) return;
    await Base.request("zrusit");
    this.render();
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

/** Stručný stav pro kartu na konci sezení; vse = celý stav pro zápis po sezení. Jen pro PJ. */
function prehled({ vse = false } = {}) {
  const D = Frakce.pohled(true);
  const st = Base.state();
  const S = D.spolek;
  const out = {
    ceka: Okno.ceka(D) + (st.base?.ceka?.length ?? 0),
    naStole: D.karty.filter((k) => k.stav === "stul").map((k) => k.nazev),
    cech: S ? { jmeno: S.jmeno, stupen: STUPNE_CECHU[stupenCechu(S) - 1].nazev, vehlas: S.vehlas, pokladna: S.pokladna } : null
  };
  if (!vse) return out;
  const jmeno = (id) => game.actors.get(id)?.name ?? id;
  const f = D.f.find.bind(D.f);
  return {
    ...out,
    karty: D.karty.map((k) => ({ nazev: k.nazev, druh: k.druh, stav: k.stav, frakce: f((x) => x.id === k.fid)?.jmeno ?? null, dni: Math.ceil((k.do - game.time.worldTime) / daySeconds()) })),
    pripravene: D.zasoba.map((x) => ({ nazev: x.nazev, od: x.od, frakce: f((y) => y.id === x.fid)?.jmeno ?? null })),
    plany: D.f.filter((x) => x.plan).map((x) => ({ frakce: x.jmeno, plan: x.plan.nazev, stav: `${x.plan.hodnota}/${x.plan.dilku}` })),
    clenove: D.f.flatMap((x) => Object.entries(x.clenove).map(([id, h]) => ({ cech: x.jmeno, postava: jmeno(id), hodnost: x.hodnosti[h]?.nazev ?? h, zasluhy: x.zasluhy[id] ?? 0 }))),
    zadosti: D.f.flatMap((x) => Object.keys(x.zadosti).map((id) => ({ cech: x.jmeno, postava: jmeno(id) }))),
    vlastniCech: S,
    zakladna: st.base ? { jmeno: st.base.name, pokladna: st.base.treasury, obranci: st.base.defenders, nalada: MORALE[st.base.morale], stavby: (st.facilities ?? []).map((x) => x.name) } : null,
    kronika: D.kronika.slice(0, 20).map((x) => x.text.replace(/<[^>]+>/g, ""))
  };
}
/** Část balíčku změn po sezení, která patří Stolu a cechům. Nejdřív jen zkontroluje a popíše. */
function zmeny(b, { resolveFaction, resolveActor }) {
  const D = Frakce.pohled(true);
  const kroky = [];
  const lines = [];
  const errors = [];
  const proved = (typ, data) => kroky.push(() => Frakce.proved(typ, { ...data, userId: game.user.id }));
  for (const x of b.stul ?? []) {
    const k = D.zasoba.find((y) => y.nazev === x.zalezitost);
    if (!k) errors.push(`Záležitost „${x.zalezitost}“ není mezi připravenými.`);
    else {
      lines.push(`Na stůl: ${k.nazev}`);
      proved("polozit", { id: k.id });
    }
  }
  for (const x of b.cechy ?? []) {
    const j = resolveFaction(x.cech);
    const m = D.f.find((y) => y.id === j?.id);
    const a = resolveActor(x.actor);
    const h = Number(x.hodnost);
    if (!m?.hodnosti.length) errors.push(`Cech „${x.cech}“ neexistuje.`);
    else if (!a) errors.push(`Postava „${x.actor}“ neexistuje.`);
    else if (h !== -1 && !m.hodnosti[h]) errors.push(`${m.jmeno}: hodnost ${x.hodnost} neexistuje.`);
    else {
      lines.push(`${m.jmeno}: ${a.name} → ${h < 0 ? "není člen" : m.hodnosti[h].nazev}${h > (m.clenove[a.id] ?? -1) && m.hodnosti[h].prispevek ? ` (−${num(m.hodnosti[h].prispevek)} zl)` : ""}`);
      proved("hodnost", { id: m.id, actorId: a.id, h });
    }
  }
  for (const x of b.plany ?? []) {
    const m = D.f.find((y) => y.id === resolveFaction(x.faction)?.id);
    if (!m?.plan) errors.push(`Frakce „${x.faction}“ zrovna žádný plán nemá.`);
    else {
      lines.push(`Plán ${m.jmeno}: ${m.plan.hodnota} → ${Math.max(0, Math.min(m.plan.dilku, m.plan.hodnota + Number(x.delta || 0)))}/${m.plan.dilku}`);
      proved("plan", { id: m.id, o: Number(x.delta) || 0 });
    }
  }
  if (b.nasCech) {
    if (!D.spolek) errors.push("Družina zatím vlastní cech nemá.");
    else {
      lines.push(`${D.spolek.jmeno}: věhlas ${b.nasCech.vehlas ?? 0}, pokladna ${b.nasCech.zl ?? 0} zl`);
      proved("cech", { op: "uprav", vehlas: b.nasCech.vehlas, zl: b.nasCech.zl });
    }
  }
  return { kroky, lines, errors };
}

/** Útoky a zloději na základně, o kterých rozhodne PJ. */
const cekaZakladna = (st) =>
  (st.base?.ceka ?? [])
    .map((u) => `<article class="rise-karta problem"><header><h3>${esc(st.base.name)}: ${u.co === "utok" ? "útok" : "zloději"}</h3><span class="rise-stitek">Základna</span></header><p>${u.co === "utok" ? "Na základnu někdo zaútočil. Byla družina u toho, nebo to ustáli obránci?" : "Někdo se v noci dostal k pokladně."}</p><div class="rise-tl"><button type="button" data-action="baseUdalost" data-id="${u.id}" data-plati="0"><i class="fa-solid fa-shield-halved"></i> Odvrátili to</button><button type="button" data-action="baseUdalost" data-id="${u.id}" data-plati="1"><i class="fa-solid fa-dice"></i> ${u.co === "utok" ? "Hodit za obránce" : "Zloději utekli s penězi"}</button></div></article>`)
    .join("");
/** Pohled na základnu ze stejných obrázků, jaké mají osady. */
const NA_OBRAZKU = { senk: "hostinec", kaple: "chram", strazni: "strazni", palisada: "hradby", kuchyne: "mlyn", bylinkarna: "mlyn", dilna: "dilny", kovarna: "kovarna", laborator: "skola", archiv: "skola", obchod: "trziste", cviciste: "kasarna", krypt: "spital" };
const sidlo = (st) => renderPanorama({ id: st.base.name, name: st.base.name, buildings: [{ type: "domy", status: "hotovo" }, ...(st.facilities ?? []).map((f) => ({ type: NA_OBRAZKU[f.type] ?? "domy", status: f.status }))] }, "kopce");

/** Kraj, kde družina zrovna je (kód z mapy). Neznámý = první v seznamu. */
function aktualniKraj() {
  const k = game.modules.get("rise-upira-pj")?.api?.currentKraj?.();
  return Object.entries(kraje()).find(([kod, x]) => kod === k?.kod || x.nazev === k?.nazev)?.[0] ?? "";
}

/** PJ panel od 1.9 má Stůl a frakce v sobě, PJ pak nepotřebuje druhou věž na liště. */
const pjPanelUmi = () => {
  const m = game.modules.get("rise-upira-pj");
  return !!m?.active && foundry.utils.isNewerVersion(m.version, "1.8.99");
};
/** PJ panel, pokud je zapnutý a umí záložku Frakce. */
const panelPJ = () => {
  const api = game.user.isGM ? game.modules.get("rise-upira-pj")?.api : null;
  return api?.openTab ? api : null;
};

/** Totéž okno jako záložka v PJ panelu. Samo se nevykresluje: panel si vezme html() a předá mu kořen. */
class Vlozene extends ZakladnaApp {
  static vlozene;
  koren = null;
  prekresli = () => {};

  static strana(page) {
    return { pj: "stul", undefined: null }[page] ?? page ?? null;
  }
  /** prekresli = jak se má překreslit panel, ve kterém záložka je. */
  static vPanelu(prekresli) {
    const v = (this.vlozene ??= new Vlozene());
    if (prekresli) v.prekresli = prekresli;
    return v;
  }
  static obnov() {
    const v = this.vlozene;
    if (!v?.koren?.isConnected) return;
    // Rozepsaný text se nesmí ztratit jen proto, že se ve světě něco pohnulo.
    const pise = v.koren.ownerDocument.activeElement;
    if (pise?.matches?.('input[type="text"], textarea') && v.koren.contains(pise)) return;
    v.prekresli();
  }

  get element() {
    return this.koren;
  }
  get pj() {
    return true;
  }
  async render() {
    await this.prekresli();
    return this;
  }
  /** Kolik věcí čeká na PJ, kolik leží na stole. */
  pocty() {
    const D = Frakce.pohled(true);
    return { ceka: Okno.ceka(D) + (Base.state().base?.ceka?.length ?? 0), stul: D.karty.filter((k) => k.stav === "stul").length, cech: Cech.pocet(D) };
  }
  /** svet = obsah, který panel dá na začátek stránky Svět (hlavní události). */
  async html({ svet = "" } = {}) {
    const st = Base.state();
    const D = Frakce.pohled(true);
    const strany = [["stul", "Stůl", Okno.ceka(D) + (st.base?.ceka?.length ?? 0)], ["frakce", "Frakce a cechy", 0], ["cech", "Náš cech", Cech.pocet(D)], ["svet", "Svět", 0], ["panstvi", "Panství", 0], ["kronika", "Kronika", 0]];
    this.page = Vlozene.strana(this.page);
    if (!strany.some(([id]) => id === this.page)) this.page = "stul";
    const nav = strany
      .map(([id, t, n]) => `<button type="button" class="rise-zalozka ${this.page === id ? "vybrana" : ""}" data-action="rupPage" data-page="${id}" ${this.page === id ? 'aria-current="page"' : ""}>${t}${n ? ` <b>${n}</b>` : ""}</button>`)
      .join("");
    let body = "";
    if (this.page === "stul") body = cekaZakladna(st) + Okno.zalezitosti(D, this.ui);
    else if (this.page === "cech") body = Cech.cech(D, true, this.ui);
    else if (this.page === "frakce") body = Okno.frakce(D, true, this.ui);
    else if (this.page === "svet") body = svet + Okno.svet(D, this.ui, true);
    else if (this.page === "kronika") body = Okno.kronika(D, true, [...(st.log ?? []).filter((l) => !l.gm), ...GMNotes.list()]);
    else body = st.base ? await this._panstvi(st) : this._pjPanstvi(st);
    return `<div class="rise-vlozene" data-page="${this.page}/${this.sub}"><nav class="rise-podnav">${nav}<button type="button" class="rise-ocima" data-action="rupOci" aria-label="Jak to vidí hráči"><i class="fa-solid fa-eye"></i> <span>Jak to vidí hráči</span></button></nav>${body}</div>`;
  }
  /** Volá panel po každém vykreslení. Akce, které neznáme, necháme panelu. */
  pripoj(koren) {
    if (!koren || koren === this.koren) return;
    this.koren = koren;
    koren.addEventListener("click", (ev) => {
      const el = ev.target.closest("[data-action]");
      const akce = el && koren.contains(el) ? ZakladnaApp.DEFAULT_OPTIONS.actions[el.dataset.action] : null;
      if (!akce) return;
      ev.preventDefault();
      ev.stopPropagation();
      akce.call(this, ev, el);
    });
    this._changeBound = null;
    this._onRender({}, {});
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
    onChange: () => ZakladnaApp.obnov()
  });
  // Kopie frakcí, stolu a kroniky pro hráče. Tajné věci zůstávají v deníku PJ.
  game.settings.register(MOD, "frakce", { scope: "world", config: false, type: Object, default: {}, onChange: () => ZakladnaApp.obnov() });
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
    title: "Stůl, frakce a panství",
    icon: "fa-solid fa-chess-rook",
    order: Object.keys(tokens.tools).length + 1,
    button: true,
    visible: !(game.user.isGM && pjPanelUmi()),
    onChange: () => ZakladnaApp.open()
  };
});

/** Tlačítko v kartě v chatu otevře okno rovnou na správné záložce. */
Hooks.on("renderChatMessageHTML", (msg, html) => {
  for (const b of html.querySelectorAll?.("[data-rise-otevri]") ?? []) b.addEventListener("click", () => ZakladnaApp.open(b.dataset.riseOtevri));
});

/** Změna pověsti v PJ panelu nebo úprava deníku frakce: obnovit kopii pro hráče i okno. */
const obnovFrakce = foundry.utils.debounce(async () => {
  try {
    if (game.users.activeGM?.isSelf && Frakce.denik()) await Frakce.zverejni(Frakce.data());
  } catch (e) {
    console.error(MOD, e);
  }
  ZakladnaApp.obnov();
}, 150);
for (const h of ["updateJournalEntry", "createJournalEntry", "deleteJournalEntry"])
  Hooks.on(h, (j) => {
    if (["renown", "frakce-pj", "fronts"].includes(j.getFlag("world", "rupRole")) || j.flags?.["augur-nexus"]?.campaignEntity?.type === "faction") obnovFrakce();
  });
Hooks.on("updateWorldTime", async (worldTime, dt) => {
  if (dt > 0 && game.users.activeGM?.isSelf) await Frakce.cas(worldTime);
  ZakladnaApp.obnov();
});

Hooks.on("updateWorldTime", (worldTime, dt) => {
  if (!game.users.activeGM?.isSelf || !(dt > 0) || !game.settings.get(MOD, "auto")) return;
  return Base.poRade(() => dobehniTahy(worldTime)).catch((e) => console.error(MOD, e));
});
/** Tahy, které měly do daného času proběhnout (nejvýš 4 týdny a 2 měsíce najednou). */
async function dobehniTahy(worldTime) {
  const st0 = Base.state();
  if (!st0.base) return;
  const due = Math.floor((worldTime - (st0.base.lastTurn ?? worldTime)) / period());
  const rdue = st0.realm ? Math.floor((worldTime - (st0.realm.lastTurn ?? worldTime)) / Realm.period()) : 0;
  if (due < 1 && rdue < 1) return;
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
  }
}

// Po překreslení se vrací jen to, co člověk opravdu rozepsal. Ostatní pole ukážou nový stav.
const NASE = ".rise-vlozene, .rup-rise";
for (const typ of ["input", "change"]) document.addEventListener(typ, (ev) => ev.target.name && ev.target.closest?.(NASE) && (ev.target._rupPsane = true), true);
document.addEventListener("click", (ev) => {
  const b = ev.target.closest?.("[data-action]");
  if (!b?.closest(NASE)) return;
  // Odeslané hodnoty si akce přečte hned, pak už rozepsané nejsou.
  setTimeout(() => b.closest(".rup-form, .rise-ram, .rise-obsah, .rise-vlozene")?.querySelectorAll("[name]").forEach((x) => (x._rupPsane = false)));
}, true);

Hooks.once("ready", () => {
  game.modules.get(MOD).api = { open: (page) => ZakladnaApp.open(typeof page === "string" ? page : undefined), vPanelu: (prekresli) => Vlozene.vPanelu(prekresli), prehled, zmeny, Frakce, Base, Realm, Journal, GMNotes, FACILITIES, EVENTS };
  game.socket.on(SOCKET, async (msg, odesilatel) => {
    if (msg?.type === "warn") {
      if (msg.to === game.user.id) ui.notifications.warn(msg.text);
      return;
    }
    if (!game.users.activeGM?.isSelf || !msg?.type) return;
    // Kdo žádá, říká Foundry, ne zpráva sama. Hráč se tak nemůže vydávat za PJ.
    if (msg.data && typeof odesilatel === "string") Object.assign(msg.data, { userId: odesilatel, userName: game.users.get(odesilatel)?.name });
    try {
      if (msg.type.startsWith("frk:")) await Frakce.proved(msg.type.slice(4), msg.data ?? {});
      else await Base.handle(msg.type, msg.data ?? {});
    } catch (e) {
      console.error(MOD, e);
    }
  });
});

export { Base, Realm, Frakce, ZakladnaApp, Vlozene };
