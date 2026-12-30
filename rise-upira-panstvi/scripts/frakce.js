// Říše upíra – Frakce, cechy, záležitosti na Stole a dění na pozadí.
// Hlavní data jsou v deníku jen pro PJ (vlajka world.frakce, uložená jako text). Hráči dostanou
// v nastavení světa jen vyčištěnou kopii: známé frakce, otevřené karty bez poznámek a veřejnou kroniku.
// Body pověsti vede PJ panel (Renown), tady se jen čtou a mění přes jeho API.
import { MOD, SOCKET, Who, warn, esc, num, daySeconds, gameDate, partyActors, purseCp, changeMoney } from "./util.js";
import { AKCE as CECH, casSpolku, pridejVehlas, ma } from "./spolek.js";

export const TYDEN = 7;
export const MAX_KARET = 3;
export const POSLANY = 2;
/** Na jak dlouho se odloží splněný plán frakce (dny). */
export const ODKLAD = 28;

export const DOVEDNOSTI = {
  acr: "Akrobacie", ani: "Zacházení se zvířaty", arc: "Mystika", ath: "Atletika", dec: "Klamání", his: "Historie", ins: "Vhled",
  inv: "Pátrání", itm: "Zastrašování", med: "Lékařství", nat: "Příroda", per: "Přesvědčování", prc: "Vnímání", prf: "Vystupování",
  rel: "Náboženství", slt: "Čachry", ste: "Nenápadnost", sur: "Přežití"
};
export const DRUHY = {
  nabidka: { nazev: "Nabídka", popis: "Když ji necháte být, nic se nestane." },
  problem: { nazev: "Problém", popis: "Když ho necháte být, může to dopadnout špatně." },
  slyseni: { nazev: "Slyšení", popis: "Rozhodnete vy. Nehází se." }
};
export const STUPNE = [
  { max: -6, id: "nepratele", nazev: "Nepřátelé" },
  { max: -2, id: "protivnici", nazev: "Protivníci" },
  { max: 2, id: "lhostejni", nazev: "Lhostejní" },
  { max: 6, id: "spojenci", nazev: "Spojenci" },
  { max: Infinity, id: "sampioni", nazev: "Šampioni" }
];
export const stupen = (v) => STUPNE.find((s) => v <= s.max);
export const obtiznost = (so) => (so <= 11 ? "lehké" : so <= 14 ? "střední" : "těžké");

const zl = (n) => `${n > 0 ? "+" : "−"}${num(Math.abs(n))} zl`;
const panel = () => game.modules.get("rise-upira-pj")?.api;
const clone = (x) => foundry.utils.deepClone(x);
const rid = () => foundry.utils.randomID();

export function nexusFrakce() {
  return game.journal
    .filter((j) => j.flags?.["augur-nexus"]?.campaignEntity?.type === "faction")
    .sort((a, b) => a.name.localeCompare(b.name, "cs"));
}

/** Dovednost postavy: bonus z karty. */
export const bonus = (actor, dov) => {
  const s = actor?.system?.skills?.[dov];
  return Number(s?.total ?? s?.mod ?? 0) || 0;
};

export const Frakce = {
  /* ---------------------------------------------------------------- */
  /* Uložení                                                            */
  /* ---------------------------------------------------------------- */

  denik() {
    return game.journal.find((j) => j.getFlag("world", "rupRole") === "frakce-pj");
  },
  /** Celá data (jen PJ). */
  data() {
    let d = {};
    try {
      d = JSON.parse(this.denik()?.getFlag("world", "frakce") ?? "{}");
    } catch (e) {
      console.error(MOD, "Data frakcí nejdou přečíst.", e);
      throw e; // nikdy nepřepsat poškozená data prázdnými
    }
    return { f: {}, karty: [], zasoba: [], kronika: [], drby: [], hrdinove: {}, poslano: 0, tik: null, tyden: { povest: {}, plan: {} }, posledni: null, spolek: null, spolekNabidka: false, ...d };
  },
  async uloz(d) {
    d.kronika = d.kronika.slice(0, 300);
    d.karty = d.karty.filter((k) => k.stav !== "hotovo");
    let j = this.denik();
    const text = JSON.stringify(d);
    if (!j) {
      j = await JournalEntry.create({
        name: "Frakce a cechy – data PJ",
        ownership: { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.NONE },
        flags: { world: { rupRole: "frakce-pj", frakce: text } }
      });
    } else await j.setFlag("world", "frakce", text);
    await this.zverejni(d);
  },

  /** Celá data jako text a zpátky, pro vrácení balíčku změn v PJ panelu. */
  zalohuj() {
    return this.denik()?.getFlag("world", "frakce") ?? null;
  },
  async obnov(text) {
    if (text) await this.uloz(JSON.parse(text));
  },

  /** Pověst z PJ panelu; bez panelu se vede v našich datech. */
  povesti(d) {
    const r = panel()?.Renown;
    if (r?.journal?.()) return r.state().f;
    return Object.fromEntries(nexusFrakce().map((j) => [j.id, { value: d.f[j.id]?.povest ?? 0, known: !!d.f[j.id]?.zna }]));
  },

  /** Podoba dat pro okno. pj = false vrací přesně to, co smějí vidět hráči. */
  sestav(pj, d = this.data()) {
    const pov = this.povesti(d);
    const f = nexusFrakce()
      .filter((j) => pj || pov[j.id]?.known)
      .map((j) => {
        const m = d.f[j.id] ?? {};
        const cech = m.druh === "cech";
        const out = {
          id: j.id, jmeno: j.name, druh: m.druh ?? "frakce", ikona: m.ikona ?? "fa-flag", barva: m.barva ?? "#8a6420", heslo: m.heslo ?? "", sidlo: m.sidlo ?? "",
          popis: m.popis ?? "", vyhody: m.vyhody ?? {}, povest: pov[j.id]?.value ?? 0,
          hodnosti: cech ? (m.hodnosti ?? []) : [], clenove: cech ? (m.clenove ?? {}) : {}, zasluhy: m.zasluhy ?? {}, zadosti: cech ? (m.zadosti ?? {}) : {}
        };
        if (pj) Object.assign(out, { zna: !!pov[j.id]?.known, tajne: m.tajne ?? "", fronta: m.fronta ?? null, plan: this.plan(m), odlozeno: this.odlozeno(m), dalsiPlany: Math.max(0, (m.plany?.length ?? 0) - (m.planIdx ?? 0) - 1), vztahy: m.vztahy ?? {} });
        return out;
      });
    const zname = new Set(f.map((x) => x.id));
    const karty = d.karty
      .filter((k) => k.stav !== "hotovo")
      .sort((a, b) => a.do - b.do)
      .map((k) => {
        const out = {
          id: k.id, fid: zname.has(k.fid) ? k.fid : null, druh: k.druh, nazev: k.nazev, text: k.text, dovednosti: k.dovednosti ?? [],
          do: k.do, stav: k.stav, obtiznost: k.so ? obtiznost(k.so) : "", volby: (k.volby ?? []).map((v) => ({ nazev: v.nazev })), vybrano: k.vybrano ?? null, vybral: k.vybral ?? ""
        };
        if (pj) Object.assign(out, { pj: k.pj, so: k.so, uspech: k.uspech, neuspech: k.neuspech, volby: k.volby ?? [] });
        return out;
      });
    const out = { f, karty, hrdinove: d.hrdinove, poslano: d.poslano, kronika: d.kronika.filter((x) => pj || !x.pj).slice(0, pj ? 300 : 80).map((x) => (pj ? x : { t: x.t, text: x.text })) };
    Object.assign(out, { spolek: d.spolek ? clone(d.spolek) : null, spolekNabidka: !!d.spolekNabidka });
    if (pj) Object.assign(out, { spolekStary: d.spolekStary?.jmeno ?? "", zasoba: d.zasoba, tik: d.tik, posledni: d.posledni ? { co: d.posledni.co } : null });
    return out;
  },
  plan(m) {
    const p = m?.plany?.[m.planIdx ?? 0];
    return p ? { ...p, hodnota: Math.min(p.dilku, m.hodnota ?? 0) } : null;
  },
  /** Do kdy je splněný plán odložený, nebo 0. Kdyby se čas ve hře vrátil, odklad nikdy není delší než ODKLAD dní. */
  odlozeno(m, ted = game.time.worldTime) {
    return m?.odlozeno > ted ? Math.min(m.odlozeno, ted + ODKLAD * daySeconds()) : 0;
  },
  /** Zná družina tuhle frakci? Smí se ptát i hráč. */
  znama(id) {
    if (game.user.isGM) return !!this.povesti(this.data())[id]?.known;
    return (game.settings.get(MOD, "frakce")?.f ?? []).some((x) => x.id === id);
  },
  /** Kopie pro hráče do nastavení světa (zapisuje jen aktivní PJ, a jen když se něco změnilo). */
  async zverejni(d) {
    if (!game.users.activeGM?.isSelf || !this.denik()) return;
    const kopie = this.sestav(false, d);
    if (JSON.stringify(kopie) === JSON.stringify(game.settings.get(MOD, "frakce") ?? {})) return;
    await game.settings.set(MOD, "frakce", kopie);
  },
  /** Co má okno ukázat tomuto uživateli. */
  pohled(pj) {
    if (game.user.isGM) return this.sestav(pj);
    const p = game.settings.get(MOD, "frakce") ?? {};
    return { f: [], karty: [], hrdinove: {}, poslano: 0, kronika: [], spolek: null, ...clone(p) };
  },

  zapis(d, text, pj = false) {
    d.kronika.unshift({ t: game.time.worldTime, text, ...(pj ? { pj: true } : {}) });
  },

  /* ---------------------------------------------------------------- */
  /* Žádosti: hráč posílá přes socket, provádí je jen aktivní PJ, jedna po druhé */
  /* ---------------------------------------------------------------- */

  async zadost(typ, data = {}) {
    data.userId = game.user.id;
    if (game.users.activeGM?.isSelf) return this.proved(typ, data);
    if (!game.users.activeGM) return warn("Teď to nejde, PJ není ve hře.");
    game.socket.emit(SOCKET, { type: `frk:${typ}`, data });
  },
  _rada: Promise.resolve(),
  proved(typ, data) {
    const beh = this._rada.then(async () => {
      const user = game.users.get(data.userId);
      const hrac = ["vyridit", "poslat", "zvolit", "cech", "pozadat"];
      if (!hrac.includes(typ) && !user?.isGM) return;
      if (!this.akce[typ]) return;
      Who.userId = data.userId ?? null;
      try {
        return await this.akce[typ].call(this, data, user);
      } finally {
        Who.userId = null;
      }
    });
    this._rada = beh.catch((e) => {
      console.error(MOD, e);
      ui.notifications.error("Něco se nepovedlo, podrobnosti jsou v konzoli.");
    });
    return this._rada;
  },

  volny(d, actorId) {
    return !(d.hrdinove?.[actorId] && game.time.worldTime < d.hrdinove[actorId]);
  },
  poslatJde(d) {
    return !(d.poslano && game.time.worldTime < d.poslano);
  },

  /** Má vlastní cech družiny tuhle výhodu? Smí se ptát i hráč. */
  maVyhodu(id) {
    return ma(this.pohled(false).spolek, id);
  },
  bonusPoslaneho(S) {
    return POSLANY + (ma(S, "posel") ? 2 : 0);
  },

  akce: {
    /** Vlastní cech družiny: všechny změny jsou ve spolek.js. */
    async cech(data, user) {
      const co = Object.hasOwn(CECH, data.op) ? CECH[data.op] : null;
      if (co && user) await co(this, this.data(), data, user);
    },
    /** Hráč žádá o vyšší hodnost v cizím cechu, rozhodne PJ. */
    async pozadat({ id, actorId }, user) {
      const d = this.data();
      const m = d.f[id];
      const a = game.actors.get(actorId);
      if (!m?.hodnosti || !this.povesti(d)[id]?.known || !a?.testUserPermission(user, "OWNER")) return;
      if (!m.hodnosti[(m.clenove?.[actorId] ?? -1) + 1] || m.zadosti?.[actorId]) return;
      (m.zadosti ??= {})[actorId] = true;
      await this.uloz(d);
      if (!user.isGM) await this.sepni(game.journal.get(id)?.name ?? "Cech", `<p>${esc(a.name)} žádá o hodnost ${esc(m.hodnosti[(m.clenove?.[actorId] ?? -1) + 1].nazev)}.</p>`);
    },
    async odmitnout({ id, actorId }) {
      const d = this.data();
      if (d.f[id]?.zadosti) delete d.f[id].zadosti[actorId];
      await this.uloz(d);
    },
    /** Hrdina jde osobně. Hod už padl u hráče, sem přijde výsledek. */
    async vyridit({ id, actorId, dov, celkem }, user) {
      const d = this.data();
      const k = d.karty.find((x) => x.id === id && x.stav === "stul");
      const a = game.actors.get(actorId);
      if (!k || k.druh === "slyseni") return warn("Tahle záležitost už na stole není.");
      if (!a || !a.testUserPermission(user, "OWNER")) return;
      if (!(k.dovednosti ?? []).includes(dov) || !Number.isFinite(celkem)) return;
      if (!this.volny(d, a.id)) return warn(`${a.name} už tento týden jednu záležitost řeší.`);
      d.hrdinove[a.id] = game.time.worldTime + TYDEN * daySeconds();
      await this.vysledek(d, k, celkem >= k.so ? k.uspech : k.neuspech, { ok: celkem >= k.so, kdo: a.name, actor: a, jak: `${DOVEDNOSTI[dov]} ${celkem}`, hrdina: a.id });
    },
    async poslat({ id }) {
      const d = this.data();
      const k = d.karty.find((x) => x.id === id && x.stav === "stul");
      if (!k || k.druh === "slyseni") return warn("Tahle záležitost už na stole není.");
      if (!this.poslatJde(d)) return warn("Tento týden už jste někoho poslali.");
      d.poslano = game.time.worldTime + TYDEN * daySeconds();
      const r = await new Roll(`1d20 + ${this.bonusPoslaneho(d.spolek)}`).evaluate();
      await this.vysledek(d, k, r.total >= k.so ? k.uspech : k.neuspech, { ok: r.total >= k.so, kdo: "Poslaný člověk", jak: `hod ${r.total}`, bezPenez: true, poslano: true });
    },
    /** Slyšení: hráč navrhne, PJ potvrdí. */
    async zvolit({ id, i }, user) {
      const d = this.data();
      const k = d.karty.find((x) => x.id === id && x.druh === "slyseni");
      if (!k?.volby?.[i]) return;
      k.vybrano = i;
      k.vybral = user?.character?.name ?? user?.name ?? "";
      k.stav = "ceka";
      await this.uloz(d);
      if (!user?.isGM) await this.sepni(`Slyšení: ${esc(k.nazev)}`, `<p>${esc(k.vybral)} navrhuje: <strong>${esc(k.volby[i].nazev)}</strong>. Potvrdíš to na Stole.</p>`);
    },
    async potvrdit({ id, i }) {
      const d = this.data();
      const k = d.karty.find((x) => x.id === id && x.druh === "slyseni");
      const v = k?.volby?.[i ?? k?.vybrano];
      if (!v) return;
      await this.vysledek(d, k, v, { ok: null, kdo: "", jak: v.nazev });
    },
    async vratitVolbu({ id }) {
      const d = this.data();
      const k = d.karty.find((x) => x.id === id);
      if (!k) return;
      Object.assign(k, { stav: "stul", vybrano: null, vybral: "" });
      await this.uloz(d);
    },
    /** Propadlý problém: Platí = neúspěch, Prodloužit = další týden. */
    async plati({ id }) {
      const d = this.data();
      const k = d.karty.find((x) => x.id === id);
      if (k) await this.vysledek(d, k, k.neuspech, { ok: false, kdo: "", jak: "nikdo nepřišel" });
    },
    async prodlouzit({ id }) {
      const d = this.data();
      const k = d.karty.find((x) => x.id === id);
      if (!k) return;
      Object.assign(k, { stav: "stul", do: game.time.worldTime + TYDEN * daySeconds() });
      await this.uloz(d);
    },
    async stahnout({ id }) {
      const d = this.data();
      const k = d.karty.find((x) => x.id === id);
      if (!k) return;
      d.karty = d.karty.filter((x) => x !== k);
      if (k.zdroj) d.zasoba.unshift(k.zdroj);
      await this.uloz(d);
    },
    /** Připravená karta na stůl (jedním kliknutím). Neznámou frakci tím hráči poznají. */
    async polozit({ id, karta }) {
      const d = this.data();
      const z = karta ?? d.zasoba.find((x) => x.id === id);
      if (!z) return;
      if (!karta) d.zasoba = d.zasoba.filter((x) => x.id !== id);
      const k = { ...clone(z), id: rid(), stav: "stul", do: game.time.worldTime + (Number(z.dni) || TYDEN) * daySeconds(), ...(karta ? {} : { zdroj: clone(z) }) };
      d.karty.push(k);
      if (k.fid && !this.povesti(d)[k.fid]?.known) await this._zna(d, k.fid, true);
      await this.uloz(d);
      const j = game.journal.get(k.fid);
      await this.karta(DRUHY[k.druh].nazev, k.nazev, `<p>${esc(k.text)}</p><p class="rise-mala">${j ? `${esc(j.name)} · ` : ""}zbývá ${Number(k.dni) || TYDEN} dní</p>`, k.druh);
    },
    async zahodit({ id }) {
      const d = this.data();
      d.zasoba = d.zasoba.filter((x) => x.id !== id);
      await this.uloz(d);
    },

    /* --- Pověst a členství --- */
    async povest({ id, o, duvod, tise }) {
      const d = this.data();
      await this._povest(d, id, Number(o) || 0, String(duvod ?? "").slice(0, 200), !tise, !!tise);
      await this.uloz(d);
    },
    async zna({ id, zna }) {
      const d = this.data();
      await this._zna(d, id, !!zna);
      await this.uloz(d);
    },
    /** Hodnost v cechu: −1 = není člen. Povýšení strhne jednorázový poplatek z měšce postavy. */
    async hodnost({ id, actorId, h }) {
      const d = this.data();
      const m = d.f[id];
      const a = game.actors.get(actorId);
      h = Number(h);
      if (!m || !a) return;
      m.clenove ??= {};
      const pred = m.clenove[actorId] ?? -1;
      if (h === pred) return;
      const jmeno = game.journal.get(id)?.name;
      if (h > pred) {
        const cena = Number(m.hodnosti?.[h]?.prispevek) || 0;
        if (cena && !(await this._penize(a, -cena, `Poplatek: ${jmeno}`, "Jiné"))) {
          await this.uloz(d);
          return warn(`${a.name} nemá ${num(cena)} zl na poplatek.`);
        }
        this.zapis(d, `<strong>${esc(a.name)}</strong> má novou hodnost: ${esc(m.hodnosti[h].nazev)} (${esc(jmeno)})${cena ? `, poplatek ${num(cena)} zl` : ""}.`);
      } else if (h < 0) this.zapis(d, `<strong>${esc(a.name)}</strong> už není členem: ${esc(jmeno)}.`);
      if (m.zadosti) delete m.zadosti[actorId];
      if (h < 0) delete m.clenove[actorId];
      else m.clenove[actorId] = h;
      await this.uloz(d);
    },

    /* --- Plány frakcí --- */
    async plan({ id, o }) {
      const d = this.data();
      const m = d.f[id];
      const p = this.plan(m);
      if (!p) return;
      m.hodnota = Math.max(0, Math.min(p.dilku, p.hodnota + Number(o)));
      if (m.hodnota >= p.dilku) delete m.odlozeno; // PJ plán dokončil ručně
      await this.uloz(d);
    },
    async stalose({ id }) {
      const d = this.data();
      const m = d.f[id];
      const p = this.plan(m);
      if (!p) return;
      m.planIdx = (m.planIdx ?? 0) + 1;
      delete m.odlozeno;
      m.hodnota = 0;
      const j = game.journal.get(id);
      this.zapis(d, `${esc(j?.name)}: plán „${esc(p.nazev)}“ se splnil. ${esc(p.splneno)}`, true);
      if (p.zprava) this.zapis(d, esc(p.zprava));
      await this.uloz(d);
      if (p.zprava) await this.karta("Ve světě se povídá", "", `<p>${esc(p.zprava)}</p>`, "zprava", false);
    },
    async odlozit({ id }) {
      const d = this.data();
      const m = d.f[id];
      const p = this.plan(m);
      if (!p || p.hodnota < p.dilku) return; // druhé kliknutí už nemá co odložit
      m.hodnota = Math.max(0, p.dilku - 1);
      m.odlozeno = game.time.worldTime + ODKLAD * daySeconds();
      await this.uloz(d);
    },
    async tyden() {
      await this.tah(this.data(), true);
    },

    /* --- Založení a úprava --- */
    async nova({ jmeno, druh, uprava = {} }) {
      const j = await this.zaloz(jmeno, druh);
      const d = this.data();
      d.f[j.id] = { ...vychozi(druh), ...uprava, druh, nova: true };
      await this.uloz(d);
      return j;
    },
    async uprav({ id, zmeny }) {
      const d = this.data();
      d.f[id] = foundry.utils.mergeObject(d.f[id] ?? vychozi("frakce"), zmeny, { inplace: false });
      await this.uloz(d);
    },

    /** Vrátí poslední vyřízenou záležitost i se změnou pověsti, peněz a plánů. */
    async vratit() {
      const d = this.data();
      const p = d.posledni;
      if (!p) return;
      for (const [id, o] of p.povest) await this._povest(d, id, -o, "Vráceno zpět", false);
      for (const [aid, o] of p.zl) {
        const a = game.actors.get(aid);
        if (a) await this._penize(a, -o, `Vráceno: ${p.karta.nazev}`, "Jiné");
      }
      for (const [id, o] of p.plan) if (d.f[id]) d.f[id].hodnota = Math.max(0, (d.f[id].hodnota ?? 0) - o);
      if (p.hrdina) delete d.hrdinove[p.hrdina];
      if (p.poslano) d.poslano = 0;
      if (p.zasluha && d.f[p.zasluha[0]]?.zasluhy) d.f[p.zasluha[0]].zasluhy[p.zasluha[1]] = Math.max(0, (d.f[p.zasluha[0]].zasluhy[p.zasluha[1]] ?? 0) - 1);
      if (p.vehlas && d.spolek) {
        Object.assign(d.spolek, { vehlas: Math.max(0, d.spolek.vehlas - p.vehlas), tyden: Math.max(0, d.spolek.tyden - p.vehlas) });
        if (d.spolek.sezeni) d.spolek.sezeni.v = Math.max(0, d.spolek.sezeni.v - p.vehlas);
      }
      d.tyden = p.tyden;
      d.volno = p.volno ?? undefined;
      d.karty = d.karty.filter((k) => k.id !== p.karta.id);
      d.karty.push({ ...p.karta, stav: "stul", vybrano: null, vybral: "", do: Math.max(p.karta.do, game.time.worldTime + daySeconds()) });
      d.kronika = d.kronika.filter((x) => x.vec !== p.karta.id);
      d.posledni = null;
      await this.uloz(d);
    }
  },

  /* ---------------------------------------------------------------- */
  /* Dopady                                                             */
  /* ---------------------------------------------------------------- */

  async _zna(d, id, zna) {
    const r = panel()?.Renown;
    if (r?.journal?.()) await r.setKnown(id, zna);
    else (d.f[id] ??= {}).zna = zna;
  },
  /** Změní pověst a vrátí skutečný posun. */
  async _povest(d, id, o, duvod, oznamit, tise = false) {
    if (!o) return 0;
    const pred = this.povesti(d)[id]?.value;
    if (pred === undefined) return 0;
    const r = panel()?.Renown;
    if (r?.journal?.()) await r.change(id, o, duvod, oznamit, { tise });
    else (d.f[id] ??= {}).povest = Math.max(-10, Math.min(10, pred + o));
    return this.povesti(d)[id].value - pred;
  },
  async _penize(a, o, pozn, kategorie = o > 0 ? "Odměna" : "Jiné") {
    if (!o) return true;
    if (!(await changeMoney(a, o))) return false;
    try {
      await panel()?.Ledger?.add({ amt: o, cat: kategorie, who: a.name, note: pozn });
    } catch (e) {
      console.error(MOD, e);
    }
    return true;
  },
  /** Kladný posun u jedné frakce omezíme na týdenní strop, záporný ne. */
  _strop(d, co, id, o, max) {
    d.tyden ??= { povest: {}, plan: {} };
    const uz = d.tyden[co][id] ?? 0;
    const smi = o > 0 ? Math.min(o, Math.max(0, max - uz)) : o;
    if (smi > 0) d.tyden[co][id] = uz + smi;
    return smi;
  },

  /**
   * Volno mezi sezeními: jedna frakce smí ze Stolu získat nejvýš +1, ať trvá týden nebo pět.
   * Během sezení, nebo bez PJ panelu, vrací null a platí jen týdenní strop.
   */
  _volno(d) {
    const s = panel()?.Session?.get?.();
    if (!s || s.active) return null;
    const klic = `${s.no}:${s.started ?? 0}`;
    if (d.volno?.klic !== klic) d.volno = { klic, povest: {} };
    return d.volno.povest;
  },

  /** Smí teď posel panství u frakce něco získat? Platí stejný strop jako pro Stůl. */
  smiPosel(id) {
    const d = this.data();
    return (d.tyden?.povest?.[id] ?? 0) < 1 && (this._volno(d)?.[id] ?? 0) < 1;
  },
  /** Posel panství: změní pověst přes stejný strop jako Stůl a vrátí skutečný posun. */
  posel(id, o, duvod) {
    const beh = this._rada.then(async () => {
      const d = this.data();
      const volno = this._volno(d);
      const smi = volno && o > 0 ? Math.min(o, Math.max(0, 1 - (volno[id] ?? 0))) : o;
      const x = await this._povest(d, id, this._strop(d, "povest", id, smi, 1), duvod, true);
      if (volno && x > 0) volno[id] = (volno[id] ?? 0) + x;
      if (this.denik()) await this.uloz(d);
      return x;
    });
    this._rada = beh.catch(() => {});
    return beh;
  },

  async vysledek(d, k, out, { ok, kdo, actor = null, jak = "", bezPenez = false, hrdina = null, poslano = false }) {
    out ??= {};
    const zpet = { co: k.nazev, karta: clone(k), povest: [], zl: [], plan: [], hrdina, poslano, tyden: clone(d.tyden ?? { povest: {}, plan: {} }) };
    const verejne = [];
    const jenPJ = [];
    const volno = this._volno(d);
    zpet.volno = clone(d.volno ?? null);
    // Žádosti jdou jedna po druhé (viz proved), takže dva rychlé kliky kartu nevyřídí dvakrát.
    d.karty = d.karty.filter((x) => x.id !== k.id);
    for (const [id, o0] of Object.entries(out.povest ?? {})) {
      const chce = Number(o0);
      const smi = volno && chce > 0 ? Math.min(chce, Math.max(0, 1 - (volno[id] ?? 0))) : chce;
      if (smi < chce) jenPJ.push(`${esc(game.journal.get(id)?.name)}: pověst ${smi ? "jen +1" : "se nezvedla"}, za jedno volno víc nejde`);
      const o = await this._povest(d, id, this._strop(d, "povest", id, smi, Math.max(1, chce)), k.nazev, false);
      if (volno && o > 0) volno[id] = (volno[id] ?? 0) + o;
      if (!o) continue;
      zpet.povest.push([id, o]);
      const zname = this.povesti(d)[id]?.known;
      (zname ? verejne : jenPJ).push(`${esc(game.journal.get(id)?.name)}: pověst ${o > 0 ? "+" : "−"}${Math.abs(o)}`);
    }
    const castka = Number(out.zl) || 0;
    if (castka && !(bezPenez && castka > 0)) {
      const platici = actor ?? partyActors().sort((a, b) => purseCp(b) - purseCp(a))[0];
      if (platici && (await this._penize(platici, castka, k.nazev, castka > 0 ? "Odměna" : "Úplatky a dary"))) {
        zpet.zl.push([platici.id, castka]);
        verejne.push(`${esc(platici.name)} ${zl(castka)}`);
      } else jenPJ.push(`Na ${num(Math.abs(castka))} zl nikdo z družiny nemá, vyřeš to u stolu.`);
    }
    for (const [id, o0] of Object.entries(out.plan ?? {})) {
      const m = d.f[id];
      const p = this.plan(m);
      if (!p) continue;
      // Odložený plán nedokončí ani karta ze Stolu.
      const cil = Math.max(0, Math.min(this.odlozeno(m) ? p.dilku - 1 : p.dilku, p.hodnota + this._strop(d, "plan", id, Number(o0), 2)));
      if (cil === p.hodnota) continue;
      m.hodnota = cil;
      zpet.plan.push([id, cil - p.hodnota]);
      jenPJ.push(`${esc(game.journal.get(id)?.name)}: „${esc(p.nazev)}“ ${cil}/${p.dilku}`);
    }
    // Úspěch se počítá jako zásluha u frakce, a zvedá věhlas vlastního cechu.
    if (ok && hrdina && d.f[k.fid]) {
      const m = d.f[k.fid];
      (m.zasluhy ??= {})[hrdina] = (m.zasluhy[hrdina] ?? 0) + 1;
      zpet.zasluha = [k.fid, hrdina];
    }
    if (ok && (hrdina || poslano)) zpet.vehlas = pridejVehlas(d.spolek, 1);
    if (zpet.vehlas) verejne.push(`${esc(d.spolek.jmeno)}: věhlas +${zpet.vehlas}`);
    const hlava = ok === null ? "Rozhodnuto" : ok ? "Úspěch" : "Neúspěch";
    const veta = `<strong>${esc(k.nazev)}:</strong> ${kdo ? `${esc(kdo)}, ` : ""}${esc(ok === null ? jak : hlava.toLowerCase())}. ${esc(out.text ?? "")}${verejne.length ? ` <em>(${verejne.join(", ")})</em>` : ""}`;
    this.zapis(d, veta);
    d.kronika[0].vec = k.id;
    if (jenPJ.length) {
      this.zapis(d, jenPJ.join(" · "), true);
      d.kronika[0].vec = k.id;
    }
    d.posledni = zpet;
    await this.uloz(d);
    await this.karta(hlava, k.nazev, `<p>${esc(out.text ?? "")}</p><p class="rise-mala">${[kdo && `${esc(kdo)} (${esc(jak)})`, !kdo && esc(jak), ...verejne].filter(Boolean).join(" · ")}</p>`, ok === null ? "slyseni" : ok ? "nabidka" : "problem", false);
  },

  /* ---------------------------------------------------------------- */
  /* Dění na pozadí                                                     */
  /* ---------------------------------------------------------------- */

  /** Jeden týden světa: k6 za každou frakci s plánem (1 stojí, 2–5 jeden dílek, 6 dva). */
  async tah(d, rucne = false, hlasit = true) {
    const hotove = [];
    d.tyden = { povest: {}, plan: {} };
    for (const j of nexusFrakce()) {
      const m = d.f[j.id];
      const p = this.plan(m);
      if (!p || m.fronta || p.hodnota >= p.dilku) continue;
      if (this.odlozeno(m)) {
        m.odlozeno = this.odlozeno(m);
        continue;
      }
      const h = (await new Roll("1d6").evaluate()).total;
      // Po uplynutí odkladu se plán pohne vždycky, aby otázka zase přišla.
      const o = Math.min(m.odlozeno ? 2 : h === 1 ? 0 : h === 6 ? 2 : 1, p.dilku - p.hodnota);
      delete m.odlozeno;
      m.hodnota = p.hodnota + o;
      d.tyden.plan[j.id] = o;
      if (m.hodnota >= p.dilku) hotove.push(`<strong>${esc(j.name)}</strong>: ${esc(p.nazev)}`);
    }
    const pov = this.povesti(d);
    const i = d.drby.findIndex((x) => !x.fid || pov[x.fid]?.known);
    if (i >= 0) this.zapis(d, `<em>Povídá se:</em> ${esc(d.drby.splice(i, 1)[0].text)}`);
    d.tik = rucne ? game.time.worldTime : (d.tik ?? game.time.worldTime) + TYDEN * daySeconds();
    await this.uloz(d);
    if (hlasit) await this.chysta(hotove);
    return hotove;
  },
  async chysta(hotove) {
    if (hotove.length) await this.sepni("Ve světě se něco chystá", `<ul>${hotove.map((x) => `<li>${x}</li>`).join("")}</ul><p>Rozhodneš jedním kliknutím: Stalo se, nebo Odložit o 4 týdny.</p>`);
  },
  /** Posun herního času: propadlé karty a týdenní dění. */
  async cas(worldTime) {
    return (this._rada = this._rada.then(async () => {
      if (!this.denik()) return;
      let d = this.data();
      const propadle = d.karty.filter((k) => k.stav === "stul" && k.do <= worldTime);
      for (const k of propadle) {
        if (k.druh === "problem") k.stav = "propadlo";
        else {
          this.zapis(d, `<strong>${esc(k.nazev)}:</strong> lhůta prošla, už o tom nikdo nemluví.`);
          k.stav = "hotovo";
        }
      }
      if (d.tik === null) d.tik = worldTime;
      if (propadle.length || d.tik === worldTime) await this.uloz(d);
      d = this.data();
      const cech = await casSpolku(d, worldTime);
      if (cech.zmena) await this.uloz(d);
      // Po delším volnu jedna souhrnná zpráva, ne řada za sebou.
      const Z = cech.zpravy;
      if (Z.length > 1) await this.karta("Cech", `Zakázky: splněno ${Z.filter((x) => x.ok).length} z ${Z.length}`, Z.map((x) => `<p><strong>${esc(x.nazev)}</strong></p>${x.html}`).join(""), "nabidka", "cech", "Otevřít cech");
      else for (const x of Z) await this.karta(x.ok ? "Zakázka splněna" : "Zakázka se nepovedla", x.nazev, x.html, x.ok ? "nabidka" : "problem", "cech", "Otevřít cech");
      const zmeskano = Math.floor((worldTime - d.tik) / (TYDEN * daySeconds()));
      const hotove = new Set();
      for (let i = 0; i < Math.min(zmeskano, 4); i++) for (const x of await this.tah(this.data(), false, false)) hotove.add(x);
      await this.chysta([...hotove]);
      if (zmeskano > 4) {
        d = this.data();
        d.tik += (zmeskano - 4) * TYDEN * daySeconds();
        await this.uloz(d);
      }
      const problemy = propadle.filter((k) => k.stav === "propadlo");
      if (problemy.length) await this.sepni("Lhůta prošla", `<ul>${problemy.map((k) => `<li>${esc(k.nazev)}</li>`).join("")}</ul><p>Vyber: Platí, nebo Prodloužit o týden.</p>`);
    }).catch((e) => console.error(MOD, e)));
  },

  /* ---------------------------------------------------------------- */
  /* Zprávy v chatu                                                     */
  /* ---------------------------------------------------------------- */

  async karta(stitek, nadpis, telo, druh = "zprava", tlacitko = true, napis = "Otevřít Stůl") {
    await ChatMessage.create({
      speaker: { alias: "Kronika Říše" },
      content: `<div class="rise-chat ${druh}"><span class="rise-chat-stitek">${esc(stitek)}</span>${nadpis ? `<h3>${esc(nadpis)}</h3>` : ""}${telo}${tlacitko ? `<button type="button" data-rise-otevri="${tlacitko === true ? "stul" : tlacitko}"><i class="fa-solid fa-scroll"></i> ${napis}</button>` : ""}</div>`
    });
  },
  async sepni(nadpis, telo) {
    await ChatMessage.create({
      speaker: { alias: "Kronika Říše" },
      whisper: game.users.filter((u) => u.isGM).map((u) => u.id),
      content: `<div class="rise-chat pj"><span class="rise-chat-stitek">Jen pro PJ</span><h3>${esc(nadpis)}</h3>${telo}<button type="button" data-rise-otevri="pj"><i class="fa-solid fa-gavel"></i> Rozhodnout</button></div>`
    });
  },

  /* ---------------------------------------------------------------- */
  /* Založení frakce a nahrání obsahu                                   */
  /* ---------------------------------------------------------------- */

  /** Nová frakce v Augur Nexus: skrytý deník se stejnou stavbou, jakou mají ostatní frakce. */
  async zaloz(jmeno, druh = "frakce") {
    const vzor = nexusFrakce()[0];
    const t = Date.now();
    const j = await JournalEntry.create({
      name: jmeno,
      folder: vzor?.folder?.id ?? null,
      ownership: { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.NONE },
      pages: [{ name: jmeno, type: "text", text: { format: 1, content: `<h1>${esc(jmeno)}</h1>` } }],
      flags: {
        [MOD]: { zalozeno: druh },
        "augur-nexus": {
          campaignEntity: {
            id: `faction.${rid()}`, type: "faction", schemaVersion: 1, sourceModule: "augur-fantasy", createdTime: t, updatedTime: t,
            display: { name: jmeno, imageSrc: "icons/svg/castle.svg", coverImageSrc: "", color: vychozi(druh).barva, ownershipLabelStyle: "solid" },
            profile: { type: druh === "cech" ? "Cech" : "Frakce", method: "", drive: "", action: "", theme: "", focus: "", customFields: [] },
            ideology: { schemaVersion: 1, selections: [] },
            access: { playerVisibility: "hide", disclosure: { beliefs: { show: [], hide: [] }, thread: { show: [], hide: [] } } },
            dossier: { defaultTab: "profile", hiddenDefaultFields: [], authorityLabels: { leader: "", seat: "", parent: "" }, featuredConnectionId: "" },
            tags: ["fantasy", "organization"], projections: { actorUuid: null }, markerRefs: [], moduleData: {}
          }
        }
      }
    });
    return j;
  },

  /**
   * Nahraje obsah kampaně (soubor obsah-frakce.json). Průběh plánů, členství a otevřené karty nechá být,
   * takže jde spustit znovu po úpravě souboru. nanecisto = jen vypíše, co by udělal.
   */
  async nahraj(obsah, { nanecisto = false } = {}) {
    const d = this.data();
    const zprava = { nove: [], upravene: [], nenalezene: [], karty: 0, drby: 0 };
    const dle = Object.fromEntries(nexusFrakce().map((j) => [j.name, j.id]));
    for (const o of obsah.frakce) {
      if (!dle[o.jmeno]) {
        if (!o.nova) {
          zprava.nenalezene.push(o.jmeno);
          continue;
        }
        zprava.nove.push(o.jmeno);
        dle[o.jmeno] = nanecisto ? `nova-${zprava.nove.length}` : (await this.zaloz(o.jmeno, o.druh)).id;
      } else zprava.upravene.push(o.jmeno);
    }
    const naId = (m) => Object.fromEntries(Object.entries(m ?? {}).filter(([n]) => dle[n]).map(([n, v]) => [dle[n], v]));
    const dopad = (x) => (x ? { ...x, povest: naId(x.povest), plan: naId(x.plan) } : undefined);
    for (const { jmeno, vztahy, ...o } of obsah.frakce) {
      const id = dle[jmeno];
      if (!id) continue;
      const { planIdx = 0, hodnota = 0, clenove = {}, zasluhy = {}, zadosti = {}, odlozeno } = d.f[id] ?? {};
      d.f[id] = { ...o, vztahy: naId(vztahy), planIdx, hodnota, clenove, zasluhy, zadosti, ...(odlozeno ? { odlozeno } : {}) };
    }
    const byly = new Set([...d.karty, ...d.zasoba].map((k) => k.klic).filter(Boolean).concat(d.pouzite ?? []));
    for (const z of obsah.zalezitosti ?? []) {
      const klic = z.nazev;
      if (byly.has(klic) || !dle[z.frakce]) continue;
      d.zasoba.push({ id: rid(), klic, fid: dle[z.frakce], druh: z.druh, nazev: z.nazev, text: z.text, pj: z.pj ?? "", dovednosti: z.dovednosti ?? [], so: z.so ?? null, dni: z.dni ?? TYDEN, od: z.od ?? "", uspech: dopad(z.uspech), neuspech: dopad(z.neuspech), volby: (z.volby ?? []).map(dopad) });
      zprava.karty++;
    }
    const drby = new Set(d.pouziteDrby ?? []);
    for (const x of obsah.drby ?? []) {
      if (drby.has(x.text)) continue;
      drby.add(x.text);
      d.drby.push({ fid: dle[x.frakce] ?? null, text: x.text });
      zprava.drby++;
    }
    d.pouziteDrby = [...drby];
    d.pouzite = [...new Set([...byly, ...d.zasoba.map((k) => k.klic).filter(Boolean)])];
    d.tik ??= game.time.worldTime;
    if (!nanecisto) await this.uloz(d);
    return zprava;
  }
};

export function vychozi(druh) {
  return druh === "cech"
    ? {
        druh, ikona: "fa-hammer", barva: "#7a6a3a", heslo: "", sidlo: "", popis: "", vyhody: {}, tajne: "", fronta: null, plany: [], vztahy: {}, clenove: {},
        hodnosti: [{ nazev: "Učedník", prispevek: 5, vyhoda: "", podminka: "" }, { nazev: "Tovaryš", prispevek: 15, vyhoda: "", podminka: "Pověst aspoň +1." }, { nazev: "Mistr", prispevek: 40, vyhoda: "", podminka: "Pověst aspoň +3." }]
      }
    : { druh: "frakce", ikona: "fa-flag", barva: "#6e4a4a", heslo: "", sidlo: "", popis: "", vyhody: {}, tajne: "", fronta: null, plany: [], vztahy: {} };
}

export { gameDate };
