// Říše upíra – Poznámky PJ (čtení deníků přímo v panelu) a režim pro telefon.

import { norm } from "./pravidla.js";
import { layout, headings, headingItems } from "./rozvrzeni.js";

const MOD = "rise-upira-pj";
const W = "world";
const ORIGINAL = "uthIXqzrXGFMoPxE"; // anglický originál dobrodružství – nehledat v něm, nikdy neměnit
const GLOSSARY = "5VZzgmRZKX5aOXGQ";

const esc = (s) => foundry.utils.escapeHTML(String(s ?? ""));
const TE = () => foundry.applications?.ux?.TextEditor?.implementation ?? globalThis.TextEditor;

/* ------------------------------------------------------------------ */
/* Poznámky                                                             */
/* ------------------------------------------------------------------ */

export const Notes = {
  /** Připnuté deníky: výchozí (příprava, rozcestník, ceník, slovník) + vlastní (vlajka world.rupPin). */
  pinned() {
    const out = [];
    const add = (j, label) => {
      if (j && !out.some((x) => x.j.id === j.id)) out.push({ j, label: label ?? j.name });
    };
    const role = (r) => game.journal.find((j) => j.getFlag(W, "rupRole") === r);
    add(role("prep"), "Příprava sezení");
    add(role("pravidla"), "Naše pravidla");
    add(role("hub"), "Rozcestník PJ");
    for (const j of game.journal.filter((x) => x.getFlag(W, "rupRole") === "doruky" || /do ruky/i.test(x.name))) add(j);
    const cenik = game.journal.find((j) => j.pages.some((p) => p.name?.startsWith("Ceník")));
    add(cenik);
    add(game.journal.get(GLOSSARY), "Slovník");
    for (const j of game.journal.filter((j) => j.getFlag(W, "rupPin")).sort((a, b) => a.name.localeCompare(b.name, "cs"))) add(j);
    return out;
  },

  isPinned(j) {
    return !!j?.getFlag(W, "rupPin");
  },

  async togglePin(j) {
    if (!j) return;
    if (this.isPinned(j)) await j.unsetFlag(W, "rupPin");
    else await j.setFlag(W, "rupPin", true);
  },

  plain(html) {
    const d = document.createElement("div");
    d.innerHTML = html ?? "";
    return (d.textContent ?? "").replace(/\s+/g, " ").trim();
  },

  /** Hledání v názvech deníků, stránek i v textu. Originál se přeskočí. */
  search(q) {
    q = norm(q);
    if (q.length < 2) return [];
    const out = [];
    for (const j of game.journal) {
      if (j.id === ORIGINAL) continue;
      const jHit = norm(j.name).includes(q);
      for (const p of j.pages) {
        const name = p.name ?? "";
        const text = p.type === "text" ? this.plain(p.text?.content) : "";
        const low = norm(text);
        const i = low.indexOf(q);
        const nHit = norm(name).includes(q);
        if (!nHit && i < 0 && !jHit) continue;
        const snip = i >= 0 ? `${i > 40 ? "…" : ""}${text.slice(Math.max(0, i - 40), i + q.length + 60)}…` : "";
        out.push({ j, p, snip, score: (nHit ? 2 : 0) + (jHit ? 1 : 0) + (i >= 0 ? 1 : 0) });
        if (out.length > 200) break;
      }
    }
    return out.sort((a, b) => b.score - a.score).slice(0, 30);
  },

  enrich(html, relativeTo) {
    return TE().enrichHTML(html ?? "", { secrets: game.user.isGM, relativeTo, documents: true, links: true, rolls: true });
  },

  async pageHtml(p) {
    if (p.type === "image") return `<img class="rup-note-img" src="${esc(p.src)}" alt="${esc(p.name)}">${p.image?.caption ? `<p>${esc(p.image.caption)}</p>` : ""}`;
    if (p.type === "text") {
      return this.enrich(p.text?.content, p);
    }
    return `<p class="rup-hint">Tuhle stránku (${esc(p.type)}) jde otevřít jen v deníku.</p><button type="button" data-action="noteSheet" data-uuid="${p.uuid}"><i class="fa-solid fa-book-open"></i> Otevřít ve velkém okně</button>`;
  },

  /** Věci do ruky: jen u nich panel nabídne „Ukázat hráčům“, u poznámek PJ nikdy. */
  isHandout(p) {
    const j = p?.parent;
    return !!j && (j.getFlag(W, "rupRole") === "doruky" || /do ruky/i.test(j.name)) && !["prep", "prep-draft", "prep-old", "hraci-pj"].includes(j.getFlag(W, "rupRole")) && !/\bPJ\b/.test(p.name);
  },
  /** Zeptá se, komu stránku ukázat. Nikdo není zaškrtnutý předem, aby tajný dopis neviděli omylem všichni. */
  async show(uuid) {
    const p = fromUuidSync(uuid);
    if (!this.isHandout(p)) return;
    const players = game.users.filter((u) => !u.isGM && u.character);
    if (!players.length) return ui.notifications.warn("Žádný hráč nemá přiřazenou postavu.");
    const rows = players
      .map((u) => `<label class="rup-pick"><input type="checkbox" name="u-${u.id}"> <span><b>${esc(u.character.name)}</b> <small>(${esc(u.name)}${u.active ? "" : ", není připojený"})</small></span></label>`)
      .join("");
    const pick = (all) => (_ev, button) => players.filter((u) => all || button.form.elements[`u-${u.id}`]?.checked);
    const users = await foundry.applications.api.DialogV2.wait({
      window: { title: `Ukázat: ${p.name}`, icon: "fa-solid fa-eye" },
      position: { width: 380 },
      content: `<p>Komu to ukázat? Vybraným se stránka hned otevře a zůstane jim v deníku. Ostatní ji neuvidí.</p>${rows}`,
      buttons: [
        { action: "some", label: "Ukázat vybraným", icon: "fa-solid fa-eye", default: true, callback: pick(false) },
        { action: "all", label: "Ukázat všem", icon: "fa-solid fa-users", callback: pick(true) }
      ],
      rejectClose: false
    });
    if (!Array.isArray(users)) return;
    if (!users.length) return ui.notifications.warn("Nikdo nebyl vybraný, nic se neukázalo.");
    try {
      const { OBSERVER, NONE, INHERIT } = CONST.DOCUMENT_OWNERSHIP_LEVELS;
      const j = p.parent;
      // Hráč musí vidět i deník. Napřed proto zamknout všechny stránky, které práva dědí, až pak deník otevřít.
      const lock = j.pages.filter((x) => (x.ownership.default ?? INHERIT) === INHERIT).map((x) => ({ _id: x.id, "ownership.default": NONE }));
      if (lock.length) await j.updateEmbeddedDocuments("JournalEntryPage", lock);
      const give = (doc) => Object.fromEntries(users.filter((u) => (doc.ownership[u.id] ?? NONE) < OBSERVER).map((u) => [`ownership.${u.id}`, OBSERVER]));
      for (const doc of [p, j]) {
        const own = give(doc);
        if (Object.keys(own).length) await doc.update(own);
      }
      const online = users.filter((u) => u.active);
      if (online.length) await foundry.documents.collections.Journal.show(p, { force: true, users: online.map((u) => u.id) });
      ui.notifications.info(`Ukázáno: ${users.map((u) => u.character.name).join(", ")}.`);
    } catch (e) {
      console.error(MOD, e);
      ui.notifications.error("Ukázat se to nepovedlo. Stránku otevřu tady, přečti ji nahlas.");
      p.sheet?.render(true);
    }
  },

  resultsHtml(q) {
    const res = this.search(q);
    if (!res.length) return `<p class="rup-hint">Nic nenalezeno.</p>`;
    return `<div class="rup-note-list">${res
      .map((r) => `<a class="rup-note-item" data-action="noteGo" data-j="${r.j.id}" data-p="${r.p.id}"><b>${esc(r.p.name)}</b><small>${esc(r.j.name)}</small>${r.snip ? `<em>${esc(r.snip)}</em>` : ""}</a>`)
      .join("")}</div>`;
  },

  /** Hledá se už při psaní, na Enter není potřeba čekat. */
  bind(el, panel) {
    const input = el.querySelector('input[name="noteQ"]');
    input?.addEventListener("input", () => {
      clearTimeout(this.timer);
      this.timer = setTimeout(async () => {
        const q = input.value;
        const inJournal = !!panel.note.j;
        panel.note = { j: null, p: null, q };
        const box = panel.element.querySelector('[data-results="note"]');
        if (!inJournal && box && q.trim().length > 1) return void (box.innerHTML = this.resultsHtml(q));
        await panel.render();
        const again = panel.element.querySelector('input[name="noteQ"]');
        again?.focus();
        again?.setSelectionRange(again.value.length, again.value.length);
      }, 200);
    });
  },

  /** Obsah záložky Poznámky. state = {j, p, q}, prep = dnešní příprava (ta se čte v záložce Sezení). */
  async render(state, prep = null) {
    const j = state.j ? game.journal.get(state.j) : null;
    const ask = j ? "Hledat v poznámkách" : "Koho nebo co hledáš? Stačí začít psát";
    const searchBox = `<div class="rup-note-search"><input type="search" name="noteQ" value="${esc(state.q ?? "")}" placeholder="${ask}" autocomplete="off" enterkeyhint="search"></div>`;

    // Otevřený deník: vlevo jeho stránky, vpravo text. Bez výběru se ukáže první stránka.
    if (j) {
      const pages = [...j.pages.contents].sort((a, b) => a.sort - b.sort);
      const p = j.pages.get(state.p) ?? pages[0] ?? null;
      const text = p ? headings(await this.pageHtml(p)) : { html: '<p class="rup-hint">Deník je prázdný.</p>', list: [] };
      const back = `<button type="button" class="rup-return" data-action="noteGo" data-j="" data-p="" ${state.q ? 'data-keepq="1"' : ""}><i class="fa-solid fa-arrow-left"></i> ${state.q ? "Zpět na hledání" : "Všechny poznámky"}</button>`;
      const toc = `<h4>${esc(j.name)}</h4>${pages
        .map((x) => `<button type="button" class="rup-step lvl${x.title?.level ?? 1} ${x === p ? "shown" : ""}" data-action="noteGo" data-j="${j.id}" data-p="${x.id}"><i class="fa-solid fa-file-lines"></i> <span>${esc(x.name)}</span></button>${x === p ? headingItems(text.list) : ""}`)
        .join("")}`;
      // Výchozí připnuté (pravidla, ceník…) odepnout nejde, tlačítko by nic neudělalo.
      const pin = j.id === ORIGINAL || (!this.isPinned(j) && this.pinned().some((x) => x.j === j)) ? "" : `<button type="button" data-action="notePin" data-j="${j.id}"><i class="fa-solid fa-thumbtack"></i> ${this.isPinned(j) ? "Přestat ukazovat nahoře" : "Ukazovat nahoře v Poznámkách"}</button>`;
      const foot = `<div class="rup-buttons">${pin}<button type="button" data-action="noteSheet" data-uuid="${j.uuid}"><i class="fa-solid fa-book-open"></i> Otevřít ve velkém okně</button></div>`;
      const show = this.isHandout(p) ? `<div class="rup-buttons"><button type="button" class="rup-primary" data-action="noteShow" data-uuid="${p.uuid}"><i class="fa-solid fa-eye"></i> Ukázat hráčům</button></div>` : "";
      return layout({ top: searchBox + back, toc, label: `${esc(j.name)}<small>${esc(p?.name ?? "")}</small>`, foot, open: !state.p && pages.length > 1, read: `${show}<article class="rup-note-page rup-sheet">${p ? `<h2>${esc(p.name)}</h2>` : ""}${text.html}</article>` });
    }

    if ((state.q ?? "").trim().length > 1) return `${searchBox}<div data-results="note">${this.resultsHtml(state.q)}</div>`;

    // Úvod – připnuté + všechny složky
    const pins = this.pinned()
      .filter((x) => x.j !== prep)
      .map((x) => `<a class="rup-note-item pin" data-action="noteGo" data-j="${x.j.id}" data-p=""><i class="fa-solid fa-thumbtack"></i> <b>${esc(x.label)}</b></a>`)
      .join("");
    const byFolder = new Map();
    for (const jj of game.journal) {
      if (jj.id === ORIGINAL) continue;
      const f = jj.folder?.name ?? "Bez složky";
      if (!byFolder.has(f)) byFolder.set(f, []);
      byFolder.get(f).push(jj);
    }
    const folders = [...byFolder.entries()]
      .sort((a, b) => a[0].localeCompare(b[0], "cs"))
      .map(
        ([f, js]) =>
          `<details class="rup-note-folder" data-keep="f-${esc(f)}"><summary>${esc(f)} <small>(${js.length})</small></summary>${js
            .sort((a, b) => a.name.localeCompare(b.name, "cs"))
            .map((jj) => `<a class="rup-note-item" data-action="noteGo" data-j="${jj.id}" data-p=""><b>${esc(jj.name)}</b></a>`)
            .join("")}</details>`
      )
      .join("");
    return `${searchBox}<div data-results="note">${prep ? `<p class="rup-hint">Příprava dnešního sezení je v záložce Sezení.</p>` : ""}<h3>Po ruce</h3><div class="rup-menu">${pins || '<p class="rup-hint">Zatím nic. Otevři deník a ťukni na „Ukazovat nahoře“.</p>'}</div><h3>Všechny deníky</h3>${folders}</div>`;
  }
};

/* ------------------------------------------------------------------ */
/* Režim pro telefon                                                    */
/* ------------------------------------------------------------------ */

export const Phone = {
  /** Je tohle zařízení telefon? Nastavení „Režim pro telefon“: auto / on / off. */
  active() {
    let mode = "auto";
    try {
      mode = game.settings.get(MOD, "phoneMode");
    } catch (e) {
      /* nastavení ještě není */
    }
    if (mode === "on") return true;
    if (mode === "off") return false;
    // Telefon = dotykový displej, jehož kratší strana je do 600 px (S26 Ultra má 412). Platí i na šířku.
    // Počítač (myš) a tablet (kratší strana 700+) zůstávají beze změny.
    const sw = window.screen?.width ?? 9999;
    const sh = window.screen?.height ?? 9999;
    const short = Math.min(sw, sh, Math.max(window.innerWidth, window.innerHeight));
    const touch = window.matchMedia?.("(pointer: coarse)")?.matches;
    return !!(touch && short <= 600);
  },

  /**
   * Zvětšení panelu. Když telefon zobrazuje stránku „jako na počítači“ (široké okno, malá obrazovka),
   * dorovná se to automaticky; navíc platí nastavení „Velikost písma na telefonu“.
   */
  zoom() {
    let user = 1.15;
    try {
      user = Number(game.settings.get(MOD, "phoneScale")) || 1.15;
    } catch (e) {
      /* výchozí */
    }
    const sw = window.screen?.width || window.innerWidth;
    const auto = Math.max(1, window.innerWidth / sw);
    return Math.round(Math.min(4, Math.max(0.6, auto * user)) * 100) / 100;
  },

  applyZoom() {
    document.documentElement.style.setProperty("--rup-phone-zoom", String(this.zoom()));
  },

  async zoomBy(d) {
    const cur = Number(game.settings.get(MOD, "phoneScale")) || 1.15;
    const next = Math.round(Math.min(2.5, Math.max(0.7, cur + d * 0.1)) * 100) / 100;
    await game.settings.set(MOD, "phoneScale", next);
    this.applyZoom();
  },

  /** Účet pro telefon je pomocný PJ – bez hesla by ho na přihlašovací stránce mohl vybrat kdokoli. */
  needsPassword() {
    return document.body.classList.contains("rup-phone") && game.user.role < CONST.USER_ROLES.GAMEMASTER && !game.user.getFlag(W, "rupPwSet");
  },

  /** Heslo píše jen sám uživatel do vlastního okna; nikam se neukládá kromě Foundry. */
  async passwordDialog() {
    const res = await foundry.applications.api.DialogV2.prompt({
      window: { title: "Heslo pro tenhle účet" },
      content: `<p>Napiš heslo, které budeš zadávat při přihlášení z telefonu.</p>
<input type="password" name="pw1" autocomplete="new-password" placeholder="Heslo" style="width:100%;font-size:16px;margin:4px 0">
<input type="password" name="pw2" autocomplete="new-password" placeholder="Heslo ještě jednou" style="width:100%;font-size:16px;margin:4px 0">`,
      ok: { label: "Uložit heslo", callback: (ev, btn) => ({ a: btn.form.elements.pw1.value, b: btn.form.elements.pw2.value }) },
      rejectClose: false
    });
    if (!res) return;
    if (!res.a || res.a.length < 4) return ui.notifications.warn("Heslo musí mít aspoň 4 znaky.");
    if (res.a !== res.b) return ui.notifications.warn("Hesla se neshodují, zkus to znovu.");
    try {
      await game.user.update({ password: res.a, [`flags.${W}.rupPwSet`]: true });
      ui.notifications.info("Heslo uloženo. Příště ho zadáš při přihlášení.");
      for (const app of foundry.applications.instances.values()) if (app.id === "rup-pj-panel") app.render();
    } catch (e) {
      console.error(MOD, e);
      ui.notifications.error("Heslo se nepodařilo uložit (chybí oprávnění).");
    }
  },

  /**
   * Režim telefonu je vypnutý, ale mapu na tomhle zařízení dřív vypnul panel: zapnout ji a jednou obnovit stránku.
   * Telefon otočený na šířku se nepočítá, proto při „auto“ rozhoduje i dotykový displej. Vrací true, když se stránka obnoví.
   */
  async restoreMap() {
    if (this.active() || !game.settings.get(MOD, "phoneNoCanvas")) return false;
    if (game.settings.get(MOD, "phoneMode") !== "off" && window.matchMedia?.("(pointer: coarse)")?.matches) return false;
    await game.settings.set(MOD, "phoneNoCanvas", false);
    if (!game.settings.get("core", "noCanvas")) return false; // mapu už zapnul někdo ručně
    await game.settings.set("core", "noCanvas", false);
    ui.notifications.info("Mapa se zase zapíná, stránka se jednou obnoví.");
    setTimeout(() => foundry.utils.debouncedReload?.() ?? window.location.reload(), 1500);
    return true;
  },

  /**
   * Široké tabulky (4+ sloupce) se na telefonu nevejdou: každý řádek se ukáže jako kartička,
   * u každé buňky je název sloupce (data-label, CSS dělá zbytek). Jen na telefonu.
   */
  stackTables(root) {
    for (const t of root.querySelectorAll("table:not([data-rup-stack])")) {
      const head = t.querySelector("thead tr") ?? t.rows[0];
      const cols = head ? [...head.cells].map((c) => c.innerText.trim()) : [];
      t.dataset.rupStack = cols.length >= 4 ? "1" : "0";
      if (cols.length < 4) continue;
      if (!t.querySelector("thead") && head) head.classList.add("rup-stack-head");
      for (const r of t.rows) {
        if (r === head) continue;
        [...r.cells].forEach((c, i) => {
          if (cols[i] && cols[i] !== "#") c.dataset.label = cols[i];
        });
      }
    }
  },

  /** Zapne telefonní vzhled: panel přes celou obrazovku, zbytek Foundry schovaný. */
  apply(open) {
    document.body.classList.add("rup-phone");
    this.applyZoom();
    window.addEventListener("resize", () => this.applyZoom());
    // Pro ladění na dálku: jak telefon stránku vidí.
    try {
      game.user.setFlag(W, "rupPhoneDiag", {
        w: window.innerWidth, h: window.innerHeight, sw: window.screen?.width, dpr: window.devicePixelRatio, ua: navigator.userAgent.slice(0, 160), t: Date.now()
      });
    } catch (e) {
      /* nic */
    }
    // Na telefonu je vidět jen PJ panel. Okna jiných modulů zůstanou schovaná (CSS), ukáže se jen okno,
    // které otevřelo ťuknutí v panelu, dialogy a vlastní okna modulu (Výroba, Panství).
    if (!this._watch) {
      this._watch = true;
      document.addEventListener("pointerdown", (ev) => {
        if (ev.target?.closest?.("#rup-pj-panel, .rup-phone-ok, .rup-nahled")) this._tap = Date.now();
      }, true);
      const mark = (app, el) => {
        el = el instanceof HTMLElement ? el : el?.[0] ?? app?.element;
        if (!(el instanceof HTMLElement)) return;
        this.stackTables(el);
        if (el.id === "rup-pj-panel") return;
        if (!(el.matches("dialog, .dialog, .rup-panel, .rup-zakladna") || Date.now() - (this._tap ?? 0) < 3000)) return;
        el.classList.add("rup-phone-ok");
        // Okno přes celou obrazovku (např. karta postavy) nemusí mít vidět křížek: tlačítko zpět na panel dole.
        if (!el.matches("dialog, .dialog") && !el.querySelector(":scope > .rup-phone-back")) {
          const back = document.createElement("button");
          back.type = "button";
          back.className = "rup-phone-back";
          back.innerHTML = '<i class="fa-solid fa-chevron-left"></i> Zpět na panel';
          back.addEventListener("click", (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            app?.close?.();
          });
          el.append(back);
        }
      };
      Hooks.on("renderApplicationV2", mark);
      Hooks.on("renderApplication", mark);
      // Okna, která už jsou otevřená (např. otevřela je jiná rozšíření při startu), zůstanou schovaná.
    }
    // Panel se překresluje i bez celého renderu (rozbalení scén apod.), tabulky hlídat průběžně.
    const panelObs = new MutationObserver(() => {
      const p = document.getElementById("rup-pj-panel");
      if (p) this.stackTables(p);
    });
    panelObs.observe(document.body, { childList: true, subtree: true });
    // Plovoucí věž: vrátí panel, když je schovaný (vidět jen bez otevřeného panelu, viz CSS).
    if (!document.getElementById("rup-phone-fab")) {
      const fab = document.createElement("a");
      fab.id = "rup-phone-fab";
      fab.innerHTML = '<i class="fa-solid fa-chess-rook"></i>';
      fab.addEventListener("click", () => open?.());
      document.body.append(fab);
    }
    // Hlášky o malém okně a podobné při startu na telefonu jen zakrývají panel.
    setTimeout(() => {
      try {
        ui.notifications?.clear?.();
        document.querySelectorAll("#notifications .notification").forEach((n) => n.remove());
      } catch (e) {
        /* nic */
      }
    }, 2500);
    // Mapa na telefonu jen žere baterii a data. Vypne se jen na tomhle zařízení (jednou, pak obnovit stránku).
    try {
      if (!game.settings.get("core", "noCanvas")) {
        // Poznamenat si, že mapu vypnul panel, ať ji restoreMap() umí zase zapnout.
        Promise.all([game.settings.set("core", "noCanvas", true), game.settings.set(MOD, "phoneNoCanvas", true)]).then(() => {
          ui.notifications.info("Telefon: mapa se na tomhle zařízení vypíná, stránka se jednou obnoví.");
          setTimeout(() => foundry.utils.debouncedReload?.() ?? window.location.reload(), 1500);
        });
        return false;
      }
    } catch (e) {
      /* starší verze bez nastavení */
    }
    return true;
  },
};
