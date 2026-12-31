// Říše upíra – záložka Pravidla: hledání v českém slovníčku pravidel a v „Našich pravidlech“, tabulka obtížností.
// Texty pravidel tu nejsou. České znění se bere z modulu češtiny, naše pravidla z deníku jen pro PJ (role "pravidla").

import { Notes } from "./notes.js";
import { Stul } from "./stul.js";
import { SKUPINY, TABULKY, tabulka, hledej } from "./pravidla-tabulky.js";

const MOD = "rise-upira-pj";
const W = "world";
const PACK = "dnd5e.content24";
const JSON_PATH = "modules/cestina-fvtt/compendium/cs/dnd5e.content24.json";
const BOOKS = { "Rules Glossary": "phbAppendixCRule", "Appendix D: Rule References": "phbAppendixDRule" };
const esc = (s) => foundry.utils.escapeHTML(String(s ?? ""));
export const norm = (s) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

/** Jak se věcem říká u stolu → jak se jmenují ve slovníčku. */
const ALIASES = {
  "Uchvácení": "uchopeni chyceni chytit chytnout drzet grapple zapas",
  "Uchvácený": "uchopeny chyceny",
  "Úder beze zbraně": "strcit strceni shove pest kopnout rvacka",
  "Skrývání": "schovat schovani ukryt se plizit plizeni stealth",
  "Kryt": "ukryt prekazka zed za stolem",
  "Příležitostné útoky": "utok z prilezitosti prilezitostny opportunity odejit z boje",
  "Odpoutání": "disengage utect z boje ustoupit",
  "Sprint": "bezet utikat dash",
  "Úhyb": "dodge uhybat branit se",
  "Soustředění": "koncentrace udrzet kouzlo",
  "Záchranný hod proti smrti": "umirani umira smrt nula zivotu zachrana proti smrti death save",
  "V bezvědomí": "omdlel bezvedomi",
  "Stabilizovaný": "stabilizace osetrit",
  "Omráčení bytosti": "omracit nezabit vzit do zajeti",
  "Obranné číslo": "oc ac zbroj",
  "Stupeň obtížnosti": "so dc obtiznost",
  "Dušení": "utopit topit se dech pod vodou",
  "Pád": "spadnout z vysky zraneni padem",
  "Podvýživa": "hlad jidlo",
  "Dehydratace": "zizen voda",
  "Únava": "vycerpani exhaustion",
  "Hoření": "hori ohen zapaleny",
  "Zadržený": "svazany v siti spoutany",
  "Ležící": "lezi na zemi vstat prone",
  "Tma": "svetlo nevidi potme",
  "Šero": "svetlo",
  "Dlouhý odpočinek": "spanek spat vyspat se long rest",
  "Krátký odpočinek": "short rest oddech",
  "Improvizované zbraně": "zidle lahev improvizovana zbran hodit predmet",
  "Příprava": "pripravit akci pockat ready",
  "Pomoc": "pomoct vyhoda pro spojence",
  "Kritický zásah": "kritik dvacitka crit",
  "Překvapení": "prepadeni zaloha ze zalohy",
  "Hrdinská inspirace": "inspirace",
  "Sladění": "naladeni magicky predmet",
  "Dočasné životy": "docasne hp",
  "Skok do dálky": "skocit preskocit",
  "Skok do výšky": "vyskocit",
  "Boj pod vodou": "voda",
  "Ovlivnění": "presvedcit premluvit ukecat",
  "Rozbíjení předmětů": "rozbit dvere vyrazit",
  "Těžký terén": "ztizeny bahno snih suť pomaly pohyb",
  "Oblast účinku": "kuzel koule plocha"
};
const DCS = [
  [5, "Velmi lehké", "ani neházej"],
  [10, "Lehké", "zvládne to většina lidí"],
  [15, "Střední", "tady začínej, když nevíš"],
  [20, "Těžké", "chce to odborníka"],
  [25, "Velmi těžké", "jen mistr s dobrým nápadem"],
  [30, "Skoro nemožné", "na tohle se vypráví písně"]
];
const chance = (dc, bonus) => Math.round(Math.min(1, Math.max(0, (21 + bonus - dc) / 20)) * 100);

/** Holý text pravidla. Vložené části (@Embed) se doplní z mapy id stránky → text. */
const textOf = (html, parts = null, deep = 0) =>
  Notes.plain(
    String(html ?? "")
      .replace(/@Embed\[([^\]]*)\]/g, (m, u) => {
        const id = u.match(/([A-Za-z0-9]{16})(?:\s|$)/)?.[1];
        return deep < 2 && parts?.has(id) ? textOf(parts.get(id), parts, deep + 1) : " ";
      })
      .replace(/(?:@UUID|&(?:amp;)?Reference)\[[^\]]*\]\{([^}]*)\}/gi, "$1")
      .replace(/\[\[\/(\w+)([^\]]*)\]\]/g, (m, kind, args) => (/^(check|save|skill)$/.test(kind) ? `(SO ${args.match(/\d+/)?.[0] ?? "?"})` : args.trim().split(" ")[0]))
      .replace(/<\/(p|li|td|th|h\d)>/g, " ")
  );

export const Pravidla = {
  book: null,

  /** Česká pravidla (321 hesel) se načtou až při prvním otevření. */
  async load() {
    if (this.book) return this.book;
    let cz = { entries: {} };
    try {
      const res = await fetch(foundry.utils.getRoute(JSON_PATH));
      if (res.ok) cz = await res.json();
      else console.warn(MOD, "Česká pravidla se nenačetla:", res.status);
    } catch (e) {
      console.error(MOD, e);
    }
    const out = [];
    const names = new Set();
    const parts = new Map();
    for (const [title, id] of Object.entries(BOOKS)) {
      let doc = null;
      try {
        doc = await game.packs.get(PACK)?.getDocument(id);
      } catch (e) {
        console.warn(MOD, e);
      }
      const pages = doc?.pages.contents ?? [];
      for (const [en, t] of Object.entries(cz.entries?.[title]?.pages ?? {})) {
        const page = pages.find((p) => p.id === en) ?? pages.find((p) => p.name === t.name || p.name === en) ?? null;
        // Některá hesla jsou jen vložený text jiné stránky, ten je v kompendiu.
        const html = t.text || page?.text?.content;
        if (page && html) parts.set(page.id, html);
        // Heslo ze starších pravidel by u stolu jen mátlo, stejně jako seznamy kouzel povolání.
        if (!html || /\(2014\)/.test(en) || /Spells$/.test(en)) continue;
        const key = norm(t.name);
        if (names.has(key)) continue;
        names.add(key);
        out.push(this.entry({ name: t.name, en: /^[A-Za-z0-9]{16}$/.test(en) && !/\s/.test(en) && /\d/.test(en) ? "" : en, html, page, main: title === "Rules Glossary" }));
      }
    }
    for (const r of out) {
      r.plain = textOf(r.html, parts);
      r.kt = norm(r.plain);
    }
    if (out.length) this.book = out;
    return out;
  },
  entry({ name, en = "", html, page = null, main = false, own = false }) {
    return { id: own ? page.uuid : `r:${norm(name)}`, name, en, html, page, main, own, plain: textOf(html), k: norm(name), ken: norm(en), kal: norm(ALIASES[name] ?? ""), kt: norm(textOf(html)) };
  },
  /** Naše pravidla se čtou vždy čerstvá, aby platila i hned po úpravě deníku. */
  own() {
    const out = [];
    const pridej = (p) => p.type === "text" && !out.some((x) => x.id === p.uuid) && out.push(this.entry({ name: p.name, html: p.text?.content, page: p, own: true }));
    for (const j of game.journal.filter((x) => x.getFlag(W, "rupRole") === "pravidla")) for (const p of [...j.pages.contents].sort((a, b) => a.sort - b.sort)) pridej(p);
    // Stránka odjinud (třeba ceník) se přidá vlajkou world.rupPravidlo.
    for (const j of game.journal) for (const p of j.pages) if (p.getFlag(W, "rupPravidlo")) pridej(p);
    return out;
  },

  async search(q) {
    const nq = norm(q);
    if (nq.length < 2) return [];
    const words = nq.split(" ").filter((w) => w.length > 1);
    const stem = (w) => (w.length > 5 ? w.slice(0, -2) : w.length > 4 ? w.slice(0, -1) : w);
    const starts = (hay, w) => ` ${hay}`.includes(` ${w}`);
    const all = [...this.own(), ...(await this.load())];
    const hits = [];
    for (const r of all) {
      let s = 0;
      if (r.k === nq || r.ken === nq) s = 100;
      else if (starts(r.k, nq)) s = 85;
      else if (starts(r.kal, nq)) s = 80;
      else if (words.every((w) => starts(`${r.k} ${r.kal} ${r.ken}`, stem(w)))) s = 65;
      else if (nq.length > 2 && r.kt.includes(nq)) s = 30;
      else if (words.every((w) => w.length > 2 && starts(r.kt, stem(w)))) s = 20;
      if (!s) continue;
      // Domácí pravidlo má přednost před knihou, hlavní slovníček před doplňky.
      hits.push({ r, s: s + (r.own ? 25 : r.main ? 10 : 0) });
    }
    return hits.sort((a, b) => b.s - a.s || a.r.name.localeCompare(b.r.name, "cs")).slice(0, 12).map((h) => h.r);
  },
  async find(id) {
    return [...this.own(), ...(await this.load())].find((r) => r.id === id) ?? null;
  },
  async byPage(pageId) {
    return [...this.own(), ...(await this.load())].find((r) => r.page?.id === pageId) ?? null;
  },
  snippet(r, q) {
    const t = r.plain;
    const i = norm(q).length > 2 ? norm(t).indexOf(norm(q)) : -1;
    const from = i > 50 ? i - 40 : 0;
    return `${from ? "…" : ""}${t.slice(from, from + 110)}${t.length > from + 110 ? "…" : ""}`;
  },

  /** Úvodní stránka: tlačítka podle situace a tabulky, všechno rozbalené. */
  async uvod() {
    const zna = new Set((await this.load()).map((r) => r.k));
    const tl = (x, id = "") => `<button type="button" class="rup-step" data-action="rule" data-do="${id ? "open" : "ask"}" data-q="${esc(x)}"${id ? ` data-id="${esc(id)}"` : ""}>${esc(x)}</button>`;
    const skupina = (nazev, l) => (l.length ? `<div class="rup-prav-skup"><h4>${esc(nazev)}</h4><div class="rup-steps">${l.join("")}</div></div>` : "");
    const tezke = `<section class="rup-prav-tab" data-prav="so"><h3>Jak těžké to je?</h3>
<table class="rup-table rup-dcs"><thead><tr><th>SO</th><th>Úkol</th><th data-tooltip="Postava bez výcviku, bonus 0">Laik</th><th data-tooltip="Vycvičená postava, bonus +6">Umí to</th></tr></thead><tbody>${DCS.map(
      ([dc, name, hint]) => `<tr class="${dc === 15 ? "rup-now" : ""}"><td><b>${dc}</b></td><td>${name}<small>${hint}</small></td><td>${chance(dc, 0)} %</td><td>${chance(dc, 6)} %</td></tr>`
    ).join("")}</tbody></table>
<p class="rup-hint">Házej jen tehdy, když se může něco zajímavého pokazit. Pro dobrý nápad dej výhodu.</p></section>`;
    return `<div class="rup-prav-skoky"><strong>Tabulky</strong>${[["so", "Jak těžké to je"], ...TABULKY.map((t) => [t.id, t.nazev])].map(([id, n]) => `<button type="button" class="rup-step" data-action="rule" data-do="skoc" data-q="${id}">${esc(n)}</button>`).join("")}</div>
${skupina("Naše pravidla", this.own().map((r) => tl(r.name, r.id)))}
${SKUPINY.map(([n, l]) => skupina(n, l.filter((x) => !zna.size || zna.has(norm(x))).map((x) => tl(x)))).join("")}
${tezke}${TABULKY.map(tabulka).join("")}`;
  },

  async resultsHtml(q) {
    if (norm(q).length < 2)
      return this.uvod();
    const res = await this.search(q);
    const later = `<button type="button" data-action="rule" data-do="later"><i class="fa-solid fa-hourglass-half"></i> Rozhodnu teď sám, dořešit po sezení</button>`;
    const radky = hledej(q, norm);
    const tab = radky.length ? `<h3>Rychlá odpověď</h3><ul class="rup-prav-rychle">${radky.join("")}</ul>` : "";
    if (!res.length && tab) return `${tab}<div class="rup-buttons">${later}</div>`;
    if (!res.length) return `<p class="rup-hint">Tohle v pravidlech nemám. Zkus jiné slovo, nebo rozhodni a pokračuj.</p><div class="rup-buttons">${later}</div>`;
    return `${tab}<div class="rup-note-list">${res
      .map((r) => `<a class="rup-note-item ${r.own ? "pin own" : ""}" data-action="rule" data-do="open" data-id="${esc(r.id)}"><span><b>${esc(r.name)}</b>${r.own ? ` <small>naše pravidlo</small>` : ""}<em>${esc(this.snippet(r, q))}</em></span></a>`)
      .join("")}</div><div class="rup-buttons">${later}</div>`;
  },

  async render(panel) {
    const v = panel.rule;
    const search = `<div class="rup-note-search"><input type="search" name="ruleQ" value="${esc(v.q)}" placeholder="Co potřebuješ vědět? Třeba „kryt“" autocomplete="off" enterkeyhint="search"></div>`;
    const open = v.id ? await this.find(v.id) : null;
    if (open) {
      const html = await Notes.enrich(open.html, open.page ?? undefined);
      return `${search}<div class="rup-buttons"><button type="button" data-action="rule" data-do="back"><i class="fa-solid fa-chevron-left"></i> Zpět</button></div>
<article class="rup-note-page rup-rule"><h2>${esc(open.name)}</h2>${html}</article>
${open.own ? `<p class="rup-hint">Naše domácí pravidlo, má přednost před knihou.</p>` : ""}
<div data-results="rule"></div>`;
    }
    return `${search}<div data-results="rule">${await this.resultsHtml(v.q)}</div>${norm(v.q).length < 2 ? Stul.todoBox(Stul.state()) : ""}`;
  },

  bind(el, panel) {
    const input = el.querySelector('input[name="ruleQ"]');
    input?.addEventListener("input", () => {
      panel.rule.q = input.value;
      panel.rule.zUvodu = false;
      clearTimeout(this.timer);
      this.timer = setTimeout(async () => {
        if (panel.rule.id || norm(input.value).length < 2) {
          panel.rule.id = null;
          await panel.render();
          const again = panel.element.querySelector('input[name="ruleQ"]');
          again?.focus();
          again?.setSelectionRange(again.value.length, again.value.length);
          return;
        }
        const q = input.value;
        const html = await this.resultsHtml(q);
        const box = panel.element.querySelector('[data-results="rule"]');
        if (box && panel.rule.q === q) box.innerHTML = html;
      }, 180);
    });
    // Odkaz na jiné pravidlo zůstane v panelu.
    el.querySelector(".rup-rule")?.addEventListener(
      "click",
      async (ev) => {
        const a = ev.target.closest("a.content-link[data-uuid]");
        const id = a?.dataset.uuid?.match(/JournalEntryPage\.([A-Za-z0-9]{16})/)?.[1];
        if (!id || !a.dataset.uuid.includes(PACK)) return;
        ev.preventDefault();
        ev.stopImmediatePropagation();
        const r = await this.byPage(id);
        if (!r) return ui.notifications.info("Tohle heslo česky nemám.");
        panel.rule.id = r.id;
        panel.scrollTo = "top";
        await panel.render();
      },
      true
    );
  },

  async action(panel, target) {
    const v = panel.rule;
    const { do: what } = target.dataset;
    if (what === "skoc") return void panel.element.querySelector(`[data-prav="${target.dataset.q}"]`)?.scrollIntoView({ block: "start", behavior: "smooth" });
    if (what === "hod") return void (await new Roll(target.dataset.q).toMessage({ flavor: "Zranění od oka" }, { messageMode: "gm", rollMode: "gmroll" }));
    if (what === "ask") {
      v.q = target.dataset.q;
      v.id = null;
      v.zUvodu = true;
      const [first] = await this.search(v.q);
      if (first && (norm(first.name) === norm(v.q) || first.own)) v.id = first.id;
    } else if (what === "open") {
      v.id = target.dataset.id;
      v.zUvodu = norm(v.q).length < 2;
    }
    else if (what === "back") {
      v.id = null;
      if (v.zUvodu) v.q = "";
    } else if (what === "later") {
      if (await Stul.addTodo(v.q)) ui.notifications.info("Zapsáno. Vrátíme se k tomu po sezení.");
      v.q = "";
      v.id = null;
    }
    panel.scrollTo = "top";
    await panel.render();
  }
};
