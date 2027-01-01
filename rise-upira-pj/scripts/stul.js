// Říše upíra – záložka Sezení: jedna strana přípravy, další scéna, tajemství k odškrtnutí a „Dořešit po sezení“.
// Žádné texty z kampaně tu nejsou, vše se čte z deníku přípravy (role "prep"). Stav se ukládá do deníku jen pro PJ.

import { Notes } from "./notes.js";
import { Svet } from "./svet.js";
import { sesbirej, html as mistaHtml, htmlOdDo } from "./mista.js";
import { zapnuto } from "./funkce.js";
import { Cas } from "./cas.js";
import { layout, headings, headingItems, jump } from "./rozvrzeni.js";
import { clean, keyOf, rozdelList, sceny } from "./rozbor.js";
import { PoRuce } from "./po-ruce.js";

const MOD = "rise-upira-pj";
const W = "world";
const FLAG = "stul";
const esc = (s) => foundry.utils.escapeHTML(String(s ?? ""));

let D; // závislosti z main.js

/** Starší přípravy mají rezervu na vlastních stránkách „R1: …“. */
const SPARE = /^\s*(R\d+\s*[:.–-]|rezerva)/i;
/** „0. Název“ až „9 – Název“, od desítky jen s tečkou nebo pomlčkou. Datum „20. 12.“ scéna není. */
const SCENE = /^\s*(?:scéna\s+)?(\d(?!\d)|[1-9]\d(?=\s*[.:)–—-]\s*[^\s\d]))\s*[.:)–—-]?\s*(.+)$/i;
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
  /** Tajemství na listu a zbytek listu bez nich. */
  splitSheet(page) {
    return rozdelList(page?.text?.content);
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

  /** Jen si poznamená, která scéna se hraje. Hráčům se nezmění mapa, hudba ani čas. */
  async tady(pageId) {
    const prep = this.prep();
    if (!prep?.pages.get(pageId)) return;
    const st = this.state();
    const g = this.game(st, prep);
    g.ted = pageId;
    g.hrane[pageId] = true;
    st.posledni = prep.id;
    await this.save(st);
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
    // Panel zůstane chvíli zamčený, aby dvojklik nepřeskočil rovnou o dvě scény.
    await Cas.predScenou();
    try {
      await Promise.all([this.stage(this.setup(page)), new Promise((done) => setTimeout(done, this.musicDelay))]);
    } finally {
      await Cas.poScene(page).catch((e) => console.error(MOD, e));
    }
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
    const prepnuto = !!scene && !scene.active;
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
        // Když se mapa nemění nebo svou hudbu nemá, není na co čekat.
        if (!zapnuto("hudbaBezCekani") || (prepnuto && scene.playlist)) await new Promise((done) => setTimeout(done, this.musicDelay));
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
  /** Komu tajemství zaznělo. Prázdný seznam = všem. */
  async komu(id, actorId) {
    const prep = this.prep();
    if (!prep) return;
    const st = this.state();
    const g = this.game(st, prep);
    g.komu ??= {};
    const l = new Set(g.komu[id] ?? []);
    l.delete(actorId) || l.add(actorId);
    g.komu[id] = [...l];
    g.zaznelo[id] = true;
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
      else if (!s.done && i < 0) st.zasobnik.push({ id: s.id, text: s.text, ...(s.rekni ? { rekni: s.rekni } : {}), prep: prep.id, z: prep.name });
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

  /** Co čeká na PJ, na jednom místě. Zapsané otázky sem nepatří, ty mají seznam „Dořešit po sezení“. */
  async ceka(panel) {
    if (!zapnuto("ceka")) return "";
    const s = D.session();
    const fr = panel.pocetFrakci();
    const oz = Svet.dnesni(s.no + (s.active ? 0 : 1)).length;
    const l = [
      ...(fr?.ceka ? [{ text: `Stůl: ${fr.ceka === 1 ? "1 věc k vyřešení" : `věcí k vyřešení: ${fr.ceka}`}`, icon: "fa-flag", tab: "frakce", page: "stul" }] : []),
      ...(fr?.cech ? [{ text: `Náš cech: ${fr.cech}`, icon: "fa-hammer", tab: "frakce", page: "cech" }] : []),
      ...(oz ? [{ text: `Ozvěny na dnes: ${oz}`, icon: "fa-seedling", ozveny: true }] : []),
      ...(await sesbirej("ceka", panel)).flat()
    ];
    if (!l.length) return "";
    const cil = (x) => (x.ozveny ? 'data-action="stul" data-do="read" data-id="ozveny"' : x.do ? `data-action="misto" data-do="${esc(x.do)}" data-arg="${esc(x.arg ?? "")}"` : `data-action="rupTab" data-tab="${esc(x.tab)}" data-page="${esc(x.page ?? "")}"`);
    return `<div class="rup-ceka" role="group" aria-label="Čeká na tebe"><strong>Čeká na tebe</strong>${l.map((x) => `<button type="button" ${cil(x)}><i class="fa-solid ${esc(x.icon ?? "fa-circle-exclamation")}"></i> <span>${esc(x.text)}</span></button>`).join("")}</div>`;
  },

  async render(panel) {
    const v = panel.stul;
    const s = D.session();
    const prep = this.prep();
    const st = this.state();
    const pod = await mistaHtml("hlava", panel);
    const hlava = (navic) => `<div class="rup-when"><span class="rup-hero-kicker">Sezení ${(s.no || 0) + (s.active ? 0 : 1)}${s.active ? "" : " · ještě nezačalo"}</span><strong>${D.gameDate()}</strong><small>${esc(D.around())}</small>${navic}</div>${pod}`;
    const nahore = (await this.ceka(panel)) + (await htmlOdDo("sezeni", 0, 50, panel));
    // Novinky a efekty pro hráče mají místo přes celou šířku nad vším ostatním, aby je PJ nepřehlédl.
    const listaHtml = await mistaHtml("lista", panel);
    const lista = listaHtml ? `<div class="rup-lista">${listaHtml}</div>` : "";
    const todo = `${await mistaHtml("sezeniDole", panel)}${s.active ? Svet.formular() : ""}${this.todoBox(st)}`;
    if (!prep) return `${lista}${hlava("")}<p class="rup-hint">Příprava sezení zatím není. Napiš Claudovi „připrav další sezení“.</p>${nahore}${todo}`;

    const { scenes, g, now, next, left } = this.progress(prep, st);
    const vidi = game.scenes.active;
    const kde = zapnuto("hrajemeTady") && s.active ? `<small class="rup-kde">${now >= 0 ? `<span><b>Hrajeme:</b> ${esc(scenes[now].name.split(":")[0])}</span>` : ""}${vidi ? `<span><b>Hráči vidí:</b> ${esc(vidi.navName || vidi.name)}</span>` : ""}</small>` : "";
    const head = hlava(kde + this.tempo(s, scenes, g, now));
    const sheet = this.sheetPage(prep);
    if (v.prep !== prep.id) Object.assign(v, { prep: prep.id, page: null });
    const secrets = this.secrets(prep, st);
    const view = ["tajemstvi", "ozveny"].includes(v.page) ? v.page : null;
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
      const cas = Cas.popisSceny(scenes[next].page);
      const does = [scene || music ? `Přepne hráčům: ${[scene ? `mapa ${scene.navName || scene.name}` : "", music].filter(Boolean).join(" · ")}` : "Otevře text, mapa hráčům zůstane", cas].filter(Boolean).join(" · ");
      const go = (cls) => `<button type="button" class="rup-primary ${cls}" data-action="stul" data-do="go" data-id="${scenes[next].page.id}"><i class="fa-solid fa-forward-step"></i><span>${now < 0 ? "První scéna" : "Další scéna"}: ${esc(short(scenes[next]))}<small>${esc(does)}</small></span></button>`;
      main = go("rup-big");
      // Na telefonu je hlavní tlačítko po dočtení scény daleko nahoře, proto ještě jednou pod textem.
      if (now >= 0 && shown === scenes[now].page) end = go("rup-end");
    } else {
      // Za hranou scénou už nic není: napřed nabídnout, co se přeskočilo.
      const vynechana = zapnuto("hrajemeTady") ? left[0] : null;
      if (vynechana) main = `<button type="button" class="rup-primary rup-big" data-action="stul" data-do="read" data-id="${vynechana.page.id}"><i class="fa-solid fa-reply"></i><span>Ještě jste nehráli: ${esc(short(vynechana))}<small>Otevře text, hráčům se nic nezmění</small></span></button>`;
      main += `<button type="button" class="rup-big calm" data-action="sessionEnd"><i class="fa-solid fa-flag-checkered"></i><span>Konec sezení<small>${left.length ? `Nehrálo se: ${left.map((x) => esc(x.name)).join(", ")}` : "Až dohrajete. Nejdřív se zeptá."}</small></span></button>`;
    }

    // Text vpravo. Nadpisy z něj se ukážou v obsahu pod otevřenou stránkou.
    const radekTaj = (x) => `<li><button type="button" role="checkbox" aria-checked="${x.done}" class="rup-check ${x.done ? "on" : ""}" data-action="stul" data-do="secret" data-id="${x.id}"><i class="fa-${x.done ? "solid fa-square-check" : "regular fa-square"}"></i> <span>${esc(x.text)}${x.kdy ? `<small><b>Kdy:</b> ${esc(x.kdy)}</small>` : ""}${x.rekni ? `<small><b>Řekni:</b> ${esc(x.rekni)}</small>` : ""}</span></button></li>`;
    const secretHtml = secrets.length
      ? `<h3>Tajemství</h3>${PoRuce.skupiny(secrets).map(([nadpis, l]) => `${nadpis ? `<h4>${nadpis}</h4>` : ""}<ul class="rup-checks">${l.map(radekTaj).join("")}</ul>`).join("")}<p class="rup-hint">Ťukni, co zaznělo. Zbytek se ti nabídne příště.</p>`
      : "";
    const old = this.leftovers(prep, st);
    const oldHtml = old.length
      ? `<details class="rup-more" data-keep="old"><summary>Zbylo z minula (${old.length})</summary><ul class="rup-checks">${old
          .map((x) => `<li><button type="button" class="rup-check" data-action="stul" data-do="today" data-id="${x.id}"><i class="fa-solid fa-plus"></i> <span>${esc(x.text)}</span></button><button type="button" class="rup-x" data-action="stul" data-do="drop" data-id="${x.id}" aria-label="Už nenabízet" data-tooltip="Už nenabízet"><i class="fa-solid fa-xmark"></i></button></li>`)
          .join("")}</ul><p class="rup-hint">Ťuknutím ho přidáš k dnešním.</p></details>`
      : "";
    let body = "";
    let heads = [];
    if (view === "ozveny") {
      const oz = Svet.dnesni(s.no + (s.active ? 0 : 1));
      body = `<h3>Ozvěny na dnes</h3>${oz.length ? `<ul class="rup-checks">${oz.map((o) => `<li><button type="button" class="rup-check" data-action="stul" data-do="ozvena" data-id="${o.id}"><i class="fa-regular fa-square"></i> <span>${Svet.radek(o)}</span></button></li>`).join("")}</ul><p class="rup-hint">Stačí jedna věta. Ťukni, co zaznělo.</p>` : `<p class="rup-hint">Na dnes už nic nezbývá.</p>`}`;
    } else if (view) body = secretHtml + oldHtml;
    else if (shown) {
      const onSheet = shown === sheet && shown.type === "text";
      const text = headings(onSheet ? await Notes.enrich(this.splitSheet(sheet).html, sheet) : await Notes.pageHtml(shown));
      heads = text.list;
      const i = scenes.findIndex((x) => x.page.id === shown.id);
      const mapa = i >= 0 ? this.setup(shown) : null;
      const go = (text) => `<button type="button" data-action="stul" data-do="go" data-id="${shown.id}"><i class="fa-solid fa-users"></i> ${text}</button>`;
      let prepnout = "";
      if (s.active && i >= 0 && zapnuto("hrajemeTady")) {
        const tady = i !== now ? `<button type="button" class="rup-primary" data-action="stul" data-do="tady" data-id="${shown.id}"><i class="fa-solid fa-location-dot"></i> Hrajeme tady</button>` : "";
        const ukaz = mapa.scene && !mapa.scene.active && i !== next ? `<button type="button" data-action="stul" data-do="mapa" data-id="${shown.id}"><i class="fa-solid fa-users"></i> Ukázat hráčům mapu: ${esc(mapa.scene.navName || mapa.scene.name)}</button>` : "";
        if (tady || ukaz) prepnout = `<div class="rup-buttons rup-tady">${tady}${ukaz}</div>`;
      } else if (s.active && i >= 0 && i !== now && i !== next) prepnout = `<div class="rup-buttons">${go("Hrát tuhle scénu teď (i hráčům)")}</div>`;
      // Co má v téhle scéně zaznít, rovnou nad textem.
      const cislo = i >= 0 ? scenes[i].no : null;
      const tady = cislo === null || !zapnuto("tajVeScene") ? [] : secrets.filter((x) => sceny(x).includes(cislo));
      const zazni = tady.length ? `<section class="rup-zazni"><h4>V téhle scéně</h4><ul class="rup-checks">${tady.map(radekTaj).join("")}</ul></section>` : "";
      const reveal = s.active && i >= 0 && i === now ? this.later(shown) : null;
      const show = reveal && !this.isOn(reveal) ? `<div class="rup-buttons"><button type="button" data-action="stul" data-do="later" data-id="${shown.id}"><i class="fa-solid fa-eye"></i> ${esc(reveal.text)}</button></div>` : "";
      body = `${prepnout}${show}${zazni}<article class="rup-note-page rup-sheet" data-strana="${shown.id}" data-now="${scenes[now]?.no ?? ""}">${onSheet ? "" : `<h2>${esc(shown.name)}</h2>`}${text.html}</article>${end}${onSheet ? secretHtml + oldHtml : ""}`;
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
    const frText = fr && (fr.ceka && !zapnuto("ceka") ? `Frakce: čeká na tebe ${fr.ceka}` : fr.stul ? `Frakce: na stole ${fr.stul}` : "Frakce: vybrat na stůl");
    const toc = [
      group("Večer", [
        sheet ? item(sheet.id, "fa-file-lines", "Přehled večera") : "",
        recap ? item(recap.id, "fa-book-open", "Minule") : "",
        secrets.length ? item("tajemstvi", "fa-key", `Tajemství ${secrets.filter((x) => x.done).length}/${secrets.length}`) : "",
        fr ? `<button type="button" class="rup-step" data-action="rupTab" data-tab="frakce" data-page="stul"><i class="fa-solid fa-flag"></i> <span>${frText}</span></button>` : ""
      ]),
      group("Scény", scenes.map((x, i) => this.radekSceny(panel, x, shown, (i === now ? item(x.page.id, "fa-location-dot", `${x.no}. ${esc(short(x))}`, "now") : g.hrane[x.page.id] ? item(x.page.id, "fa-check", `${x.no}. ${esc(short(x))}`, "done") : item(x.page.id, "fa-circle", `${x.no}. ${esc(short(x))}`, "todo"))))),
      group("Navíc, když zbude čas", spare.map((p) => item(p.id, "fa-plus", esc(p.name)))),
      group("Po ruce", other.map((p) => item(p.id, "fa-bookmark", esc(p.name))))
    ].join("");
    const here = view === "ozveny" ? "Ozvěny na dnes" : view ? "Tajemství" : shown === sheet ? "Přehled večera" : (shown?.name ?? "").replace(/\s*\(\d+\s*min\)\s*$/i, "");
    const alerts = panel.alerts().filter((a) => a.lvl === "bad");
    const alertHtml = alerts.length ? `<ul class="rup-alerts">${alerts.map((a) => `<li class="${a.lvl}"><i class="fa-solid ${a.icon}"></i> <span>${a.text}</span></li>`).join("")}</ul>` : "";
    const ruka = zapnuto("poRuce") ? await PoRuce.pruh(panel, toc) : null;
    return lista + layout({ top: head + main + nahore + alertHtml, toc, label: `Obsah večera<small>${esc(here)}</small>`, foot: todo, read: body, ruka });
  },

  /** Scéna, která není otevřená, umí v obsahu rozbalit své části. Ťuknutí na část ji otevře rovnou tam. */
  radekSceny(panel, x, shown, html) {
    if (!zapnuto("castiScen") || x.page === shown) return html;
    const casti = headings(x.page.text?.content).list.map((h) => ({ ...h, text: clean(h.text) }));
    if (casti.length < 2) return html;
    const on = !!panel.castiScen?.has(x.page.id);
    return `<div class="rup-radek-sceny ${on ? "on" : ""}">${html}<button type="button" class="rup-casti-tl" data-action="casti" data-id="${x.page.id}" aria-expanded="${on}" aria-label="Části scény ${esc(x.name)}"><i class="fa-solid fa-chevron-down"></i></button><div class="rup-toc-heads">${casti
      .map((h) => `<a class="rup-toc-head ${h.sub ? "sub" : ""} ${h.extra ? "extra" : ""}" data-action="stul" data-do="cast" data-id="${x.page.id}" data-text="${esc(h.text)}">${h.extra ? "Navíc: " : ""}${esc(h.text)}</a>`)
      .join("")}</div></div>`;
  },

  /** Po vykreslení: zvýraznit v tabulce listu řádek scény, která se hraje. */
  bind(el) {
    const art = el.querySelector(".rup-sheet");
    const no = art?.dataset.now;
    if (no) for (const tr of art.querySelectorAll("tr")) if (tr.cells[0]?.textContent.trim().replace(".", "") === no) tr.classList.add("rup-now");
  },

  async action(panel, target) {
    const { do: what, id } = target.dataset;
    // Telefon: jedno omylem ťuknuté tlačítko nesmí hráčům přepnout mapu, napoprvé jen upozorní.
    if (["go", "mapa"].includes(what) && zapnuto("hrajemeTady") && document.body.classList.contains("rup-phone") && !target.dataset.jiste) {
      const puvodni = target.innerHTML;
      target.dataset.jiste = "1";
      target.innerHTML = '<i class="fa-solid fa-users"></i><span>Opravdu? Ťukni znovu, hráči to hned uvidí</span>';
      setTimeout(() => {
        if (!target.isConnected) return;
        delete target.dataset.jiste;
        target.innerHTML = puvodni;
      }, 4000);
      return;
    }
    if (panel.ruka && ["read", "cast", "go", "tady"].includes(what)) panel.ruka.otevreno = false; // na telefonu karta uvolní místo textu
    if (what === "cast") {
      panel.stul.page = id;
      panel.scrollTo = ".rup-read";
      await panel.render();
      const h = [...panel.element.querySelectorAll(".rup-read [data-rup-h]")].find((x) => clean(x.textContent).replace(/^\s*(navíc|rezerva)\s*[:–—-]\s*/i, "") === target.dataset.text);
      if (h) jump(panel, { dataset: { h: h.dataset.rupH } });
      return;
    }
    if (what === "read") {
      panel.stul.page = id;
      panel.scrollTo = ".rup-read";
    } else if (what === "go") {
      panel.stul.page = null;
      panel.scrollTo = "top";
      panel.cteni?.delete(id); // hraná scéna začíná od začátku
      await this.go(id, () => panel.render());
    } else if (what === "tady") {
      panel.stul.page = null;
      await this.tady(id);
    } else if (what === "mapa") {
      const page = this.prep()?.pages.get(id);
      if (page) await this.stage(this.setup(page));
    } else if (what === "komu") {
      await this.komu(id, target.dataset.kdo);
    } else if (what === "later") {
      const reveal = this.later(this.prep()?.pages.get(id));
      if (reveal) await this.stage(reveal);
    } else if (what === "secret") await this.toggle(id);
    else if (what === "ozvena") await Svet.pridejOzveny([{ zaznelo: id }]);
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
        if (x && prep) this.game(st, prep).navic.push({ id: x.id, text: x.text, ...(x.rekni ? { rekni: x.rekni } : {}) });
      } else if (what === "drop") st.zasobnik = st.zasobnik.filter((t) => t.id !== id);
      await this.save(st);
    }
    await panel.render();
  }
};

export function initStul(deps) {
  D = deps;
}
