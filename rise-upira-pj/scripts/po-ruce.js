// Říše upíra – „Po ruce“: karty vedle textu v záložce Sezení (hráči, lidé, místa, tajemství).
// Karta se mění sama, rozečtený text vpravo zůstane stát. Všechno se čte z deníků jen pro PJ, tady žádný děj není.

import { Notes } from "./notes.js";
import { Stul } from "./stul.js";
import { zapnuto } from "./funkce.js";
import { clean, norm, keyOf, hlas, mista, napovedy, osoby, rozdat, sceny, spojOsoby } from "./rozbor.js";

const MOD = "rise-upira-pj";
const W = "world";
const ROLE = "hraci-pj";
const esc = (s) => foundry.utils.escapeHTML(String(s ?? ""));
const KARTY = [
  ["vecer", "Večer", "fa-list"],
  ["hraci", "Hráči", "fa-users"],
  ["lide", "Lidé", "fa-comment"],
  ["mista", "Místa", "fa-location-dot"],
  ["taj", "Tajemství", "fa-key"]
];
/** Kolik tajemství za večer hráči unesou. */
const MALO = 3;
const DOST = 6;
let D;

const parse = (html) => new DOMParser().parseFromString(`<body>${html ?? ""}</body>`, "text/html").body;
const text = (p) => (p?.type === "text" ? (p.text?.content ?? "") : "");
const sekce = (nadpis, obsah, cls = "") => (obsah ? `<section class="rup-ruka-cast ${cls}"><h4>${nadpis}</h4>${obsah}</section>` : "");
const serad = (j) => (j ? [...j.pages.contents].sort((a, b) => a.sort - b.sort) : []);

export const PoRuce = {
  denik() {
    return D.findJournal(ROLE);
  },
  hraci() {
    return D.partyActors();
  },
  /** Poznámky PJ k jednomu hráči. */
  stranka(a) {
    return serad(this.denik()).find((p) => p.getFlag(W, "rupPostava") === a.id) ?? null;
  },
  stav(panel) {
    return (panel.ruka ??= { co: "vecer", otevreno: false, kdo: null, q: {} });
  },

  /* --- Data --- */

  /** Důležité věci hrdiny: rozdané listiny a předměty, nebo výslovně označené. Obvazy a pochodně ne. */
  veci(a) {
    return [...(a.items ?? [])].filter((i) => {
      // rupVecId = rozdáno tlačítkem „Dát hráčům“, rupDulezite = označené zvlášť (třeba zbraň z příběhu).
      return !!(i.getFlag?.(W, "rupDulezite") || i.getFlag?.(W, "rupVecId"));
    });
  },
  /** Text předmětu. Listina ho má většinou stejný jako deník, proto se neukazuje dvakrát. */
  obsahVeci(i) {
    const vzor = game.items.get(i.getFlag(W, "rupVecId")) ?? i;
    const listina = serad(game.journal.get(vzor.getFlag(W, "rupVec")?.listina)).map(text).join("");
    const popis = i.system?.description?.value ?? "";
    return clean(parse(listina).textContent) === clean(parse(popis).textContent) ? popis : popis + listina;
  },
  /** Předmět, který rozdává makro „Dát hráčům“. null = makro dělá něco jiného. */
  vecMakra(uuid) {
    if (!/^Macro\./.test(uuid ?? "")) return null;
    return game.items.get(fromUuidSync(uuid)?.command?.match(/\bvec:\s*"(\w{16})"/)?.[1]) ?? null;
  },
  /** Úkoly z Nexusu. vidi = hráči ho mají v seznamu a smějí ho číst. */
  ukoly() {
    return game.journal
      .filter((j) => j.flags?.["augur-nexus"]?.campaignEntity?.type === "quest")
      .map((j) => {
        const e = j.flags["augur-nexus"].campaignEntity;
        return { j, nazev: e.title || j.name, cile: (e.objectives ?? []).filter((c) => c?.text), vidi: e.audience === "all" && (j.ownership?.default ?? 0) >= 2, hotovo: /complet|done|success|fail|abandon/i.test(e.status ?? "") };
      });
  },
  /** Rozepsané úkoly pro PJ: stránka „Úkoly“, každý pod nadpisem. „Pro:“ říká, komu patří. */
  vedeni() {
    return serad(this.denik()).filter((p) => /^úkol/i.test(p.name)).flatMap((p) => mista(text(p))).map((m) => {
      const b = parse(m.html);
      const radek = (k) => [...b.querySelectorAll("p")].find((x) => norm(x.querySelector("strong")?.textContent.replace(":", "")) === k);
      const pro = radek("pro");
      const komu = norm(pro?.textContent ?? "");
      pro?.remove();
      return { nazev: m.nazev, klic: norm(m.nazev), komu, stav: clean(radek("stav")?.textContent.replace(/^\s*Stav:\s*/i, "") ?? ""), html: b.innerHTML };
    });
  },
  stalaOsoby() {
    return serad(this.denik()).filter((p) => /^lid/i.test(p.name)).flatMap((p) => osoby(text(p)));
  },
  /** Osoba z přípravy doplněná o stálé údaje (hlavně hlas, ten stálý má přednost). */
  osoba(o) {
    return spojOsoby(this.stalaOsoby(), [o]).find((x) => x.zdroje.includes(o.klic)) ?? o;
  },
  lide(prep) {
    const dnes = Stul.scenes(prep).flatMap((s) => osoby(text(s.page)).map((o) => ({ ...o, sceny: [s.no] })));
    const jinde = Stul.pages(prep).filter((p) => !Stul.scenes(prep).some((s) => s.page === p)).flatMap((p) => osoby(text(p)));
    return spojOsoby(this.stalaOsoby(), dnes, jinde);
  },
  mista(prep) {
    const ze = (p) => mista(text(p)).map((m) => ({ ...m, skupina: p.name.replace(/^místa\s*[:–-]?\s*/i, "") }));
    return [...Stul.pages(prep).filter((p) => /^(\d+\.?\s*)?míst[ao]/i.test(p.name)), ...serad(this.denik()).filter((p) => /^míst[ao]/i.test(p.name))].flatMap(ze);
  },
  skupiny(list) {
    const g = (k) => list.filter((x) => x.skupina === k);
    const ostatni = list.filter((x) => !x.skupina);
    const jen = ostatni.length === list.length;
    return [["Dnes řekni", g("dnes")], ["Když si o to řeknou", g("otazka")], [jen ? "" : "Přidané z minula", ostatni]].filter(([, l]) => l.length);
  },

  /* --- Vzhled --- */

  async pruh(panel, toc) {
    const v = this.stav(panel);
    v.toc = toc;
    const lista = KARTY.map(([id, popis, icon]) => `<button type="button" role="tab" aria-selected="${v.co === id}" data-action="ruka" data-do="karta" data-co="${id}"><i class="fa-solid ${icon}"></i> <span>${popis}</span></button>`).join("");
    return { co: v.co, otevreno: v.otevreno, html: `<div class="rup-ruka"><div class="rup-ruka-lista" role="tablist" aria-label="Po ruce">${lista}</div><div class="rup-ruka-karta rup-note-page" role="tabpanel">${await this.karta(panel)}</div></div>` };
  },
  async karta(panel) {
    const v = this.stav(panel);
    const prep = Stul.prep();
    if (!prep) return "";
    try {
      if (v.co === "hraci") return await this.kartaHraci(panel, prep);
      if (v.co === "lide") return await this.kartaLide(panel, prep);
      if (v.co === "mista") return await this.kartaMista(panel, prep);
      if (v.co === "taj") return await this.kartaTaj(panel, prep);
      return `<div class="rup-toc-list">${v.toc ?? ""}</div>`;
    } catch (e) {
      console.error(MOD, e);
      return `<p class="rup-err">Kartu se nepovedlo ukázat: ${esc(e.message)}</p>`;
    }
  },
  hledani(v, popis) {
    return `<input type="search" name="ruka-q" value="${esc(v.q[v.co] ?? "")}" placeholder="${popis}" aria-label="${popis}" autocomplete="off">`;
  },

  async kartaHraci(panel, prep) {
    const v = this.stav(panel);
    const vsichni = this.hraci();
    if (!vsichni.length) return '<p class="rup-hint">Žádná postava hráče tu není.</p>';
    const a = vsichni.find((x) => x.id === v.kdo) ?? vsichni[0];
    v.kdo = a.id;
    const vyber = `<div class="rup-ruka-kdo">${vsichni.map((x) => `<button type="button" aria-pressed="${x === a}" data-action="ruka" data-do="kdo" data-id="${x.id}"><img src="${esc(x.img)}" alt=""> <span>${esc(x.name.split(" ")[0])}</span></button>`).join("")}</div>`;
    const hp = a.system?.attributes?.hp;
    const radek = `<p class="rup-hint">${hp ? `Životy ${hp.value}/${hp.max} · ` : ""}${D.num(D.purseGp(a))} zl · <a data-action="openSheet" data-uuid="${a.uuid}">karta postavy</a></p>`;
    const p = this.stranka(a);
    let poznamky = "";
    if (p) {
      const b = parse(text(p));
      for (const h of b.querySelectorAll("h1, h2, h3, h4")) {
        const nevi = /nev[ií]/i.test(h.textContent);
        const n = document.createElement("h4");
        n.innerHTML = `${esc(h.textContent)}${nevi ? ' <b class="rup-jen">jen pro tebe</b>' : ""}`;
        if (nevi) n.className = "rup-nevi";
        h.replaceWith(n);
      }
      poznamky = `<div class="rup-ruka-cast">${await Notes.enrich(b.innerHTML, p)}</div>`;
    } else poznamky = '<p class="rup-hint">Poznámky k hráči zatím nejsou.</p>';
    const veci = await Promise.all(this.veci(a).map(async (i) => {
      const popis = this.obsahVeci(i);
      return `<details data-keep="vec-${i.id}"><summary><img src="${esc(i.img)}" alt=""> ${esc(i.name)}</summary>${popis ? await Notes.enrich(popis, i) : "<p>Bez popisu.</p>"}</details>`;
    }));
    const vse = this.ukoly().filter((u) => !u.hotovo);
    const ukol = (u) => `<details data-keep="ukol-${u.j.id}"><summary><i class="fa-solid fa-scroll"></i> ${esc(u.nazev)}</summary>${u.cile.length ? `<ul>${u.cile.map((c) => `<li>${esc(c.text)}</li>`).join("")}</ul>` : ""}<p><a class="content-link" data-uuid="${u.j.uuid}">Celý úkol</a></p></details>`;
    // Rozepsaný úkol (stav, další krok, kdo navede, jak skončí) má přednost, z Nexusu se k němu přidá odkaz.
    const jmeno = norm(a.name.split(" ")[0]);
    const vedeni = this.vedeni();
    const moje = vedeni.filter((u) => !u.komu || /vsichni/.test(u.komu) || u.komu.includes(jmeno)).sort((x, y) => y.komu.includes(jmeno) - x.komu.includes(jmeno));
    const vNexusu = (u) => vse.find((n) => norm(n.nazev) === u.klic);
    const prijate = (await Promise.all(moje.map(async (u) => {
      const n = vNexusu(u);
      return `<details data-keep="ukol-${u.klic}"><summary><i class="fa-solid fa-scroll"></i> <span>${esc(u.nazev)}<small>${esc(u.stav.split(/[.,]/)[0])}</small></span></summary>${await Notes.enrich(u.html, this.denik())}${n ? `<p><a class="content-link" data-uuid="${n.j.uuid}">Úkol, jak ho ${n.vidi ? "vidí" : "uvidí"} hráči</a></p>` : ""}</details>`;
    }))).join("") + vse.filter((u) => u.vidi && !vedeni.some((x) => x.klic === norm(u.nazev))).map(ukol).join("");
    const st = Stul.state();
    const g = Stul.game(st, prep);
    const dnes = Stul.secrets(prep, st).filter((x) => x.done && (!g.komu?.[x.id]?.length || g.komu[x.id].includes(a.id)));
    return `${vyber}${radek}${poznamky}${sekce("Úkoly a kam je vést", prijate)}${sekce("Důležité věci", veci.join(""))}${sekce("Dnes už slyší", dnes.length ? `<ul>${dnes.map((x) => `<li>${esc(x.text)}</li>`).join("")}</ul>` : "")}${await this.rozdat(prep)}`;
  },
  /** „Dát hráčům“ ze všech scén, hraná scéna první. Stejná tlačítka jako v textu. */
  async rozdat(prep) {
    const { scenes, now } = Stul.progress(prep);
    const poradi = scenes[now] ? [scenes[now], ...scenes.filter((x, i) => i !== now)] : scenes;
    const radky = [];
    const byly = new Set();
    for (const s of poradi) {
      const l = rozdat(text(s.page)).filter((m) => !byly.has(m) && byly.add(m));
      if (l.length) radky.push(`<p><small>${s.no}. ${esc(s.name.split(":")[0])}</small><br>${await Notes.enrich(l.join(" "), s.page)}</p>`);
    }
    return sekce("Dát hráčům dnes", radky.join(""), "rup-ruka-dat");
  },

  async kartaLide(panel, prep) {
    const v = this.stav(panel);
    const { scenes, now } = Stul.progress(prep);
    const ted = scenes[now]?.no;
    const vse = this.lide(prep);
    const jeTed = (o) => ted !== undefined && !!o.sceny?.includes(ted);
    const skup = [["V téhle scéně", vse.filter(jeTed)], ["Dnes večer", vse.filter((o) => o.sceny?.length && !jeTed(o))], ["Ostatní", vse.filter((o) => !o.sceny?.length)]];
    const osoba = (o) => {
      const h = hlas(o);
      const bez = o.pole.filter((p) => !/^(hlas|jak mluvi)$/.test(norm(p.h)) && !(norm(p.h) === "vzhled a hlas" && clean(parse(p.html).textContent) === h));
      return `<details class="rup-osoba" data-keep="os-${o.klic}" data-hledat="${esc(norm(`${o.jmeno} ${parse(o.pole.map((p) => p.html).join(" ")).textContent}`))}"><summary><b>${esc(o.jmeno)}</b>${h ? `<small><i class="fa-solid fa-volume-high"></i> ${esc(h)}</small>` : ""}</summary>${bez.map((p) => `<p><strong>${esc(p.h)}:</strong> ${p.html}</p>`).join("")}${/@UUID/.test(o.nazev) ? `<p>${o.nazev.replace(/\{[^}]*\}/, "{Celá karta}")}</p>` : ""}</details>`;
    };
    const html = skup.map(([n, l]) => (l.length ? sekce(n, l.map(osoba).join("")) : "")).join("");
    return `${this.hledani(v, "Najít osobu")}${html ? await Notes.enrich(html, prep) : '<p class="rup-hint">V přípravě zatím není žádná tabulka osob.</p>'}<p class="rup-hint rup-nic" hidden>Nikdo takový tu není. Zkus záložku Poznámky.</p>`;
  },

  async kartaMista(panel, prep) {
    const v = this.stav(panel);
    const zaznelo = this.zaznelo();
    const m = this.mista(prep);
    const jedno = (x) => {
      const b = parse(x.html);
      for (const li of b.querySelectorAll("li")) {
        if (!/^\s*(\[[ xX]?\]|☐|✔|○)/.test(li.textContent)) continue;
        const t = clean(li.textContent);
        const id = keyOf(t);
        const on = zaznelo.has(id);
        li.className = "rup-misto-check";
        li.innerHTML = `<button type="button" role="checkbox" aria-checked="${on}" class="rup-check ${on ? "on" : ""}" data-action="ruka" data-do="taj" data-id="${id}"><i class="fa-${on ? "solid fa-square-check" : "regular fa-square"}"></i> <span>${esc(t)}</span></button>`;
      }
      return `<details class="rup-misto" data-keep="mi-${norm(x.nazev)}" data-hledat="${esc(norm(`${x.nazev} ${b.textContent}`))}"><summary><b>${esc(x.nazev)}</b></summary>${b.innerHTML}</details>`;
    };
    const html = [...new Set(m.map((x) => x.skupina))].map((s) => sekce(esc(s || "Místa"), m.filter((x) => x.skupina === s).map(jedno).join(""))).join("");
    return `${this.hledani(v, "Najít místo")}${html ? await Notes.enrich(html, prep) : '<p class="rup-hint">Místa zatím nejsou popsaná.</p>'}<p class="rup-hint rup-nic" hidden>Takové místo tu není.</p>`;
  },
  zaznelo() {
    return new Set(Object.values(Stul.state().hry).flatMap((g) => Object.entries(g.zaznelo ?? {}).filter(([, x]) => x).map(([id]) => id)));
  },

  async kartaTaj(panel, prep) {
    const st = Stul.state();
    const g = Stul.game(st, prep);
    const list = Stul.secrets(prep, st);
    const { scenes, now } = Stul.progress(prep, st);
    const ted = scenes[now]?.no;
    const lidi = this.hraci();
    const n = list.filter((x) => x.done).length;
    const rada = n < MALO ? `Zaznělo ${n}. Klidně ještě přidej, na večer jsou dobrá tři až šest.` : n < DOST ? `Zaznělo ${n}. To je na večer akorát.` : `Zaznělo ${n}. Už to stačí, zbytek nech na příště.`;
    const jedno = (x) => {
      const komu = g.komu?.[x.id] ?? [];
      return `<li class="${ted !== undefined && sceny(x).includes(ted) && !x.done ? "ted" : ""}"><button type="button" role="checkbox" aria-checked="${x.done}" class="rup-check ${x.done ? "on" : ""}" data-action="ruka" data-do="taj" data-id="${x.id}"><i class="fa-${x.done ? "solid fa-square-check" : "regular fa-square"}"></i> <span>${esc(x.text)}${x.kdy && !x.done ? `<small><b>Kdy:</b> ${esc(x.kdy)}</small>` : ""}${x.rekni && !x.done ? `<small><b>Řekni:</b> ${esc(x.rekni)}</small>` : ""}${x.kde && !x.done ? `<small><b>Kdo a kde:</b> ${esc(x.kde)}</small>` : ""}</span></button>${x.done ? `<div class="rup-komu" role="group" aria-label="Komu to zaznělo">${komu.length ? "" : "<small>všem</small>"}${lidi.map((a) => `<button type="button" aria-pressed="${komu.includes(a.id)}" data-action="ruka" data-do="komu" data-id="${x.id}" data-kdo="${a.id}" data-tooltip="Slyší to jen: ${esc(a.name)}">${esc(a.name.split(" ")[0])}</button>`).join("")}</div>` : ""}</li>`;
    };
    const sk = this.skupiny(list).map(([nadpis, l]) => sekce(nadpis || "Tajemství", `<ul class="rup-checks">${l.map(jedno).join("")}</ul>`)).join("");
    const drz = Stul.splitSheet(Stul.sheetPage(prep)).drz ?? [];
    const drzHtml = sekce('Ještě drž <b class="rup-jen">dnes ne</b>', drz.length ? `<ul class="rup-drz">${drz.map((x) => `<li>${esc(x.text)}${x.az ? `<small><b>Až:</b> ${esc(x.az)}</small>` : ""}${x.rekni ? `<small><b>Když se ptají:</b> ${esc(x.rekni)}</small>` : ""}</li>`).join("")}</ul>` : "");
    const tip = [...Stul.pages(prep), ...serad(this.denik())].flatMap((p) => napovedy(text(p)));
    const tipy = sekce("Když hráči tápou", (await Promise.all(tip.map(async (t, i) => `<details data-keep="tip-${keyOf(t.cil)}"><summary>${esc(t.cil)}</summary>${t.stupne.map((s) => `<p><strong>${esc(s.h)}:</strong> ${s.html}</p>`).join("")}</details>`))).join(""));
    return `<p class="rup-rada ${n >= DOST ? "dost" : ""}">${rada}</p>${sk}${drzHtml}${tipy ? await Notes.enrich(tipy, prep) : ""}`;
  },

  /* --- Chování --- */

  /** Vymění jen kartu. Text vpravo se nedotkne. */
  async obnov(panel) {
    if (!panel?.rendered || panel.tab !== "stul") return;
    const v = this.stav(panel);
    const split = panel.element.querySelector(".rup-split[data-ruka]");
    const karta = split?.querySelector(".rup-ruka-karta");
    if (!karta) return;
    const token = (v.token = (v.token ?? 0) + 1);
    const html = await this.karta(panel);
    if (token !== v.token || !karta.isConnected) return;
    const stejna = split.dataset.ruka === v.co && v.kresleno === `${v.co}/${v.kdo}`;
    const y = stejna ? karta.scrollTop : 0;
    panel.opened ??= new Set();
    for (const d of karta.querySelectorAll("details[data-keep]")) panel.opened[d.open ? "add" : "delete"](d.dataset.keep);
    split.dataset.ruka = v.co;
    split.toggleAttribute("data-otevreno", v.otevreno);
    for (const b of split.querySelectorAll(".rup-ruka-lista button")) b.setAttribute("aria-selected", String(b.dataset.co === v.co));
    karta.innerHTML = html;
    for (const d of karta.querySelectorAll("details[data-keep]")) d.open = panel.opened.has(d.dataset.keep);
    karta.scrollTop = y;
    v.kresleno = `${v.co}/${v.kdo}`;
    this.filtr(karta, v);
  },
  bind(el, panel) {
    const karta = el.querySelector(".rup-ruka-karta");
    if (!karta) return;
    const v = this.stav(panel);
    v.kresleno = `${v.co}/${v.kdo}`;
    this.filtr(karta, v);
    karta.addEventListener("input", (ev) => {
      if (ev.target.name !== "ruka-q") return;
      v.q[v.co] = ev.target.value;
      this.filtr(karta, v);
    });
  },
  filtr(karta, v) {
    const pole = karta.querySelector('input[name="ruka-q"]');
    if (!pole) return;
    const q = norm(v.q[v.co]);
    let n = 0;
    for (const d of karta.querySelectorAll("[data-hledat]")) n += !(d.hidden = !!q && !d.dataset.hledat.includes(q));
    for (const s of karta.querySelectorAll(".rup-ruka-cast")) s.hidden = !s.querySelector("[data-hledat]:not([hidden])");
    const nic = karta.querySelector(".rup-nic");
    if (nic) nic.hidden = !q || n > 0;
  },
  async klik(panel, t) {
    const v = this.stav(panel);
    const { do: co, id } = t.dataset;
    try {
      if (co === "karta") {
        // Na telefonu druhé ťuknutí kartu zavře. Na počítači je karta vidět pořád.
        v.otevreno = !(v.co === t.dataset.co && v.otevreno);
        v.co = t.dataset.co;
      } else if (co === "kdo") v.kdo = id;
      else if (co === "taj") await Stul.toggle(id);
      else if (co === "komu") await Stul.komu(id, t.dataset.kdo);
      await this.obnov(panel);
    } catch (e) {
      console.error(MOD, e);
      ui.notifications.error(`Nepovedlo se: ${e.message}`);
    }
  },
  /** Části scény v obsahu: rozbalit nebo sbalit bez překreslení. */
  rozbal(panel, t) {
    const s = (panel.castiScen ??= new Set());
    const on = !s.has(t.dataset.id);
    s[on ? "add" : "delete"](t.dataset.id);
    for (const b of panel.element.querySelectorAll(`.rup-casti-tl[data-id="${t.dataset.id}"]`)) {
      b.setAttribute("aria-expanded", String(on));
      b.closest(".rup-radek-sceny").classList.toggle("on", on);
    }
  }
};

export function initPoRuce(deps) {
  D = deps;
  // Nový předmět nebo přijatý úkol se v kartě ukáže sám. Text ani rozepsané hledání se přitom nemění.
  let cekam = null;
  const zmena = () => {
    if (!game.user?.isGM || !zapnuto("poRuce")) return;
    clearTimeout(cekam);
    cekam = setTimeout(() => {
      const p = D.PJPanel.instance;
      if (p?.ruka?.co === "hraci") PoRuce.obnov(p);
    }, 300);
  };
  for (const h of ["createItem", "updateItem", "deleteItem"]) Hooks.on(h, (i) => i.parent?.type === "character" && zmena());
  Hooks.on("updateJournalEntry", (j) => j.flags?.["augur-nexus"]?.campaignEntity && zmena());
}
