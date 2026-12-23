// Říše upíra – odhad síly boje podle pravidel 2024 (rozpočet zkušeností na družinu). Jen počítá, nic nemění.

const esc = (s) => foundry.utils.escapeHTML(String(s ?? ""));
const cs = (n) => Math.round(n).toLocaleString("cs-CZ");
const plain = (s) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

let D;

/** Rozpočet družiny: součet za každou postavu podle její úrovně. */
export function budget(levels, table) {
  const out = [0, 0, 0];
  for (const l of levels) (table[Math.min(20, Math.max(0, Math.floor(l) || 0))] ?? [0, 0, 0]).forEach((v, i) => (out[i] += v));
  return { low: out[0], mid: out[1], high: out[2] };
}

/** enemies: [{name, n, xp, cr}] */
export function judge(enemies, levels, table) {
  const b = budget(levels, table);
  const xp = enemies.reduce((s, e) => s + e.n * e.xp, 0);
  const count = enemies.reduce((s, e) => s + e.n, 0);
  const top = Math.max(0, ...levels);
  let key = "none";
  if (count) key = xp <= b.low / 2 ? "warm" : xp <= b.low ? "low" : xp <= b.mid ? "mid" : xp <= b.high ? "high" : "over";
  const notes = [];
  if (count > levels.length * 2) notes.push("Víc než dva nepřátelé na hrdinu: kolo se potáhne a družina schytá hodně ran. Pusť je po vlnách.");
  for (const e of enemies) if (e.cr > top) notes.push(`${e.name} je silnější než družina (nebezpečnost ${e.cr}). Jeden jeho útok může někoho složit.`);
  if (count === 1 && enemies.find((e) => e.n)?.cr >= top && levels.length > 1) notes.push("Sám proti všem: hrdinové ho mohou udolat, než se rozkouká. Dej mu pomocníky.");
  return { ...b, xp, count, key, notes };
}

const TEXT = {
  none: ["Zatím nikdo", "Přidej nepřátele a uvidíš odhad."],
  warm: ["Rozcvička", "Podle bodů snadné. Několik nepřátel naráz ale umí překvapit."],
  low: ["Lehký boj", "Nějaké životy to bude stát, padnout by neměl nikdo."],
  mid: ["Střední boj", "Bude to bolet, slabší postava může jít k zemi."],
  high: ["Těžký boj", "Někdo může zemřít. Měj připravené, jak se dá utéct."],
  over: ["Nad jejich síly", "Takhle ho nepouštěj, nebo ať je hlavní volbou útěk."]
};

export const Boj = {
  table() {
    return CONFIG.DND5E.ENCOUNTER_DIFFICULTY ?? [];
  },
  xpOf(actor) {
    const own = Number(actor.system.details?.xp?.value);
    if (own > 0) return own;
    const cr = Number(actor.system.details?.cr) || 0;
    return cr < 1 ? Math.max(200 * cr, 10) : (CONFIG.DND5E.CR_EXP_LEVELS?.[cr] ?? 0);
  },
  enemies(items) {
    return items
      .map((x) => ({ x, a: game.actors.get(x.id) }))
      .filter((o) => o.a)
      .map(({ x, a }) => ({ id: a.id, name: a.name, n: x.n, xp: this.xpOf(a), cr: Number(a.system.details?.cr) || 0 }));
  },
  result(items) {
    const party = D.partyActors();
    return judge(this.enemies(items), party.map((a) => Number(a.system.details?.level) || 1), this.table());
  },
  search(q) {
    q = plain(q).trim();
    if (q.length < 2) return [];
    return game.actors
      .filter((a) => a.type === "npc" && plain(a.name).includes(q))
      .sort((a, b) => plain(a.name).indexOf(q) - plain(b.name).indexOf(q) || a.name.localeCompare(b.name, "cs"))
      .slice(0, 8);
  },
  /** Nepřátelé, kteří stojí na aktivní mapě (i skrytí). */
  fromMap() {
    const count = new Map();
    let hidden = 0;
    for (const t of game.scenes.active?.tokens ?? []) {
      const a = t.actor;
      if (!a || a.type !== "npc" || a.hasPlayerOwner || t.disposition !== CONST.TOKEN_DISPOSITIONS.HOSTILE) continue;
      const id = t.actorId ?? a.id;
      count.set(id, (count.get(id) ?? 0) + 1);
      if (t.hidden) hidden += 1;
    }
    return { items: [...count].map(([id, n]) => ({ id, n })), hidden };
  },

  render(panel) {
    const v = panel.boj;
    const party = D.partyActors();
    const list = this.enemies(v.items);
    const r = this.result(v.items);
    const [title, text] = TEXT[r.key];
    const pct = r.high ? Math.min(100, (r.xp / (r.high * 1.25)) * 100) : 0;
    const at = (x) => (r.high ? (x / (r.high * 1.25)) * 100 : 0);
    const hurt = party.filter((a) => a.system.attributes.hp.max && a.system.attributes.hp.value / a.system.attributes.hp.max < 0.5);
    const notes = [...r.notes];
    if (hurt.length && r.count) notes.push(`${hurt.map((a) => a.name).join(", ")}: méně než polovina životů. Ber boj o stupeň těžší.`);
    const rows = list
      .map(
        (e) => `<li><div class="rup-btns"><button type="button" data-action="boj" data-do="minus" data-id="${e.id}" aria-label="Ubrat">−</button></div><b>${e.n}×</b><div class="rup-btns"><button type="button" data-action="boj" data-do="plus" data-id="${e.id}" aria-label="Přidat">+</button></div><span>${esc(e.name)}<small>nebezpečnost ${e.cr === 0.125 ? "1/8" : e.cr === 0.25 ? "1/4" : e.cr === 0.5 ? "1/2" : e.cr}</small></span></li>`
      )
      .join("");
    return `<h2>Jak těžký bude boj?</h2>
<div class="rup-verdict ${r.key}"><strong>${title}</strong><span>${text}</span>
<div class="rup-meter"><i style="width:${pct}%"></i><b style="left:${at(r.low)}%"></b><b style="left:${at(r.mid)}%"></b><b style="left:${at(r.high)}%"></b></div>
<small>${cs(r.xp)} bodů · lehký do ${cs(r.low)} · střední do ${cs(r.mid)} · těžký do ${cs(r.high)}</small></div>
${notes.length ? `<ul class="rup-alerts">${notes.map((n) => `<li class="warn"><i class="fa-solid fa-triangle-exclamation"></i> ${esc(n)}</li>`).join("")}</ul>` : ""}
${rows ? `<ul class="rup-foes">${rows}</ul>` : ""}
<div class="rup-buttons"><button type="button" data-action="boj" data-do="map"><i class="fa-solid fa-map"></i> Vzít nepřátele z mapy</button>${rows ? `<button type="button" data-action="boj" data-do="clear">Vyprázdnit seznam</button>` : ""}</div>
<div class="rup-inline"><input type="text" name="bojQ" value="${esc(v.q)}" placeholder="Přidat nestvůru podle jména" enterkeyhint="search"></div>
<div class="rup-results" data-results="boj">${this.resultsHtml(v.q)}</div>
<p class="rup-hint">Počítá se pro ${party.map((a) => `${esc(a.name)} (${Number(a.system.details?.level) || 1}. úroveň)`).join(", ") || "nikoho, chybí postavy hráčů"}. Je to odhad. <strong>Nepočítá posily, které přijdou později:</strong> přidej je tlačítkem +, uvidíš horší případ. Unavená družina to má o stupeň těžší.</p>`;
  },
  resultsHtml(q) {
    if (plain(q).trim().length < 2) return "";
    const res = this.search(q);
    return res.length
      ? res.map((a) => `<a class="rup-note-item" data-action="boj" data-do="plus" data-id="${a.id}"><b>${esc(a.name)}</b><small>nebezpečnost ${a.system.details?.cr ?? "?"}</small></a>`).join("")
      : `<p class="rup-hint">Taková nestvůra ve hře není.</p>`;
  },
  bind(el, panel) {
    const input = el.querySelector('input[name="bojQ"]');
    input?.addEventListener("input", () => {
      panel.boj.q = input.value;
      el.querySelector('[data-results="boj"]').innerHTML = this.resultsHtml(input.value);
    });
  },
  async action(panel, target) {
    const v = panel.boj;
    const { do: what, id } = target.dataset;
    const cur = v.items.find((x) => x.id === id);
    if (what === "plus") {
      if (cur) cur.n += 1;
      else v.items.push({ id, n: 1 });
      v.q = "";
    } else if (what === "minus" && cur) {
      cur.n -= 1;
      if (cur.n < 1) v.items = v.items.filter((x) => x !== cur);
    } else if (what === "clear") v.items = [];
    else if (what === "map") {
      const { items, hidden } = this.fromMap();
      if (!items.length) ui.notifications.warn("Na aktivní mapě nejsou žádní nepřátelé.");
      else {
        v.items = items;
        if (hidden) ui.notifications.info(`Započítal jsem i skryté žetony (${hidden}).`);
      }
    }
    await panel.render();
  }
};

export function initBoj(deps) {
  D = deps;
}
