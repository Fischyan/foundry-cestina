// Říše upíra – kontrola přípravy před hraním. Jen čte, nikdy nic nemění.

import { Notes } from "./notes.js";
import { Stul } from "./stul.js";
import { PoRuce } from "./po-ruce.js";
import { hlas, osoby } from "./rozbor.js";

const W = "world";
const esc = (s) => foundry.utils.escapeHTML(String(s ?? ""));
const norm = (s) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
/** Deníky panelu a příprav, které hráči nemají vidět nikdy. */
const SECRET_ROLES = new Set(["prep", "prep-draft", "prep-old", "hub", "fronts", "outlook", "automation", "stul", "pravidla", "frakce-pj", "panstvi-pj", "hraci-pj"]);
const parse = (html) => new DOMParser().parseFromString(`<body>${html ?? ""}</body>`, "text/html").body;

/** Odkazy v textu: [{raw, uuid, label, embed}] */
export function links(html) {
  const out = [];
  for (const m of String(html ?? "").matchAll(/@(UUID|Embed)\[([^\]]+)\](?:\{([^}]*)\})?/g)) {
    const parts = m[2].trim().split(/\s+/);
    const uuid = (parts.find((p) => /^uuid=/.test(p)) ?? parts[0]).replace(/^uuid=/, "").replace(/^"|"$/g, "");
    out.push({ raw: m[0], uuid: uuid.split("#")[0], label: m[3] ?? "", embed: m[1] === "Embed" });
  }
  for (const m of String(html ?? "").matchAll(/@(Actor|Item|JournalEntry|Scene|RollTable|Macro|Playlist)\[([^\]]+)\](?:\{([^}]*)\})?/g)) out.push({ raw: m[0], uuid: `${m[1]}.${m[2]}`, label: m[3] ?? "", old: true });
  return out;
}

/** Hody v textu: [{raw, kind, dc, unknown[]}] */
export function checks(html, skills = {}, abilities = {}) {
  const known = new Set([...Object.entries(skills), ...Object.entries(abilities)].flatMap(([k, v]) => [k, v?.fullKey]).filter(Boolean).map((x) => x.toLowerCase()));
  const out = [];
  for (const m of String(html ?? "").matchAll(/\[\[\/(check|save|skill|concentration)\b([^\]]*)\]\]/gi)) {
    const args = m[2].trim();
    const dc = args.match(/\bdc=("?)([^\s"]+)\1/i)?.[2] ?? args.match(/(?:^|\s)(\d{1,2})(?=\s|$)/)?.[1] ?? null;
    const keys = [...args.matchAll(/\b(?:skill|ability)=([^\s]+)/gi)].flatMap((k) => k[1].replace(/"/g, "").split(/[/|]/));
    out.push({ raw: m[0], kind: m[1].toLowerCase(), dc, unknown: known.size ? keys.filter((k) => !known.has(k.toLowerCase())) : [] });
  }
  return out;
}

/** Jména z tabulky boje (tabulka se sloupcem životů nebo OČ). */
export function fighters(html) {
  const out = [];
  for (const t of parse(html).querySelectorAll("table")) {
    const head = [...(t.rows[0]?.cells ?? [])].map((c) => norm(c.textContent));
    if (!head.some((h) => /^(zivoty|oc)$/.test(h))) continue;
    for (const r of [...t.rows].slice(1)) {
      const raw = r.cells[0]?.innerHTML ?? "";
      const name = Notes.plain(raw.replace(/@\w+\[[^\]]*\]\{([^}]*)\}/g, "$1")).replace(/^\d+\s*×\s*/, "");
      if (name) out.push({ name, linked: /@(UUID|Embed)\[/.test(raw) });
    }
  }
  return out;
}

export const Kontrola = {
  preps() {
    const roles = { prep: 0, "prep-draft": 1 };
    return game.journal.filter((j) => j.getFlag(W, "rupRole") in roles).sort((a, b) => roles[a.getFlag(W, "rupRole")] - roles[b.getFlag(W, "rupRole")] || a.name.localeCompare(b.name, "cs"));
  },

  async resolve(uuid, page) {
    try {
      if (uuid.startsWith(".")) return page.parent.pages.get(uuid.slice(1).split(".").pop()) ?? (await fromUuid(uuid, { relative: page }));
      return await fromUuid(uuid);
    } catch (e) {
      return null;
    }
  },

  /** Vrací {bad, look, good}: opravit, mrknout na to, v pořádku. */
  async run(journal) {
    const bad = [];
    const look = [];
    const good = [];
    const add = (list, text, page = null) => list.push({ text, page: page?.id ?? null, where: page?.name ?? "" });
    if (!journal) return { bad: [{ text: "Žádná příprava není označená jako aktuální.", page: null, where: "" }], look, good };

    const players = game.users.filter((u) => !u.isGM);
    const sees = (doc, lvl = "LIMITED") => players.some((u) => doc.testUserPermission(u, lvl));
    const pages = Stul.pages(journal).filter((p) => p.type === "text");
    const scenes = Stul.scenes(journal);
    const current = journal.getFlag(W, "rupRole") === "prep";

    // 1) Odkazy, hody a nestvůry
    let nLinks = 0;
    let nChecks = 0;
    const npcNames = game.actors.filter((a) => a.type === "npc").map((a) => norm(a.name));
    const seen = new Map();
    for (const p of pages) {
      const html = p.text?.content ?? "";
      const reported = new Set();
      for (const l of links(html)) {
        nLinks += 1;
        const cacheKey = l.uuid.startsWith(".") ? `${p.id}${l.uuid}` : l.uuid;
        if (!seen.has(cacheKey)) seen.set(cacheKey, await this.resolve(l.uuid, p));
        const doc = seen.get(cacheKey);
        if (!doc && !reported.has(l.uuid)) {
          reported.add(l.uuid);
          add(bad, `Odkaz „${l.label || (l.embed ? "vložená karta nebo tabulka" : l.uuid)}“ nikam nevede.`, p);
        }
      }
      for (const c of checks(html, CONFIG.DND5E?.skills, CONFIG.DND5E?.abilities)) {
        nChecks += 1;
        if (!c.dc && c.kind !== "concentration") add(bad, `Hod ${c.raw.replace(/[[\]]/g, "")} nemá obtížnost.`, p);
        if (c.unknown.length) add(bad, `Hod ${c.raw.replace(/[[\]]/g, "")} používá neznámou dovednost „${c.unknown.join(", ")}“.`, p);
      }
      for (const f of fighters(html)) {
        if (f.linked) continue;
        const n = norm(f.name);
        const stem = (x) => x.split(" ").map((w) => (w.length > 4 ? w.slice(0, -1) : w)).join(" ");
        if (!npcNames.some((x) => x === n || stem(x) === stem(n) || x.startsWith(`${n} `))) add(bad, `Nestvůra „${f.name}“ nemá ve hře kartu.`, p);
      }
      const plain = Notes.plain(html);
      if (/\{\{[^}]*\}\}|\bTODO\b|\bdoplnit\b|\bdoplní\b/i.test(plain)) add(look, "V textu zůstalo něco k doplnění.", p);
    }

    // 2) Scény, mapy, list na stůl
    const sheet = Stul.sheetPage(journal);
    if (!pages.some((p) => /list na st[uů]l/i.test(p.name))) add(look, "Chybí stránka „List na stůl“. Panel ukáže první stránku.");
    const nSecrets = sheet ? Stul.splitSheet(sheet).secrets.length : 0;
    if (!nSecrets) add(look, "Na listu není seznam tajemství k odškrtnutí.", sheet);
    else add(good, `Tajemství na listu: ${nSecrets}`);
    const bezChvile = sheet ? Stul.splitSheet(sheet).secrets.filter((x) => !x.kdy).length : 0;
    if (nSecrets && bezChvile) add(look, `U ${bezChvile} tajemství není napsané, kdy ho říct.`, sheet);
    const bezHlasu = pages.flatMap((p) => osoby(p.text?.content)).filter((o) => !hlas(PoRuce.osoba(o))).map((o) => o.jmeno);
    if (bezHlasu.length) add(look, `Bez popisu hlasu: ${[...new Set(bezHlasu)].join(", ")}.`);
    const bezKarty = PoRuce.hraci().filter((a) => !PoRuce.stranka(a)).map((a) => a.name);
    if (bezKarty.length) add(look, `Hráč bez poznámek „Po ruce“: ${bezKarty.join(", ")}.`);
    if (!scenes.length) add(bad, "Žádná stránka nezačíná číslem scény, tlačítko Další scéna nemá co otevřít.");
    else {
      add(good, `Scén: ${scenes.length}`);
      if (scenes.length > 6) add(look, `Scén je ${scenes.length}. Na jeden večer bývají čtyři až pět.`);
      for (const s of scenes) {
        const { scene, playlist, quiet } = Stul.setup(s.page);
        const wanted = s.page.getFlag(W, "rupScena")?.scene;
        if (wanted && !game.scenes.get(wanted)) add(bad, "Mapa přiřazená ke scéně už neexistuje.", s.page);
        else if (!scene) add(look, "Scéna nemá mapu, hráčům zůstane ta předchozí.", s.page);
        else if (current && !playlist && !quiet && !scene.playlist) add(look, `Scéna nemá hudbu (mapa ${scene.name}).`, s.page);
        if (!parse(s.page.text?.content).querySelector("blockquote, .rup-read, .read-aloud, .narrative, aside")) add(look, "Scéna nemá text k předčítání.", s.page);
      }
    }

    // 3) Prozrazení hráčům
    if (sees(journal)) add(bad, "Přípravu mohou otevřít hráči!");
    for (const p of journal.pages) if (sees(p, "OBSERVER")) add(bad, "Tuhle stránku přípravy vidí hráči!", p);
    const leaks = new Set();
    for (const j of game.journal) {
      const role = j.getFlag(W, "rupRole");
      if (j !== journal && SECRET_ROLES.has(role) && (sees(j) || j.pages.some((p) => sees(p, "OBSERVER")))) add(bad, `Hráči vidí deník „${j.name}“, který je jen pro tebe.`);
      if (SECRET_ROLES.has(role)) continue;
      if (sees(j)) for (const p of j.pages) if (/^(pro pj|jen pj|\[pj\])/i.test(p.name) && sees(p, "OBSERVER")) add(bad, `Hráči vidí stránku „${p.name}“ v deníku „${j.name}“.`);
    }
    for (const doc of seen.values()) {
      if (!doc || doc.pack || leaks.has(doc.uuid)) continue;
      leaks.add(doc.uuid);
      if (doc.documentName === "Actor" && doc.type === "npc" && sees(doc, "OBSERVER")) add(bad, `Hráči mohou otevřít kartu „${doc.name}“ i s čísly.`);
      if (doc.documentName === "RollTable" && sees(doc)) add(look, `Hráči vidí tabulku „${doc.name}“.`);
      if (doc.documentName === "Item" && sees(doc)) add(look, `Hráči už teď vidí předmět „${doc.name}“.`);
    }
    for (const s of scenes) {
      const { scene } = Stul.setup(s.page);
      if (scene && !scene.active && scene.navigation && sees(scene) && !leaks.has(`nav${scene.id}`)) {
        leaks.add(`nav${scene.id}`);
        add(look, `Hráči vidí nahoře v liště název mapy „${scene.navName || scene.name}“.`, s.page);
      }
    }
    add(good, `Odkazů: ${nLinks}`);
    add(good, `Hodů: ${nChecks}`);
    return { bad, look, good };
  },

  async render(panel) {
    const v = panel.check;
    const preps = this.preps();
    const j = preps.find((x) => x.id === v.id) ?? preps[0];
    v.id = j?.id ?? null;
    const r = await this.run(j);
    const item = (x, icon) =>
      `<li class="${icon === "bad" ? "bad" : "warn"}"><i class="fa-solid ${icon === "bad" ? "fa-xmark" : "fa-eye"}"></i> <span>${esc(x.text)}${x.where ? ` <a data-action="check" data-do="open" data-j="${j.id}" data-id="${x.page}">${esc(x.where)}</a>` : ""}</span></li>`;
    const verdict = r.bad.length ? `<div class="rup-verdict high"><strong>Opravit: ${r.bad.length}</strong><span>Napiš Claudovi „oprav přípravu podle kontroly“.</span></div>` : `<div class="rup-verdict low"><strong>Můžeš hrát</strong><span>Nic není rozbité a hráči nevidí nic, co nemají.</span></div>`;
    return `<h2>Je příprava v pořádku?</h2>
${preps.length > 1 ? `<div class="rup-inline"><select name="checkPrep" aria-label="Která příprava">${preps.map((x) => `<option value="${x.id}" ${x.id === j.id ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select></div>` : ""}
${verdict}
${r.bad.length ? `<ul class="rup-alerts">${r.bad.map((x) => item(x, "bad")).join("")}</ul>` : ""}
${r.look.length ? `<details class="rup-more" data-keep="look"><summary>Drobnosti, na které se můžeš podívat (${r.look.length})</summary><ul class="rup-alerts">${r.look.map((x) => item(x, "look")).join("")}</ul></details>` : ""}
<p class="rup-hint">${r.good.map((x) => esc(x.text)).join(" · ")}. Kontrola jen čte, nic nemění.</p>`;
  },
  bind(el, panel) {
    el.querySelector('select[name="checkPrep"]')?.addEventListener("change", (ev) => {
      panel.check.id = ev.target.value;
      panel.render();
    });
  },
  action(panel, target) {
    const p = game.journal.get(target.dataset.j)?.pages.get(target.dataset.id);
    if (p) panel.showNote(p);
  }
};

