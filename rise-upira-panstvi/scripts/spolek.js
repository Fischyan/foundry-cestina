// Vlastní cech družiny: erb, lidé, zakázky, věhlas a výhody. Všechno je obecné, žádný děj kampaně.
// Uložení: pole „spolek“ v deníku jen pro PJ (stejný jako frakce), hráči dostávají kopii.
// Věhlas není pověst. Body pověsti u frakcí vede dál jen PJ panel.
import { esc, num, daySeconds, partyActors, purseCp, changeMoney, warn } from "./util.js";
import { cistyErb, VYCHOZI_ERB } from "./pixely.js";

export const ZALOZENI = 25;
export const PLAT = 2;
export const NAJEM = 10;
const TYDEN = 7;
export const STROP = 3;
export const STROP_SEZENI = 6; // víc věhlasu nepřibude, dokud se neodehraje další sezení (dlouhé volno by cech přeskočilo)

export const OBORY = {
  straz: { nazev: "Stráž", kdo: "zbraně a ochrana", ikona: "fa-shield-halved", cech: "Strážní cech" },
  kupci: { nazev: "Obchod", kdo: "kupci a vyjednávání", ikona: "fa-scale-balanced", cech: "Kupecký cech" },
  remeslo: { nazev: "Řemeslo", kdo: "dílny a opravy", ikona: "fa-hammer", cech: "Řemeslný cech" },
  hledaci: { nazev: "Hledání", kdo: "stopy, byliny a cesty", ikona: "fa-compass", cech: "Cech hledačů" }
};
export const STUPNE_CECHU = [
  { od: 0, nazev: "Parta", lidi: 2 },
  { od: 4, nazev: "Spolek", lidi: 3 },
  { od: 10, nazev: "Cech", lidi: 4 },
  { od: 18, nazev: "Velký cech", lidi: 5 },
  { od: 28, nazev: "Bratrstvo", lidi: 6 }
];
/** Na každém dalším stupni si družina vybere jednu ze dvou výhod. */
export const VYHODY = {
  2: [
    { id: "posel", nazev: "Ostřílený posel", ikona: "fa-user-tie", text: "Když na Stole někoho pošlete, má +4 místo +2." },
    { id: "postel", nazev: "Dveře dokořán", ikona: "fa-bed", text: "V cechu může být o jednoho člověka víc." }
  ],
  3: [
    { id: "jmeno", nazev: "Dobré jméno", ikona: "fa-coins", text: "Za splněné zakázky dostanete o polovinu víc zlaťáků." },
    { id: "vyber", nazev: "Plná nástěnka", ikona: "fa-clipboard-list", text: "Každý týden máte na výběr o dvě zakázky víc." }
  ],
  4: [
    { id: "pokus", nazev: "Druhý pokus", ikona: "fa-dice-d20", text: "Jednou týdně se nepovedená zakázka sama hodí znovu." },
    { id: "slava", nazev: "Písně o vás", ikona: "fa-music", text: "Za splněnou těžkou zakázku naplno má celá družina hrdinskou inspiraci." }
  ],
  5: [
    { id: "dum", nazev: "Cechovní dům", ikona: "fa-house-flag", text: "První stavba na vaší základně je zdarma, až ji budete mít." },
    { id: "verni", nazev: "Věrní až za hrob", ikona: "fa-heart", text: "Vaši lidé nechtějí plat." }
  ]
};
export const POVAHY = {
  opatrny: { nazev: "Drží se při zdi", text: "nikdy se nezraní" },
  ctizadost: { nazev: "Velké plány", text: "učí se dvakrát rychleji" },
  stastlivec: { nazev: "Šťastná ruka", text: "jedničku hází znovu" },
  hamiznost: { nazev: "Dlouhé prsty", text: "přinese o 3 zl víc" },
  houzev: { nazev: "Tuhý kořínek", text: "ze zranění se zotaví za 3 dny" }
};
const JMENA = ["Bertold", "Hanka", "Rufus", "Mechtilda", "Otmar", "Klára", "Vilém", "Rosina", "Kašpar", "Gertruda", "Lampert", "Johana", "Matyáš", "Uršula", "Valtr", "Dorota", "Tibor", "Heda", "Kristof", "Barbora", "Volfram", "Tereza", "Linhart", "Agáta"];
const PRIJMI = ["od Mlýna", "Křivý nos", "z Podhradí", "Sůva", "od Brodu", "Železo", "Bez bot", "Popel", "z Kopce", "Jehla", "Tichá voda", "Starý plášť", "od Lesa", "Hřebík", "Dva groše", "Pecka"];
export const OBTIZNOSTI = [
  { nazev: "Lehká", so: 12, zl: 6 },
  { nazev: "Střední", so: 15, zl: 10 },
  { nazev: "Těžká", so: 18, zl: 16 }
];
const ZAKAZKY = [
  ["straz", "Noční hlídka u skladu", "Kupec nespí. Chce, aby někdo nespal za něj.", 2],
  ["straz", "Doprovod povozu", "Cesta je krátká, les kolem ní ne.", 3],
  ["straz", "Vlci u ohrady", "Sedlák ztrácí ovce a trpělivost.", 3],
  ["straz", "Vymáhání dluhu", "Dlužník má dva psy a špatnou paměť.", 2],
  ["straz", "Pořádek na trhu", "Zloději kapes mají zase sezónu.", 2],
  ["kupci", "Prodat plesnivé sukno", "Je tmavé, hrubé a skoro celé.", 2],
  ["kupci", "Smír dvou sousedů", "Hádají se o plot, který už deset let nestojí.", 2],
  ["kupci", "Dojednat dodávku soli", "Sůl je. Jen o ni stojí všichni.", 3],
  ["kupci", "Najít kupce na koně", "Kulhá jen někdy.", 2],
  ["kupci", "Vyvolávač na den", "Hlasitý hlas a tlustá kůže podmínkou.", 1],
  ["remeslo", "Opravit střechu stodoly", "Prší dovnitř víc než ven.", 3],
  ["remeslo", "Okovat vrata", "Majitel nechce říct, čeho se bojí.", 2],
  ["remeslo", "Rakve na sklad", "Truhlář nestíhá. Letos nestíhá nikdo.", 3],
  ["remeslo", "Vyčistit studnu", "Něco v ní páchne. Snad jen listí.", 2],
  ["remeslo", "Spravit mlýnské kolo", "Skřípe tak, že z něj kysne mléko.", 3],
  ["hledaci", "Byliny z rašeliniště", "Rostou jen tam, kam se nikomu nechce.", 3],
  ["hledaci", "Ztracená pečetní truhlička", "Vypadla z vozu někde mezi dvěma vesnicemi.", 3],
  ["hledaci", "Zmapovat starou stezku", "Na mapě je rovná. Na místě ne.", 4],
  ["hledaci", "Kůže od lovců", "Lovci čekají v lese. Snad.", 2],
  ["hledaci", "Kdo krade svíce", "Kaple přichází o svíce, vždy v noci na úterý.", 2]
];
const SUROVINY = { remeslo: ["Palivové dříví (1 noc)", "Zvířecí kůže"], hledaci: ["Byliny (svazek)", "Zvířecí kůže"] };
const BALIK = "world.zbozi-rise-upira";

const rid = () => foundry.utils.randomID();
const n = (x) => Math.floor(Math.random() * x);
const z = (l) => l[n(l.length)];
const zaokr = (x) => Math.round(x * 100) / 100;
const dny = (t) => t * daySeconds();
const klice = Object.keys(OBORY);

/* ------------------------------------------------------------------ */
/* Pravidla (jen počítají, nic nemění)                                  */
/* ------------------------------------------------------------------ */

export const stupenCechu = (S) => STUPNE_CECHU.findLastIndex((s) => (S?.vehlas ?? 0) >= s.od) + 1;
export const ma = (S, id) => Object.values(S?.vyhody ?? {}).includes(id);
export const mista = (S) => STUPNE_CECHU[stupenCechu(S) - 1].lidi + (ma(S, "postel") ? 1 : 0);
/** Stupně, na kterých si družina ještě nevybrala výhodu. */
export const kVyberu = (S) => Object.keys(VYHODY).map(Number).filter((i) => i <= stupenCechu(S) && !S.vyhody?.[i]);
export const urovenCloveka = (c) => (c.zk >= 7 ? 3 : c.zk >= 3 ? 2 : 1);
export const bonusCloveka = (S, c, obor) => urovenCloveka(c) * 2 + (c.obor === obor ? 2 : 0) + (S.zamereni === obor ? 2 : 0);
export const naPraci = (S, c) => S.bezi.some((b) => b.kdo === c.id);
export const zraneny = (c) => (c.zranen ?? 0) > game.time.worldTime;
export const volniLide = (S) => S.lide.filter((c) => !naPraci(S, c) && !zraneny(c));
const soZakazky = (q, naplno) => OBTIZNOSTI[q.t].so - (naplno ? 0 : 3);
/** Šance na úspěch v procentech. Jednička neznamená nic zvláštního. */
export function sance(S, q, c, naplno) {
  const treba = soZakazky(q, naplno) - bonusCloveka(S, c, q.obor);
  let p = Math.max(0, Math.min(1, (21 - treba) / 20));
  if (c.povaha === "stastlivec" && treba > 1) p += p / 20;
  return Math.round(Math.min(1, p) * 100);
}
export function odmena(S, q, naplno, c = null) {
  const zl = OBTIZNOSTI[q.t].zl * (1 + 0.25 * (stupenCechu(S) - 1)) * (ma(S, "jmeno") ? 1.5 : 1) * (naplno ? 1 : 0.5) + (c?.povaha === "hamiznost" ? 3 : 0);
  return { zl: Math.round(zl), vec: q.vec && naplno ? q.vec : null, vehlas: naplno ? (q.t === 2 ? 2 : 1) : q.t > 0 ? 1 : 0 };
}

/* ------------------------------------------------------------------ */
/* Losování                                                             */
/* ------------------------------------------------------------------ */

function clovek(obor = z(klice), jmena = []) {
  let jmeno;
  do jmeno = `${z(JMENA)} ${z(PRIJMI)}`;
  while (jmena.includes(jmeno));
  return { id: rid(), jmeno, obor, povaha: z(Object.keys(POVAHY)), zk: 0, tvar: n(100000), zranen: 0 };
}
/** Nová nástěnka: tři zakázky (s výhodou pět), každá z jiného oboru, dokud to jde. A dva uchazeči. */
function nastenka(S) {
  const st = stupenCechu(S);
  // Zaměření cechu má jen první zakázka, další jsou z ostatních oborů.
  const obory = [S.zamereni, ...klice.filter((o) => o !== S.zamereni).sort(() => Math.random() - 0.5)];
  const byly = new Set(S.bezi.map((b) => b.nazev));
  S.zakazky = [];
  for (let i = 0; i < 3 + (ma(S, "vyber") ? 2 : 0); i++) {
    const obor = obory[i % obory.length];
    const [, nazev, text, d] = z(ZAKAZKY.filter((x) => x[0] === obor && !byly.has(x[1])));
    byly.add(nazev);
    // První je vždy lehká, aby bylo co dělat i na začátku. S postupem cechu přibývá těžkých.
    const t = i === 0 ? 0 : Math.min(2, Math.floor(Math.random() * (st >= 3 ? 3 : 2.4)));
    S.zakazky.push({ id: rid(), obor, nazev, text, dni: d, t, vec: SUROVINY[obor] && Math.random() < 0.6 ? { nazev: z(SUROVINY[obor]), ks: 1 + n(2) + (t === 2 ? 1 : 0) } : null });
  }
  const jmena = S.lide.map((c) => c.jmeno);
  S.uchazeci = [clovek(undefined, jmena)];
  S.uchazeci.push(clovek(z(klice.filter((o) => o !== S.uchazeci[0].obor)), [...jmena, S.uchazeci[0].jmeno]));
}

/* ------------------------------------------------------------------ */
/* Změny (volá je jen aktivní PJ přes Frakce.proved)                    */
/* ------------------------------------------------------------------ */

const cisloSezeni = () => {
  try {
    return game.settings.get("rise-upira-pj", "session")?.no ?? 0;
  } catch (e) {
    return null; // bez PJ panelu se sezení nepočítají, platí jen týdenní strop
  }
};
/** Kolik věhlasu ještě může přibýt do dalšího sezení. */
export const zbyvaSezeni = (S) => {
  const no = cisloSezeni();
  return no === null ? Infinity : Math.max(0, STROP_SEZENI - (S.sezeni?.no === no ? S.sezeni.v : 0));
};
/** Věhlas roste nejvýš o STROP za týden a o STROP_SEZENI mezi sezeními. Vrátí skutečný posun. */
export function pridejVehlas(S, o) {
  if (!S || !o) return 0;
  const smi = Math.max(0, Math.min(o, STROP - (S.tyden ?? 0), zbyvaSezeni(S)));
  S.vehlas += smi;
  S.tyden = (S.tyden ?? 0) + smi;
  const no = cisloSezeni();
  if (no !== null && smi) S.sezeni = { no, v: (S.sezeni?.no === no ? S.sezeni.v : 0) + smi };
  return smi;
}
async function hrdinskaInspirace() {
  for (const a of partyActors()) if (foundry.utils.hasProperty(a, "system.attributes.inspiration")) await a.update({ "system.attributes.inspiration": true });
}
/** Věc z cechu do batohu postavy, stejně jako u sběru surovin v PJ panelu. */
async function doBatohu(actor, { nazev, ks }) {
  const jmena = (x) => [x.name, x.originalName, x.flags?.babele?.originalName];
  const mam = actor.items.find((i) => i.name === nazev);
  if (mam) return mam.update({ "system.quantity": (Number(mam.system.quantity) || 0) + ks });
  const pack = game.packs?.get(BALIK);
  const e = pack && (await pack.getIndex()).find((x) => jmena(x).includes(nazev));
  const doc = e ? await pack.getDocument(e._id) : null;
  const data = doc ? doc.toObject() : { type: "loot", img: "icons/svg/item-bag.svg", system: {} };
  delete data._id;
  data.name = nazev;
  foundry.utils.setProperty(data, "system.quantity", ks);
  return actor.createEmbeddedDocuments("Item", [data]);
}
/** Splní nebo zkazí jednu zakázku. Vrátí text pro kroniku a chat. */
async function vyhodnot(F, S, b) {
  const c = S.lide.find((x) => x.id === b.kdo);
  if (!c) return null;
  const bonus = bonusCloveka(S, c, b.obor);
  const so = soZakazky(b, b.naplno);
  const hod = async () => (await new Roll("1d20").evaluate()).total;
  let h = await hod();
  if (h === 1 && c.povaha === "stastlivec") h = await hod();
  let znovu = false;
  if (h + bonus < so && ma(S, "pokus") && !S.pokus) {
    S.pokus = true;
    znovu = true;
    h = Math.max(h, await hod());
  }
  const ok = h + bonus >= so;
  const zlomky = [`hod ${h} + ${bonus} proti ${so}${znovu ? ", na druhý pokus" : ""}`];
  const pred = stupenCechu(S);
  if (ok) {
    const o = odmena(S, b, b.naplno, c);
    S.pokladna = zaokr(S.pokladna + o.zl);
    zlomky.unshift(`+${o.zl} zl do pokladny`);
    if (o.vec) {
      const mam = S.sklad.find((x) => x.nazev === o.vec.nazev);
      if (mam) mam.ks += o.vec.ks;
      else S.sklad.push({ ...o.vec });
      zlomky.unshift(`${o.vec.ks}× ${o.vec.nazev}`);
    }
    const v = pridejVehlas(S, o.vehlas);
    if (v) zlomky.unshift(`věhlas +${v}`);
    const u = urovenCloveka(c);
    c.zk += c.povaha === "ctizadost" ? 2 : 1;
    if (urovenCloveka(c) > u) zlomky.unshift(`${c.jmeno}: nová zkušenost, úroveň ${urovenCloveka(c)}`);
    S.splneno = (S.splneno ?? 0) + 1;
    if (b.naplno && b.t === 2 && ma(S, "slava")) {
      await hrdinskaInspirace();
      zlomky.unshift("celá družina má hrdinskou inspiraci");
    }
  } else if (b.naplno && h + bonus <= so - 5 && c.povaha !== "opatrny") {
    const d = c.povaha === "houzev" ? 3 : TYDEN;
    c.zranen = game.time.worldTime + dny(d);
    zlomky.unshift(`${c.jmeno}: zranění, ${d === 3 ? "3 dny" : `${d} dní`} mimo`);
  }
  const st = stupenCechu(S);
  const povyseni = st > pred ? `Nový stupeň: <strong>${STUPNE_CECHU[st - 1].nazev}</strong>. Vyberte si výhodu.` : "";
  F.d.kronika.unshift({ t: game.time.worldTime, text: `<strong>${esc(S.jmeno)}, ${esc(b.nazev)}:</strong> ${esc(c.jmeno)}, ${ok ? "splněno" : "nepovedlo se"}. <em>(${esc(zlomky.join(", "))})</em>${povyseni ? ` ${povyseni}` : ""}` });
  return { ok, nazev: b.nazev, html: `<p>${esc(c.jmeno)}</p><p class="rise-mala">${esc(zlomky.join(" · "))}</p>${povyseni ? `<p>${povyseni}</p>` : ""}` };
}

/** Posun herního času. Vrátí, jestli se něco změnilo, a zprávy do chatu. */
export async function casSpolku(d, worldTime) {
  const S = d.spolek;
  if (!S) return { zmena: false, zpravy: [] };
  const zpravy = [];
  let zmena = false;
  const hotove = S.bezi.filter((b) => b.do <= worldTime).sort((a, b) => a.do - b.do);
  if (hotove.length) {
    S.bezi = S.bezi.filter((b) => b.do > worldTime);
    for (const b of hotove) {
      const r = await vyhodnot({ d }, S, b);
      if (r) zpravy.push(r);
    }
    zmena = true;
  }
  const tydnu = Math.floor((worldTime - S.tik) / dny(TYDEN));
  if (tydnu > 0) {
    S.tik += tydnu * dny(TYDEN);
    S.tyden = 0;
    S.pokus = false;
    if (!ma(S, "verni")) S.dluh = zaokr((S.dluh ?? 0) + Math.min(tydnu, 4) * PLAT * S.lide.length);
    const plat = Math.min(S.dluh ?? 0, S.pokladna);
    S.pokladna = zaokr(S.pokladna - plat);
    S.dluh = zaokr((S.dluh ?? 0) - plat);
    nastenka(S);
    zmena = true;
    d.kronika.unshift({ t: worldTime, text: `<strong>${esc(S.jmeno)}:</strong> na nástěnce visí nové zakázky.${plat ? ` Plat lidem ${num(plat)} zl.` : ""}${S.dluh ? ` Na platech zbývá doplatit ${num(S.dluh)} zl.` : ""}` });
  }
  return { zmena, zpravy };
}

const platici = (user, actorId) => {
  const a = game.actors.get(actorId);
  return a?.type === "character" && a.testUserPermission(user, "OWNER") ? a : null;
};

/** Akce s cechem. F = modul Frakce, d = jeho data, user = kdo žádá. */
export const AKCE = {
  async nabidnout(F, d, { ano }, user) {
    if (!user.isGM || d.spolek) return;
    d.spolekNabidka = !!ano;
    await F.uloz(d);
    if (ano) await F.karta("Vlastní cech", "Můžete založit svůj cech", `<p>Jméno, erb a první člověk. Listina stojí ${ZALOZENI} zl.</p>`, "nabidka", "cech", "Založit cech");
  },
  async zalozit(F, d, { jmeno, heslo, zamereni, erb, actorId }, user) {
    jmeno = String(jmeno ?? "").trim().slice(0, 40);
    if (d.spolek) return warn("Vlastní cech už máte.");
    if (!user.isGM && !d.spolekNabidka) return;
    if (!jmeno || !OBORY[zamereni]) return warn("Cechu chybí jméno.");
    const a = platici(user, actorId);
    if (!a && !user.isGM) return;
    if (a && !(await F._penize(a, -ZALOZENI, `Zakládací listina: ${jmeno}`, "Jiné"))) return warn(`${a.name} nemá ${ZALOZENI} zl na zakládací listinu.`);
    const S = {
      jmeno, heslo: String(heslo ?? "").trim().slice(0, 80), zamereni, erb: cistyErb(erb ?? VYCHOZI_ERB), vehlas: 0, tyden: 0, pokladna: 0, dluh: 0, splneno: 0, pokus: false,
      zalozeno: game.time.worldTime, tik: game.time.worldTime, vyhody: {}, sklad: [], bezi: [], lide: [clovek(zamereni)], uchazeci: [], zakazky: []
    };
    nastenka(S);
    d.spolek = S;
    d.spolekNabidka = false;
    F.zapis(d, `Družina založila <strong>${esc(jmeno)}</strong>.${a ? ` Listinu zaplatil(a) ${esc(a.name)}, ${ZALOZENI} zl.` : ""}`);
    await F.uloz(d);
    await F.karta("Vlastní cech", jmeno, `${S.heslo ? `<p><em>„${esc(S.heslo)}“</em></p>` : ""}<p>${esc(OBORY[zamereni].cech)}. První se přidal člověk jménem ${esc(S.lide[0].jmeno)}.</p>`, "nabidka", "cech", "Otevřít cech");
  },
  async poslat(F, d, { id, kdo, naplno }) {
    const S = d.spolek;
    const q = S?.zakazky.find((x) => x.id === id);
    const c = S?.lide.find((x) => x.id === kdo);
    if (!q || !c) return warn("Tahle zakázka už na nástěnce není.");
    if (S.dluh > 0) return warn("Lidé čekají na plat. Nejdřív ho doplaťte.");
    if (naPraci(S, c) || zraneny(c)) return warn(`${c.jmeno} teď nemůže.`);
    S.zakazky = S.zakazky.filter((x) => x !== q);
    S.bezi.push({ ...q, kdo, naplno: !!naplno, od: game.time.worldTime, do: game.time.worldTime + dny(q.dni) });
    await F.uloz(d);
  },
  async najmout(F, d, { id }) {
    const S = d.spolek;
    const c = S?.uchazeci.find((x) => x.id === id);
    if (!c) return;
    if (S.lide.length >= mista(S)) return warn("V cechu už není místo.");
    if (S.pokladna < NAJEM) return warn(`V pokladně cechu není ${NAJEM} zl.`);
    S.pokladna = zaokr(S.pokladna - NAJEM);
    S.uchazeci = S.uchazeci.filter((x) => x !== c);
    S.lide.push(c);
    F.zapis(d, `<strong>${esc(S.jmeno)}:</strong> přidává se ${esc(c.jmeno)}.`);
    await F.uloz(d);
  },
  async propustit(F, d, { id }) {
    const S = d.spolek;
    const c = S?.lide.find((x) => x.id === id);
    if (!c || S.lide.length < 2) return;
    if (naPraci(S, c)) return warn(`${c.jmeno} má rozdělanou zakázku.`);
    S.lide = S.lide.filter((x) => x !== c);
    F.zapis(d, `<strong>${esc(S.jmeno)}:</strong> ${esc(c.jmeno)} odchází.`);
    await F.uloz(d);
  },
  async vyhoda(F, d, { stupen, vid }) {
    const S = d.spolek;
    const v = VYHODY[stupen]?.find((x) => x.id === vid);
    if (!S || !v || !kVyberu(S).includes(Number(stupen))) return;
    S.vyhody[stupen] = v.id;
    F.zapis(d, `<strong>${esc(S.jmeno)}</strong> má novou výhodu: ${esc(v.nazev)}.`);
    await F.uloz(d);
  },
  /** Kladná částka = vklad z měšce, záporná = výběr. */
  async penize(F, d, { actorId, zl }, user) {
    const S = d.spolek;
    const a = platici(user, actorId);
    zl = zaokr(Number(zl));
    if (!S || !a || !Number.isFinite(zl) || !zl) return;
    if (zl < 0 && S.pokladna < -zl) return warn("V pokladně cechu tolik není.");
    if (zl > 0 && purseCp(a) < zl * 100) return warn(`${a.name} nemá ${num(zl)} zl.`);
    if (!(await changeMoney(a, -zl))) return;
    S.pokladna = zaokr(S.pokladna + zl);
    if (S.dluh && S.pokladna) {
      const p = Math.min(S.dluh, S.pokladna);
      S.pokladna = zaokr(S.pokladna - p);
      S.dluh = zaokr(S.dluh - p);
    }
    F.zapis(d, `<strong>${esc(S.jmeno)}:</strong> ${esc(a.name)} ${zl > 0 ? "vkládá" : "vybírá"} ${num(Math.abs(zl))} zl.`);
    await F.uloz(d);
  },
  async vzit(F, d, { i, actorId }, user) {
    const S = d.spolek;
    const v = S?.sklad[i];
    const a = platici(user, actorId);
    if (!v || !a) return;
    // Nejdřív předmět, pak teprve zmizí ze skladu: při chybě se nic neztratí.
    await doBatohu(a, v);
    S.sklad.splice(i, 1);
    F.zapis(d, `<strong>${esc(S.jmeno)}:</strong> ${esc(a.name)} si bere ${v.ks}× ${esc(v.nazev)}.`);
    await F.uloz(d);
  },
  async erb(F, d, { jmeno, heslo, erb }) {
    const S = d.spolek;
    if (!S) return;
    S.erb = cistyErb(erb);
    S.jmeno = String(jmeno ?? "").trim().slice(0, 40) || S.jmeno;
    S.heslo = String(heslo ?? "").trim().slice(0, 80);
    await F.uloz(d);
  },
  /* --- Jen PJ --- */
  async uprav(F, d, { vehlas = 0, zl = 0, vyhodyZnovu = false, nastenkaZnovu = false }, user) {
    const S = d.spolek;
    if (!S || !user.isGM) return;
    S.vehlas = Math.max(0, S.vehlas + (Number(vehlas) || 0));
    S.pokladna = Math.max(0, zaokr(S.pokladna + (Number(zl) || 0)));
    for (const i of Object.keys(S.vyhody)) if (vyhodyZnovu || Number(i) > stupenCechu(S)) delete S.vyhody[i];
    if (nastenkaZnovu) nastenka(S);
    await F.uloz(d);
  },
  async zrusit(F, d, _x, user) {
    if (!d.spolek || !user.isGM) return;
    F.zapis(d, `<strong>${esc(d.spolek.jmeno)}</strong>: cech končí.`);
    d.spolekStary = d.spolek;
    d.spolek = null;
    await F.uloz(d);
  },
  async obnovit(F, d, _x, user) {
    if (d.spolek || !d.spolekStary || !user.isGM) return;
    d.spolek = d.spolekStary;
    d.spolekStary = null;
    F.zapis(d, `<strong>${esc(d.spolek.jmeno)}</strong> znovu existuje.`);
    await F.uloz(d);
  }
};
