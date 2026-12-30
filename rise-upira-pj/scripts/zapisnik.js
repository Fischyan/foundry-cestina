// Říše upíra – Lovecký zápisník. Hráči mají deník nestvůr, PJ v něm odkrývá řádek po řádku.
// Úplný obsah leží v kompendiu jen pro PJ (server ho hráčům sám neposílá). Do hráčského deníku, chatu ani zpráv jde výhradně to, co už je odkryté.
import { zapnuto } from "./funkce.js";
import { pridej, naAkci } from "./mista.js";
import { card, CARD_ACTIONS } from "./ui.js";

const MOD = "rise-upira-pj";
const W = "world";
const ID = "zapisnik";
/** Kompendium s úplným obsahem. Vedle zápisníku je v něm i seznam a stav pro mstitele (mstitel.js). */
export const PACK = "world.rup-zapisnik-pj";
export const RADKY = [["zvyk", "Zvyk"], ["pomaha", "Pomáhá"], ["slabina", "Slabina"], ["doupe", "Doupě"]];
const NAZEV = { ...Object.fromEntries(RADKY), jmeno: "Jméno" };
const esc = (s) => foundry.utils.escapeHTML(String(s ?? ""));
/** Jméno karty bez závorky, háčků a velikosti písmen: „Krysán (S10)“ → „krysan“. */
export const holeJmeno = (s) => String(s ?? "").replace(/\s*\([^)]*\)/g, "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const jePJ = () => game.user.isGM;
let D;
let nacteno = null;
let vybrany = "";

/** Dokument s obsahem pro PJ. Hráč se na něj nikdy neptá. */
export async function pjDenik() {
  if (!jePJ()) return null;
  const pack = game.packs.get(PACK);
  if (!pack) return null;
  return (await pack.getDocuments()).find((d) => d.getFlag(W, "rupRole") === "zapisnik-pj") ?? null;
}

const maJmeno = (d, r) => !!d.radky?.jmeno && r.includes("jmeno");
/** Co z jedné nestvůry smí k hráčům: jen odkryté řádky a k nim jméno, obrázek a pověst. Jediné místo, kde se obsah pro hráče skládá. */
export function hracskaData(druh, odkryte = []) {
  const r = odkryte.filter((k) => druh.radky?.[k]);
  const odhalen = maJmeno(druh, r);
  return {
    id: druh.id,
    nazev: odhalen ? druh.radky.jmeno.text : druh.nazev,
    // U nepřítele se skrytým jménem počká i obrázek, prozradil by ho název souboru.
    img: !druh.radky?.jmeno || odhalen ? druh.img || "" : "",
    povest: druh.povest,
    radky: RADKY.filter(([k]) => r.includes(k)).map(([k, n]) => ({ k, nazev: n, text: druh.radky[k].text, recepty: druh.radky[k].recepty ?? [] }))
  };
}
const receptyHtml = (l) => l.map((x) => ` <a class="rup-zapisnik-recept" data-rup-recept="${esc(x.id)}"><i class="fa-solid fa-hammer"></i> ${esc(x.nazev)}</a>`).join("");
export function strankaHtml(d) {
  const neznamo = RADKY.map(([k, n]) => {
    const r = d.radky.find((x) => x.k === k);
    return `<li><strong>${n}:</strong> ${r ? esc(r.text) + receptyHtml(r.recepty) : "<em>Zatím nevíš</em>"}</li>`;
  });
  return `<h1>${esc(d.nazev)}</h1>${d.img ? `<p><img src="${esc(d.img)}" alt="" width="160" height="160" style="float:right;margin:0 0 8px 12px;border:none;object-fit:contain"></p>` : ""}<blockquote><p>${esc(d.povest)}</p></blockquote><ul>${neznamo.join("")}</ul>`;
}

/* Zápisy jdou po jednom, aby dvě rychlá klepnutí nezaložila deník dvakrát. */
let fronta = Promise.resolve();
const poPorade = (fn) => {
  const p = fronta.then(fn);
  fronta = p.catch(() => {});
  return p;
};

export const Zapisnik = {
  async druhy() {
    if (!nacteno) nacteno = (await pjDenik())?.getFlag(W, "zapisnik")?.druhy ?? null;
    return nacteno ?? [];
  },
  /** Po novém zápisu obsahu do hry. */
  obnov() {
    nacteno = null;
  },
  denik() {
    return D.findJournal("zapisnik");
  },
  /** { idNestvury: ["zvyk", …] }. V deníku hráčů jsou zapsané jen odkryté nestvůry. */
  odkryto() {
    return Object.fromEntries((this.denik()?.getFlag(W, "zapisnik") ?? []).map((x) => [x.id, x.r]));
  },
  dalsi(druh, odkryto = this.odkryto()) {
    const r = odkryto[druh.id] ?? [];
    return [...RADKY.map(([k]) => k), "jmeno"].find((k) => druh.radky[k] && !r.includes(k)) ?? null;
  },
  async druhPodleKarty(actor, jmenoZetonu = "") {
    if (!actor || actor.type !== "npc" || actor.hasPlayerOwner) return null;
    const druhy = await this.druhy();
    const ids = [actor.id, actor.token?.actorId].filter(Boolean);
    const jmena = [actor.name, jmenoZetonu].map(holeJmeno).filter(Boolean);
    return druhy.find((d) => d.karty?.some((id) => ids.includes(id))) ?? druhy.find((d) => d.jmena?.some((j) => jmena.some((x) => x === j || x.startsWith(`${j},`)))) ?? null;
  },
  async naMape() {
    const out = [];
    for (const t of game.scenes.active?.tokens ?? []) {
      const d = await this.druhPodleKarty(t.actor, t.name);
      if (d && !out.includes(d)) out.push(d);
    }
    return out;
  },

  async zapisDeniku(druh, radky) {
    const d = hracskaData(druh, radky);
    if (!druh.radky.jmeno && !d.img) d.img = druh.karty?.map((id) => game.actors.get(id)?.img).find((x) => x && !/mystery-man/.test(x)) ?? "";
    let j = this.denik();
    j ??= await D.ensureJournal("zapisnik", "Lovecký zápisník", [], 2);
    const p = j.pages.find((x) => x.getFlag(W, "druh") === druh.id);
    if (radky.length) {
      const zmena = { name: d.nazev, "text.content": strankaHtml(d) };
      if (p) await p.update(zmena);
      else await j.createEmbeddedDocuments("JournalEntryPage", [{ name: d.nazev, type: "text", text: { content: strankaHtml(d) }, flags: { [W]: { druh: druh.id } } }]);
    } else if (p) await j.deleteEmbeddedDocuments("JournalEntryPage", [p.id]);
    const stav = (j.getFlag(W, "zapisnik") ?? []).filter((x) => x.id !== druh.id);
    if (radky.length) stav.push({ id: druh.id, r: radky });
    await j.setFlag(W, "zapisnik", stav);
    return { d, stranka: j.pages.find((x) => x.getFlag(W, "druh") === druh.id) };
  },

  /** Odkryje jeden řádek (bez udání další v pořadí) a dá hráčům vědět. Vrací klíč řádku, nebo null. */
  odkryj(id, radek = null) {
    return poPorade(async () => {
      if (!jePJ() || !zapnuto(ID)) return null;
      const druh = (await this.druhy()).find((x) => x.id === id);
      if (!druh) return ui.notifications.warn("Tuhle nestvůru zápisník nezná."), null;
      const mam = this.odkryto()[id] ?? [];
      const k = radek ?? this.dalsi(druh);
      if (!k || !druh.radky[k] || mam.includes(k)) return ui.notifications.info("Tohle už hráči v zápisníku mají."), null;
      const { d, stranka } = await this.zapisDeniku(druh, [...mam, k]);
      const r = d.radky.find((x) => x.k === k);
      await ChatMessage.create({
        content: `<p class="rup-zapisnik-chat"><i class="fa-solid fa-paw"></i> <strong>Lovecký zápisník: ${stranka ? `@UUID[${stranka.uuid}]{${esc(d.nazev)}}` : esc(d.nazev)}</strong><br>${k === "jmeno" ? "Teď víte, jak se to jmenuje." : `<em>${NAZEV[k]}:</em> ${esc(r.text)}${receptyHtml(r.recepty)}`}</p>`,
        flags: { [MOD]: { zapisnik: `${id}:${k}` } }
      });
      ui.notifications.info(`Hráči vidí: ${d.nazev}, ${NAZEV[k].toLowerCase()}.`);
      return k;
    });
  },
  /** Vezme zpátky poslední odkrytý řádek, i se zprávou v chatu. */
  vrat(id) {
    return poPorade(async () => {
      if (!jePJ()) return null;
      const druh = (await this.druhy()).find((x) => x.id === id);
      const mam = this.odkryto()[id] ?? [];
      if (!druh || !mam.length) return null;
      const k = mam.at(-1);
      await this.zapisDeniku(druh, mam.slice(0, -1));
      await game.messages?.find((m) => m.flags?.[MOD]?.zapisnik === `${id}:${k}`)?.delete();
      ui.notifications.info(`Vzato zpátky: ${druh.nazev}, ${NAZEV[k].toLowerCase()}.`);
      return k;
    });
  },

  /** Kde se text ve hře rozchází s kartou nestvůry. Jen čte. */
  async kontrola() {
    const chyby = [];
    const recepty = game.modules.get(MOD)?.api?.Crafting?.recipes?.() ?? [];
    for (const d of await this.druhy()) {
      const karty = (d.karty ?? []).map((id) => game.actors.get(id)).filter(Boolean);
      if (!karty.length && !game.actors.some((a) => d.jmena?.includes(holeJmeno(a.name)))) chyby.push(`${d.nazev}: ve hře není žádná karta, tlačítko u figurky se neukáže.`);
      const vsechny = karty.length ? karty : game.actors.filter((a) => d.jmena?.includes(holeJmeno(a.name)));
      for (const [druhZraneni, typy] of Object.entries(d.karta ?? {})) for (const a of vsechny) {
        const ma = new Set(a.system.traits?.[druhZraneni]?.value ?? []);
        const chybi = typy.filter((t) => !ma.has(t));
        if (chybi.length) chyby.push(`${d.nazev}: karta „${a.name}“ nemá ${druhZraneni} ${chybi.join(", ")}.`);
      }
      for (const r of Object.values(d.radky)) for (const x of r.recepty ?? []) if (recepty.length && !recepty.some((y) => y.id === x.id)) chyby.push(`${d.nazev}: recept ${x.nazev} ve Výrobě není.`);
    }
    return chyby;
  },

  async panel() {
    const druhy = await this.druhy();
    if (!druhy.length) return "";
    const odk = this.odkryto();
    const tady = await this.naMape();
    const radek = (d) => {
      const k = this.dalsi(d, odk);
      return `<li><span><strong>${esc(d.nazev)}</strong> ${k ? `<small>${NAZEV[k]}: ${esc(d.radky[k].text)}</small>` : "<small>Hráči už vědí všechno.</small>"}</span>${k ? tl("zapOdkryt", d.id, "fa-eye", "Odkrýt další řádek") : ""}</li>`;
    };
    const v = druhy.find((d) => d.id === vybrany);
    const volba = v
      ? `<p><em>${esc(v.povest)}</em></p><ul class="rup-alerts">${[...RADKY.map(([k]) => k), "jmeno"].filter((k) => v.radky[k]).map((k) => `<li><span><strong>${NAZEV[k]}</strong> ${esc(v.radky[k].text)}</span>${(odk[v.id] ?? []).includes(k) ? " <i class=\"fa-solid fa-check\" aria-label=\"hráči vědí\"></i>" : tl("zapOdkryt", `${v.id}|${k}`, "fa-eye", "Odkrýt")}</li>`).join("")}</ul>${odk[v.id]?.length ? `<div class="rup-buttons">${tl("zapVratit", v.id, "fa-rotate-left", "Vzít zpátky poslední")}</div>` : ""}`
      : "";
    return `<details class="rup-more rup-zapisnik" data-keep="zapisnik"><summary>Lovecký zápisník${tady.length ? ` (na mapě ${tady.length})` : ""}</summary>
${tady.length ? `<ul class="rup-alerts">${tady.map(radek).join("")}</ul>` : `<p class="rup-hint">Na mapě teď není nic, co by v zápisníku bylo.</p>`}
<div class="rup-inline"><select name="zapisnikDruh" aria-label="Nestvůra">${`<option value="">Jiná nestvůra…</option>`}${druhy.map((d) => `<option value="${esc(d.id)}"${d.id === vybrany ? " selected" : ""}>${esc(d.nazev)}</option>`).join("")}</select>${tl("zapUkaz", "", "fa-book-open", "Vybrat")}</div>${volba}
<p class="rup-hint">Klepni, když hráči něco zjistí: uspějí ve zkoušce, najdou stopu nebo nestvůru porazí. Uvidí jen odkryté řádky.</p></details>`;
  },

  /** Po boji nabídne řádek k tomu, co družina porazila. Jen PJ, jen když je co odkrýt. */
  async poBoji(combat) {
    if (!zapnuto(ID) || !game.users.activeGM?.isSelf) return;
    const druhy = [];
    for (const c of combat.combatants ?? []) {
      if (!c.isDefeated && !((c.actor?.system.attributes?.hp?.value ?? 1) <= 0)) continue;
      const d = await this.druhPodleKarty(c.actor, c.token?.name);
      if (d && !druhy.includes(d) && this.dalsi(d)) druhy.push(d);
    }
    if (!druhy.length) return;
    await ChatMessage.create({
      whisper: ChatMessage.getWhisperRecipients("GM"),
      content: card({
        kind: "auto", icon: "fa-paw", title: "Zápisník: co se naučili", sub: "Jen návrh, vidíš to jen ty",
        body: `<ul>${druhy.slice(0, 3).map((d) => { const k = this.dalsi(d); return `<li><strong>${esc(d.nazev)}</strong>, ${NAZEV[k].toLowerCase()}: ${esc(d.radky[k].text)}</li>`; }).join("")}</ul>`,
        buttons: druhy.slice(0, 3).map((d) => ({ label: `Odkrýt: ${d.nazev}`, icon: "fa-eye", action: "zapOdkryt", arg: `${d.id}|${this.dalsi(d)}` }))
      })
    });
  }
};
const tl = (akce, arg, icon, text) => `<button type="button" data-action="misto" data-do="${akce}" data-arg="${esc(arg)}"><i class="fa-solid ${icon}"></i> ${esc(text)}</button>`;

/** Otevře Výrobu rovnou na receptu. */
export function otevriRecept(id) {
  const api = game.modules.get(MOD)?.api;
  if (!api?.Crafting?.recipes().some((r) => r.id === id)) return ui.notifications.info("Tenhle postup zatím neznáš.");
  const o = api.craft();
  if (!o?.vyroba) return;
  Object.assign(o.vyroba, { cast: "bezne", recept: id, detail: true, hledat: "", kouzlo: null });
  o.render({ force: true });
}

export function initZapisnik(deps) {
  D = deps;
  pridej("boj", ID, () => Zapisnik.panel(), 60);
  naAkci("zapOdkryt", async (_p, el) => {
    const [id, k] = String(el.dataset.arg).split("|");
    await Zapisnik.odkryj(id, k || null);
  });
  naAkci("zapVratit", (_p, el) => Zapisnik.vrat(el.dataset.arg));
  naAkci("zapUkaz", (_p, el) => {
    vybrany = el.parentElement?.querySelector("[name=zapisnikDruh]")?.value ?? "";
  });
  CARD_ACTIONS.zapOdkryt = async (arg) => {
    const [id, k] = String(arg).split("|");
    await Zapisnik.odkryj(id, k || null);
  };
  Hooks.on("deleteCombat", (c) => Zapisnik.poBoji(c).catch((e) => console.error(MOD, e)));
  // Pravé tlačítko na figurce: PJ odkryje další řádek rovnou z mapy.
  Hooks.on("renderTokenHUD", async (hud, html) => {
    if (!jePJ() || !zapnuto(ID)) return;
    const root = html instanceof HTMLElement ? html : html?.[0];
    const t = hud.object?.document ?? hud.document;
    const d = await Zapisnik.druhPodleKarty(t?.actor, t?.name);
    const k = d && Zapisnik.dalsi(d);
    if (!k || root.querySelector("[data-rup-zapisnik]")) return;
    const b = document.createElement("button");
    b.type = "button";
    b.className = "control-icon";
    b.dataset.rupZapisnik = d.id;
    b.dataset.tooltip = `Odkrýt hráčům další řádek zápisníku (${NAZEV[k].toLowerCase()})`;
    b.setAttribute("aria-label", b.dataset.tooltip);
    b.innerHTML = `<i class="fa-solid fa-paw"></i>`;
    b.addEventListener("click", async (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      b.disabled = true;
      await Zapisnik.odkryj(d.id, k);
      b.remove();
    });
    (root.querySelector(".col.left") ?? root).append(b);
  });
  Hooks.once("ready", () => {
    // Odkaz na recept funguje v deníku i v chatu, u hráče i u PJ.
    document.addEventListener("click", (ev) => {
      const a = ev.target.closest?.("[data-rup-recept]");
      if (!a || !zapnuto(ID)) return;
      ev.preventDefault();
      otevriRecept(a.dataset.rupRecept);
    });
  });
}
