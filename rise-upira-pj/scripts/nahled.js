// Říše upíra – Náhled: odkaz na deník nebo postavu se ukáže v kartě u myši, aniž by PJ přišel o místo, kde čte.
// Najetí myší = náhled, kliknutí (nebo ťuknutí na telefonu) = náhled zůstane otevřený.
// U mapy nabídne: otevřít ji jen pro mě, nebo ji spustit pro všechny.
import { Notes } from "./notes.js";
import { PoRuce } from "./po-ruce.js";

const LINK = "a.content-link[data-uuid]";
const OPEN_DELAY = 300; // ať karta neproblikává, když myš přes odkaz jen přejíždí
const CLOSE_DELAY = 350; // čas na přejetí myší z odkazu do karty
const MAX_PAGES = 4; // delší deník ukáže nejdřív seznam stránek

const esc = (s) => foundry.utils.escapeHTML(String(s ?? ""));
const isJournal = (d) => ["JournalEntry", "JournalEntryPage"].includes(d?.documentName);

export const Nahled = {
  el: null,
  anchor: null,
  pinned: false,
  history: [],
  token: 0,
  docs: new WeakSet(),

  /** Umí karta tenhle odkaz ukázat? Předměty a pravidla z knih mají vlastní bublinu přímo ve Foundry. */
  handles(a) {
    if (!a?.dataset?.uuid || a.classList.contains("broken") || a.closest(".ProseMirror, .rup-rule")) return false;
    const uuid = a.dataset.uuid;
    if (/^Macro\./.test(uuid)) return !!PoRuce.vecMakra(uuid);
    if (/(^|\.)Actor\.[^.]+$/.test(uuid)) return true;
    if (/^Scene\.[^.]+$/.test(uuid)) return !!fromUuidSync(uuid);
    return /^JournalEntry\./.test(uuid) && isJournal(fromUuidSync(uuid));
  },

  /** Naslouchá v celém okně prohlížeče, takže funguje v panelu i v obyčejném deníku. */
  listen(doc) {
    if (this.docs.has(doc)) return;
    this.docs.add(doc);
    doc.addEventListener("pointerover", (ev) => this.onOver(ev), true);
    doc.addEventListener("pointerdown", (ev) => {
      if (this.pinned && !this.el?.contains(ev.target) && !ev.target.closest?.(LINK)) this.close();
    }, true);
    doc.addEventListener("keydown", (ev) => {
      if (ev.key !== "Escape" || !this.el) return;
      ev.preventDefault();
      ev.stopImmediatePropagation();
      this.close();
    }, true);
  },

  onOver(ev) {
    if (ev.pointerType === "touch" || !game.user.isGM) return;
    if (this.el?.contains(ev.target)) return clearTimeout(this.closing);
    const a = ev.target.closest?.(LINK);
    if (!a || !this.handles(a)) {
      clearTimeout(this.opening);
      this.wanted = null;
      if (this.el && !this.pinned) {
        clearTimeout(this.closing);
        this.closing = setTimeout(() => !this.pinned && this.close(), CLOSE_DELAY);
      }
      return;
    }
    // Vlastní bublinka Foundry (jen druh dokumentu) by kartu překrývala.
    for (const k of ["tooltip", "tooltipText", "tooltipHtml"]) delete a.dataset[k];
    if (this.pinned) return;
    if (a === this.anchor && this.el) return clearTimeout(this.closing);
    if (a === this.wanted) return;
    this.wanted = a;
    clearTimeout(this.opening);
    this.opening = setTimeout(() => {
      this.wanted = null;
      if (a.isConnected && !this.pinned) this.open(a);
    }, OPEN_DELAY);
  },

  /** Otevře kartu u odkazu. pin = zůstane, dokud ji PJ nezavře. go(doc) = přejít na stránku v panelu. */
  async open(a, { pin = false, go = null } = {}) {
    if (!game.user.isGM) return;
    clearTimeout(this.opening);
    clearTimeout(this.closing);
    this.wanted = null;
    // Kliknutí na odkaz, jehož náhled už je vidět: jen ho připnout.
    if (pin && this.el && this.anchor === a) {
      this.go = go;
      this.pin();
      return this.show(this.current); // přibude tlačítko „Přejít sem v panelu“
    }
    const token = ++this.token;
    // U „Dát hráčům“ se ukáže sám předmět, ne makro.
    const doc = PoRuce.vecMakra(a.dataset.uuid) ?? (await fromUuid(a.dataset.uuid));
    if (token !== this.token || !doc) return;
    this.anchor = a;
    this.history = [];
    this.go = go;
    this.pinned = false;
    await this.show(doc, token);
    if (pin && token === this.token) this.pin();
  },

  pin() {
    this.pinned = true;
    this.el?.classList.add("pinned");
  },

  close() {
    this.token++;
    clearTimeout(this.opening);
    clearTimeout(this.closing);
    this.el?.remove();
    this.el = this.anchor = this.wanted = null;
    this.pinned = false;
    this.history = [];
  },

  async show(doc, token = ++this.token) {
    const body = await this.content(doc);
    if (token !== this.token) return;
    const owner = this.anchor.ownerDocument;
    game.tooltip?.deactivate?.();
    this.current = doc;
    if (!this.el || this.el.ownerDocument !== owner) {
      this.el?.remove();
      this.el = owner.createElement("section");
      this.el.className = "rup-nahled";
      this.el.addEventListener("click", (ev) => this.onClick(ev), true);
      owner.body.append(this.el);
    }
    const page = doc.documentName === "JournalEntryPage";
    const scene = doc.documentName === "Scene";
    const btn = (what, icon, label) => `<button type="button" data-nahled="${what}"><i class="fa-solid ${icon}"></i> ${label}</button>`;
    this.el.innerHTML = `<header>${this.history.length ? btn("back", "fa-chevron-left", "Zpět") : ""}<strong>${esc(scene ? doc.navName || doc.name : doc.name)}</strong>${page && doc.parent.name !== doc.name ? `<small>${esc(doc.parent.name)}</small>` : ""}<button type="button" class="rup-nahled-x" data-nahled="close" aria-label="Zavřít"><i class="fa-solid fa-xmark"></i></button></header>
<div class="rup-nahled-body">${body}</div>
<footer>${scene ? this.sceneButtons(doc, btn) : `${this.go && isJournal(doc) ? btn("go", "fa-arrow-right", "Přejít sem v panelu") : ""}${btn("sheet", "fa-book-open", "Otevřít ve velkém okně")}`}</footer>`;
    this.place();
    // Obrázky se načtou až po umístění a kartu zvětší.
    for (const img of this.el.querySelectorAll("img")) img.addEventListener("load", () => this.el?.contains(img) && this.place(), { once: true });
  },

  /** Obrázek mapy. Foundry 14 ho má v patře mapy, starší přímo u scény. Video se jako obrázek ukázat nedá. */
  sceneImage(scene) {
    const src = scene.initialLevel?.background?.src ?? scene.levels?.contents?.[0]?.background?.src ?? scene.background?.src;
    return src && !/\.(webm|mp4|m4v|ogg)(\?|$)/i.test(src) ? src : scene.thumb;
  },

  /** Zařízení bez mapy (telefon): „jen pro mě“ ukáže obrázek mapy. */
  noMap() {
    return document.body.classList.contains("rup-phone") || !globalThis.canvas?.initialized;
  },

  sceneButtons(scene, btn) {
    const back = this.before?.now === scene.id && scene.active ? game.scenes.get(this.before.was) : null;
    const mine = !this.noMap() && scene.isView ? "" : btn("mine", "fa-eye", "Otevřít jen pro mě");
    return mine + (scene.active ? (back ? btn("return", "fa-rotate-left", `Vrátit hráčům: ${esc(back.navName || back.name)}`) : "") : btn("all", "fa-users", "Spustit pro všechny").replace("<button", '<button class="rup-nahled-vsem"'));
  },

  /** Otevře mapu jen tomuhle uživateli. Panel se sbalí, aby na ni bylo vidět. */
  async sceneMine(scene) {
    const id = this.anchor?.closest?.("#rup-pj-panel") && this.anchor.ownerDocument === document ? "rup-pj-panel" : null;
    this.close();
    if (this.noMap()) {
      const src = this.sceneImage(scene);
      if (!src) return ui.notifications.warn("Tahle mapa nemá obrázek, který by šel ukázat.");
      return new foundry.applications.apps.ImagePopout({ src, window: { title: scene.navName || scene.name } }).render({ force: true });
    }
    await scene.view();
    if (id) await foundry.applications.instances.get(id)?.minimize?.();
    ui.notifications.info(`${scene.navName || scene.name}: vidíš ji jen ty. Panel je sbalený, vrátí ho dvojklik na jeho lištu.`);
  },

  /** Přepne mapu všem a zapamatuje si předchozí, ať jde omyl hned vrátit. */
  async sceneAll(scene, back = false) {
    const was = game.scenes.active;
    if (scene.active) return;
    try {
      await scene.activate();
      this.before = back || !was ? null : { was: was.id, now: scene.id };
      ui.notifications.info(`Hráči teď vidí: ${scene.navName || scene.name}.`);
    } catch (e) {
      console.error("rise-upira-pj", e);
      ui.notifications.error("Mapu se nepovedlo přepnout. Hráčům zůstala ta předchozí.");
    }
  },

  async content(doc) {
    if (doc.documentName === "Scene") {
      const img = doc.thumb || this.sceneImage(doc);
      return `<div class="rup-nahled-mapa">${img ? `<img src="${esc(img)}" alt="">` : "<p>Mapa nemá náhled.</p>"}<p>${doc.active ? "Hráči ji teď vidí." : "Hráči ji teď nevidí."}</p></div>`;
    }
    if (doc.documentName === "Actor") return this.actor(doc);
    if (doc.documentName === "Item") return `<p class="rup-nahled-jen"><i class="fa-solid fa-eye-slash"></i> Vidíš to jen ty. Hráčům to dáš ťuknutím na odkaz.</p><div class="rup-nahled-actor"><img src="${esc(doc.img)}" alt=""></div><article class="rup-nahled-page">${await Notes.enrich(PoRuce.obsahVeci(doc), doc)}</article>`;
    if (doc.documentName === "JournalEntryPage") return `<article class="rup-nahled-page">${await Notes.pageHtml(doc)}</article>`;
    const pages = doc.pages.contents.sort((x, y) => x.sort - y.sort);
    if (!pages.length) return "<p>Deník je prázdný.</p>";
    if (pages.length > MAX_PAGES) return `<div class="rup-nahled-list">${pages.map((p) => `<a data-nahled="page" data-uuid="${p.uuid}">${esc(p.name)}</a>`).join("")}</div>`;
    const html = await Promise.all(pages.map((p) => Notes.pageHtml(p)));
    return pages.map((p, i) => `<article class="rup-nahled-page">${pages.length > 1 && p.name !== doc.name ? `<h3>${esc(p.name)}</h3>` : ""}${html[i]}</article>`).join("");
  },

  async actor(a) {
    const s = a.system ?? {};
    const at = s.attributes ?? {};
    const facts = [
      ["Obranné číslo", at.ac?.value],
      ["Životy", at.hp?.max ? `${at.hp.value ?? at.hp.max} / ${at.hp.max}` : null],
      ["Nebezpečnost", a.type === "npc" ? s.details?.cr : null],
      ["Úroveň", a.type === "character" ? s.details?.level : null]
    ].filter(([, v]) => v !== null && v !== undefined && v !== "");
    const bio = s.details?.biography?.value;
    return `<div class="rup-nahled-actor">${a.img ? `<img src="${esc(a.img)}" alt="">` : ""}<ul>${facts.map(([k, v]) => `<li>${k}: <b>${esc(v)}</b></li>`).join("")}</ul></div>${bio ? `<article class="rup-nahled-page">${await Notes.enrich(bio, a)}</article>` : ""}`;
  },

  async onClick(ev) {
    const b = ev.target.closest("[data-nahled]");
    const link = b ? null : ev.target.closest(LINK);
    const sheet = ev.target.closest('[data-action="noteSheet"]');
    if (!b && !sheet && !(link && this.handles(link))) return; // hody a ostatní odkazy obslouží Foundry
    ev.preventDefault();
    ev.stopPropagation();
    const doc = this.current;
    if (sheet) return fromUuidSync(sheet.dataset.uuid)?.sheet?.render(true);
    const what = b?.dataset.nahled;
    if (what === "close") return this.close();
    if (what === "sheet") {
      this.close();
      return doc.sheet?.render(true);
    }
    if (what === "go") {
      const go = this.go;
      this.close();
      return go(doc);
    }
    if (what === "mine") return this.sceneMine(doc);
    this.pin();
    // Telefon: jedno omylem ťuknuté tlačítko nesmí hráčům prozradit mapu, proto napoprvé jen upozorní.
    if (what === "all" && document.body.classList.contains("rup-phone") && !b.dataset.jiste) {
      b.dataset.jiste = "1";
      b.classList.add("rup-nahled-jiste");
      b.innerHTML = '<i class="fa-solid fa-users"></i> Opravdu? Hráči ji hned uvidí';
      return;
    }
    if (what === "all" || what === "return") {
      const token = ++this.token;
      b.disabled = true; // dvojí kliknutí nesmí mapu přepnout dvakrát
      await this.sceneAll(what === "all" ? doc : game.scenes.get(this.before?.was) ?? doc, what === "return");
      if (token === this.token && this.el) await this.show(doc, token);
      return;
    }
    if (what === "back") return this.show(this.history.pop());
    const token = ++this.token;
    const next = await fromUuid((b ?? link).dataset.uuid);
    if (!next || token !== this.token) return;
    this.history.push(doc);
    return this.show(next, token);
  },

  /** Vedle odkazu tak, aby ho nezakryla a vešla se do okna. Na telefonu ji umístí styl (dole přes šířku). */
  place() {
    const el = this.el;
    const doc = el.ownerDocument;
    if (doc.body.classList.contains("rup-phone")) return;
    if (this.anchor.isConnected) this.rect = this.anchor.getBoundingClientRect();
    const r = this.rect;
    const { innerWidth: W, innerHeight: H } = doc.defaultView;
    const gap = 6;
    const edge = 8;
    const below = H - r.bottom - gap - edge;
    const above = r.top - gap - edge;
    el.style.maxHeight = "";
    const want = Math.min(el.offsetHeight, H * 0.6);
    const down = below >= want || below >= above;
    el.style.maxHeight = `${Math.max(120, Math.min(H * 0.6, down ? below : above))}px`;
    el.style.left = `${Math.max(edge, Math.min(r.left, W - el.offsetWidth - edge))}px`;
    el.style.top = `${Math.max(edge, down ? r.bottom + gap : r.top - gap - el.offsetHeight)}px`;
  }
};
