// Záložky Stůl, Frakce, Kronika a PJ v okně Říše upíra.
import { MOD, esc, num, daySeconds, gameDate, partyActors, warn } from "./util.js";
import { Frakce, DOVEDNOSTI, DRUHY, STUPNE, stupen, bonus, MAX_KARET, TYDEN } from "./frakce.js";

const HLAVNI_FRONTY = 3;
const zn = (n) => (n >= 0 ? `+${n}` : `−${Math.abs(n)}`);
const dni = (n) => (n === 1 ? "1 den" : n >= 2 && n <= 4 ? `${n} dny` : `${n} dní`);
const zbyva = (t) => Math.max(0, Math.ceil((t - game.time.worldTime) / daySeconds()));
const tl = (akce, data, ikona, text, cls = "") =>
  `<button type="button" class="${cls}" data-action="frk" data-typ="${akce}" ${Object.entries(data).map(([k, v]) => `data-${k}="${esc(v)}"`).join(" ")}>${ikona ? `<i class="fa-solid ${ikona}"></i> ` : ""}${text}</button>`;
const ikona = (f, cls = "") => `<span class="rise-znak ${cls}" style="--barva:${esc(f?.barva ?? "#8a6420")}"><i class="fa-solid ${esc(f?.ikona ?? "fa-flag")}"></i></span>`;

/** Hrdinové, za které smí uživatel jednat. */
const hrdinove = () => partyActors().filter((a) => a.isOwner);

/** Hlavní fronty podle toho, na které odkazují frakce (jen pro PJ, jen ke čtení). */
export function fronty(D) {
  let l = [];
  try {
    l = game.modules.get("rise-upira-pj")?.api?.Fronts?.list?.() ?? [];
  } catch (e) {
    console.error(MOD, e);
  }
  const jmena = new Set(D.f.map((f) => f.fronta).filter(Boolean));
  return l.filter((c) => jmena.has(c.name)).slice(0, HLAVNI_FRONTY);
}

/** Co čeká na rozhodnutí PJ. */
export const ceka = (D) => D.karty.filter((k) => k.stav === "propadlo" || k.stav === "ceka").length + D.f.filter((f) => f.plan && f.plan.hodnota >= f.plan.dilku).length + zadosti(D).length;

/** Kdo žádá o vyšší hodnost v cechu. */
const zadosti = (D) => D.f.flatMap((f) => Object.keys(f.zadosti ?? {}).map((aid) => ({ f, a: game.actors.get(aid), h: (f.clenove[aid] ?? -1) + 1 })).filter((x) => x.a && f.hodnosti[x.h]));

/* ------------------------------------------------------------------ */
/* Stůl                                                                 */
/* ------------------------------------------------------------------ */

function dopad(D, v) {
  if (!v) return "nic";
  const jm = (id) => D.f.find((f) => f.id === id)?.jmeno ?? "?";
  const c = [
    ...Object.entries(v.povest ?? {}).map(([id, o]) => `${esc(jm(id))} ${zn(o)}`),
    ...Object.entries(v.plan ?? {}).map(([id, o]) => `plán ${esc(jm(id))} ${zn(o)}`),
    v.zl ? `${zn(v.zl)} zl` : ""
  ].filter(Boolean);
  return `${esc(v.text ?? "")}${c.length ? ` <em>(${c.join(", ")})</em>` : ""}`;
}

function karta(k, D, pj) {
  const f = D.f.find((x) => x.id === k.fid);
  const n = zbyva(k.do);
  const moji = hrdinove();
  let akce = "";
  if (k.stav === "propadlo") {
    akce = pj
      ? `<p class="rise-pozor">Lhůta prošla a nikdo nepřišel.</p><div class="rise-tl">${tl("plati", { id: k.id }, "fa-gavel", "Platí")}${tl("prodlouzit", { id: k.id }, "fa-hourglass-half", "Prodloužit o týden")}</div>`
      : `<p class="rise-pozor">Lhůta prošla. Uvidíte, jak to dopadne.</p>`;
  } else if (k.stav === "ceka") {
    akce = `<p class="rise-navrh"><i class="fa-solid fa-comments"></i> ${esc(k.vybral)} navrhuje: <strong>${esc(k.volby[k.vybrano]?.nazev)}</strong></p>`;
    akce += pj ? `<div class="rise-tl">${tl("potvrdit", { id: k.id }, "fa-check", "Potvrdit")}${tl("vratitVolbu", { id: k.id }, "fa-rotate-left", "Rozhodnout jinak")}</div>` : "";
  } else if (k.druh === "slyseni") {
    akce = `<div class="rise-tl rise-volby">${k.volby.map((v, i) => tl(pj ? "potvrdit" : "zvolit", { id: k.id, i }, "", esc(v.nazev))).join("")}</div>`;
  } else {
    const radky = moji
      .map((a) => {
        const volny = Frakce.volny(D, a.id);
        return `<div class="rise-jde"><span>${volny ? "Jde" : ""} <strong>${esc(a.name)}</strong></span>${
          volny
            ? k.dovednosti.map((s) => `<button type="button" data-action="frkHod" data-id="${k.id}" data-actor="${a.id}" data-dov="${s}"><i class="fa-solid fa-dice-d20"></i> ${DOVEDNOSTI[s]} ${zn(bonus(a, s))}</button>`).join("")
            : `<em>má tento týden práci</em>`
        }</div>`;
      })
      .join("");
    akce = `${radky}<div class="rise-tl">${Frakce.poslatJde(D) ? tl("poslat", { id: k.id }, "fa-user-tie", `Pošleme někoho (${zn(Frakce.bonusPoslaneho(D.spolek))}, bez odměny)`) : `<em class="rise-mala">Tento týden už jste někoho poslali.</em>`}</div>`;
  }
  const tajne = pj
    ? `<details class="rise-tajne" data-keep="rise-${k.id}"><summary><i class="fa-solid fa-user-secret"></i> Jen pro PJ</summary>${k.pj ? `<p>${esc(k.pj)}</p>` : ""}
${k.druh === "slyseni" ? k.volby.map((v) => `<p><strong>${esc(v.nazev)}:</strong> ${dopad(D, v)}</p>`).join("") : `<p><strong>SO ${k.so}.</strong></p><p><strong>Úspěch:</strong> ${dopad(D, k.uspech)}</p><p><strong>Neúspěch:</strong> ${dopad(D, k.neuspech)}</p>`}
<div class="rise-tl">${tl("stahnout", { id: k.id }, "fa-xmark", "Stáhnout ze stolu")}</div></details>`
    : "";
  return `<article class="rise-karta ${k.druh}">
<header><h3>${esc(k.nazev)}</h3><span class="rise-stitek ${k.druh}">${DRUHY[k.druh].nazev}</span></header>
<p class="rise-hacek">${esc(k.text)}</p>
<p class="rise-meta">${f ? `<span>${ikona(f, "maly")} ${esc(f.jmeno)}</span>` : ""}${k.stav === "stul" ? `<span class="${n <= 2 ? "rise-spech" : ""}"><i class="fa-solid fa-hourglass-half"></i> zbývá ${dni(n)}</span>` : ""}${k.obtiznost ? `<span><i class="fa-solid fa-dice-d20"></i> ${k.obtiznost}</span>` : ""}</p>
${akce}${tajne}</article>`;
}

export function stul(D, pj) {
  const postavy = partyActors()
    .map((a) => {
      const volny = Frakce.volny(D, a.id);
      return `<div class="rise-hrdina ${volny ? "" : "zaneprazdnen"}"><img src="${esc(a.img)}" alt=""><div><strong>${esc(a.name)}</strong><span>${volny ? "má volno" : `má práci, ještě ${dni(zbyva(D.hrdinove[a.id]))}`}</span></div></div>`;
    })
    .join("");
  const poradi = { propadlo: 0, ceka: 1, stul: 2 };
  const karty = [...D.karty].sort((a, b) => poradi[a.stav] - poradi[b.stav] || a.do - b.do);
  return `<section class="rise-rada"><h2><i class="fa-solid fa-chess-rook"></i> Kdo se čeho ujme?</h2>
<p>Každý z vás stihne jednu věc za týden. Jednou týdně můžete místo sebe někoho poslat.</p><div class="rise-hrdinove">${postavy}</div></section>
${karty.length ? `<div class="rise-sloupce">${karty.map((k) => karta(k, D, pj)).join("")}</div>` : `<p class="rise-prazdno">Na stole teď nic neleží.</p>`}
${pj && !karty.length ? `<div class="rise-tl stred"><button type="button" data-action="rupPage" data-page="pj"><i class="fa-solid fa-scroll"></i> Vybrat připravenou záležitost</button></div>` : ""}`;
}

/* ------------------------------------------------------------------ */
/* Frakce a cechy                                                       */
/* ------------------------------------------------------------------ */

function pruh(v) {
  const s = stupen(v);
  const w = (Math.abs(v) / 10) * 50;
  return `<div class="rise-povest" role="img" aria-label="Pověst ${v} z 10"><span class="${v < 0 ? "minus" : "plus"}" style="left:${v < 0 ? 50 - w : 50}%;width:${w}%"></span><i></i></div><span class="rise-stupen ${s.id}">${s.nazev}</span>`;
}

function vyhody(f) {
  const v = f.povest;
  const s = stupen(v).id;
  const ted = { nepratele: ["nepratele"], protivnici: ["protivnici"], lhostejni: [], spojenci: ["spojenci"], sampioni: ["spojenci", "sampioni"] }[s].map((x) => f.vyhody[x]).filter(Boolean);
  const dal = v < 3 ? ["spojenci", 3] : v < 7 ? ["sampioni", 7] : null;
  return `${ted.length ? `<p><strong>Teď:</strong> ${ted.map(esc).join(" ")}</p>` : ""}${dal && f.vyhody[dal[0]] ? `<p class="rise-dal"><strong>${STUPNE.find((x) => x.id === dal[0]).nazev} (od ${zn(dal[1])}):</strong> ${esc(f.vyhody[dal[0]])}</p>` : ""}`;
}

function cech(f, pj) {
  if (!f.hodnosti.length) return "";
  const radky = f.hodnosti
    .map((h, i) => {
      const kdo = Object.entries(f.clenove).filter(([, x]) => x === i).map(([id]) => esc(game.actors.get(id)?.name ?? "?"));
      return `<tr><td><strong>${esc(h.nazev)}</strong>${h.prispevek ? `<br><small>${num(h.prispevek)} zl jednou</small>` : ""}</td><td>${esc(h.vyhoda)}${h.podminka ? `<br><small>${esc(h.podminka)}</small>` : ""}</td><td>${kdo.join(", ") || "–"}</td></tr>`;
    })
    .join("");
  const zmena = partyActors()
    .filter((a) => pj || a.isOwner)
    .map((a) => {
      const h = f.clenove[a.id] ?? -1;
      const dal = f.hodnosti[h + 1];
      const zas = f.zasluhy?.[a.id] ?? 0;
      const cena = dal?.prispevek ? ` (−${num(dal.prispevek)} zl)` : "";
      const tlacitka = pj
        ? `${dal ? `<button type="button" data-action="frkHodnost" data-id="${f.id}" data-actor="${a.id}" data-h="${h + 1}"><i class="fa-solid fa-angles-up"></i> ${h < 0 ? "Přijmout" : "Povýšit"}: ${esc(dal.nazev)}${cena}</button>` : ""}${h >= 0 ? `<button type="button" class="rise-tichy" data-action="frkHodnost" data-id="${f.id}" data-actor="${a.id}" data-h="${h - 1}">${h ? "Snížit" : "Vyloučit"}</button>` : ""}`
        : f.zadosti?.[a.id]
          ? `<em class="rise-mala">Žádost čeká na odpověď.</em>`
          : dal
            ? `<button type="button" data-action="frkZadost" data-id="${f.id}" data-actor="${a.id}"><i class="fa-solid fa-angles-up"></i> ${h < 0 ? "Požádat o přijetí" : `Požádat o povýšení: ${esc(dal.nazev)}`}${cena}</button>`
            : "";
      return `<div class="rise-jde"><span><strong>${esc(a.name)}</strong> ${h < 0 ? "není členem" : esc(f.hodnosti[h].nazev)}${zas ? ` · zásluhy ${zas}` : ""}</span>${tlacitka}</div>`;
    })
    .join("");
  return `<table class="rup-table"><thead><tr><th>Hodnost</th><th>Co dává</th><th>Kdo z vás</th></tr></thead><tbody>${radky}</tbody></table>${zmena}<p class="rise-mala">Zásluha je každá záležitost, kterou postava pro cech na Stole vyřídí.</p>`;
}

function dilky(p) {
  return `<span class="rise-dilky" role="img" aria-label="${p.hodnota} z ${p.dilku}">${Array.from({ length: p.dilku }, (_, i) => `<i class="${i < p.hodnota ? "plny" : ""}"></i>`).join("")}</span>`;
}

function frakce1(f, D, pj, ui) {
  const sl = pj && !f.zna;
  const souperi = pj ? Object.entries(f.vztahy).filter(([, v]) => v < 0).map(([id]) => D.f.find((x) => x.id === id)?.jmeno).filter(Boolean) : [];
  return `<details class="rise-frakce ${sl ? "neznama" : ""}" data-frakce="${f.id}" ${ui.otevrene.has(f.id) ? "open" : ""}>
<summary>${ikona(f)}<span class="rise-jmeno"><strong>${esc(f.jmeno)}</strong><small>${f.druh === "cech" ? "Cech" : "Frakce"}${sl ? " · hráči neznají" : ""}</small></span>
<span class="rise-pov">${pj ? tl("povest", { id: f.id, o: -1 }, "fa-minus", "", "rise-krok") : ""}<span class="rise-pov2">${pruh(f.povest)}</span>${pj ? tl("povest", { id: f.id, o: 1 }, "fa-plus", "", "rise-krok") : ""}</span></summary>
<div class="rise-telo">
${sl ? `<div class="rise-tl">${tl("zna", { id: f.id, zna: 1 }, "fa-eye", "Ukázat hráčům")}</div>` : ""}
${pj ? `<div class="rise-tl rise-zmena"><span>Změnit pověst</span>${[-4, -2, 2, 3].map((o) => tl("povest", { id: f.id, o }, "", zn(o), "rise-krok")).join("")}<input type="text" name="duvod-${f.id}" placeholder="Důvod (nemusíš)"><label class="rise-tise"><input type="checkbox" data-tise ${ui.tise ? "checked" : ""}> potichu, hráčům nic nepsat</label></div>` : ""}${f.heslo ? `<p class="rise-hacek">„${esc(f.heslo)}“</p>` : ""}${f.sidlo ? `<p class="rise-meta"><span><i class="fa-solid fa-location-dot"></i> ${esc(f.sidlo)}</span></p>` : ""}<p>${esc(f.popis)}</p>${vyhody(f)}${cech(f, pj)}
${pj ? `<details class="rise-tajne" data-keep="rise-tajne-${f.id}"><summary><i class="fa-solid fa-user-secret"></i> Tajné</summary>${f.tajne ? `<p>${esc(f.tajne)}</p>` : ""}
${f.plan ? `<p><strong>${esc(f.plan.nazev)}</strong> ${dilky(f.plan)}<br>${esc(f.plan.dalsi)}</p><p><strong>Až se to splní:</strong> ${esc(f.plan.splneno)}</p>` : f.fronta ? `<p>Patří k hlavní události <strong>${esc(f.fronta)}</strong>. Tu posouváš na stránce Svět.</p>` : `<p>Zrovna nic neplánuje.</p>`}
${souperi.length ? `<p><strong>Soupeři:</strong> ${souperi.map(esc).join(", ")}</p>` : ""}
<div class="rise-tl"><button type="button" data-action="frkUprav" data-id="${f.id}"><i class="fa-solid fa-pen"></i> Upravit</button>${f.zna ? tl("zna", { id: f.id, zna: 0 }, "fa-eye-slash", "Skrýt před hráči") : ""}</div></details>` : ""}
</div></details>`;
}

export function frakce(D, pj, ui) {
  const filtr = ui.filtr ?? "vse";
  const seznam = D.f
    .filter((f) => filtr === "vse" || f.druh === filtr)
    .sort((a, b) => (pj ? Number(b.zna) - Number(a.zna) : 0) || b.povest - a.povest || a.jmeno.localeCompare(b.jmeno, "cs"));
  const nova = !pj
    ? ""
    : ui.nova
      ? `<div class="rise-ram"><div class="rup-form"><label>Jméno <input type="text" name="fjmeno" placeholder="např. Cech pivovarníků"></label>
<label>Druh <select name="fdruh"><option value="frakce">Frakce</option><option value="cech">Cech</option></select></label>
<button type="button" data-action="frkNova"><i class="fa-solid fa-check"></i> Uložit</button><button type="button" data-action="frkUi" data-k="nova" data-v="">Zavřít</button></div>
<p class="rise-mala">Ikonu, barvu i hodnosti doplním. Hráči ji neuvidí, dokud neklikneš na „Ukázat hráčům“.</p></div>`
      : `<button type="button" data-action="frkUi" data-k="nova" data-v="1"><i class="fa-solid fa-plus"></i> Nová</button>`;
  const f = [["vse", "Vše"], ["frakce", "Frakce"], ["cech", "Cechy"]].map(([k, t]) => `<button type="button" class="${filtr === k ? "vybrane" : ""}" data-action="frkUi" data-k="filtr" data-v="${k}">${t}</button>`).join("");
  return `<div class="rise-lista">${f}${ui.nova ? "" : nova}</div>${ui.nova ? nova : ""}
${seznam.length ? seznam.map((x) => frakce1(x, D, pj, ui)).join("") : `<p class="rise-prazdno">${filtr === "cech" ? "Zatím neznáte žádný cech." : "Zatím nikoho neznáte."}</p>`}`;
}

/* ------------------------------------------------------------------ */
/* Kronika                                                              */
/* ------------------------------------------------------------------ */

export function kronika(D, pj, zbytek = []) {
  const vse = [...D.kronika, ...zbytek].sort((a, b) => b.t - a.t).slice(0, 150);
  let den = "";
  const radky = vse
    .map((x) => {
      const dd = gameDate(x.t);
      const h = dd === den ? "" : `<h3>${dd}</h3>`;
      den = dd;
      return `${h}<p class="rise-zaznam ${x.pj || x.gm ? "jenpj" : ""}">${x.text}</p>`;
    })
    .join("");
  return `${pj && D.posledni ? `<div class="rise-tl">${tl("vratit", {}, "fa-rotate-left", `Vrátit: ${esc(D.posledni.co)}`)}</div>` : ""}${radky || `<p class="rise-prazdno">Zatím se nic nestalo.</p>`}${pj ? `<p class="rise-mala">Zápisy s klíčovou dírkou <i class="fa-solid fa-user-secret"></i> vidíš jen ty.</p>` : ""}`;
}

/* ------------------------------------------------------------------ */
/* PJ                                                                   */
/* ------------------------------------------------------------------ */

const cisloS = (s) => Number(String(s ?? "").match(/\d+/)?.[0]) || 0;

/** Splněné plány, propadlé lhůty a volby hráčů. */
function cekaNaPJ(D) {
  const splnene = D.f.filter((f) => f.plan && f.plan.hodnota >= f.plan.dilku);
  const rozhodni = D.karty.filter((k) => k.stav !== "stul");
  const html = [
    ...splnene.map((f) => `<article class="rise-karta problem"><header><h3>${esc(f.jmeno)}: ${esc(f.plan.nazev)}</h3><span class="rise-stitek">Plán je hotový</span></header><p>${esc(f.plan.splneno)}</p>${f.plan.zprava ? `<p class="rise-hacek">Hráči uslyší: „${esc(f.plan.zprava)}“</p>` : ""}<div class="rise-tl">${tl("stalose", { id: f.id }, "fa-check", "Stalo se")}${tl("odlozit", { id: f.id }, "fa-hourglass-half", "Odložit o 4 týdny")}</div></article>`),
    ...zadosti(D).map(({ f, a, h }) => `<article class="rise-karta slyseni"><header><h3>${esc(a.name)} žádá: ${esc(f.hodnosti[h].nazev)}</h3><span class="rise-stitek">Cech</span></header><p>${esc(f.jmeno)} · zásluhy ${f.zasluhy?.[a.id] ?? 0} · pověst ${f.povest}${f.hodnosti[h].podminka ? ` · ${esc(f.hodnosti[h].podminka)}` : ""}</p><div class="rise-tl"><button type="button" data-action="frkHodnost" data-id="${f.id}" data-actor="${a.id}" data-h="${h}"><i class="fa-solid fa-check"></i> Přijmout${f.hodnosti[h].prispevek ? ` (−${num(f.hodnosti[h].prispevek)} zl)` : ""}</button><button type="button" data-action="frkOdmitnout" data-id="${f.id}" data-actor="${a.id}">Ještě ne</button></div></article>`),
    ...rozhodni.map((k) => karta(k, D, true))
  ].join("");
  return html ? `<h2>Čeká na tebe</h2>${html}` : "";
}

/** Zásoba karet: co se hodí na příští sezení, co až později, a vlastní záležitost. */
function pripravene(D, ui) {
  let sezeni = 0;
  try {
    sezeni = Number(game.settings.get("rise-upira-pj", "session")?.no) || 0;
  } catch (e) {
    /* PJ panel není zapnutý */
  }
  const dalsi = sezeni + 1;
  const naStole = D.karty.length;
  const zasoba = [...D.zasoba].sort((a, b) => cisloS(a.od) - cisloS(b.od));
  const radek = (z) => {
    const f = D.f.find((x) => x.id === z.fid);
    return `<details class="rise-radek" data-keep="rise-${esc(z.id)}"><summary>${ikona(f, "maly")}<span class="rise-jmeno"><strong>${esc(z.nazev)}</strong><small>${DRUHY[z.druh].nazev}${f ? ` · ${esc(f.jmeno)}` : ""}</small></span>${tl("polozit", { id: z.id }, "fa-arrow-down", f && !f.zna ? "Na stůl a ukázat frakci" : "Na stůl")}</summary><div class="rise-telo"><p class="rise-hacek">${esc(z.text)}</p>${z.pj ? `<p>${esc(z.pj)}</p>` : ""}<div class="rise-tl">${tl("zahodit", { id: z.id }, "fa-trash", "Zahodit")}</div></div></details>`;
  };
  const hodi = zasoba.filter((z) => cisloS(z.od) <= dalsi);
  const pozdeji = zasoba.filter((z) => cisloS(z.od) > dalsi);
  const nova = ui.novaKarta
    ? `<div class="rise-ram"><div class="rup-grid"><label>Název <input type="text" name="knazev"></label><label>Druh <select name="kdruh"><option value="nabidka">Nabídka</option><option value="problem">Problém</option></select></label>
<label class="rup-wide">Co se děje <input type="text" name="ktext"></label>
<label>Frakce <select name="kfid"><option value="">žádná</option>${D.f.map((f) => `<option value="${f.id}">${esc(f.jmeno)}${f.zna ? "" : " (ukáže se hráčům)"}</option>`).join("")}</select></label>
<label>Obtížnost <select name="kso"><option value="10">lehké (10)</option><option value="13" selected>střední (13)</option><option value="16">těžké (16)</option></select></label>
<label>Dovednost <select name="kd1">${Object.entries(DOVEDNOSTI).map(([k, v]) => `<option value="${k}" ${k === "per" ? "selected" : ""}>${v}</option>`).join("")}</select></label>
<label>nebo <select name="kd2"><option value="">–</option>${Object.entries(DOVEDNOSTI).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select></label></div>
<div class="rise-tl"><button type="button" data-action="frkKarta"><i class="fa-solid fa-arrow-down"></i> Položit na stůl</button><button type="button" data-action="frkUi" data-k="novaKarta" data-v="">Zavřít</button></div><p class="rise-mala">Úspěch dá +1 pověst u vybrané frakce.</p></div>`
    : `<div class="rise-tl"><button type="button" data-action="frkUi" data-k="novaKarta" data-v="1"><i class="fa-solid fa-feather"></i> Vlastní záležitost</button></div>`;
  return `<h2>Připravené záležitosti</h2>${naStole >= MAX_KARET ? `<p class="rise-pozor">Na stole už leží ${naStole}. Víc než ${MAX_KARET} najednou hráče zahltí.</p>` : `<p class="rise-mala">Vyber jednu, dvě na začátek sezení. Hráčům přijde zpráva do chatu.</p>`}
${hodi.map(radek).join("") || `<p class="rise-prazdno">Pro příští sezení nic nezbývá.</p>`}
${pozdeji.length ? `<details class="rise-vic" data-keep="rise-pozdeji"><summary>Na později (${pozdeji.length})</summary>${pozdeji.map((z) => `<h4>od sezení ${cisloS(z.od)}</h4>${radek(z)}`).join("")}</details>` : ""}${nova}`;
}

/** Plány frakcí a týdenní dění. V PJ panelu jsou nad nimi hlavní události. */
export function svet(D, ui, vPanelu = false) {
  const fr = vPanelu ? [] : fronty(D);
  const plany = D.f.filter((f) => f.plan && f.plan.hodnota < f.plan.dilku).sort((a, b) => b.plan.hodnota / b.plan.dilku - a.plan.hodnota / a.plan.dilku);
  const tabulka = `<table class="rup-table"><tbody>${plany.map((f) => `<tr><td>${ikona(f, "maly")} ${esc(f.jmeno)}<br><small>${esc(f.plan.nazev)}${f.odlozeno ? ` · odloženo do ${gameDate(f.odlozeno)}` : ""}</small></td><td>${dilky(f.plan)}</td><td class="rise-kroky">${tl("plan", { id: f.id, o: -1 }, "fa-minus", "", "rise-krok")}${tl("plan", { id: f.id, o: 1 }, "fa-plus", "", "rise-krok")}</td></tr>`).join("")}</tbody></table>`;
  return `<h2>${vPanelu ? "Co chystají frakce" : "Co se děje ve světě"}</h2>
${fr.length ? `<div class="rise-fronty">${fr.map((c) => `<div><strong>${esc(c.name)}</strong>${dilky({ hodnota: c.value, dilku: c.max })}</div>`).join("")}</div><p class="rise-mala">Hlavní události posouváš jen ty v PJ panelu.</p>` : ""}
${vPanelu ? tabulka : `<details class="rise-vic" ${ui.plany ? "open" : ""} data-ui="plany"><summary>Plány frakcí (${plany.length})</summary>${tabulka}</details>`}
<div class="rise-tl">${tl("tyden", {}, "fa-forward", "Nechat svět jít o týden")}</div>
<p class="rise-mala">Svět se pohne sám každých ${TYDEN} herních dní. Tlačítko pohne jen plány, hodiny ve hře zůstanou.</p>`;
}

export const pjStrana = (D, ui) => cekaNaPJ(D) + pripravene(D, ui) + svet(D, ui);

/** Stůl v PJ panelu: rozhodnutí, karty na stole a zásoba na jedné stránce. */
export function zalezitosti(D, ui) {
  const lezi = D.karty.filter((k) => k.stav === "stul").sort((a, b) => a.do - b.do);
  const postavy = partyActors().map((a) => (Frakce.volny(D, a.id) ? `${esc(a.name)} má volno` : `${esc(a.name)} má práci (${dni(zbyva(D.hrdinove[a.id]))})`));
  return `${cekaNaPJ(D)}${lezi.length ? `<h2>Na stole</h2><p class="rise-mala">Vidí to hráči. ${postavy.join(" · ")}</p><div class="rise-sloupce">${lezi.map((k) => karta(k, D, true)).join("")}</div>` : ""}${pripravene(D, ui)}`;
}

/* ------------------------------------------------------------------ */
/* Akce                                                                 */
/* ------------------------------------------------------------------ */

export const akce = {
  async frk(ev, el) {
    ev.preventDefault?.();
    ev.stopPropagation?.();
    if (this.ukazka) return warn("Tohle je jen ukázka.");
    const { typ, id, i, o, zna } = el.dataset;
    const duvod = typ === "povest" ? this.element.querySelector(`[name="duvod-${id}"]`) : null;
    const text = duvod?.value.trim();
    if (duvod) duvod.value = "";
    el.disabled = true;
    try {
      await Frakce.zadost(typ, { id, ...(i !== undefined ? { i: Number(i) } : {}), ...(o !== undefined ? { o: Number(o) } : {}), ...(zna !== undefined ? { zna: zna === "1" } : {}), ...(text ? { duvod: text } : {}), ...(typ === "povest" && this.ui.tise ? { tise: true } : {}) });
    } finally {
      el.disabled = false;
    }
  },
  /** Hrdina jde osobně: hodí si hráč vlastní dovedností ze své karty. */
  async frkHod(ev, el) {
    const a = game.actors.get(el.dataset.actor);
    const dov = el.dataset.dov;
    if (!a) return;
    el.closest(".rise-karta")?.querySelectorAll("button").forEach((b) => (b.disabled = true));
    let celkem = null;
    try {
      const r = await a.rollSkill({ skill: dov }, { configure: false }, {});
      celkem = r?.[0]?.total ?? r?.total ?? null;
    } catch (e) {
      console.error(MOD, e);
    }
    if (!Number.isFinite(celkem)) {
      this.render();
      return warn("Hod se nepovedl, zkus to znovu.");
    }
    await Frakce.zadost("vyridit", { id: el.dataset.id, actorId: a.id, dov, celkem });
  },
  async frkHodnost(ev, el) {
    await hodnost(el.dataset.id, el.dataset.actor, Number(el.dataset.h));
  },
  async frkZadost(ev, el) {
    el.disabled = true;
    await Frakce.zadost("pozadat", { id: el.dataset.id, actorId: el.dataset.actor });
  },
  async frkOdmitnout(ev, el) {
    await Frakce.zadost("odmitnout", { id: el.dataset.id, actorId: el.dataset.actor });
  },
  frkUi(ev, el) {
    this.ui[el.dataset.k] = el.dataset.v;
    this.render();
  },
  async frkNova() {
    const v = (n) => this.element.querySelector(`[name="${n}"]`)?.value ?? "";
    const jmeno = v("fjmeno").trim();
    if (!jmeno) return warn("Napiš jméno.");
    if (Frakce.sestav(true).f.some((f) => f.jmeno === jmeno)) return warn("Takové jméno už existuje.");
    this.ui.nova = "";
    this.ui.filtr = "vse";
    await Frakce.zadost("nova", { jmeno, druh: v("fdruh") });
  },
  async frkKarta() {
    const v = (n) => this.element.querySelector(`[name="${n}"]`)?.value?.trim() ?? "";
    if (!v("knazev") || !v("ktext")) return warn("Napiš název a jednu větu, co se děje.");
    const fid = v("kfid") || null;
    this.ui.novaKarta = "";
    await Frakce.zadost("polozit", {
      karta: {
        fid, druh: v("kdruh"), nazev: v("knazev"), text: v("ktext"), pj: "", so: Number(v("kso")), dni: TYDEN, dovednosti: [...new Set([v("kd1"), v("kd2")].filter(Boolean))],
        uspech: { text: "Povedlo se.", povest: fid ? { [fid]: 1 } : {}, plan: {}, zl: 0 }, neuspech: { text: "Nevyšlo to." }, volby: []
      }
    });
    this.page = "stul";
    this.render();
  },
  async frkUprav(ev, el) {
    const f = Frakce.sestav(true).f.find((x) => x.id === el.dataset.id);
    if (!f) return;
    const pole = (n, t, h, dlouhe) => `<div class="form-group"><label>${t}</label>${dlouhe ? `<textarea name="${n}" rows="2">${esc(h)}</textarea>` : `<input type="text" name="${n}" value="${esc(h)}">`}</div>`;
    const hod = f.hodnosti.map((h, i) => `<fieldset><legend>${i + 1}. hodnost</legend>${pole(`h${i}n`, "Název", h.nazev)}${pole(`h${i}p`, "Poplatek (zl)", h.prispevek)}${pole(`h${i}v`, "Co dává", h.vyhoda, true)}${pole(`h${i}d`, "Podmínka", h.podminka)}</fieldset>`).join("");
    await foundry.applications.api.DialogV2.prompt({
      window: { title: f.jmeno },
      position: { width: 560 },
      content: `<div class="rise-formular">${pole("popis", "Co hráči vědí", f.popis, true)}${pole("sidlo", "Sídlo", f.sidlo)}${pole("heslo", "Heslo", f.heslo)}<div class="form-group"><label>Barva</label><input type="color" name="barva" value="${esc(f.barva)}"></div>
<details><summary>Více</summary>${pole("spojenci", "Spojenci (od +3)", f.vyhody.spojenci ?? "", true)}${pole("sampioni", "Šampioni (od +7)", f.vyhody.sampioni ?? "", true)}${pole("protivnici", "Protivníci", f.vyhody.protivnici ?? "", true)}${pole("tajne", "Tajné, jen PJ", f.tajne, true)}
${f.plan ? "" : `${pole("pnazev", "Plán: co chystají", "")}${pole("pdilku", "Plán: kolik týdnů", "4")}${pole("psplneno", "Plán: co se pak stane", "", true)}${pole("pzprava", "Plán: co hráči uslyší", "", true)}`}${hod}</details></div>`,
      rejectClose: false,
      ok: {
        label: "Uložit",
        callback: async (e, b) => {
          const v = (n) => b.form.elements[n]?.value?.trim() ?? "";
          const zmeny = { popis: v("popis"), sidlo: v("sidlo"), heslo: v("heslo"), barva: v("barva"), tajne: v("tajne"), vyhody: { ...f.vyhody, spojenci: v("spojenci"), sampioni: v("sampioni"), protivnici: v("protivnici") } };
          if (f.hodnosti.length) zmeny.hodnosti = f.hodnosti.map((h, i) => ({ nazev: v(`h${i}n`) || h.nazev, prispevek: Math.max(0, Number(v(`h${i}p`)) || 0), vyhoda: v(`h${i}v`), podminka: v(`h${i}d`) }));
          if (v("pnazev")) Object.assign(zmeny, { plany: [{ nazev: v("pnazev"), dilku: Math.max(1, Math.min(12, Number(v("pdilku")) || 4)), dalsi: "", splneno: v("psplneno"), zprava: v("pzprava") }], planIdx: 0, hodnota: 0 });
          await Frakce.zadost("uprav", { id: f.id, zmeny });
        }
      }
    });
  }
};

/** Změna hodnosti. Vždy se zeptá: poplatek se strhává hned z měšce a zpátky se nevrací. */
async function hodnost(id, actorId, h) {
  const f = Frakce.sestav(true).f.find((x) => x.id === id);
  const a = game.actors.get(actorId);
  if (!f || !a) return;
  const nahoru = h > (f.clenove[actorId] ?? -1);
  const cena = nahoru ? Number(f.hodnosti[h]?.prispevek) || 0 : 0;
  const co = h < 0 ? "už nebude členem" : esc(f.hodnosti[h].nazev);
  const ok = await foundry.applications.api.DialogV2.confirm({
    window: { title: f.jmeno },
    content: `<p>${esc(a.name)}: <strong>${co}</strong>.${cena ? ` Z měšce se hned strhne poplatek ${num(cena)} zl.` : nahoru ? "" : " Zaplacené poplatky se nevrací."}</p>`,
    yes: { label: cena ? `Zaplatit ${num(cena)} zl` : "Ano" },
    no: { label: "Ne", default: true },
    rejectClose: false
  });
  if (ok) await Frakce.zadost("hodnost", { id, actorId, h });
}
