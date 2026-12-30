// Říše upíra – záložka Sezení: jedna strana přípravy, další scéna, tajemství k odškrtnutí a „Dořešit po sezení“.
// Žádné texty z kampaně tu nejsou, vše se čte z deníku přípravy (role "prep"). Stav se ukládá do deníku jen pro PJ.

import { Notes } from "./notes.js";
import { Svet } from "./svet.js";
import { layout, headings, headingItems } from "./rozvrzeni.js";

const MOD = "rise-upira-pj";
const W = "world";
const FLAG = "stul";
const esc = (s) => foundry.utils.escapeHTML(String(s ?? ""));

let D; // závislosti z main.js

const parse = (html) => new DOMParser().parseFromString(`<body>${html ?? ""}</body>`, "text/html").body;
const clean = (s) =>
  String(s ?? "")
    .replace(/@\w+\[[^\]]*\]\{([^}]*)\}/g, "$1")
    .replace(/^\s*(?:\[[ xX]?\]|☐|☑|☒|✓|✔)\s*/, "")
    .replace(/\s+/g, " ")
    .trim();
/** Krátký stálý klíč z textu (bez teček, aby ho Foundry nerozdělilo na podvlajky). */
const keyOf = (s) => {
  let h = 5381;
  for (const c of clean(s).toLocaleLowerCase("cs")) h = ((h * 33) ^ c.codePointAt(0)) >>> 0;
  return `t${h.toString(36)}`;
};
/** Starší přípravy mají rezervu na vlastních stránkách „R1: …“. */
const SPARE = /^\s*(R\d+\s*[:.–-]|rezerva)/i;
/** „1. Název“ až „9 – Název“, od desítky jen s tečkou nebo pomlčkou. Datum „20. 12.“ scéna není. */
const SCENE = /^\s*(?:scéna\s+)?([1-9](?!\d)|[1-9]\d(?=\s*[.:)–—-]\s*[^\s\d]))\s*[.:)–—-]?\s*(.+)$/i;
const minuty = (name) => Number(String(name).match(/\((\d+)\s*min\)\s*$/i)?.[1]) || 0;
const cas = (min) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ""}`);

export const Stul = {
  musicDelay: 600,

  /* --- Uložený stav --- */

  journal() {
    return D.findJournal("stul");
  },
  ensureJournal() {
    return D.ensureJournal(
      "stul",
      "PJ – Stůl (data panelu)",
      [{ name: "Stůl", content: "<p>Data pro záložku Sezení v PJ panelu: odehrané scény, tajemství a věci k dořešení.</p>", ownership: { default: 0 } }],
      0
    );
  },
  state() {
    const st = foundry.utils.deepClone(this.journal()?.getFlag(W, FLAG) ?? {});
    st.hry ??= {};
    st.zasobnik ??= [];
    st.doresit ??= [];
    return st;
  },
  async save(st) {
    const j = this.journal() ?? (await this.ensureJournal());
    await j.setFlag(W, FLAG, st);
  },
  game(st, prep) {
    const g = (st.hry[prep.id] ??= {});
    g.hrane ??= {};
    g.zaznelo ??= {};
    g.navic ??= [];
    return g;
  },

  /* --- Co je v přípravě --- */

  prep() {
    return D.findJournal("prep");
  },
  pages(prep) {
    return prep ? [...prep.pages.contents].sort((a, b) => a.sort - b.sort) : [];
  },
  sheetPage(prep) {
    const pages = this.pages(prep);
    return pages.find((p) => /list na st[uů]l/i.test(p.name)) ?? pages[0] ?? null;
  },
  /** Scény = stránky s vlajkou world.rupScena, jinak stránky, jejichž název začíná číslem. */
  scenes(prep) {
    const pages = this.pages(prep);
    const sheet = this.sheetPage(prep);
    const flagged = pages.filter((p) => p.getFlag(W, "rupScena"));
    const list = flagged.length ? flagged : pages.filter((p) => p !== sheet && SCENE.test(p.name));
    return list.map((p, i) => {
      const m = p.name.match(SCENE);
      return { page: p, no: m ? Number(m[1]) : i + 1, min: minuty(p.name), name: (m ? m[2] : p.name).replace(/\s*\(\d+\s*min\)\s*$/i, "") };
    });
  },
  /** Mapa a hudba scény: vlajka world.rupScena {scene, playlist, sound} má přednost, jinak první odkaz v textu. */
  setup(page) {
    const f = page.getFlag(W, "rupScena") ?? {};
    const html = page.text?.content ?? "";
    const link = (type) => html.match(new RegExp(`@UUID\\[${type}\\.([A-Za-z0-9]{16})`))?.[1];
    const scene = game.scenes.get(f.scene ?? link("Scene")) ?? null;
    if (f.playlist === "ticho") return { scene, playlist: null, sound: null, quiet: true };
    const playlist = game.playlists?.get(f.playlist ?? link("Playlist")) ?? null;
    return { scene, playlist, sound: playlist?.sounds.get(f.sound ?? "") ?? null, quiet: false };
  },
  /** Seznam tajemství na listu a zbytek listu bez něj. */
  splitSheet(page) {
    const body = parse(page?.text?.content);
    const lists = [...body.querySelectorAll("ul, ol")].filter((l) => !l.parentElement.closest("ul, ol"));
    const found = lists.find((l) => {
      if (/^\s*(\[[ xX]?\]|☐)/.test(l.querySelector("li")?.textContent ?? "")) return true;
      // Nadpis nebo věta o tajemstvích těsně nad seznamem (mezi nimi může být jeden odstavec).
      const one = l.previousElementSibling;
      const two = one?.tagName === "P" ? one.previousElementSibling : null;
      return [one, two].some((x) => x && /^(P|H[1-6])$/.test(x.tagName) && /tajemstv/i.test(x.textContent));
    });
    if (!found) return { secrets: [], html: body.innerHTML };
    const secrets = [...found.children]
      .filter((li) => li.tagName === "LI")
      .map((li) => ({ id: keyOf(li.textContent), text: clean(li.textContent) }))
      .filter((s) => s.text);
    let before = found.previousElementSibling;
    found.remove();
    while (before && /^(P|H[1-6])$/.test(before.tagName) && /tajemstv|odškrtni|zazn/i.test(before.textContent)) {
      const prev = before.previousElementSibling;
      before.remove();
      before = prev;
    }
    return { secrets, html: body.innerHTML };
  },
  secrets(prep, st = this.state()) {
    if (!prep) return [];
    const g = this.game(st, prep);
    return [...this.splitSheet(this.sheetPage(prep)).secrets, ...g.navic.filter((x) => !x.pryc)].map((s) => ({ ...s, done: !!g.zaznelo[s.id] }));
  },

  /* --- Průběh hry --- */

  progress(prep, st = this.state()) {
    const scenes = this.scenes(prep);
    const g = this.game(st, prep);
    const now = scenes.findIndex((s) => s.page.id === g.ted);
    const next = scenes.findIndex((s, i) => i > now && !g.hrane[s.page.id]);
    const left = scenes.filter((s, i) => i < now && !g.hrane[s.page.id]);
    return { scenes, g, now, next, left };
  },

  /** Přepne hru na scénu: text v panelu, mapa všem, hudba. Chybějící mapa nebo hudba nic nerozbije. */
  async go(pageId, shown = () => {}) {
    const prep = this.prep();
    const page = prep?.pages.get(pageId);
    if (!page) return;
    const st = this.state();
    const g = this.game(st, prep);
    g.ted = pageId;
    g.hrane[pageId] = true;
    st.posledni = prep.id;
    // Nejdřív text, ten potřebuješ hned. Mapa a hudba se načítají déle.
    await this.save(st);
    await shown();
    await this.stage(this.setup(page));
  },

  /** Odhalení uprostřed scény: vlajka world.rupScena.pozdeji {scene, playlist, sound, text}. */
  later(page) {
    const f = page?.getFlag(W, "rupScena")?.pozdeji;
    if (!f) return null;
    const scene = game.scenes.get(f.scene) ?? null;
    const quiet = f.playlist === "ticho";
    const playlist = quiet ? null : (game.playlists?.get(f.playlist) ?? null);
    if (!scene && !playlist && !quiet) return null;
    return { scene, playlist, sound: playlist?.sounds.get(f.sound ?? "") ?? null, quiet, text: f.text || `Ukázat mapu ${scene ? scene.navName || scene.name : ""}` };
  },

  /** Je odhalení už vidět i slyšet? Tlačítko pak zmizí. Mapa může zůstat stejná a změnit se jen hudba. */
  isOn({ scene, playlist, sound, quiet }) {
    if (scene && !scene.active) return false;
    if (quiet) return !this.state().hudba;
    if (!playlist) return true;
    return !!(sound ? sound.playing : playlist.playing);
  },

  /** Přepne mapu všem a hudbu. Co chybí, to přeskočí. */
  async stage({ scene, playlist, sound, quiet }) {
    const st = this.state();
    const failed = [];
    const before = game.scenes.active?.playlist ?? null;
    if (scene && !scene.active) {
      try {
        await scene.activate();
      } catch (e) {
        console.error(MOD, e);
        failed.push("mapu");
      }
    }
    try {
      if (playlist || quiet) {
        // Foundry po přepnutí mapy samo pouští její hudbu, ta naše musí přijít až potom.
        await new Promise((done) => setTimeout(done, this.musicDelay));
        // Zastavit jen hudbu scén, ne zvuky počasí.
        for (const p of new Set([before, scene?.playlist, game.playlists.get(st.hudba)])) if (p?.playing && p !== playlist) await p.stopAll();
        if (playlist && sound) await playlist.update({ playing: true, sounds: playlist.sounds.map((x) => ({ _id: x.id, playing: x.id === sound.id })) });
        else if (playlist && !playlist.playing) await playlist.playAll();
        if ((st.hudba ?? null) !== (playlist?.id ?? null)) await this.save({ ...this.state(), hudba: playlist?.id ?? null });
      }
    } catch (e) {
      console.error(MOD, e);
      failed.push("hudbu");
    }
    if (failed.length) ui.notifications.warn(`Nepovedlo se přepnout ${failed.join(" a ")}. Hraj dál, text máš v panelu.`);
  },

  async toggle(id) {
    const prep = this.prep();
    if (!prep) return;
    const st = this.state();
    const g = this.game(st, prep);
    g.zaznelo[id] = !g.zaznelo[id];
    await this.save(st);
  },

  /** Tajemství, která v odehrané přípravě nezazněla, nabídnout příště. */
  carry(st, prep) {
    if (!prep) return;
    const g = this.game(st, prep);
    if (!g.ted && !Object.values(g.zaznelo).some(Boolean)) return; // příprava se ještě nehrála
    for (const s of this.secrets(prep, st)) {
      const i = st.zasobnik.findIndex((x) => x.id === s.id);
      if (s.done && i >= 0) st.zasobnik.splice(i, 1);
      else if (!s.done && i < 0) st.zasobnik.push({ id: s.id, text: s.text, prep: prep.id, z: prep.name });
    }
  },
  /** Po výměně přípravy převezme zbytek z té minulé. Volá se při startu a na konci sezení. */
  async sync({ end = false } = {}) {
    const prep = this.prep();
    if (!prep) return;
    const st = this.state();
    const before = JSON.stringify(st);
    if (st.posledni && st.posledni !== prep.id) this.carry(st, game.journal.get(st.posledni));
    if (end) this.carry(st, prep);
    if (st.posledni !== prep.id) st.posledni = prep.id;
    if (JSON.stringify(st) !== before) await this.save(st);
  },
  /** Zbylá tajemství z dřívějška (ne z dnešní přípravy). */
  leftovers(prep, st = this.state()) {
    const today = new Set(this.secrets(prep, st).map((s) => s.id));
    return st.zasobnik.filter((x) => x.prep !== prep?.id && !today.has(x.id));
  },

  async addTodo(text) {
    text = String(text ?? "").trim();
    if (!text) return false;
    const st = this.state();
    if (st.doresit.some((x) => !x.hotovo && x.text.toLocaleLowerCase("cs") === text.toLocaleLowerCase("cs"))) return true;
    st.doresit.push({ id: foundry.utils.randomID(), text, kdy: D.gameDate(), no: D.sessionNo(), hotovo: false });
    await this.save(st);
    return true;
  },
  todos(st = this.state()) {
    return st.doresit.filter((x) => !x.hotovo);
  },

  /** Pro Clauda (snapshot) a pro kartu na konci sezení. */
  summary() {
    const prep = this.prep();
    const st = this.state();
    if (!prep) return { doresit: this.todos(st).map((x) => x.text), zbylaTajemstvi: st.zasobnik.map((x) => x.text) };
    const sec = this.secrets(prep, st);
    const p = this.progress(prep, st);
    return {
      priprava: { id: prep.id, name: prep.name },
      aktualniScena: p.scenes[p.now]?.name ?? null,
      odehraneSceny: p.scenes.filter((s) => p.g.hrane[s.page.id]).map((s) => s.name),
      zaznelo: sec.filter((s) => s.done).map((s) => s.text),
      nezaznelo: sec.filter((s) => !s.done).map((s) => s.text),
      zbylaTajemstvi: this.leftovers(prep, st).map((x) => x.text),
      doresit: this.todos(st).map((x) => x.text)
    };
  },

  /* --- Vzhled --- */

  /** Jak dlouho se hraje a kolik toho podle minut v názvech scén zbývá. */
  tempo(s, scenes, g, now) {
    if (!s.active || !s.started) return "";
    const hraje = Math.max(0, Math.round((Date.now() - s.started) / 60000));
    if (hraje > 14 * 60) return ""; // zapomenuté sezení z jiného dne
    const zbyva = scenes.filter((x, i) => i > now && !g.hrane[x.page.id]);
    const min = zbyva.reduce((a, x) => a + x.min, 0);
    return `<small class="rup-tempo"><i class="fa-regular fa-clock"></i> Hrajete ${cas(hraje)}${zbyva.length ? ` · scén po téhle: ${zbyva.length}${min ? `, asi ${cas(min)}` : ""}` : " · poslední scéna"}</small>`;
  },

  todoBox(st, { value = "" } = {}) {
    const items = this.todos(st)
      .map((x) => `<li><button type="button" class="rup-check" data-action="stul" data-do="todoDone" data-id="${x.id}"><i class="fa-regular fa-square"></i> <span>${esc(x.text)}</span></button></li>`)
      .join("");
    return `<h3>Dořešit po sezení</h3>
<div class="rup-inline"><input type="text" name="todo" value="${esc(value)}" placeholder="Zapiš otázku a hraj dál" enterkeyhint="done"><button type="button" data-action="stul" data-do="todoAdd">Zapsat</button></div>
${items ? `<ul class="rup-checks">${items}</ul>` : ""}
<button type="button" class="rup-obrazek-tl" data-action="obrazek"><i class="fa-solid fa-image"></i> Ukázat hráčům obrázek</button>`;
  },

  async render(panel) {
    const v = panel.stul;
    const s = D.session();
    const prep = this.prep();
    const st = this.state();
    const hlava = (navic) => `<div class="rup-when"><span class="rup-hero-kicker">Sezení ${(s.no || 0) + (s.active ? 0 : 1)}${s.active ? "" : " · ještě nezačalo"}</span><strong>${D.gameDate()}</strong><small>${esc(D.around())}</small>${navic}</div>`;
    const todo = `${s.active ? Svet.formular() : ""}${this.todoBox(st)}`;
    if (!prep) return `${hlava("")}<p class="rup-hint">Příprava sezení zatím není. Napiš Claudovi „připrav další sezení“.</p>${todo}`;

    const { scenes, g, now, next, left } = this.progress(prep, st);
    const head = hlava(this.tempo(s, scenes, g, now));
    const sheet = this.sheetPage(prep);
    if (v.prep !== prep.id) Object.assign(v, { prep: prep.id, page: null });
    const secrets = this.secrets(prep, st);
    const view = v.page === "tajemstvi" ? v.page : null;
    const shown = view ? null : (prep.pages.get(v.page) ?? scenes[now]?.page ?? sheet);
    const short = (x) => x.name.split(":")[0];

    // Hlavní tlačítko: vždy jen jedno, a říká, co udělá.
    let main = "";
    let end = "";
    if (!s.active) {
      main = `<button type="button" class="rup-primary rup-big" data-action="sessionStart"><i class="fa-solid fa-play"></i><span>Začít sezení<small>Oznámí hráčům datum a počasí</small></span></button>`;
    } else if (next >= 0) {
      const { scene, playlist, sound, quiet } = this.setup(scenes[next].page);
      const music = quiet ? "ticho" : playlist ? `hudba ${sound?.name ?? playlist.name}` : scene?.playlist ? "hudba k mapě" : "";
      const does = scene || music ? `Přepne hráčům: ${[scene ? `mapa ${scene.navName || scene.name}` : "", music].filter(Boolean).join(" · ")}` : "Otevře text, mapa hráčům zůstane";
      const go = (cls) => `<button type="button" class="rup-primary ${cls}" data-action="stul" data-do="go" data-id="${scenes[next].page.id}"><i class="fa-solid fa-forward-step"></i><span>${now < 0 ? "První scéna" : "Další scéna"}: ${esc(short(scenes[next]))}<small>${esc(does)}</small></span></button>`;
      main = go("rup-big");
      // Na telefonu je hlavní tlačítko po dočtení scény daleko nahoře, proto ještě jednou pod textem.
      if (now >= 0 && shown === scenes[now].page) end = go("rup-end");
    } else {
      main = `<button type="button" class="rup-big calm" data-action="sessionEnd"><i class="fa-solid fa-flag-checkered"></i><span>Konec sezení<small>${left.length ? `Nehrálo se: ${left.map((x) => esc(x.name)).join(", ")}` : "Až dohrajete. Nejdřív se zeptá."}</small></span></button>`;
    }

    // Text vpravo. Nadpisy z něj se ukážou v obsahu pod otevřenou stránkou.
    const secretHtml = secrets.length
      ? `<h3>Tajemství</h3><ul class="rup-checks">${secrets
          .map((x) => `<li><button type="button" role="checkbox" aria-checked="${x.done}" class="rup-check ${x.done ? "on" : ""}" data-action="stul" data-do="secret" data-id="${x.id}"><i class="fa-${x.done ? "solid fa-square-check" : "regular fa-square"}"></i> <span>${esc(x.text)}</span></button></li>`)
          .join("")}</ul><p class="rup-hint">Ťukni, co zaznělo. Zbytek se ti nabídne příště.</p>`
      : "";
    const old = this.leftovers(prep, st);
    const oldHtml = old.length
      ? `<details class="rup-more" data-keep="old"><summary>Zbylo z minula (${old.length})</summary><ul class="rup-checks">${old
          .map((x) => `<li><button type="button" class="rup-check" data-action="stul" data-do="today" data-id="${x.id}"><i class="fa-solid fa-plus"></i> <span>${esc(x.text)}</span></button><button type="button" class="rup-x" data-action="stul" data-do="drop" data-id="${x.id}" aria-label="Už nenabízet" data-tooltip="Už nenabízet"><i class="fa-solid fa-xmark"></i></button></li>`)
          .join("")}</ul><p class="rup-hint">Ťuknutím ho přidáš k dnešním.</p></details>`
      : "";
    let body = "";
    let heads = [];
    if (view) body = secretHtml + oldHtml;
    else if (shown) {
      const onSheet = shown === sheet && shown.type === "text";
      const text = headings(onSheet ? await Notes.enrich(this.splitSheet(sheet).html, sheet) : await Notes.pageHtml(shown));
      heads = text.list;
      const i = scenes.findIndex((x) => x.page.id === shown.id);
      const jump = s.active && i >= 0 && i !== now && i !== next ? `<div class="rup-buttons"><button type="button" data-action="stul" data-do="go" data-id="${shown.id}"><i class="fa-solid fa-location-dot"></i> Hrát tuhle scénu teď (i hráčům)</button></div>` : "";
      const reveal = s.active && i >= 0 && i === now ? this.later(shown) : null;
      const show = reveal && !this.isOn(reveal) ? `<div class="rup-buttons"><button type="button" data-action="stul" data-do="later" data-id="${shown.id}"><i class="fa-solid fa-eye"></i> ${esc(reveal.text)}</button></div>` : "";
      body = `${jump}${show}<article class="rup-note-page rup-sheet" data-now="${scenes[now]?.no ?? ""}">${onSheet ? "" : `<h2>${esc(shown.name)}</h2>`}${text.html}</article>${end}${onSheet ? secretHtml + oldHtml : ""}`;
    }
    // Kdo si jen čte jinou stránku, vidí, kde je hra, a vrátí se jedním ťuknutím.
    if (s.active && now >= 0 && shown !== scenes[now].page)
      body = `<button type="button" class="rup-return" data-action="stul" data-do="read" data-id="${scenes[now].page.id}"><i class="fa-solid fa-arrow-left"></i> Zpět do hrané scény: ${esc(short(scenes[now]))}</button>${body}`;

    // Obsah večera vlevo.
    const item = (id, icon, text, cls = "") => {
      const on = id === (shown?.id ?? view);
      return `<button type="button" class="rup-step ${on ? "shown" : ""} ${cls}" ${on ? 'aria-current="true"' : ""} data-action="stul" data-do="read" data-id="${id}"><i class="fa-solid ${icon}"></i> <span>${text}</span></button>${on ? headingItems(heads) : ""}`;
    };
    const recap = this.pages(prep).find((p) => /^\W*minule/i.test(p.name) && p !== sheet);
    const known = new Set([sheet?.id, recap?.id, ...scenes.map((x) => x.page.id)]);
    const rest = this.pages(prep).filter((p) => !known.has(p.id));
    const spare = rest.filter((p) => SPARE.test(p.name));
    const other = rest.filter((p) => !SPARE.test(p.name));
    const group = (title, items) => (items.length ? `<h4>${title}</h4>${items.join("")}` : "");
    // Frakce: co položit na stůl na začátku večera. Obsah má záložka Frakce, odsud je jen zkratka.
    const fr = panel.pocetFrakci();
    const frText = fr && (fr.ceka ? `Frakce: čeká na tebe ${fr.ceka}` : fr.stul ? `Frakce: na stole ${fr.stul}` : "Frakce: vybrat na stůl");
    const toc = [
      group("Večer", [
        sheet ? item(sheet.id, "fa-file-lines", "Přehled večera") : "",
        recap ? item(recap.id, "fa-book-open", "Minule") : "",
        secrets.length ? item("tajemstvi", "fa-key", `Tajemství ${secrets.filter((x) => x.done).length}/${secrets.length}`) : "",
        fr ? `<button type="button" class="rup-step" data-action="rupTab" data-tab="frakce" data-page="stul"><i class="fa-solid fa-flag"></i> <span>${frText}</span></button>` : ""
      ]),
      group("Scény", scenes.map((x, i) => (i === now ? item(x.page.id, "fa-location-dot", `${x.no}. ${esc(short(x))}`, "now") : g.hrane[x.page.id] ? item(x.page.id, "fa-check", `${x.no}. ${esc(short(x))}`, "done") : item(x.page.id, "fa-circle", `${x.no}. ${esc(short(x))}`, "todo")))),
      group("Navíc, když zbude čas", spare.map((p) => item(p.id, "fa-plus", esc(p.name)))),
      group("Po ruce", other.map((p) => item(p.id, "fa-bookmark", esc(p.name))))
    ].join("");
    const here = view ? "Tajemství" : shown === sheet ? "Přehled večera" : (shown?.name ?? "").replace(/\s*\(\d+\s*min\)\s*$/i, "");
    const alerts = panel.alerts().filter((a) => a.lvl === "bad");
    const alertHtml = alerts.length ? `<ul class="rup-alerts">${alerts.map((a) => `<li class="${a.lvl}"><i class="fa-solid ${a.icon}"></i> <span>${a.text}</span></li>`).join("")}</ul>` : "";
    return layout({ top: head + main + alertHtml, toc, label: `Obsah večera<small>${esc(here)}</small>`, foot: todo, read: body });
  },

  /** Po vykreslení: zvýraznit v tabulce listu řádek scény, která se hraje. */
  bind(el) {
    const art = el.querySelector(".rup-sheet");
    const no = art?.dataset.now;
    if (no) for (const tr of art.querySelectorAll("tr")) if (tr.cells[0]?.textContent.trim().replace(".", "") === no) tr.classList.add("rup-now");
  },

  async action(panel, target) {
    const { do: what, id } = target.dataset;
    if (what === "read") {
      panel.stul.page = id;
      panel.scrollTo = ".rup-read";
    } else if (what === "go") {
      panel.stul.page = null;
      panel.scrollTo = "top";
      await this.go(id, () => panel.render());
    } else if (what === "later") {
      const reveal = this.later(this.prep()?.pages.get(id));
      if (reveal) await this.stage(reveal);
    } else if (what === "secret") await this.toggle(id);
    else if (what === "pametUkazat" || what === "pametZapsat") {
      if (!(await Svet.zapamatuj(what === "pametUkazat"))) return;
    }
    else if (what === "todoAdd") {
      const box = target.parentElement.querySelector("input");
      if (!(await this.addTodo(box?.value))) return box?.focus();
      if (box) box.value = "";
      ui.notifications.info("Zapsáno. Vrátíme se k tomu po sezení.");
    } else {
      const st = this.state();
      if (what === "todoDone") {
        const x = st.doresit.find((t) => t.id === id);
        if (x) x.hotovo = true;
      } else if (what === "today") {
        const x = st.zasobnik.find((t) => t.id === id);
        const prep = this.prep();
        if (x && prep) this.game(st, prep).navic.push({ id: x.id, text: x.text });
      } else if (what === "drop") st.zasobnik = st.zasobnik.filter((t) => t.id !== id);
      await this.save(st);
    }
    await panel.render();
  }
};

export function initStul(deps) {
  D = deps;
}
