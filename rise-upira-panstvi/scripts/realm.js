// Říše upíra – Království: území (hexy na mapě), osady, suroviny, úřady, neklid, měsíční tahy a činnosti.
// Vlastní pravidla pro D&D 5e. Kontroly: k20 + ukazatel proti obtížnosti podle velikosti panství (11 až 17).
import { STATS, ROLES, RESOURCES, REALM_SIZES, TERRAIN, IMPROVEMENTS, SETTLEMENT_SIZES, BUILDINGS, ACTIVITIES, REALM_EVENTS } from "./data.js";
import { renderPanorama } from "./panorama.js";
import { Frakce } from "./frakce.js";
import { MOD, warn, esc, num, daySeconds, gameDate, partyActors, roll, kraje, GMNotes, napovedaSveta } from "./util.js";

const BLD = Object.fromEntries(BUILDINGS.map((b) => [b.id, b]));
const ACT = Object.fromEntries(ACTIVITIES.map((a) => [a.id, a]));
const ROLE = Object.fromEntries(ROLES.map((r) => [r.id, r]));
const realmPeriod = () => (Number(game.settings.get(MOD, "realmDays")) || 30) * daySeconds();
const r2 = (n) => Math.round(n * 100) / 100;

function nexusFactions() {
  return game.journal
    .filter((j) => j.flags?.["augur-nexus"]?.campaignEntity?.type === "faction")
    .sort((a, b) => a.name.localeCompare(b.name, "cs"));
}

/* --- Mapa: hex pod tokenem, kraj a politické území --- */

function tokenCenter(scene, t) {
  const g = scene.grid;
  return { x: t.x + (t.width * g.sizeX) / 2, y: t.y + (t.height * g.sizeY) / 2 };
}

function regionsAt(scene, pt) {
  const out = [];
  for (const r of scene.regions ?? []) {
    let inside = false;
    try {
      inside = r.testPoint({ x: pt.x, y: pt.y, elevation: 0 });
    } catch (e) {
      try {
        inside = r.testPoint({ x: pt.x, y: pt.y }, 0);
      } catch (e2) {
        inside = false;
      }
    }
    if (inside) out.push(r);
  }
  return out;
}

function hexInfo(scene, pt) {
  const off = scene.grid.getOffset(pt);
  const key = `${off.i},${off.j}`;
  const regs = regionsAt(scene, scene.grid.getCenterPoint(off));
  const K = kraje();
  let kraj = null;
  const territories = [];
  for (const r of regs) {
    const kod = r.getFlag("world", "rupKraj");
    if (kod) kraj = kod;
    else if (r.name) territories.push(r.name);
  }
  return { key, i: off.i, j: off.j, kraj, krajName: K[kraj]?.nazev, territories };
}

function factionFor(territory) {
  const t = territory.toLowerCase();
  return nexusFactions().find((f) => {
    const n = f.name.toLowerCase();
    return n.includes(t) || t.includes(n);
  });
}

/** Zná družina tuhle frakci? Neznámou nesmí prozradit zpráva ani okno hráče. */
const znamaFrakce = (id) => Frakce.znama(id);
/** Území, které patří skryté frakci, hráčům nejmenujeme. */
function znameUzemi(t) {
  const f = factionFor(t);
  return !f || znamaFrakce(f.id);
}

/* ------------------------------------------------------------------ */

export const Realm = {
  all() {
    return foundry.utils.deepClone(game.settings.get(MOD, "state") ?? {});
  },
  async saveAll(st) {
    await game.settings.set(MOD, "state", st);
  },
  log(st, text) {
    st.log ??= [];
    st.log.unshift({ t: game.time.worldTime, turn: st.realm?.turnNo ?? 0, text, realm: true });
    st.log = st.log.slice(0, 200);
  },

  /* --- Odvozené hodnoty --- */

  size(R) {
    const n = R.hexes.length;
    return [...REALM_SIZES].reverse().find((s) => n >= s.min) ?? REALM_SIZES[0];
  },
  dc(R) {
    return this.size(R).so;
  },
  /** Kolik vynáší daně: každé pole krát násobek svého kraje. Pole s nestvůrou nevynáší nic. */
  vaha(R, K = kraje()) {
    return R.hexes.reduce((s, h) => s + (h.blocked ? 0 : (K[h.kraj]?.nasobek ?? 1)), 0);
  },
  stoji(R, type) {
    return R.settlements.some((S) => S.buildings.some((b) => b.type === type && b.status === "hotovo"));
  },
  /** Bonus k obraně proti banditům a nestvůrám: vojsko z kasáren a hlídky. */
  obrana(R) {
    return (this.stoji(R, "kasarna") ? 2 : 0) + (R.events?.guard ? 2 : 0);
  },
  settlementCost(R, h) {
    return Math.round(30 * (kraje()[h?.kraj]?.nasobek ?? 1));
  },
  settlementSize(S) {
    const n = S.buildings.filter((b) => b.status === "hotovo").length;
    return [...SETTLEMENT_SIZES].reverse().find((s) => n >= s.min) ?? SETTLEMENT_SIZES[0];
  },
  holder(R, roleId) {
    const id = R.roles?.[roleId];
    return id ? game.actors.get(id) : null;
  },
  skillMod(actor, skill) {
    const s = actor?.system?.skills?.[skill];
    return Number(s?.total ?? s?.mod ?? 0) || 0;
  },
  /** Rozpis bonusu ukazatele: úřad, budovy, vylepšení, neklid. */
  statParts(R, stat) {
    let role = -1;
    let roleName = "neobsazeno";
    for (const r of ROLES.filter((x) => x.stat === stat)) {
      const a = this.holder(R, r.id);
      if (!a) continue;
      const m = this.skillMod(a, r.skill);
      if (role === -1 && roleName === "neobsazeno") {
        role = m;
        roleName = `${a.name} (${r.name})`;
      } else if (m > role) {
        role = m;
        roleName = `${a.name} (${r.name})`;
      }
    }
    let bld = 0;
    for (const S of R.settlements) for (const b of S.buildings) if (b.status === "hotovo") bld += BLD[b.type]?.stat?.[stat] ?? 0;
    bld = Math.min(4, bld);
    let imp = 0;
    if (stat === "hosp") imp = Math.min(3, Math.floor(R.hexes.filter((h) => h.improvement === "cesta").length / 4));
    if (stat === "stab") imp = Math.min(2, R.hexes.filter((h) => h.improvement === "vez").length);
    const unrest = -Math.floor((R.unrest ?? 0) / 5);
    return { role, roleName, bld, imp, unrest, total: role + bld + imp + unrest };
  },
  stat(R, stat) {
    return this.statParts(R, stat).total;
  },
  async check(R, stat, bonus = 0) {
    const mod = this.stat(R, stat) + bonus;
    const r = await new Roll(`1d20 + ${mod}`).evaluate();
    const d20 = r.dice[0].results[0].result;
    const dc = this.dc(R);
    let deg = r.total >= dc ? 2 : 1;
    if (r.total >= dc + 10) deg++;
    if (r.total <= dc - 10) deg--;
    if (d20 === 20) deg++;
    if (d20 === 1) deg--;
    deg = Math.max(0, Math.min(3, deg));
    const label = ["kritický neúspěch", "neúspěch", "úspěch", "kritický úspěch"][deg];
    return { deg, ok: deg >= 2, total: r.total, dc, label, txt: `${STATS[stat].name} ${r.total} vs ${dc}: ${label}` };
  },
  production(R) {
    const res = Object.fromEntries(Object.keys(RESOURCES).map((k) => [k, 0]));
    const K = kraje();
    const nas = (h) => K[h?.kraj]?.nasobek ?? 1;
    // Základní daně: 3 zl za každé z prvních deseti polí, pak 1 zl. Příjem se násobí krajem stejně jako ceny.
    let gold = 0;
    R.hexes.forEach((h, i) => {
      if (!h.blocked) gold += (i < 10 ? 3 : 1) * nas(h);
    });
    for (const h of R.hexes) {
      if (h.blocked) continue;
      for (const [k, v] of Object.entries(TERRAIN[h.terrain]?.res ?? {})) res[k] += v;
      const imp = IMPROVEMENTS[h.improvement];
      if (imp) {
        for (const [k, v] of Object.entries(imp.res ?? {})) res[k] += v;
        gold += (imp.gold ?? 0) * nas(h);
      }
    }
    for (const S of R.settlements) {
      const h = R.hexes.find((x) => x.key === S.hexKey && x.sceneId === S.sceneId);
      for (const b of S.buildings) {
        if (b.status !== "hotovo") continue;
        const d = BLD[b.type];
        gold += (d?.gold ?? 0) * nas(h);
        for (const [k, v] of Object.entries(d?.res ?? {})) res[k] += v;
      }
    }
    return { res, gold: Math.round(gold) };
  },
  consumption(R) {
    let food = Math.ceil(R.hexes.length / 2);
    for (const S of R.settlements) food += this.settlementSize(S).food;
    return food;
  },

  /* --- Akce (provádí aktivní PJ) --- */

  async found({ name, sceneId, tokenId, terrain, capital }) {
    const st = this.all();
    if (!st.base) return warn("Nejdřív založte základnu družiny.");
    if (st.realm) return warn("Království už existuje.");
    st.realm = {
      name: name || "Nové panství",
      color: "#8b1a1a",
      founded: game.time.worldTime,
      lastTurn: game.time.worldTime,
      turnNo: 0,
      unrest: 0,
      res: { jidlo: 6, drevo: 4, kamen: 3, ruda: 0, luxus: 0 },
      roles: {},
      hexes: [],
      settlements: [],
      queue: [],
      claims: 0,
      events: {}
    };
    await this.saveAll(st);
    const ok = await this.claim({ sceneId, tokenId, terrain, free: true, settlement: capital || st.base.name });
    if (!ok) {
      const s2 = this.all();
      delete s2.realm;
      await this.saveAll(s2);
      return;
    }
    const s3 = this.all();
    this.log(s3, `Družina vyhlásila panství <strong>${esc(s3.realm.name)}</strong>.`);
    await this.saveAll(s3);
    await ChatMessage.create({ speaker: { alias: "Království" }, content: `<p>Družina vyhlásila vlastní panství: <strong>${esc(s3.realm.name)}</strong>.</p>` });
  },

  async claim({ sceneId, tokenId, terrain, free = false, settlement = null, userName }) {
    const st = this.all();
    const R = st.realm;
    if (!R) return false;
    const scene = game.scenes.get(sceneId);
    const tok = scene?.tokens.get(tokenId);
    if (!scene || !tok) {
      warn("Postav token družiny (nebo vyber token) na hex, který chcete zabrat.");
      return false;
    }
    const info = hexInfo(scene, tokenCenter(scene, tok));
    if (R.hexes.some((h) => h.sceneId === scene.id && h.key === info.key)) {
      warn("Tenhle hex už patří k panství.");
      return false;
    }
    const size = this.size(R);
    if (!free && R.claims >= size.claims) {
      warn(`V tomto tahu už nejde zabrat další hex (nejvýš ${size.claims}).`);
      return false;
    }
    if (!free && R.hexes.length) {
      const near = R.hexes.some((h) => h.sceneId === scene.id && this.adjacent(scene, h, info));
      if (!near) {
        warn("Nový hex musí sousedit s územím panství.");
        return false;
      }
    }
    const K = kraje();
    const kraj = info.kraj ?? st.base.kraj;
    const cost = free ? 0 : Math.round(10 * (K[kraj]?.nasobek ?? 1));
    if (st.base.treasury < cost) {
      warn(`Na zabrání hexu chybí peníze (${cost} zl).`);
      return false;
    }
    st.base.treasury = r2(st.base.treasury - cost);
    const hex = {
      key: info.key, i: info.i, j: info.j, sceneId: scene.id, kraj,
      terrain: TERRAIN[terrain] ? terrain : "pole", improvement: null, blocked: false,
      territories: info.territories, drawingId: null
    };
    R.hexes.push(hex);
    if (!free) R.claims++;
    if (settlement) R.settlements.push({ id: foundry.utils.randomID(), name: settlement, hexKey: hex.key, sceneId: scene.id, buildings: [] });
    const zname = info.territories.filter(znameUzemi);
    const where = `${esc(K[kraj]?.nazev ?? kraj)}${zname.length ? `, území: ${esc(zname.join(", "))}` : ""}`;
    this.log(st, `Panství zabralo hex ${hex.key} (${TERRAIN[hex.terrain].name}; ${where})${cost ? ` za ${cost} zl` : ""}${userName ? `, rozhodl(a) ${userName}` : ""}.`);
    await this.saveAll(st);
    await this.drawHex(hex);
    // Hex na cizím území: frakce to nese nelibě (−1 reputace přes PJ panel).
    const Ren = game.modules.get("rise-upira-pj")?.api?.Renown;
    for (const t of info.territories) {
      const f = factionFor(t);
      if (f && Ren && !free) {
        try {
          await Ren.change(f.id, -1, `Panství zabralo hex na jejich území (${t})`, true);
        } catch (e) {
          console.error(MOD, e);
        }
      }
    }
    return true;
  },

  adjacent(scene, h, info) {
    try {
      return scene.grid.getAdjacentOffsets({ i: h.i, j: h.j }).some((o) => o.i === info.i && o.j === info.j);
    } catch (e) {
      return Math.abs(h.i - info.i) <= 1 && Math.abs(h.j - info.j) <= 1;
    }
  },

  async unclaim({ key }) {
    const st = this.all();
    const R = st.realm;
    const h = R?.hexes.find((x) => x.key === key);
    if (!h) return;
    R.hexes = R.hexes.filter((x) => x !== h);
    R.settlements = R.settlements.filter((s) => s.hexKey !== key || s.sceneId !== h.sceneId);
    this.log(st, `Panství ztratilo hex ${key}.`);
    await this.saveAll(st);
    const sc = game.scenes.get(h.sceneId);
    if (h.drawingId && sc?.drawings.get(h.drawingId)) await sc.deleteEmbeddedDocuments("Drawing", [h.drawingId]);
  },

  /** Nakreslí (nebo překreslí) hex panství na mapu jako průhledný mnohoúhelník s názvem osady. */
  async drawHex(hex) {
    const st = this.all();
    const R = st.realm;
    const h = R?.hexes.find((x) => x.key === hex.key && x.sceneId === hex.sceneId);
    const scene = game.scenes.get(hex.sceneId);
    if (!h || !scene) return;
    let verts;
    try {
      verts = scene.grid.getVertices({ i: h.i, j: h.j });
    } catch (e) {
      console.error(MOD, e);
      return;
    }
    const xs = verts.map((v) => v.x);
    const ys = verts.map((v) => v.y);
    const x0 = Math.min(...xs);
    const y0 = Math.min(...ys);
    const points = verts.flatMap((v) => [v.x - x0, v.y - y0]);
    points.push(points[0], points[1]);
    const S = R.settlements.find((s) => s.hexKey === h.key && s.sceneId === h.sceneId);
    const data = {
      x: x0, y: y0,
      shape: { type: "p", points, width: Math.max(...xs) - x0, height: Math.max(...ys) - y0 },
      fillType: 1, fillColor: R.color, fillAlpha: h.blocked ? 0.08 : 0.22,
      strokeColor: R.color, strokeWidth: 3, strokeAlpha: 0.9,
      text: S ? S.name : "", fontSize: 28, textColor: "#ffffff",
      locked: true,
      flags: { [MOD]: { hex: h.key } }
    };
    const existing = h.drawingId ? scene.drawings.get(h.drawingId) : null;
    if (existing) await existing.update(data);
    else {
      const [d] = await scene.createEmbeddedDocuments("Drawing", [data]);
      const s2 = this.all();
      const h2 = s2.realm.hexes.find((x) => x.key === h.key && x.sceneId === h.sceneId);
      if (h2) h2.drawingId = d.id;
      await this.saveAll(s2);
    }
  },

  async redrawAll() {
    for (const h of this.all().realm?.hexes ?? []) await this.drawHex(h);
  },

  payMat(st, mat = {}) {
    for (const [k, v] of Object.entries(mat)) if ((st.realm.res[k] ?? 0) < v) return `${RESOURCES[k]} ${v}`;
    for (const [k, v] of Object.entries(mat)) st.realm.res[k] -= v;
    return null;
  },
  matText(mat = {}) {
    return Object.entries(mat).map(([k, v]) => `${v} ${RESOURCES[k].toLowerCase()}`).join(", ");
  },

  async improve({ key, imp, userName }) {
    const st = this.all();
    const R = st.realm;
    const h = R?.hexes.find((x) => x.key === key);
    const d = IMPROVEMENTS[imp];
    if (!h || !d) return;
    if (h.improvement === imp) return warn(`${d.name} už v tomhle hexu stojí.`);
    if (!TERRAIN[h.terrain].imp.includes(imp)) return warn(`${d.name} na terénu ${TERRAIN[h.terrain].name} nejde.`);
    const cost = Math.round(d.cost * (kraje()[h.kraj]?.nasobek ?? 1));
    if (st.base.treasury < cost) return warn(`Chybí peníze (${cost} zl).`);
    const miss = this.payMat(st, d.mat);
    if (miss) return warn(`Chybí suroviny: ${miss}.`);
    st.base.treasury = r2(st.base.treasury - cost);
    h.improvement = imp;
    this.log(st, `Hex ${key}: postaveno ${d.name} za ${cost} zl${d.mat && Object.keys(d.mat).length ? ` a ${this.matText(d.mat)}` : ""}${userName ? ` (${userName})` : ""}.`);
    await this.saveAll(st);
  },

  async setTerrain({ key, terrain }) {
    const st = this.all();
    const h = st.realm?.hexes.find((x) => x.key === key);
    if (!h || !TERRAIN[terrain]) return;
    h.terrain = terrain;
    if (h.improvement && !TERRAIN[terrain].imp.includes(h.improvement)) h.improvement = null;
    await this.saveAll(st);
  },

  async unblock({ key }) {
    const st = this.all();
    const h = st.realm?.hexes.find((x) => x.key === key);
    if (!h) return;
    h.blocked = false;
    this.log(st, `Hex ${key} je zase bezpečný.`);
    await this.saveAll(st);
    await this.drawHex(h);
  },

  async foundSettlement({ key, name, userName }) {
    const st = this.all();
    const R = st.realm;
    const h = R?.hexes.find((x) => x.key === key);
    if (!h) return;
    if (R.settlements.some((s) => s.hexKey === key)) return warn("V tomto hexu už osada je.");
    const cost = this.settlementCost(R, h);
    if (st.base.treasury < cost) return warn(`Na založení osady chybí ${cost} zl.`);
    const miss = this.payMat(st, { drevo: 2 });
    if (miss) return warn(`Chybí suroviny: ${miss}.`);
    st.base.treasury = r2(st.base.treasury - cost);
    R.settlements.push({ id: foundry.utils.randomID(), name: name || "Nová ves", hexKey: key, sceneId: h.sceneId, buildings: [] });
    this.log(st, `Založena osada <strong>${esc(name || "Nová ves")}</strong> (hex ${key})${userName ? `, rozhodl(a) ${userName}` : ""}.`);
    await this.saveAll(st);
    await this.drawHex(h);
  },

  async build({ settlementId, type, userName }) {
    const st = this.all();
    const R = st.realm;
    const S = R?.settlements.find((s) => s.id === settlementId);
    const d = BLD[type];
    if (!S || !d) return;
    const sz = this.settlementSize(S);
    if (S.buildings.length >= sz.slots) return warn(`${S.name}: ${sz.name} má místo jen na ${sz.slots} budov a všechna jsou zabraná. ${S.buildings.some((b) => b.status === "stavba") ? "Až se dostaví rozestavěné budovy, osada může vyrůst." : "Víc už se sem nevejde."}`);
    if (d.once && S.buildings.some((b) => b.type === type)) return warn(`${d.name} už v osadě je.`);
    if (d.minSize && SETTLEMENT_SIZES.indexOf(sz) < d.minSize) return warn(`${d.name} jde postavit až ve větší osadě.`);
    const h = R.hexes.find((x) => x.key === S.hexKey);
    if (d.teren && h?.terrain !== d.teren) return warn(`${d.name} jde postavit jen v osadě u řeky nebo moře.`);
    const cost = Math.round(d.cost * (kraje()[h?.kraj]?.nasobek ?? 1));
    if (st.base.treasury < cost) return warn(`Chybí peníze (${cost} zl).`);
    const miss = this.payMat(st, d.mat);
    if (miss) return warn(`Chybí suroviny: ${miss}.`);
    st.base.treasury = r2(st.base.treasury - cost);
    S.buildings.push({ id: foundry.utils.randomID(), type, status: "stavba", readyAt: game.time.worldTime + d.days * daySeconds() });
    this.log(st, `${esc(S.name)}: začala stavba ${d.name} za ${cost} zl a ${this.matText(d.mat)} (hotovo za ${d.days} dní)${userName ? `, rozhodl(a) ${userName}` : ""}.`);
    await this.saveAll(st);
  },

  async setRole({ role, actorId }) {
    const st = this.all();
    if (!st.realm || !ROLE[role]) return;
    st.realm.roles[role] = actorId || null;
    await this.saveAll(st);
  },

  async queue({ act, factionId, userName, userId }) {
    const st = this.all();
    const R = st.realm;
    const a = ACT[act];
    if (!R || !a) return;
    const max = this.size(R).maxActs;
    if (R.queue.length >= max) return warn(`Na jeden tah nejvýš ${max} činnosti.`);
    if (a.faction) {
      if (!game.journal.get(factionId)) return warn("Vyberte frakci.");
      // Hráč smí jednat jen s frakcí, kterou zná.
      if (!game.users.get(userId)?.isGM && !znamaFrakce(factionId)) return;
      if (R.queue.some((q) => q.act === act && q.factionId === factionId)) return warn("K téhle frakci už posel v tomto tahu jede.");
    }
    R.queue.push({ id: foundry.utils.randomID(), act, factionId: a.faction ? factionId : null, by: userName || "" });
    await this.saveAll(st);
  },

  async unqueue({ id }) {
    const st = this.all();
    if (!st.realm) return;
    st.realm.queue = st.realm.queue.filter((q) => q.id !== id);
    await this.saveAll(st);
  },

  async adjust(patch) {
    const st = this.all();
    const R = st.realm;
    if (!R) return;
    if (patch.unrest) R.unrest = Math.max(0, Math.min(20, R.unrest + Number(patch.unrest)));
    if (patch.res) for (const [k, v] of Object.entries(patch.res)) R.res[k] = Math.max(0, (R.res[k] ?? 0) + Number(v));
    if (patch.name) R.name = patch.name;
    if (patch.color) R.color = patch.color;
    await this.saveAll(st);
    if (patch.color) await this.redrawAll();
  },

  /* --- Tah království --- */

  async runTurn({ manual = false } = {}) {
    const st = this.all();
    const R = st.realm;
    if (!R) return;
    R.turnNo++;
    const now = game.time.worldTime;
    const pub = [];
    const gm = [];
    const unrest0 = R.unrest;
    let ztracene = null;

    // 1) Dokončené budovy
    for (const S of R.settlements)
      for (const b of S.buildings)
        if (b.status === "stavba" && b.readyAt <= now) {
          b.status = "hotovo";
          pub.push(`${esc(S.name)}: dokončena stavba ${BLD[b.type]?.name}.`);
        }

    // 2) Příjem
    const prod = this.production(R);
    for (const [k, v] of Object.entries(prod.res)) R.res[k] = (R.res[k] ?? 0) + v;
    let gold = prod.gold;
    // přeměny (kovárna, dílny)
    for (const S of R.settlements)
      for (const b of S.buildings) {
        const c = BLD[b.type]?.convert;
        if (b.status !== "hotovo" || !c) continue;
        const [inK] = Object.keys(c).filter((k) => k !== "gold" && k !== "luxus" && RESOURCES[k]);
        if (inK && R.res[inK] >= c[inK]) {
          R.res[inK] -= c[inK];
          if (c.gold) gold += c.gold;
          if (c.luxus) R.res.luxus += c.luxus;
        }
      }
    const eco = await this.check(R, "hosp");
    let ecoTxt = "";
    if (eco.deg === 3) {
      gold += Math.round(this.vaha(R) * 2);
      ecoTxt = " Výborně se obchodovalo.";
    } else if (eco.deg === 2) gold += Math.round(this.vaha(R));
    else if (eco.deg === 0) {
      R.unrest++;
      ecoTxt = " Výběrčí kradli, lidé reptají.";
    }
    st.base.treasury = r2(st.base.treasury + gold);
    pub.push(`Příjem: +${num(gold)} zl, ${Object.entries(prod.res).filter(([, v]) => v).map(([k, v]) => `${RESOURCES[k].toLowerCase()} +${v}`).join(", ") || "žádné suroviny"}. (${eco.txt}.)${ecoTxt}`);

    // 3) Spotřeba jídla
    const food = this.consumption(R);
    if (R.res.jidlo >= food) {
      R.res.jidlo -= food;
      pub.push(`Spotřeba: jídlo −${food}.`);
    } else {
      pub.push(`Hlad: chybí ${food - R.res.jidlo} jídla. Neklid +1.`);
      R.res.jidlo = 0;
      R.unrest++;
    }

    // 4) Činnosti
    const posly = new Set();
    for (const q of R.queue) {
      const a = ACT[q.act];
      if (!a) continue;
      const cost = a.cost ?? 0;
      if (a.faction) {
        // Jeden posel k jedné frakci za tah; platí stejný strop pověsti jako na Stole. Zbytečná cesta nic nestojí.
        const tamUz = posly.has(q.factionId);
        posly.add(q.factionId);
        if (tamUz || !Frakce.smiPosel(q.factionId)) {
          pub.push(`${a.name}: ${znamaFrakce(q.factionId) ? `${esc(game.journal.get(q.factionId)?.name)} teď dalšího posla nepřijme` : "posel teď nemá za kým jet"}. Nic to nestálo.`);
          continue;
        }
      }
      if (st.base.treasury < cost) {
        pub.push(`${a.name}: nebylo na ni (${cost} zl).`);
        continue;
      }
      if (a.mat) {
        const miss = this.payMat(st, a.mat);
        if (miss) {
          pub.push(`${a.name}: chybí ${miss}.`);
          continue;
        }
      }
      st.base.treasury = r2(st.base.treasury - cost);
      const c = await this.check(R, a.stat);
      let res = "";
      switch (q.act) {
        case "slavnosti":
          if (c.ok) {
            R.unrest = Math.max(0, R.unrest - (c.deg === 3 ? 3 : 2));
            res = "Lid se veselil, neklid klesá.";
          } else res = "Slavnost se nevydařila.";
          break;
        case "dane": {
          R.unrest++;
          if (c.ok) {
            const g = Math.round(this.vaha(R) * (c.deg === 3 ? 3 : 2));
            st.base.treasury = r2(st.base.treasury + g);
            res = `Vybráno ${g} zl. Neklid +1.`;
          } else res = "Lidé peníze schovali. Neklid +1.";
          break;
        }
        case "nepokoje":
          if (c.ok) {
            const n = await roll("1d4");
            R.unrest = Math.max(0, R.unrest - n);
            res = `Neklid −${n}.`;
          } else if (c.deg === 0) {
            R.unrest++;
            res = "Zásah lidi rozzlobil. Neklid +1.";
          } else res = "Bez výsledku.";
          break;
        case "diplomacie": {
          const f = game.journal.get(q.factionId);
          const o = !f ? 0 : c.ok ? await Frakce.posel(f.id, 1, "Posel panství") : c.deg === 0 ? await Frakce.posel(f.id, -1, "Posel panství urazil") : 0;
          if (!o) res = "Posel se vrátil s prázdnou.";
          else {
            const veta = `${esc(f.name)}: ${o > 0 ? "pověst +1" : "posel urazil, pověst −1"}.`;
            // Skrytá frakce zůstává skrytá i ve zprávě pro hráče.
            if (znamaFrakce(f.id)) res = veta;
            else {
              res = "Posel se vrátil, podrobnosti ví PJ.";
              gm.push(veta);
            }
          }
          break;
        }
        case "obchod":
          if (c.ok) {
            let g = R.res.luxus * 10;
            R.res.luxus = 0;
            for (const k of ["jidlo", "drevo", "kamen", "ruda"]) {
              const extra = Math.max(0, R.res[k] - (k === "jidlo" ? Math.max(5, this.consumption(R)) : 5));
              g += extra * 2;
              R.res[k] -= extra;
            }
            st.base.treasury = r2(st.base.treasury + g);
            res = `Výprava vydělala ${g} zl.`;
          } else res = "Výprava se vrátila bez zisku.";
          break;
        case "hlidky":
          if (c.ok) {
            R.events.guard = true;
            res = "Hlídky přinesly zprávy (PJ vám řekne).";
            gm.push(`Hlídky: prozraď hráčům jednu hrozbu, která se blíží. ${this.frontHint()}`);
          } else res = "Hlídky nic nenašly.";
          break;
        case "osidlit":
          if (c.ok && R.settlements.length) {
            const volne = R.settlements.filter((S) => S.buildings.length < this.settlementSize(S).slots);
            const S = volne[Math.floor(Math.random() * volne.length)];
            if (S) {
              S.buildings.push({ id: foundry.utils.randomID(), type: "domy", status: "hotovo", readyAt: now });
              res = `Do osady ${esc(S.name)} přišli noví lidé (Domy zdarma).`;
            } else res = "V osadách už není místo.";
          } else res = "Osadníci nepřišli.";
          break;
      }
      pub.push(`<em>${esc(a.name)}</em> (${c.txt}): ${res}`);
    }
    R.queue = [];

    // 5) Stabilita
    const stab = await this.check(R, "stab");
    const dU = [2, 1, -1, -2][stab.deg];
    R.unrest = Math.max(0, R.unrest + dU);
    let temples = 0;
    for (const S of R.settlements) for (const b of S.buildings) if (b.status === "hotovo") temples += BLD[b.type]?.unrest ?? 0;
    if (temples && R.unrest) R.unrest = Math.max(0, R.unrest - temples);
    pub.push(`Pořádek v zemi (${stab.txt}): neklid ${dU > 0 ? "+" : ""}${dU}${temples ? `, chrámy −${temples}` : ""}.`);

    // 6) Událost
    const d = await roll("1d100");
    const ev = REALM_EVENTS.find((e) => d <= e.max);
    let evTxt = esc(ev.text);
    switch (ev.id) {
      case "uroda": {
        const n = await roll("1d4+2");
        R.res.jidlo += n;
        evTxt += ` (+${n})`;
        break;
      }
      case "trh": {
        const g = await roll("2d6");
        st.base.treasury = r2(st.base.treasury + g);
        evTxt += ` (+${g} zl)`;
        break;
      }
      case "neura": {
        const n = await roll("1d4");
        R.res.jidlo = Math.max(0, R.res.jidlo - n);
        evTxt += ` (−${n})`;
        break;
      }
      case "objev": {
        const n = await roll("1d4");
        const k = Math.random() < 0.5 ? "ruda" : "luxus";
        R.res[k] += n;
        evTxt += ` (${RESOURCES[k].toLowerCase()} +${n})`;
        break;
      }
      case "svatek":
        R.unrest = Math.max(0, R.unrest - 1);
        for (const a of partyActors()) if (foundry.utils.hasProperty(a, "system.attributes.inspiration")) await a.update({ "system.attributes.inspiration": true });
        break;
      case "bandite": {
        const c = await this.check(R, "stab", this.obrana(R));
        if (c.ok) evTxt += ` Vojáci je rozprášili (${c.txt}).`;
        else {
          const hradby = this.stoji(R, "hradby");
          const g = r2(Math.min(st.base.treasury, (await roll("1d6")) * (hradby ? 1 : 2)));
          st.base.treasury = r2(st.base.treasury - g);
          R.unrest++;
          evTxt += ` Oloupili kupce${hradby ? ", za hradby se ale nedostali" : ""}: −${num(g)} zl, neklid +1 (${c.txt}).`;
        }
        R.events.guard = false;
        break;
      }
      case "nestvura": {
        const free = R.hexes.filter((h) => !R.settlements.some((s) => s.hexKey === h.key) && !h.blocked);
        const h = free[Math.floor(Math.random() * free.length)];
        const obrana = this.obrana(R);
        const c = h && obrana ? await this.check(R, "stab", obrana) : null;
        if (h) R.events.guard = false;
        if (c?.ok) evTxt += ` Vojáci a hlídky ji zahnali (${c.txt}).`;
        else if (h) {
          h.blocked = true;
          evTxt += ` Usadila se v hexu ${h.key} (${TERRAIN[h.terrain].name}). Dokud ji družina nezažene, hex nic nevynáší.`;
          gm.push(`Připrav krátké setkání. Nestvůra v hexu ${h.key}: po zahnání klikni u hexu na „Zahnáno“.`);
        } else evTxt = "Okolo se potuluje nestvůra, ale do země se neodvážila.";
        break;
      }
      case "spor": {
        const c = await this.check(R, "vern");
        if (c.ok) evTxt += ` Panovník spor rozsoudil (${c.txt}).`;
        else {
          R.unrest++;
          evTxt += ` Spor se táhne, neklid +1 (${c.txt}).`;
        }
        break;
      }
      case "nemoc": {
        const c = await this.check(R, "stab", this.stoji(R, "spital") ? 2 : 0);
        if (c.ok) evTxt += ` Nemoc se podařilo zastavit (${c.txt}).`;
        else {
          R.unrest++;
          R.res.jidlo = Math.max(0, R.res.jidlo - 1);
          evTxt += ` Lidé umírají, neklid +1, jídlo −1 (${c.txt}).`;
        }
        break;
      }
    }
    if (ev.pj) gm.push(`${esc(ev.name)}: ${esc(ev.pj)}`);
    if (ev.id !== "klid") pub.push(`<em>Událost – ${esc(ev.name)}:</em> ${evTxt}`);

    // 7) Následky neklidu (jen při dlouhém zanedbání)
    R.unrest = Math.min(20, R.unrest);
    if (R.unrest >= 15) {
      const free = R.hexes.filter((h) => !R.settlements.some((s) => s.hexKey === h.key));
      const h = free[free.length - 1];
      if (h) {
        R.hexes = R.hexes.filter((x) => x !== h);
        ztracene = h;
        // Kdo nejvíc reptal, odešel. Bez toho by vzpoura brala další pole každý měsíc sama od sebe.
        R.unrest = Math.max(0, R.unrest - 5);
        pub.push(`Neklid přerostl ve vzpouru: hex ${h.key} (${TERRAIN[h.terrain].name}) se odtrhl. V zemi se trochu uklidnilo, neklid −5.`);
        this.log(st, `Vzpoura: panství přišlo o hex ${h.key} (${TERRAIN[h.terrain].name}).`);
      }
    } else if (R.unrest >= 10) pub.push("V zemi to vře: neklid je vysoký, všechny kontroly mají postih.");

    R.claims = 0;
    if (!manual) R.lastTurn = (R.lastTurn ?? now) + realmPeriod();
    else R.lastTurn = now;
    this.log(st, `<strong>${esc(R.name)}, měsíc ${R.turnNo}:</strong> ${pub.join(" ")}`);
    await this.saveAll(st);
    const sc = ztracene?.drawingId ? game.scenes.get(ztracene.sceneId) : null;
    if (sc?.drawings?.get(ztracene.drawingId)) await sc.deleteEmbeddedDocuments("Drawing", [ztracene.drawingId]);
    if (gm.length) await GMNotes.add(`<strong>Království, měsíc ${R.turnNo}:</strong> ${gm.join(" ")}`, R.turnNo);

    const stat = `Pokladna ${num(st.base.treasury)} zl · neklid ${R.unrest} (${unrest0 <= R.unrest ? "+" : ""}${R.unrest - unrest0}) · ${Object.entries(R.res).map(([k, v]) => `${RESOURCES[k].toLowerCase()} ${v}`).join(", ")}`;
    const head = `${esc(R.name)} – měsíc ${R.turnNo} (${gameDate(now)})`;
    if (game.settings.get(MOD, "announce")) await ChatMessage.create({ speaker: { alias: "Království" }, content: `<h3>${head}</h3><ul>${pub.map((x) => `<li>${x}</li>`).join("")}</ul><p>${stat}</p>` });
    if (gm.length || !game.settings.get(MOD, "announce"))
      await ChatMessage.create({
        speaker: { alias: "Království" },
        whisper: game.users.filter((u) => u.isGM).map((u) => u.id),
        content: `<h3>${head} – pro PJ</h3><ul>${[...gm, ...(game.settings.get(MOD, "announce") ? [] : pub)].map((x) => `<li>${x}</li>`).join("")}</ul><p>Hod na událost: ${d}. ${stat}</p>`
      });
  },

  frontHint: napovedaSveta,

  period: realmPeriod
};

/* ------------------------------------------------------------------ */
/* Zobrazení                                                            */
/* ------------------------------------------------------------------ */

function partyToken() {
  const sc = globalThis.canvas?.scene;
  if (!sc) return null;
  const t = canvas.tokens?.controlled?.[0]?.document ?? sc.tokens.find((x) => x.name === "Skupina") ?? sc.tokens.find((x) => x.actor?.type === "group");
  return t ? { sceneId: sc.id, tokenId: t.id, name: t.name } : null;
}

export const RealmViews = {
  partyToken,

  overview(st) {
    const R = st.realm;
    const size = Realm.size(R);
    const stats = Object.entries(STATS)
      .map(([k, s]) => {
        const p = Realm.statParts(R, k);
        const sign = (n) => (n >= 0 ? `+${n}` : `${n}`);
        return `<tr><td><i class="fa-solid ${s.icon}"></i> ${s.name}</td><td class="rup-num"><strong>${sign(p.total)}</strong></td><td class="rup-hint">úřad ${sign(p.role)} (${esc(p.roleName)}), budovy ${sign(p.bld)}, vylepšení ${sign(p.imp)}${p.unrest ? `, neklid ${p.unrest}` : ""}</td></tr>`;
      })
      .join("");
    const prod = Realm.production(R);
    return `<h2>${esc(R.name)}</h2>
<p>${size.name} · ${R.hexes.length} hexů · ${R.settlements.length} osad · SO kontrol <strong>${Realm.dc(R)}</strong> · neklid <strong>${R.unrest}</strong>/20</p>
<p>Pokladna (společná se základnou) <strong>${num(st.base.treasury)} zl</strong> · ${Object.entries(R.res).map(([k, v]) => `${RESOURCES[k]} <strong>${v}</strong>`).join(" · ")}</p>
<p class="rup-hint">Za měsíc zhruba: +${prod.gold} zl daní, ${Object.entries(prod.res).filter(([, v]) => v).map(([k, v]) => `${RESOURCES[k].toLowerCase()} +${v}`).join(", ") || "žádné suroviny"}; spotřeba jídla ${Realm.consumption(R)}. Další tah: ${gameDate((R.lastTurn ?? 0) + realmPeriod())}.</p>
<table class="rup-table"><thead><tr><th>Ukazatel</th><th>Bonus</th><th>Z čeho</th></tr></thead><tbody>${stats}</tbody></table>`;
  },

  page_kralovstvi(st, gm) {
    if (!st.realm) {
      if (!gm) return `<p>Družina zatím nevládne žádnému území.</p>`;
      const t = partyToken();
      const terr = Object.entries(TERRAIN).map(([k, v]) => `<option value="${k}">${esc(v.name)}</option>`).join("");
      return `<h3>Vyhlásit panství</h3>
<p class="rup-hint">Panství začíná jedním hexem na mapě s hlavní osadou. Postav token družiny na hex (nebo token vyber) a vyhlas panství. Každý měsíc herního času proběhne tah království: příjem, spotřeba, kontroly, činnosti a událost.</p>
<div class="rup-grid"><label>Název panství <input type="text" name="rname" placeholder="např. Panství Popelavé louky"></label>
<label>Hlavní osada <input type="text" name="rcapital" value="${esc(st.base.name)}"></label>
<label>Terén hexu <select name="rterrain">${terr}</select></label>
<label>Token <span>${t ? esc(t.name) : "<em>žádný (otevři mapu a vyber token)</em>"}</span></label></div>
<div class="rup-buttons"><button type="button" data-action="realmFound" ${t ? "" : "disabled"}><i class="fa-solid fa-crown"></i> Vyhlásit panství</button></div>`;
    }
    const R = st.realm;
    const actors = [...partyActors(), ...game.actors.filter((a) => a.type === "npc" && a.folder?.name?.match(/panstv|dvůr|úředn/i))];
    const roles = ROLES.map((r) => {
      const opts = [`<option value="">– neobsazeno –</option>`, ...actors.map((a) => `<option value="${a.id}" ${R.roles[r.id] === a.id ? "selected" : ""}>${esc(a.name)} (${r.skillName} ${Realm.skillMod(a, r.skill) >= 0 ? "+" : ""}${Realm.skillMod(a, r.skill)})</option>`)].join("");
      return `<tr><td>${r.name}</td><td>${STATS[r.stat].name}</td><td><select data-change="realmRole" data-role="${r.id}" ${gm ? "" : "disabled"}>${opts}</select></td></tr>`;
    }).join("");
    const factions = nexusFactions();
    const acts = ACTIVITIES.map((a) => `<option value="${a.id}">${esc(a.name)} (${STATS[a.stat].name}${a.cost ? `, ${a.cost} zl` : ""}${a.mat ? `, ${Realm.matText(a.mat)}` : ""})</option>`).join("");
    const queue = R.queue.map((q) => `<li>${esc(ACT[q.act]?.name)}${q.factionId ? ` – ${gm || znamaFrakce(q.factionId) ? esc(game.journal.get(q.factionId)?.name) : "někdo, koho neznáte"}` : ""}${q.by ? ` <em>(${esc(q.by)})</em>` : ""} <a data-action="realmUnqueue" data-id="${q.id}" data-tooltip="Zrušit"><i class="fa-solid fa-xmark"></i></a></li>`).join("");
    const known = factions.filter((f) => gm || znamaFrakce(f.id));
    return `${this.overview(st)}
<h3>Úřady</h3><p class="rup-hint">Ukazatel bere nejlepší dovednost ze svých dvou úřadů. Neobsazený ukazatel má −1.</p>
<table class="rup-table"><thead><tr><th>Úřad</th><th>Ukazatel</th><th>Držitel</th></tr></thead><tbody>${roles}</tbody></table>
<h3>Činnosti na příští tah (${R.queue.length}/${Realm.size(R).maxActs})</h3>
<ul>${queue || "<li>Nic naplánováno.</li>"}</ul>
<div class="rup-form"><label>Činnost <select name="ract">${acts}</select></label>
<label>Frakce <select name="rfaction"><option value="">–</option>${known.map((f) => `<option value="${f.id}">${esc(f.name)}</option>`).join("")}</select></label>
<button type="button" data-action="realmQueue" style="width:auto"><i class="fa-solid fa-plus"></i> Naplánovat</button></div>
<p class="rup-hint">${ACTIVITIES.map((a) => `<strong>${esc(a.name)}:</strong> ${esc(a.text)}`).join(" ")}</p>
${gm ? `<h3>Pro PJ</h3><div class="rup-buttons"><button type="button" data-action="realmTurn"><i class="fa-solid fa-forward"></i> Tah království teď</button>
<button type="button" data-action="realmAdj" data-k="unrest" data-v="1">Neklid +1</button><button type="button" data-action="realmAdj" data-k="unrest" data-v="-1">Neklid −1</button>
${Object.keys(RESOURCES).map((k) => `<button type="button" data-action="realmAdj" data-k="res" data-r="${k}" data-v="1">${RESOURCES[k]} +1</button>`).join("")}
<button type="button" data-action="realmRedraw"><i class="fa-solid fa-paintbrush"></i> Překreslit mapu</button></div>
<div class="rup-form"><label>Název <input type="text" name="rname2" value="${esc(R.name)}"></label><label>Barva <input type="color" name="rcolor" value="${esc(R.color)}"></label><button type="button" data-action="realmSave" style="width:auto">Uložit</button></div>` : ""}`;
  },

  page_uzemi(st, gm) {
    const R = st.realm;
    if (!R) return `<p>Nejdřív vyhlaste panství (záložka Vláda).</p>`;
    const K = kraje();
    const t = partyToken();
    const terr = Object.entries(TERRAIN).map(([k, v]) => `<option value="${k}">${esc(v.name)}</option>`).join("");
    const rows = R.hexes.map((h) => {
      const S = R.settlements.find((s) => s.hexKey === h.key);
      const T = TERRAIN[h.terrain];
      const uz = (h.territories ?? []).filter((t) => gm || znameUzemi(t));
      const imps = T.imp.filter((k) => k !== h.improvement).map((k) => {
        const d = IMPROVEMENTS[k];
        const cost = Math.round(d.cost * (K[h.kraj]?.nasobek ?? 1));
        return `<option value="${k}">${esc(d.name)} – ${cost} zl${Object.keys(d.mat).length ? `, ${Realm.matText(d.mat)}` : ""} (${esc(d.text)})</option>`;
      }).join("");
      const terrSel = gm ? `<select data-change="realmTerrain" data-key="${h.key}">${Object.entries(TERRAIN).map(([k, v]) => `<option value="${k}" ${k === h.terrain ? "selected" : ""}>${esc(v.name)}</option>`).join("")}</select>` : esc(T.name);
      return `<tr><td>${h.key}</td><td>${terrSel}</td><td>${esc(K[h.kraj]?.nazev ?? h.kraj)}${uz.length ? `<br><span class="rup-hint">${esc(uz.join(", "))}</span>` : ""}</td>
<td>${h.improvement ? esc(IMPROVEMENTS[h.improvement].name) : "–"}${h.blocked ? ` <strong class="rup-warn">nestvůra</strong>${gm ? ` <button type="button" data-action="realmUnblock" data-key="${h.key}" style="width:auto">Zahnáno</button>` : ""}` : ""}</td>
<td>${S ? `<strong>${esc(S.name)}</strong>` : `<input type="text" data-key="${h.key}" name="sname" placeholder="název osady" style="width:110px"> <button type="button" data-action="realmSettle" data-key="${h.key}" style="width:auto" data-tooltip="${Realm.settlementCost(R, h)} zl, 2 dřevo">Založit</button>`}</td>
<td>${imps ? `<select data-key="${h.key}" name="imp">${imps}</select> <button type="button" data-action="realmImprove" data-key="${h.key}" style="width:auto">Postavit</button>` : ""}
${gm ? `<a data-action="realmUnclaim" data-key="${h.key}" data-tooltip="Odebrat hex"><i class="fa-solid fa-trash"></i></a>` : ""}</td></tr>`;
    }).join("");
    return `<p>Zabráno ${R.hexes.length} hexů. V tomto tahu ještě jde zabrat ${Math.max(0, Realm.size(R).claims - R.claims)}.</p>
<div class="rup-form"><label>Token <span>${t ? esc(t.name) : "<em>žádný</em>"}</span></label><label>Terén <select name="cterrain">${terr}</select></label>
<button type="button" data-action="realmClaim" ${t ? "" : "disabled"} style="width:auto"><i class="fa-solid fa-flag"></i> Zabrat hex pod tokenem</button></div>
<p class="rup-hint">Nový hex musí sousedit s panstvím a stojí 10 zl × násobek kraje. Hex na území cizí frakce jí vadí (reputace −1).</p>
<table class="rup-table"><thead><tr><th>Hex</th><th>Terén</th><th>Kraj</th><th>Vylepšení</th><th>Osada</th><th>Stavět</th></tr></thead><tbody>${rows}</tbody></table>`;
  },

  page_osady(st, gm) {
    const R = st.realm;
    if (!R) return `<p>Nejdřív vyhlaste panství (záložka Vláda).</p>`;
    if (!R.settlements.length) return `<p>Panství nemá žádnou osadu. Založte ji v záložce Území.</p>`;
    const K = kraje();
    return R.settlements.map((S) => {
      const sz = Realm.settlementSize(S);
      const h = R.hexes.find((x) => x.key === S.hexKey);
      const nas = K[h?.kraj]?.nasobek ?? 1;
      const blds = S.buildings.map((b) => `<li>${esc(BLD[b.type]?.name)}${b.status === "stavba" ? ` <em>(hotovo s prvním tahem po ${gameDate(b.readyAt)})</em>` : ""}</li>`).join("");
      const opts = BUILDINGS.filter((d) => !d.teren || h?.terrain === d.teren).map((d) => `<option value="${d.id}">${esc(d.name)} – ${Math.round(d.cost * nas)} zl, ${Realm.matText(d.mat)}: ${esc(d.text)}</option>`).join("");
      return `<div class="rup-recipe rise-osada"><h3>${R.settlements[0] === S ? `<i class="fa-solid fa-crown"></i> ` : ""}${esc(S.name)} <small>${sz.name}</small></h3>${renderPanorama(S, h?.terrain)}
<p class="rise-meta"><span><i class="fa-solid fa-trowel-bricks"></i> ${S.buildings.length} z ${sz.slots} budov</span><span><i class="fa-solid fa-wheat-awn"></i> jídlo ${sz.food} za měsíc</span></p>
<ul class="rise-budovy">${blds || "<li>Zatím nic.</li>"}</ul>
<div class="rup-form"><select name="bld" data-sid="${S.id}" style="max-width:480px">${opts}</select><button type="button" data-action="realmBuild" data-sid="${S.id}" style="width:auto">Postavit</button></div></div>`;
    }).join("") + `<p class="rup-hint">Osada roste podle počtu hotových budov: Ves → Městečko (4) → Město (8) → Velkoměsto (14). Budovy dohromady dávají nejvýš +4 na ukazatel.</p>`;
  },

  journal(st) {
    if (!st.realm) return "";
    const R = st.realm;
    const sets = R.settlements.map((S) => `<li><strong>${esc(S.name)}</strong> (${Realm.settlementSize(S).name}): ${S.buildings.filter((b) => b.status === "hotovo").map((b) => esc(BLD[b.type]?.name)).join(", ") || "bez budov"}</li>`).join("");
    const roles = ROLES.map((r) => `${r.name}: ${esc(Realm.holder(R, r.id)?.name ?? "neobsazeno")}`).join(" · ");
    return `${this.overview(st)}<p>${roles}</p><h3>Osady</h3><ul>${sets}</ul>`;
  }
};
