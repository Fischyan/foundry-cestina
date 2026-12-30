// Říše upíra – automatizace: stav kampaně pro Clauda, balíček změn po sezení (s vrácením), nový herní den.
// Moduly z main.js se předávají přes init(), aby nevznikl kruhový import.

import { card } from "./ui.js";
import { Svet } from "./svet.js";
import { doKarty } from "./mista.js";
import { zapnuto } from "./funkce.js";

let D; // závislosti z main.js
const panstvi = () => {
  const m = game.modules.get("rise-upira-panstvi");
  return m?.api?.prehled ? m.api : null;
};

/** Deníky, které automatizace nikdy nesmí měnit (originál dobrodružství). */
const PROTECTED = new Set(["uthIXqzrXGFMoPxE"]);
const HISTORY_MAX = 10;

/* ------------------------------------------------------------------ */
/* Stav kampaně                                                         */
/* ------------------------------------------------------------------ */

export function snapshot() {
  const { Stul, Session, Fronts, Renown, partyActors, gameDate, purseGp, deleriumOf, suppliesOf, currentKraj, nexusFactions, level, findJournal, W } = D;
  const st = Renown.state();
  const prep = findJournal("prep");
  return {
    generated: new Date().toISOString(),
    gameDate: gameDate(),
    worldTime: game.time.worldTime,
    session: Session.get(),
    scene: game.scenes.active ? { id: game.scenes.active.id, name: game.scenes.active.name } : null,
    kraj: currentKraj(),
    party: partyActors().map((a) => ({
      id: a.id,
      name: a.name,
      hp: `${a.system.attributes.hp.value}/${a.system.attributes.hp.max}`,
      level: a.system.details?.level,
      exhaustion: a.system.attributes.exhaustion ?? 0,
      contam: Number(a.getFlag(W, "contam") ?? 0),
      gp: Math.round(purseGp(a) * 100) / 100,
      delerium: deleriumOf(a),
      supplies: suppliesOf(a)
    })),
    fronts: Fronts.list(),
    stul: Stul.summary(),
    reputation: nexusFactions().map((fj) => ({ id: fj.id, name: fj.name, value: st.f[fj.id]?.value ?? 0, level: level(st.f[fj.id]?.value ?? 0), known: !!st.f[fj.id]?.known })),
    prep: prep ? { id: prep.id, name: prep.name } : null,
    quests: game.journal
      .filter((j) => j.flags?.["augur-nexus"]?.campaignEntity?.type === "quest")
      .map((j) => ({ id: j.id, name: j.name, status: j.flags["augur-nexus"].campaignEntity.status ?? null })),
    journalsByRole: Object.fromEntries(game.journal.filter((j) => j.getFlag(W, "rupRole")).map((j) => [j.getFlag(W, "rupRole"), { id: j.id, name: j.name }])),
    // Stůl, cechy, plány frakcí, vlastní cech a základna z modulu Panství (null = modul chybí nebo je starý).
    frakce: panstvi()?.prehled?.({ vse: true }) ?? null,
    lastBundle: Bundle.history().at(-1) ?? null
  };
}

/* ------------------------------------------------------------------ */
/* Balíček změn                                                         */
/* ------------------------------------------------------------------ */

/*
Formát balíčku (vše nepovinné):
{
  "title": "Po sezení 2",
  "session": { "no": 2 },                                   // poslední ODEHRANÉ sezení
  "reputation": [ { "faction": "název nebo id", "delta": 1, "reason": "…", "reveal": true, "announce": false } ],
  "fronts": [ { "front": "název nebo id", "delta": 1 } | { "front": "…", "set": 3 } | { "create": true, "name": "…", "max": 6, "tempo": 7, "note": "…" } | { "front": "…", "tempo": 5 } | { "front": "…", "remove": true } ],
  "ledger": [ { "amt": -12.5, "cat": "Jídlo a ubytování", "who": "Mirak", "note": "…", "money": false } ],
  "party": [ { "actor": "Saya", "contam": 1 } ],
  "journals": [ { "journal": "id, název nebo role", "page": "Název stránky", "html": "<p>…</p>", "mode": "replace|append", "gmOnly": true,
                  "create": { "name": "Nový deník", "folder": "Název složky", "gmOnly": true } } ],
  "prep": { "journal": "id nebo název nového deníku přípravy" },
  "stul": [ { "zalezitost": "název připravené záležitosti" } ],   // položí ji na stůl
  "cechy": [ { "cech": "název", "actor": "jméno postavy", "hodnost": 0 } ], // −1 = není člen, 0 = první hodnost; poplatek se strhne
  "plany": [ { "faction": "název", "delta": 1 } ],               // dílky plánu frakce
  "nasCech": { "vehlas": 1, "zl": 10 },                         // vlastní cech družiny
  "ozveny": [ { "sez": 3, "kdo": "Saya", "co": "…", "pamatuje": "kdo", "jak": "jak se to vrátí", "kdy": "S5" } | { "zaznelo": "id nebo přesné znění co" } | { "doplnit": "id", "co": "…", "jak": "…", "kdy": "S5" } ], // navíc "trvale": true = nevyhasne, "hlaska": "Věta pro hráče, bez neznámých jmen."
  "chat": { "gm": "<p>poznámka pro PJ</p>" }
}
*/

function resolveFaction(key) {
  const all = D.nexusFactions();
  const k = String(key ?? "").toLowerCase();
  return all.find((f) => f.id === key) ?? all.find((f) => f.name.toLowerCase() === k) ?? all.find((f) => f.name.toLowerCase().includes(k));
}

function resolveActor(key) {
  if (!key) return null;
  const k = String(key).toLowerCase();
  return game.actors.get(key) ?? D.partyActors().find((a) => a.name.toLowerCase() === k || a.name.toLowerCase().startsWith(k));
}

function resolveJournal(key) {
  if (!key) return null;
  return game.journal.get(key) ?? game.journal.getName(key) ?? D.findJournal(key);
}

async function historyJournal() {
  return D.ensureJournal(
    "automation",
    "PJ – Automatizace (záznam)",
    [{ name: "Záznam", content: "", ownership: { default: 0 } }],
    0
  );
}

export const Bundle = {
  history() {
    const j = D?.findJournal("automation");
    const h = j?.getFlag("world", "history");
    return Array.isArray(h) ? h : [];
  },
  lastSummary() {
    const h = this.history().filter((x) => !x.undone).at(-1);
    if (!h) return null;
    return `${h.title || "balíček"} (${new Date(h.at).toLocaleString("cs-CZ")})`;
  },

  /** Zkontroluje a (bez dryRun) použije balíček. Vrací {ok, lines, errors, dryRun}. */
  async apply(b, { dryRun = false } = {}) {
    if (!game.user.isGM) throw new Error("Balíček může použít jen PJ.");
    if (typeof b === "string") b = JSON.parse(b);
    const { Renown, Fronts, Ledger, Session, changeMoney, setPage, esc, num, W } = D;
    const lines = [];
    const errors = [];
    const backup = { renown: null, fronts: null, ledger: null, session: null, pages: [], created: [], actors: [], prep: null };

    // --- kontrola předem (nic se nemění) ---
    const rep = (b.reputation ?? []).map((r) => ({ r, f: resolveFaction(r.faction) }));
    for (const { r, f } of rep) if (!f) errors.push(`Frakce „${r.faction}“ neexistuje.`);
    const fl = Fronts.list();
    for (const f of b.fronts ?? []) if (!f.create && !Fronts.find(fl, f.front)) errors.push(`Fronta „${f.front}“ neexistuje.`);
    for (const l of b.ledger ?? []) {
      if (typeof l.amt !== "number" || !l.amt) errors.push(`Pokladna: chybí částka (${l.note ?? ""}).`);
      if (l.who && l.who !== "*" && l.money && !resolveActor(l.who)) errors.push(`Pokladna: postava „${l.who}“ neexistuje.`);
    }
    for (const p of b.party ?? []) if (!resolveActor(p.actor)) errors.push(`Postava „${p.actor}“ neexistuje.`);
    for (const jx of b.journals ?? []) {
      const j = resolveJournal(jx.journal);
      if (!j && !jx.create) errors.push(`Deník „${jx.journal}“ neexistuje (a není \"create\").`);
      if (j && PROTECTED.has(j.id)) errors.push(`Deník „${j.name}“ je originál dobrodružství – nesmí se měnit.`);
      if (!jx.page) errors.push(`Deník „${jx.journal ?? jx.create?.name}“: chybí název stránky.`);
    }
    if (b.prep?.journal && !resolveJournal(b.prep.journal) && !(b.journals ?? []).some((x) => x.create?.name === b.prep.journal))
      errors.push(`Příprava: deník „${b.prep.journal}“ neexistuje.`);

    const P = panstvi();
    const chcePanstvi = (b.stul ?? []).length || (b.cechy ?? []).length || (b.plany ?? []).length || b.nasCech;
    if (chcePanstvi && !P) errors.push("Stůl a cechy: chybí modul Panství 0.6.0 nebo novější.");
    const fp = chcePanstvi && P ? P.zmeny(b, { resolveFaction, resolveActor }) : { kroky: [], lines: [], errors: [] };
    errors.push(...fp.errors);

    const ozvena = (k) => Svet.data().ozveny.find((x) => x.id === k || x.co === k);
    for (const o of b.ozveny ?? []) {
      const klic = o.zaznelo ?? o.doplnit;
      if (klic ? !ozvena(klic) : !o.co || !o.jak) errors.push(klic ? `Ozvěna „${klic}“ neexistuje.` : "Ozvěna: chybí, co udělali nebo jak se to vrátí.");
    }

    // --- popis změn ---
    if (b.session?.no != null) lines.push(`Číslo sezení → ${b.session.no}`);
    const stR = Renown.state();
    for (const { r, f } of rep) {
      if (!f) continue;
      const before = stR.f[f.id]?.value ?? 0;
      lines.push(`Reputace ${f.name}: ${before} → ${Math.max(-10, Math.min(10, before + (Number(r.delta) || 0)))}${r.reveal ? " (odhalena hráčům)" : ""}`);
    }
    for (const f of b.fronts ?? []) {
      if (f.create) lines.push(`Nová fronta: ${f.name} (0/${f.max ?? 6}${f.tempo ? `, ${f.tempo} d/dílek` : ""})`);
      else {
        const c = Fronts.find(fl, f.front);
        if (!c) continue;
        if (f.remove) lines.push(`Smazat frontu ${c.name}`);
        else if (f.set != null) lines.push(`Fronta ${c.name}: ${c.value} → ${f.set}/${c.max}`);
        else if (f.delta) lines.push(`Fronta ${c.name}: ${c.value} → ${Math.max(0, Math.min(c.max, c.value + f.delta))}/${c.max}`);
        if (f.tempo != null) lines.push(`Fronta ${c.name}: tempo ${f.tempo || "ručně"}`);
      }
    }
    for (const l of b.ledger ?? []) lines.push(`Pokladna: ${l.amt > 0 ? "+" : ""}${num(l.amt)} zl ${l.cat ?? "Jiné"}${l.who ? ` (${l.who})` : ""}${l.money ? " – i peníze postavě" : ""}`);
    for (const p of b.party ?? []) if (p.contam != null) lines.push(`${p.actor}: kontaminace → ${p.contam}`);
    for (const jx of b.journals ?? []) lines.push(`Deník ${jx.journal ?? jx.create?.name}: stránka „${jx.page}“ (${jx.mode === "append" ? "doplnit" : "přepsat"}${jx.gmOnly ? ", jen PJ" : ""})`);
    if (b.prep?.journal) lines.push(`Nová příprava sezení: ${b.prep.journal}`);

    lines.push(...fp.lines);
    for (const o of b.ozveny ?? []) lines.push(o.doplnit ? `Doplněná vzpomínka: ${ozvena(o.doplnit)?.pamatuje}` : o.zaznelo ? `Ozvěna zazněla: ${ozvena(o.zaznelo)?.co}` : `Nová ozvěna (${o.kdo || "družina"}): ${o.co}`);

    if (dryRun || errors.length) return { ok: !errors.length, dryRun: true, lines, errors };

    // --- záloha ---
    const rj = Renown.journal();
    backup.renown = rj ? foundry.utils.deepClone(rj.getFlag(W, "renown") ?? null) : null;
    backup.fronts = foundry.utils.deepClone(Fronts.list());
    backup.ledger = foundry.utils.deepClone((await Ledger.state()) ?? null);
    backup.session = foundry.utils.deepClone(Session.get());
    backup.prep = D.findJournal("prep")?.id ?? null;

    backup.frakce = fp.kroky.length ? P.Frakce.zalohuj() : null;
    if (fp.kroky.length) for (const a of D.partyActors()) backup.actors.push({ id: a.id, currency: foundry.utils.deepClone(a.system.currency) });

    // --- použití ---
    if (b.session?.no != null) {
      const s = foundry.utils.deepClone(Session.get());
      s.no = Number(b.session.no);
      s.active = false;
      await Session.set(s);
    }
    for (const { r, f } of rep) {
      if (r.reveal) await Renown.setKnown(f.id, true);
      if (Number(r.delta)) await Renown.change(f.id, Number(r.delta), r.reason ?? "", !!r.announce);
    }
    if ((b.fronts ?? []).length) {
      let l = Fronts.list();
      for (const f of b.fronts) {
        if (f.create) {
          l.push({ id: foundry.utils.randomID(), name: f.name, value: Number(f.value) || 0, max: Number(f.max) || 6, note: f.note ?? "", tempo: Number(f.tempo) || 0, acc: 0 });
          continue;
        }
        const c = Fronts.find(l, f.front);
        if (f.remove) {
          l = l.filter((x) => x !== c);
          continue;
        }
        if (f.set != null) c.value = Math.max(0, Math.min(c.max, Number(f.set)));
        else if (f.delta) c.value = Math.max(0, Math.min(c.max, c.value + Number(f.delta)));
        if (f.tempo != null) {
          c.tempo = Number(f.tempo) || 0;
          c.acc = 0;
        }
        if (f.note != null) c.note = f.note;
        if (f.max != null) c.max = Number(f.max);
      }
      await Fronts.save(l);
    }
    for (const l of b.ledger ?? []) {
      let whoName = l.who && l.who !== "*" ? (resolveActor(l.who)?.name ?? l.who) : l.who === "*" ? "rovným dílem" : "";
      if (l.money && l.who) {
        const targets = l.who === "*" ? D.partyActors() : [resolveActor(l.who)];
        const share = Math.floor((l.amt / targets.length) * 100) / 100;
        for (const a of targets) {
          backup.actors.push({ id: a.id, currency: foundry.utils.deepClone(a.system.currency) });
          if (!(await changeMoney(a, share))) lines.push(`⚠ ${a.name} neměl dost peněz – nezměněno.`);
        }
      }
      await Ledger.add({ amt: l.amt, cat: l.cat ?? "Jiné", who: whoName, note: l.note ?? "" });
    }
    for (const p of b.party ?? []) {
      const a = resolveActor(p.actor);
      backup.actors.push({ id: a.id, contam: a.getFlag(W, "contam") ?? null });
      if (p.contam != null) await a.setFlag(W, "contam", Math.max(0, Number(p.contam)));
    }
    for (const jx of b.journals ?? []) {
      let j = resolveJournal(jx.journal);
      if (!j && jx.create) {
        j = resolveJournal(jx.create.name);
        if (!j) {
          const folder = jx.create.folder ? game.folders.find((f) => f.type === "JournalEntry" && f.name === jx.create.folder) : null;
          j = await JournalEntry.create({
            name: jx.create.name,
            folder: folder?.id ?? null,
            ownership: { default: jx.create.gmOnly === false ? 2 : 0 },
            flags: { world: { rupTheme: true } }
          });
          backup.created.push(j.id);
        }
      }
      const page = j.pages.getName(jx.page);
      backup.pages.push({ journal: j.id, page: page?.id ?? null, name: jx.page, content: page?.text?.content ?? null });
      const html = jx.mode === "append" && page ? `${page.text.content ?? ""}\n${jx.html}` : jx.html;
      if (page) await page.update({ "text.content": html });
      else {
        const [np] = await j.createEmbeddedDocuments("JournalEntryPage", [
          { name: jx.page, type: "text", text: { content: html }, ownership: jx.gmOnly ? { default: 0 } : { default: -1 } }
        ]);
        backup.pages.at(-1).createdPage = np?.id;
      }
    }
    if (b.prep?.journal) {
      const nj = resolveJournal(b.prep.journal);
      const old = D.findJournal("prep");
      if (old && old.id !== nj.id) await old.setFlag(W, "rupRole", "prep-old");
      await nj.setFlag(W, "rupRole", "prep");
    }

    for (const krok of fp.kroky) await krok();
    if ((b.ozveny ?? []).length) {
      backup.svet = Svet.data();
      await Svet.pridejOzveny(b.ozveny);
    }

    // --- záznam a karta ---
    const hj = await historyJournal();
    const hist = this.history().concat({ at: Date.now(), title: b.title ?? "", lines, backup, po: await this.otisk(backup) }).slice(-HISTORY_MAX);
    await hj.setFlag(W, "history", hist);
    await setPage(
      hj,
      "Záznam",
      `<h1>Automatické aktualizace</h1>${hist
        .slice()
        .reverse()
        .map((h) => `<h2>${esc(h.title || "Balíček")} – ${esc(new Date(h.at).toLocaleString("cs-CZ"))}${h.undone ? " (vráceno)" : ""}</h2><ul>${h.lines.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`)
        .join("")}`
    );
    await ChatMessage.create({
      whisper: ChatMessage.getWhisperRecipients("GM"),
      content: card({
        kind: "auto",
        icon: "fa-wand-magic-sparkles",
        title: esc(b.title || "Aktualizace kampaně"),
        sub: "Provedeno automaticky · jde vrátit v PJ panelu",
        body: `<ul>${lines.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>${b.chat?.gm ?? ""}`,
        buttons: [{ label: "Otevřít Družinu", icon: "fa-chess-rook", action: "panel", arg: "overview" }]
      })
    });
    D.PJPanel.instance?.rendered && D.PJPanel.instance.render();
    return { ok: true, dryRun: false, lines, errors };
  },

  /** Krátký otisk toho, co by vrácení přepsalo. Podle něj se pozná, jestli se od balíčku něco změnilo. */
  async otisk(bk) {
    const h = (x) => {
      let n = 5381;
      for (const c of JSON.stringify(x ?? null)) n = ((n * 33) ^ c.codePointAt(0)) >>> 0;
      return n;
    };
    return {
      "reputace": h(D.Renown.state().f),
      "události ve světě": h(D.Fronts.list()),
      "pokladna": h((await D.Ledger.state()).log),
      ...(bk.frakce ? { "Stůl a cechy": h(panstvi()?.Frakce.zalohuj()) } : {})
    };
  },
  /** Co se od posledního balíčku změnilo (názvy pro lidi). */
  async changedSince() {
    const h = [...this.history()].reverse().find((x) => !x.undone);
    if (!h?.po) return [];
    const ted = await this.otisk(h.backup);
    return Object.keys(h.po).filter((k) => h.po[k] !== ted[k]);
  },

  /** Vrátí poslední (nevrácený) balíček. Když se od té doby hrálo, chce to force. */
  async undo({ force = false } = {}) {
    const pozdejsi = force ? [] : await this.changedSince();
    if (pozdejsi.length) return `Nevráceno. Od balíčku se ještě změnilo: ${pozdejsi.join(", ")}. Vrácení by to smazalo, vynutíš ho undoBundle({ force: true }).`;
    const { Renown, Fronts, Ledger, Session, W } = D;
    const hj = D.findJournal("automation");
    const hist = foundry.utils.deepClone(this.history());
    const h = [...hist].reverse().find((x) => !x.undone);
    if (!h) return "Není co vracet.";
    const bk = h.backup;
    const rj = Renown.journal();
    if (rj && bk.renown) {
      await rj.setFlag(W, "renown", bk.renown);
      await Renown.render();
    }
    if (bk.fronts) await Fronts.save(bk.fronts);
    if (bk.ledger) {
      const lj = await Ledger.journal();
      await lj.setFlag(W, "ledger", bk.ledger);
      await Ledger.render(bk.ledger);
    }
    if (bk.frakce) await panstvi()?.Frakce.obnov(bk.frakce);
    if (bk.svet) await Svet.uloz({ ...bk.svet, obchody: Svet.data().obchody });
    if (bk.session) await Session.set(bk.session);
    // Pozpátku: když balíček změnil stejnou postavu víckrát, platí nejstarší záloha.
    for (const a of (bk.actors ?? []).slice().reverse()) {
      const actor = game.actors.get(a.id);
      if (!actor) continue;
      if (a.currency) await actor.update({ "system.currency": a.currency });
      if ("contam" in a) await (a.contam == null ? actor.unsetFlag(W, "contam") : actor.setFlag(W, "contam", a.contam));
    }
    for (const p of (bk.pages ?? []).slice().reverse()) {
      const j = game.journal.get(p.journal);
      if (!j) continue;
      if (p.createdPage) await j.pages.get(p.createdPage)?.delete();
      else if (p.page) await j.pages.get(p.page)?.update({ "text.content": p.content ?? "" });
    }
    for (const id of bk.created ?? []) await game.journal.get(id)?.delete();
    const cur = D.findJournal("prep");
    if (bk.prep && cur?.id !== bk.prep) {
      if (cur) await cur.unsetFlag(W, "rupRole");
      await game.journal.get(bk.prep)?.setFlag(W, "rupRole", "prep");
    }
    h.undone = true;
    const i = hist.findIndex((x) => x.at === h.at);
    hist[i] = h;
    await hj.setFlag(W, "history", hist);
    D.PJPanel.instance?.rendered && D.PJPanel.instance.render();
    return `Vráceno: ${h.title || "balíček"}.`;
  },

  previewHtml(r) {
    const { esc } = D;
    return `${r.errors.length ? `<p class="rup-err">Chyby (nic se neprovedlo):</p><ul>${r.errors.map((e) => `<li class="rup-err">${esc(e)}</li>`).join("")}</ul>` : ""}
<p><strong>${r.dryRun ? (r.errors.length ? "Kontrola" : "Kontrola v pořádku – provede se:") : "Provedeno:"}</strong></p><ul>${r.lines.map((l) => `<li>${esc(l)}</li>`).join("") || "<li>Nic.</li>"}</ul>`;
  }
};

/* ------------------------------------------------------------------ */
/* Nový herní den                                                       */
/* ------------------------------------------------------------------ */

let lastDayCard = 0;

const KONEC_DNE = "Konec dne – přežití";
/** Nové makro (od prosince 2026) samo dá dlouhý odpočinek a posune čas do rána, staré jen odečte zásoby. */
export const konecDne = () => {
  const nove = /preziti/.test(game.macros?.getName?.(KONEC_DNE)?.command ?? "");
  return { nove, label: nove ? "Konec dne: jídlo, spánek a posun do rána" : "Konec dne: odečíst jídlo a vodu" };
};

/** Mluví zápis v kalendáři o téže události jako plná fronta? Pak stačí říct to jednou. Poznává se podle začátků dlouhých slov v názvu fronty. */
export function stejnaUdalost(fronta, udalosti) {
  const slova = (t) => String(t ?? "").toLocaleLowerCase("cs").match(/\p{L}{5,}/gu) ?? [];
  const nazev = slova(fronta.name);
  return nazev.length > 0 && udalosti.some((u) => {
    const text = slova(u.co);
    return nazev.every((n) => text.some((t) => t.slice(0, 5) === n.slice(0, 5)));
  });
}

async function onWorldTime(worldTime, delta) {
  if (!game.user.isGM || !game.users.activeGM?.isSelf || !delta || delta < 0) return;
  const spd = D.secondsPerDay();
  const days = Math.floor(worldTime / spd) - Math.floor((worldTime - delta) / spd);
  if (days <= 0) return;
  const moved = game.settings.get(D.MOD, "frontsAuto") ? await D.Fronts.tickDays(days) : [];
  const udalosti = Svet.mezi(worldTime - delta, worldTime);
  const navic = await doKarty("novyDen", { od: worldTime - delta, po: worldTime, dny: days });
  const neco = moved.length || udalosti.length || navic.html || navic.buttons.length;
  if (!game.settings.get(D.MOD, "dayCard") && !neco) return;
  // Více posunů rychle za sebou = jedna karta.
  if (Date.now() - lastDayCard < 1500 && !neco) return;
  lastDayCard = Date.now();
  const { esc } = D;
  // Plná fronta, o které ten den mluví i kalendář, se nehlásí podruhé.
  const hlasit = zapnuto("jednaZprava") ? moved.filter((m) => !(m.full && stejnaUdalost(m, udalosti))) : moved;
  const frontHtml = hlasit.length
    ? `<h4>Ve světě se něco pohnulo</h4><ul>${hlasit.map((m) => `<li${m.full ? ' class="rup-err"' : ""}>${esc(m.name)}: +${m.n} → ${m.value}/${m.max}${m.full ? " – <strong>nastává její událost!</strong>" : ""}</li>`).join("")}</ul>`
    : "";
  const low = D.partyActors().filter((a) => {
    const s = D.suppliesOf(a);
    return s.food < 1 || s.water < 1;
  });
  // Včerejšek už uzavřelo makro Konec dne, tak ho nenabízet podruhé.
  const vcera = Math.floor(worldTime / spd) - 1;
  const hotovo = D.partyActors().some((a) => (a.getFlag("world", "preziti")?.den ?? -1) >= vcera);
  await ChatMessage.create({
    whisper: ChatMessage.getWhisperRecipients("GM"),
    content: card({
      kind: "day",
      icon: "fa-sun",
      title: days > 4 ? `Uplynulo ${days} dní` : days > 1 ? `Uplynuly ${days} dny` : "Nový den",
      sub: D.gameDate(),
      body: `${frontHtml}${Svet.html(udalosti)}${navic.html}${low.length ? `<p class="rup-warn">Bez jídla nebo vody: ${low.map((a) => esc(a.name)).join(", ")}</p>` : ""}${hotovo ? "" : "<p>Jídlo a voda za včerejšek: ťukni, jen jestli jsi to neudělal už večer.</p>"}`,
      buttons: [
        ...(hotovo ? [] : [{ label: days > 1 ? "Konec dne: jídlo a voda" : "Konec dne: odečíst jídlo a vodu", icon: "fa-bowl-food", action: "macro", arg: KONEC_DNE }]),
        ...navic.buttons,
        { label: "Otevřít Družinu", icon: "fa-users", action: "panel", arg: "overview" }
      ]
    })
  });
  D.PJPanel.instance?.rendered && D.PJPanel.instance.render();
}

export function initAutomation(deps) {
  D = deps;
  Hooks.on("updateWorldTime", (wt, delta) => onWorldTime(wt, delta).catch((e) => console.error(D.MOD, e)));
}
