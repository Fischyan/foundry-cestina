// Říše upíra – Poznámky PJ (čtení deníků přímo v panelu) a režim pro telefon.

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
    q = String(q ?? "").trim().toLocaleLowerCase("cs");
    if (q.length < 2) return [];
    const out = [];
    for (const j of game.journal) {
      if (j.id === ORIGINAL) continue;
      const jHit = j.name.toLocaleLowerCase("cs").includes(q);
      for (const p of j.pages) {
        const name = p.name ?? "";
        const text = p.type === "text" ? this.plain(p.text?.content) : "";
        const low = text.toLocaleLowerCase("cs");
        const i = low.indexOf(q);
        const nHit = name.toLocaleLowerCase("cs").includes(q);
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
    return `<p class="rup-hint">Tuhle stránku (${esc(p.type)}) jde otevřít jen v deníku.</p><button type="button" data-action="noteSheet" data-uuid="${p.uuid}"><i class="fa-solid fa-book-open"></i> Otevřít v deníku</button>`;
  },

  /** Věci do ruky: jen u nich panel nabídne „Ukázat hráčům“, u poznámek PJ nikdy. */
  isHandout(p) {
    const j = p?.parent;
    return !!j && (j.getFlag(W, "rupRole") === "doruky" || /do ruky/i.test(j.name)) && !["prep", "prep-draft", "prep-old"].includes(j.getFlag(W, "rupRole")) && !/\bPJ\b/.test(p.name);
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

  /** Obsah záložky Poznámky. state = {j, p, q} */
  async render(state) {
    const j = state.j ? game.journal.get(state.j) : null;
    const p = j && state.p ? j.pages.get(state.p) : null;
    const searchBox = `<div class="rup-note-search"><input type="text" name="noteQ" value="${esc(state.q ?? "")}" placeholder="Hledat v denících…" enterkeyhint="search"><button type="button" data-action="noteSearch"><i class="fa-solid fa-magnifying-glass"></i></button></div>`;
    const crumbs = [`<a data-action="noteGo" data-j="" data-p="">Poznámky</a>`];
    if (j) crumbs.push(`<a data-action="noteGo" data-j="${j.id}" data-p="">${esc(j.name)}</a>`);
    if (p) crumbs.push(`<span>${esc(p.name)}</span>`);
    const nav = `<div class="rup-note-crumbs">${crumbs.join(" › ")}</div>`;

    // Výsledky hledání
    if (state.q && !j) {
      const res = this.search(state.q);
      const list = res.length
        ? res
            .map(
              (r) =>
                `<a class="rup-note-item" data-action="noteGo" data-j="${r.j.id}" data-p="${r.p.id}"><b>${esc(r.p.name)}</b><small>${esc(r.j.name)}</small>${r.snip ? `<em>${esc(r.snip)}</em>` : ""}</a>`
            )
            .join("")
        : `<p class="rup-hint">Nic nenalezeno.</p>`;
      return `${searchBox}${nav}<div class="rup-note-list">${list}</div>`;
    }

    // Stránka
    if (p) {
      const pages = j.pages.contents.sort((a, b) => a.sort - b.sort);
      const i = pages.findIndex((x) => x.id === p.id);
      const prev = pages[i - 1];
      const next = pages[i + 1];
      const pager = `<div class="rup-note-pager">${prev ? `<button type="button" data-action="noteGo" data-j="${j.id}" data-p="${prev.id}"><i class="fa-solid fa-chevron-left"></i> ${esc(prev.name)}</button>` : "<span></span>"}${next ? `<button type="button" data-action="noteGo" data-j="${j.id}" data-p="${next.id}">${esc(next.name)} <i class="fa-solid fa-chevron-right"></i></button>` : "<span></span>"}</div>`;
      const show = this.isHandout(p) ? `<div class="rup-buttons"><button type="button" class="rup-primary" data-action="noteShow" data-uuid="${p.uuid}"><i class="fa-solid fa-eye"></i> Ukázat hráčům</button></div>` : "";
      return `${searchBox}${nav}${show}<article class="rup-note-page">${await this.pageHtml(p)}</article>${pager}`;
    }

    // Deník – seznam stránek
    if (j) {
      const pages = j.pages.contents
        .sort((a, b) => a.sort - b.sort)
        .map(
          (x) =>
            `<a class="rup-note-item lvl${x.title?.level ?? 1}" data-action="noteGo" data-j="${j.id}" data-p="${x.id}"><b>${esc(x.name)}</b></a>`
        )
        .join("");
      const pin = j.id === ORIGINAL ? "" : `<button type="button" data-action="notePin" data-j="${j.id}"><i class="fa-solid fa-thumbtack"></i> ${this.isPinned(j) ? "Odepnout" : "Připnout"}</button>`;
      return `${searchBox}${nav}<div class="rup-buttons">${pin}<button type="button" data-action="noteSheet" data-uuid="${j.uuid}"><i class="fa-solid fa-book-open"></i> Otevřít deník</button></div><div class="rup-note-list">${pages || '<p class="rup-hint">Deník je prázdný.</p>'}</div>`;
    }

    // Úvod – připnuté + všechny složky
    const pins = this.pinned()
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
          `<details class="rup-note-folder"><summary>${esc(f)} <small>(${js.length})</small></summary>${js
            .sort((a, b) => a.name.localeCompare(b.name, "cs"))
            .map((jj) => `<a class="rup-note-item" data-action="noteGo" data-j="${jj.id}" data-p=""><b>${esc(jj.name)}</b></a>`)
            .join("")}</details>`
      )
      .join("");
    return `${searchBox}<h3>Připnuté</h3><div class="rup-note-list">${pins || '<p class="rup-hint">Nic připnutého.</p>'}</div><h3>Všechny deníky</h3>${folders}`;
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
    const narrow = Math.min(window.screen?.width ?? 9999, window.innerWidth) <= 820;
    const touch = window.matchMedia?.("(pointer: coarse)")?.matches;
    return !!(narrow && touch);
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
        game.settings.set("core", "noCanvas", true).then(() => {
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
