// Stránka „Náš cech“: založení, erb, lidé, nástěnka zakázek, pokladna a výhody.
import { esc, num, daySeconds, partyActors, purseCp, warn } from "./util.js";
import { Frakce } from "./frakce.js";
import { erb, nahodnyErb, cistyErb, VYCHOZI_ERB, TVARY, DELENI, BARVY, ZNAKY } from "./pixely.js";
import { renderPanorama } from "./panorama.js";
import {
  OBORY, STUPNE_CECHU, VYHODY, POVAHY, OBTIZNOSTI, ZALOZENI, NAJEM, PLAT, STROP, zbyvaSezeni,
  stupenCechu, ma, mista, kVyberu, urovenCloveka, bonusCloveka, naPraci, zraneny, volniLide, sance, odmena
} from "./spolek.js";

const dni = (n) => (n === 1 ? "1 den" : n >= 2 && n <= 4 ? `${n} dny` : `${n} dní`);
const zbyva = (t) => Math.max(1, Math.ceil((t - game.time.worldTime) / daySeconds()));
const tl = (op, data, ikona, text, cls = "", dalsi = "") =>
  `<button type="button" class="${cls}" data-action="cech" data-op="${op}" ${Object.entries(data).map(([k, v]) => `data-${k}="${esc(v)}"`).join(" ")} ${dalsi}>${ikona ? `<i class="fa-solid ${ikona}"></i> ` : ""}${text}</button>`;
const obr = (src, cls, alt = "") => `<img class="rise-pixel ${cls}" src="${src}" alt="${esc(alt)}">`;
// Lidé nemají pixelovou podobiznu (Yancho, 29. 12. 2026), ale malovaný obrázek svého řemesla ze základní sady Foundry.
const REMESLA = {
  straz: ["equipment/shield/round-wooden-boss-steel-brown", "weapons/polearms/spear-flared-steel", "equipment/shield/heater-steel-boss-red", "weapons/swords/sword-guard-brown"],
  kupci: ["containers/bags/coinpouch-simple-leather-tan", "skills/social/diplomacy-handshake", "skills/social/trading-justice-scale-gold", "sundries/documents/document-sealed-brown-red"],
  remeslo: ["tools/smithing/hammer-sledge-steel-grey", "tools/hand/hammer-and-nail", "skills/trades/smithing-tongs-metal-red", "skills/trades/construction-carpentry-hammer"],
  hledaci: ["tools/navigation/map-marked-green", "tools/navigation/spyglass-telescope-brass", "tools/navigation/compass-brass-blue-red", "consumables/plants/herb-tied-bundle-green"]
};
const clovek = (c, cls) => {
  const sada = REMESLA[c.obor] ?? REMESLA.straz;
  return `<img class="rise-clovek ${cls}" src="icons/${sada[Math.abs(Math.trunc(Number(c.tvar)) || 0) % sada.length]}.webp" alt="">`;
};
const hvezdy = (n, z = 3) => `<span class="rise-hvezdy" role="img" aria-label="${n} ze ${z}">${"★".repeat(n)}<i>${"★".repeat(z - n)}</i></span>`;
const mojePostavy = () => partyActors().filter((a) => a.isOwner);

/** Číslo na záložce: výhoda k výběru, nebo volný člověk a zakázka pro něj. */
export const pocet = (D) => {
  const S = D.spolek;
  return S ? kVyberu(S).length + (S.dluh > 0 ? 1 : Math.min(volniLide(S).length, S.zakazky.length)) : 0;
};
export const erbCechu = (S, cls = "erb") => obr(erb(S.erb, stupenCechu(S)), cls, `Erb: ${S.jmeno}`);

/** Dům cechu roste se stupněm. Skládá se ze stejných obrázků jako osady. */
const DUM = [["domy"], ["domy", "hostinec"], ["domy", "hostinec", "dilny", "domy"], ["domy", "hostinec", "dilny", "trziste", "kasarna", "domy"], ["domy", "domy", "hostinec", "dilny", "trziste", "kasarna", "radnice", "hradby", "skola"]];
const KRAJINA = { straz: "kopce", kupci: "pole", remeslo: "pole", hledaci: "les" };
export const dumCechu = (S) =>
  renderPanorama({ id: S.jmeno, name: S.jmeno, buildings: DUM[stupenCechu(S) - 1].map((type) => ({ type, status: "hotovo" })) }, KRAJINA[S.zamereni]);

/* ------------------------------------------------------------------ */
/* Založení a erb                                                       */
/* ------------------------------------------------------------------ */

function volbyErbu(e) {
  const rada = (klic, popis, polozky) => `<div class="rise-erb-rada"><span>${popis}</span><div>${polozky.map(([nazev, html], i) => `<button type="button" class="rise-dilek ${e[klic] === i ? "vybrane" : ""}" data-action="cechErb" data-k="${klic}" data-v="${i}" aria-pressed="${e[klic] === i}" aria-label="${esc(nazev)}" data-tooltip="${esc(nazev)}">${html}</button>`).join("")}</div></div>`;
  const nahled = (zmena) => obr(erb({ ...e, ...zmena }), "maly");
  const barva = ([n, b]) => [n, `<i style="background:${b}"></i>`];
  return `<div class="rise-erb-nahled">${obr(erb(e), "erb velky", "Náhled erbu")}<button type="button" data-action="cechErb" data-k="nahodne"><i class="fa-solid fa-shuffle"></i> Zamíchat</button></div>
<div class="rise-erb-volby">${rada("znak", "Znamení", ZNAKY.map(([n], i) => [n, nahled({ znak: i })]))}${rada("b1", "Barva", BARVY.map(barva))}${rada("b2", "Druhá barva", BARVY.map(barva))}${rada("deleni", "Dělení", DELENI.map((n, i) => [n, nahled({ deleni: i })]))}${rada("tvar", "Tvar", TVARY.map((n, i) => [n, nahled({ tvar: i })]))}</div>`;
}
const dilna = (e) => `<div class="rise-erb-dilna" data-erb="${esc(JSON.stringify(e))}">${volbyErbu(e)}</div>`;

function zalozeni(D, pj, ui) {
  const e = cistyErb((ui.spErb ??= nahodnyErb()));
  const kdo = mojePostavy();
  return `<div class="rise-ram rise-zalozeni"><h3>Založit vlastní cech</h3>
<p>Dejte mu jméno a erb. Lidé z cechu pak plní zakázky, zatímco vy řešíte svoje věci.</p>
<div class="rup-grid"><label>Jméno <input type="text" name="spjmeno" maxlength="40" placeholder="např. Bratři od Černé lucerny"></label><label>Heslo <input type="text" name="spheslo" maxlength="80" placeholder="nemusí být"></label></div>
<h4>Čím se živí?</h4><div class="rise-obory" role="radiogroup">${Object.entries(OBORY).map(([id, o], i) => `<label class="rise-obor"><input type="radio" name="spobor" data-o="${id}" value="${id}" ${i === 0 ? "checked" : ""}><i class="fa-solid ${o.ikona}"></i><strong>${o.nazev}</strong><small>${o.kdo}</small></label>`).join("")}</div>
<p class="rise-mala">V tomhle oboru máte vždy +2 a jednu lehkou zakázku týdně. Změnit to později nejde.</p>
<h4>Erb</h4>${dilna(e)}
<div class="rup-form"><label>Listinu za ${ZALOZENI} zl platí <select name="spkdo">${kdo.map((a) => `<option value="${a.id}">${esc(a.name)} (má ${num(purseCp(a) / 100)} zl)</option>`).join("")}${pj ? `<option value="">nikdo, dostanou ji zdarma</option>` : ""}</select></label>
<button type="button" class="rup-primary" data-action="cechZalozit"><i class="fa-solid fa-stamp"></i> Založit cech</button></div></div>`;
}

/* ------------------------------------------------------------------ */
/* Cech                                                                 */
/* ------------------------------------------------------------------ */

function hlava(S, ui) {
  const st = stupenCechu(S);
  const s = STUPNE_CECHU[st - 1];
  const dal = STUPNE_CECHU[st];
  const p = dal ? ((S.vehlas - s.od) / (dal.od - s.od)) * 100 : 100;
  const maVyhody = Object.entries(S.vyhody).map(([i, id]) => VYHODY[i]?.find((v) => v.id === id)).filter(Boolean);
  return `<section class="rise-cech"><div class="rise-cech-dum">${dumCechu(S)}</div>
<div class="rise-cech-hlava">${erbCechu(S)}<div><h2>${esc(S.jmeno)}</h2>${S.heslo ? `<p class="rise-hacek">„${esc(S.heslo)}“</p>` : ""}
<p class="rise-meta"><span class="rise-stitek">${s.nazev}</span><span><i class="fa-solid ${OBORY[S.zamereni].ikona}"></i> ${OBORY[S.zamereni].cech}</span><span><i class="fa-solid fa-coins"></i> ${num(S.pokladna)} zl</span><span><i class="fa-solid fa-check"></i> splněno ${S.splneno ?? 0}</span></p>
<div class="rise-vehlas"><i role="img" aria-label="Věhlas ${S.vehlas}"><em style="width:${Math.min(100, p)}%"></em></i><span>${dal ? `Věhlas ${S.vehlas} z ${dal.od} · další stupeň ${dal.nazev}` : `Věhlas ${S.vehlas} · výš už to nejde`}</span></div>
<p class="rise-mala">${zbyvaSezeni(S) ? `Tento týden přibylo ${S.tyden ?? 0} ze ${STROP}.` : "Do dalšího sezení už věhlas nepřibude."} Věhlas dávají zakázky i úspěchy na Stole.</p></div></div>
${maVyhody.length ? `<div class="rise-vyhody">${maVyhody.map((v) => `<span data-tooltip="${esc(v.text)}"><i class="fa-solid ${v.ikona}"></i> <span><strong>${v.nazev}</strong><small>${v.text}</small></span></span>`).join("")}</div>` : ""}
<div class="rise-tl"><button type="button" data-action="frkUi" data-k="spUprav" data-v="${ui.spUprav ? "" : "1"}"><i class="fa-solid fa-pen"></i> ${ui.spUprav ? "Zavřít úpravy" : "Změnit erb a jméno"}</button></div></section>
${ui.spUprav ? `<div class="rise-ram"><div class="rup-grid"><label>Jméno <input type="text" name="spjmeno" maxlength="40" value="${esc(S.jmeno)}"></label><label>Heslo <input type="text" name="spheslo" maxlength="80" value="${esc(S.heslo)}"></label></div>${dilna(cistyErb(S.erb))}<div class="rise-tl"><button type="button" class="rup-primary" data-action="cechErbUloz"><i class="fa-solid fa-check"></i> Uložit</button></div></div>` : ""}`;
}

const volbaVyhody = (S) =>
  kVyberu(S)
    .slice(0, 1)
    .map((i) => `<section class="rise-volba"><h2>${STUPNE_CECHU[i - 1].nazev}: vyberte si výhodu</h2><p>Jen jednu, a už napořád.</p><div>${VYHODY[i].map((v) => tl("vyhoda", { stupen: i, vid: v.id, nazev: v.nazev }, "", `<i class="fa-solid ${v.ikona}"></i><strong>${v.nazev}</strong><span>${v.text}</span>`, "rise-karta-volby")).join("")}</div></section>`)
    .join("");

const textOdmeny = (o) => [`${o.zl} zl`, o.vec ? `${o.vec.ks}× ${esc(o.vec.nazev)}` : "", o.vehlas ? `věhlas +${o.vehlas}` : ""].filter(Boolean).join(" · ");

function zakazka(S, q, ui) {
  const volni = [...volniLide(S)].sort((a, b) => bonusCloveka(S, b, q.obor) - bonusCloveka(S, a, q.obor));
  const kdo = volni.find((c) => c.id === ui.spKdo?.[q.id]) ?? volni[0];
  const cesta = (naplno) => tl("poslat", { id: q.id, kdo: kdo.id, naplno: naplno ? 1 : "" }, naplno ? "fa-fire" : "fa-feather", `<span><strong>${naplno ? "Naplno" : "Opatrně"} · ${sance(S, q, kdo, naplno)} %</strong><small>${textOdmeny(odmena(S, q, naplno, kdo))}</small></span>`, "rise-cesta", S.dluh > 0 ? "disabled" : "");
  return `<article class="rise-karta rise-zakazka"><header><h3>${esc(q.nazev)}</h3>${hvezdy(q.t + 1)}</header>
<p class="rise-hacek">${esc(q.text)}</p><p class="rise-meta"><span><i class="fa-solid ${OBORY[q.obor].ikona}"></i> ${OBORY[q.obor].nazev}</span><span><i class="fa-solid fa-dice-d20"></i> ${OBTIZNOSTI[q.t].nazev}</span><span><i class="fa-solid fa-hourglass-half"></i> ${dni(q.dni)}</span></p>
${kdo ? `<div class="rise-koho" role="group" aria-label="Koho poslat">${volni.map((c) => `<button type="button" class="${c === kdo ? "vybrane" : ""}" data-action="cechKoho" data-id="${q.id}" data-kdo="${c.id}" aria-pressed="${c === kdo}">${clovek(c, "hlavicka")} ${esc(c.jmeno)} +${bonusCloveka(S, c, q.obor)}</button>`).join("")}</div><div class="rise-cesty">${cesta(false)}${cesta(true)}</div>` : `<p class="rise-mala">Teď není koho poslat.</p>`}</article>`;
}

const bezici = (S, b) => {
  const c = S.lide.find((x) => x.id === b.kdo);
  const p = Math.max(4, Math.min(100, ((game.time.worldTime - b.od) / (b.do - b.od)) * 100));
  return `<div class="rise-bezi">${c ? clovek(c, "hlavicka") : ""}<div><strong>${esc(b.nazev)}</strong><small>${esc(c?.jmeno ?? "")} · ${b.naplno ? "naplno" : "opatrně"} · ještě ${dni(zbyva(b.do))}</small><i><em style="width:${p}%"></em></i></div></div>`;
};

function osoba(S, c, pata) {
  const u = urovenCloveka(c);
  const dal = u === 1 ? 3 : u === 2 ? 7 : 0;
  return `<article class="rise-osoba">${clovek(c, "tvar")}<div><strong>${esc(c.jmeno)}</strong> ${hvezdy(u)}<small><i class="fa-solid ${OBORY[c.obor].ikona}"></i> ${OBORY[c.obor].nazev}${dal && c.zk ? ` · zkušenosti ${c.zk}/${dal}` : ""}</small><small><strong>${POVAHY[c.povaha].nazev}:</strong> ${POVAHY[c.povaha].text}</small>${pata}</div></article>`;
}

function lide(S) {
  const volno = mista(S) - S.lide.length;
  const stav = (c) => (naPraci(S, c) ? `<em class="rise-spech">na zakázce</em>` : zraneny(c) ? `<em class="rise-pozor">zranění, ještě ${dni(zbyva(c.zranen))}</em>` : `<em class="rise-volny">má volno</em>`);
  return `<h2>Lidé (${S.lide.length} z ${mista(S)})</h2><div class="rise-osoby">${S.lide.map((c) => osoba(S, c, `<span class="rise-osoba-pata">${stav(c)}${S.lide.length > 1 && !naPraci(S, c) ? tl("propustit", { id: c.id, nazev: c.jmeno }, "", "Propustit", "rise-tichy") : ""}</span>`)).join("")}</div>
<p class="rise-mala">${ma(S, "verni") ? "Vaši lidé nechtějí plat." : `Každý chce ${PLAT} zl týdně z pokladny cechu. Kdo tři zakázky splní, je lepší (+2), po sedmi ještě víc.`}</p>
${S.uchazeci.length ? `<h3>Chtějí se přidat</h3>${volno > 0 ? "" : `<p class="rise-mala">Místo bude na dalším stupni.</p>`}<div class="rise-osoby">${S.uchazeci.map((c) => osoba(S, c, tl("najmout", { id: c.id }, "fa-handshake", `Přijmout za ${NAJEM} zl`, "", volno > 0 && S.pokladna >= NAJEM ? "" : "disabled"))).join("")}</div>` : ""}`;
}

function pokladna(S) {
  const kdo = mojePostavy();
  const vyber = kdo.length ? `<label>Postava <select name="spactor">${kdo.map((a) => `<option value="${a.id}">${esc(a.name)} (${num(purseCp(a) / 100)} zl)</option>`).join("")}</select></label>` : "";
  return `<h2>Pokladna a sklad</h2>${S.dluh > 0 ? `<p class="rise-pozor">Na platech chybí ${num(S.dluh)} zl. Dokud je nedoplatíte, nikdo na zakázku nejde.</p>` : ""}<p>V pokladně je <strong>${num(S.pokladna)} zl</strong>.</p>
${vyber ? `<div class="rup-form">${vyber}<label>Částka <input type="number" name="spzl" min="1" step="1" value="10" inputmode="numeric" style="width:80px"> zl</label><button type="button" data-action="cechPenize" data-smer="1">Vložit</button><button type="button" data-action="cechPenize" data-smer="-1">Vybrat</button></div>` : ""}
${S.sklad.length ? `<ul class="rise-sklad">${S.sklad.map((v, i) => `<li><span>${v.ks}× ${esc(v.nazev)}</span>${vyber ? `<button type="button" data-action="cechVzit" data-i="${i}">Vzít do batohu</button>` : ""}</li>`).join("")}</ul>` : `<p class="rise-mala">Sklad je prázdný. Suroviny na výrobu nosí hledači a řemeslníci.</p>`}`;
}

const postup = (S) => {
  const st = stupenCechu(S);
  return `<details class="rise-vic" data-keep="rise-postup"><summary>Co přinesou další stupně</summary><table class="rup-table"><tbody>${STUPNE_CECHU.map((s, i) => `<tr class="${i + 1 > st ? "rup-unknown" : ""}"><td><strong>${s.nazev}</strong><br><small>věhlas ${s.od} · lidí ${s.lidi}</small></td><td>${(VYHODY[i + 1] ?? []).map((v) => `${S.vyhody[i + 1] === v.id ? `<i class="fa-solid fa-check"></i> ` : ""}<strong>${v.nazev}:</strong> ${v.text}`).join("<br>nebo ") || "začátek"}</td></tr>`).join("")}</tbody></table></details>`;
};

const proPJ = () => `<details class="rise-tajne" data-keep="rise-cech-pj"><summary><i class="fa-solid fa-user-secret"></i> Úpravy pro PJ</summary>
<p class="rise-mala">Zakázky se vyhodnotí samy, když ve hře uplyne jejich čas. Děj kampaně se jich netýká.</p>
<div class="rise-tl">${tl("uprav", { vehlas: 1 }, "", "Věhlas +1")}${tl("uprav", { vehlas: -1 }, "", "Věhlas −1")}${tl("uprav", { zl: 10 }, "", "+10 zl")}${tl("uprav", { zl: -10 }, "", "−10 zl")}${tl("uprav", { nastenkaznovu: 1 }, "fa-rotate", "Nové zakázky")}${tl("uprav", { vyhodyznovu: 1 }, "", "Vybrat výhody znovu")}</div>
<div class="rise-tl">${tl("zrusit", {}, "fa-trash", "Zrušit cech")}</div></details>`;

export function cech(D, pj, ui) {
  const S = D.spolek;
  if (!S) {
    const stary = pj && D.spolekStary ? `<div class="rise-tl">${tl("obnovit", {}, "fa-rotate-left", `Vrátit zrušený cech: ${esc(D.spolekStary)}`)}</div>` : "";
    return `${pj ? `<div class="rise-ram"><h3>${D.spolekNabidka ? "Hráči si teď můžou založit cech" : "Vlastní cech pro hráče"}</h3><p>${D.spolekNabidka ? "V jejich okně přibyla záložka Náš cech." : "Hráči o něm zatím nic nevidí. Nabídni jim ho, až bude vhodná chvíle, nebo ho založ s nimi tady."}</p><div class="rise-tl">${D.spolekNabidka ? tl("nabidnout", { ano: "" }, "fa-eye-slash", "Zase schovat") : tl("nabidnout", { ano: 1 }, "fa-gift", "Nabídnout hráčům", "rup-primary")}</div></div>${stary}` : ""}${zalozeni(D, pj, ui)}`;
  }
  return `${hlava(S, ui)}${volbaVyhody(S)}
${S.bezi.length ? `<h2>Na cestách</h2><div class="rise-bezici">${S.bezi.map((b) => bezici(S, b)).join("")}</div>` : ""}
<h2>Nástěnka</h2><p class="rise-mala">Vyberte, koho pošlete a jak moc do toho má jít. Nové zakázky přijdou za ${dni(zbyva(S.tik + 7 * daySeconds()))}.</p>
${S.zakazky.length ? `<div class="rise-sloupce">${S.zakazky.map((q) => zakazka(S, q, ui)).join("")}</div>` : `<p class="rise-prazdno">Nástěnka je prázdná.</p>`}
${lide(S)}${pokladna(S)}${postup(S)}${pj ? proPJ() : ""}`;
}

/* ------------------------------------------------------------------ */
/* Akce                                                                 */
/* ------------------------------------------------------------------ */

const hod = (app, n) => app.element.querySelector(`[name="${n}"]`)?.value?.trim() ?? "";
const erbZOkna = (app) => JSON.parse(app.element.querySelector(".rise-erb-dilna")?.dataset.erb ?? "{}");
const potvrd = (title, text, ano) => foundry.applications.api.DialogV2.confirm({ window: { title }, content: `<p>${text}</p>`, yes: { label: ano }, no: { label: "Ne", default: true }, rejectClose: false });

export const akce = {
  async cech(ev, el) {
    if (this.ukazka) return warn("Tohle je jen ukázka.");
    const { op, id, kdo, naplno, stupen, vid, ano, vehlas, zl, nazev, nastenkaznovu, vyhodyznovu } = el.dataset;
    if (op === "vyhoda" && !(await potvrd("Vybrat výhodu", `Vybrat <strong>${esc(nazev)}</strong>? Platí to napořád.`, "Vybrat"))) return;
    if (op === "propustit" && !(await potvrd("Propustit", `Opravdu propustit člověka jménem <strong>${esc(nazev)}</strong>?`, "Propustit"))) return;
    if (op === "zrusit" && !(await potvrd("Zrušit cech", "Zrušit cech i s lidmi a pokladnou? Tlačítkem Vrátit ho můžeš zase obnovit.", "Zrušit"))) return;
    el.disabled = true;
    try {
      await Frakce.zadost("cech", { op, id, kdo, naplno: !!naplno, stupen, vid, ano: !!ano, vehlas: Number(vehlas) || 0, zl: Number(zl) || 0, nastenkaZnovu: !!nastenkaznovu, vyhodyZnovu: !!vyhodyznovu });
    } finally {
      el.disabled = false;
    }
  },
  /** Vybírání erbu nic neukládá a nepřekresluje okno, rozepsané jméno tak zůstane. */
  cechErb(ev, el) {
    const box = el.closest(".rise-erb-dilna");
    const e = el.dataset.k === "nahodne" ? nahodnyErb() : { ...cistyErb(JSON.parse(box.dataset.erb)), [el.dataset.k]: Number(el.dataset.v) };
    box.dataset.erb = JSON.stringify(e);
    if (!this.ui.spUprav) this.ui.spErb = e;
    box.innerHTML = volbyErbu(e);
    if (el.dataset.k !== "nahodne") box.querySelector(`[data-k="${el.dataset.k}"][data-v="${el.dataset.v}"]`)?.focus();
  },
  async cechZalozit() {
    const jmeno = hod(this, "spjmeno");
    if (!jmeno) return warn("Napište, jak se cech jmenuje.");
    const zamereni = this.element.querySelector('[name="spobor"]:checked')?.value;
    await Frakce.zadost("cech", { op: "zalozit", jmeno, heslo: hod(this, "spheslo"), zamereni, erb: erbZOkna(this), actorId: hod(this, "spkdo") });
  },
  async cechErbUloz() {
    const data = { op: "erb", jmeno: hod(this, "spjmeno"), heslo: hod(this, "spheslo"), erb: erbZOkna(this) };
    this.ui.spUprav = "";
    await Frakce.zadost("cech", data);
    this.render();
  },
  cechKoho(ev, el) {
    (this.ui.spKdo ??= {})[el.dataset.id] = el.dataset.kdo;
    this.render();
  },
  async cechPenize(ev, el) {
    const zl = Math.abs(Number(hod(this, "spzl"))) * Number(el.dataset.smer);
    if (!zl) return warn("Napište částku.");
    await Frakce.zadost("cech", { op: "penize", actorId: hod(this, "spactor"), zl });
  },
  async cechVzit(ev, el) {
    el.disabled = true;
    await Frakce.zadost("cech", { op: "vzit", i: Number(el.dataset.i), actorId: hod(this, "spactor") });
  }
};
