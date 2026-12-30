// Říše upíra – Výroba: jedno místo pro běžné věci, velká díla (Beaver's Crafting) a suroviny.
// Stejný obsah kreslí okno hráče i záložka Výroba v PJ panelu. Rozdíl dela jen game.user.isGM.
import { PART_SOURCES } from "./recipes.js";
import { card, CARD_ACTIONS } from "./ui.js";
import { zapnuto } from "./funkce.js";

const MOD = "rise-upira-pj";
const BC = "beavers-crafting";
const esc = (s) => foundry.utils.escapeHTML(String(s ?? ""));
const pocet = (n, jeden, dva, pet) => `${n} ${n === 1 ? jeden : n >= 2 && n <= 4 ? dva : pet}`;

let H = null; // pomocné funkce z main.js

/** Kde surovinu vzít: seznam z modulu, svět ho doplní vlajkou world.partSources na deníku receptů. */
const kde = () => ({ ...PART_SOURCES, ...(H.findJournal?.("recipes")?.getFlag("world", "partSources") ?? {}) });
const norm = (t) => String(t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const hledani = (S, co) => `<input type="search" class="rup-vyr-hledat" name="vyrHledat" value="${esc(S.hledat ?? "")}" placeholder="${co}" aria-label="${co}" autocomplete="off">`;

/* --- Recepty se objevují postupně --- */

const denik = () => H.findJournal?.("recipes");
const poznane = () => denik()?.getFlag("world", "poznaneSuroviny") ?? [];
const odhalene = () => denik()?.getFlag("world", "odhaleneRecepty") ?? [];
/** Surovina, kterou jde běžně koupit nebo nasbírat. Pozná se z rady „kde ji vzít“. */
const bezna = (n) => /koup|sbír|ulov/.test(kde()[n] ?? "");
const druzinaMa = (n) => H.partyActors().some((a) => H.itemQty(a, n) > 0);
const znama = (n) => bezna(n) || poznane().includes(n) || druzinaMa(n);
/** Vidí recept hráči? Ano, když všechny suroviny znají nebo koupí, nebo když jim ho PJ ukázal. */
export function viditelny(r) {
  return !zapnuto("receptyPostupne") || odhalene().includes(r.id) || (r.parts ?? []).every((p) => znama(p.name));
}
/** Recepty, které smí na obrazovku tomuhle uživateli. */
const receptyPro = (pj) => (pj ? H.Crafting.recipes() : H.Crafting.recipes().filter(viditelny));

/** Nová surovina v batohu hrdiny: zapamatuje se a hráč dostane tip, na co by šla použít. */
let rada = Promise.resolve();
async function novaSurovina(item) {
  const a = item.parent;
  if (!zapnuto("receptyPostupne") || a?.type !== "character" || !H.partyActors().some((x) => x.id === a.id)) return;
  const j = denik();
  const recepty = H.Crafting.recipes();
  // Totéž zboží může mít víc jmen, proto se hledá stejně jako při výrobě.
  const jmeno = [...new Set(recepty.flatMap((r) => (r.parts ?? []).map((p) => p.name)))].find((n) => n === item.name);
  if (!j || !jmeno || poznane().includes(jmeno)) return;
  await j.setFlag("world", "poznaneSuroviny", [...poznane(), jmeno]);
  await H.Crafting.render?.(j);
  if (bezna(jmeno)) return;
  const jde = recepty.filter((r) => r.parts?.some((p) => p.name === jmeno) && viditelny(r)).map((r) => r.name);
  if (!jde.length) return;
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor: a }),
    whisper: game.users.filter((u) => u.isGM || a.testUserPermission(u, "OWNER")).map((u) => u.id),
    content: card({ kind: "craft", icon: "fa-lightbulb", title: jmeno, body: `<p>Tohle by šlo použít na: <strong>${esc(jde.slice(0, 5).join(", "))}</strong>${jde.length > 5 ? " a další" : ""}. Najdeš to ve Výrobě.</p>` })
  });
}

/* --- Víc kusů na jeden hod --- */

const VOLNO = [
  [1, "1 kus", "volno do týdne"],
  [2, "2 kusy", "víc než týden volna"],
  [3, "3 kusy", "víc než tři týdny volna"]
];
/** Smí se recept vyrábět po víc kusech? Rozhodují data receptu (vic: true u spotřebních věcí do 100 zl). */
export const jdeVic = (r) => !!r?.vic && zapnuto("vicKusu");
/** Recept na víc kusů: suroviny i výsledek krát počet, hod je pořád jeden. Počet mimo 1 až 3 se srovná. */
export function nasob(r, n) {
  const k = jdeVic(r) ? Math.min(3, Math.max(1, Math.floor(Number(n)) || 1)) : 1;
  if (k === 1) return r;
  return { ...r, kusu: k, name: `${r.name} (${k}×)`, time: k === 2 ? "víc než týden" : "víc než tři týdny", parts: (r.parts ?? []).map((p) => ({ ...p, qty: p.qty * k })), result: r.result ? { ...r.result, qty: (r.result.qty ?? 1) * k } : r.result };
}

/** Má postava v batohu nástroj, kterým se hází? null = recept žádný nechce. */
export function maNastroj(actor, r) {
  const klic = r.check?.tool;
  if (!klic) return null;
  const jm = [H.toolName(klic), CONFIG.DND5E.tools?.[klic]?.label].filter(Boolean).map(norm);
  return [...actor.items].some((i) => i.type === "tool" && (i.system.type?.baseItem === klic || jm.includes(norm(i.name))));
}

/** Popis plánu: hráč nevidí tajné části a do okna se nedostane nic spustitelného. */
async function popis(html) {
  const TE = foundry.applications?.ux?.TextEditor?.implementation ?? globalThis.TextEditor;
  const cisty = foundry.utils.cleanHTML?.(String(html ?? "")) ?? esc(new DOMParser().parseFromString(String(html ?? ""), "text/html").body.textContent);
  return TE?.enrichHTML ? TE.enrichHTML(cisty, { secrets: game.user.isGM }) : cisty;
}
/** Obrázek předmětu, nebo ikona, když žádný nemá. */
const obrazek = (src, ikona, cls = "") => (src ? `<img class="rup-vyr-obr ${cls}" src="${esc(src)}" alt="">` : `<span class="rup-vyr-obr ${cls}"><i class="fa-solid ${ikona}"></i></span>`);

/* ------------------------------------------------------------------ */
/* Velká díla: data z Beaver's Crafting                                 */
/* ------------------------------------------------------------------ */

const bcApi = () => (game.modules.get(BC)?.active ? (game[BC] ?? null) : null);
const jePlan = (i) => i?.flags?.[BC]?.subtype === "recipe" || !!i?.flags?.[BC]?.recipe;
const puvod = (i) => [i._stats?.duplicateSource, i._stats?.compendiumSource, i.flags?.core?.sourceId].filter(Boolean);

const Dila = {
  /** Plány, které má smysl postavě ukázat. PJ vidí všechny i s tím, co hráči ještě nevidí. */
  plany(actor) {
    if (!bcApi()) return [];
    const umi = [...actor.items].filter(jePlan);
    const out = [];
    for (const i of game.items.filter(jePlan)) {
      const naucil = umi.find((x) => puvod(x).includes(i.uuid) || x.name === i.name);
      const tajny = i.flags[BC].recipe?.kind === "blueprint";
      const vidi = game.user.isGM || i.testUserPermission(game.user, "OBSERVER");
      if (!naucil && !vidi) continue;
      out.push({ uuid: (naucil ?? i).uuid, id: i.id, name: i.name, img: i.img, smi: !tajny || !!naucil, tajny: tajny && !naucil, vzit: tajny && naucil ? naucil.id : null });
    }
    for (const x of umi) if (!out.some((p) => p.uuid === x.uuid)) out.push({ uuid: x.uuid, id: x.id, name: x.name, img: x.img, smi: true, tajny: false, vzit: null });
    return out.sort((a, b) => Number(a.tajny) - Number(b.tajny) || a.name.localeCompare(b.name, "cs"));
  },
  vsechna(actor) {
    try {
      return Object.entries(bcApi()?.craftingsOf(actor) ?? {}).map(([klic, c]) => ({ klic, c, actor }));
    } catch (e) {
      console.error(MOD, e);
      return [];
    }
  },
  rozdelana(actor) {
    return this.vsechna(actor).filter((x) => x.c.status === "running");
  },
  /** Kdo z družiny skrytý plán umí. */
  znaji(id) {
    const i = game.items.get(id);
    return i ? Vyroba.actors().filter((a) => a.items.some((x) => jePlan(x) && (puvod(x).includes(i.uuid) || x.name === i.name))).map((a) => a.name) : [];
  },
  /** Počítat umíme jen předměty. Mince a jiné podmínky posoudí až Beaver's. */
  predmet: (o) => (o.kind ?? "item") === "item",
  chybi(actor, recept) {
    return [...(recept.requires ?? []), ...(recept.costs ?? [])].filter((g) => g.options?.length && g.options.every((o) => Dila.predmet(o) && H.itemQty(actor, o.name) < (Number(o.qty) || 1))).length;
  },
  /** Co se stane se surovinami, když se dílo nepovede: "vrati", "propadnou", nebo "cast". */
  poNezdaru(recept) {
    const l = (recept.costs ?? []).flatMap((g) => g.options ?? []).map((o) => !!(o.keepOnFail ?? recept.consumeOnFail));
    return !l.length ? "" : l.every(Boolean) ? "propadnou" : l.some(Boolean) ? "cast" : "vrati";
  },
  /** Hod na krok díla. Čím se hází, už je vybrané tlačítkem, proto se Beaver's znovu neptá. */
  async hodit(actor, klic, volba) {
    const bsi = globalThis.beaversSystemInterface;
    if (volba === undefined || !bsi) return bcApi().rollCheck(actor.uuid, klic);
    const vlastni = Object.getOwnPropertyDescriptor(bsi, "uiDialogSelect");
    const vrat = () => (vlastni ? Object.defineProperty(bsi, "uiDialogSelect", vlastni) : delete bsi.uiDialogSelect);
    bsi.uiDialogSelect = async () => {
      vrat();
      return String(Number(volba) + 1);
    };
    try {
      return await bcApi().rollCheck(actor.uuid, klic);
    } finally {
      vrat();
    }
  },
  /** Hráč, který je právě ve hře a může si za postavu hodit sám. */
  hrac: (actor) => game.users.find((u) => u.active && !u.isGM && actor.testUserPermission(u, "OWNER")),
  soucet(recept) {
    return (recept.checks?.steps ?? []).reduce((s, k) => s + (Number(k.hits) || 1), 0);
  },
  /** Krok, na který se teď hází. */
  krok(c) {
    let treba = 0;
    for (const k of c.recipe.checks?.steps ?? []) {
      treba += Number(k.hits) || 1;
      if ((c.checks?.hits ?? 0) < treba) return k;
    }
    return null;
  },
  hod(o) {
    const d = o?.data ?? {};
    const so = d.dc ? ` SO ${d.dc}` : "";
    if (d.skill) return `${CONFIG.DND5E.skills[d.skill]?.label ?? d.skill}${so}`;
    if (d.tool) return `${H.toolName(d.tool)}${so}`;
    if (d.ability) return `${CONFIG.DND5E.abilities[d.ability]?.label ?? d.ability}${so}`;
    try {
      const t = new DOMParser().parseFromString(globalThis.beaversSystemInterface.testClasses[o.type].create(d).render(), "text/html");
      return t.body.textContent.replace(/\s*:\s*dc\s*/i, " SO ").replace(/\s+/g, " ").trim() || "další krok";
    } catch (e) {
      return "další krok";
    }
  },
  /** „Atletika nebo Mystika SO 12“: stejné SO stačí napsat jednou. */
  hody(k) {
    const l = (k?.options ?? []).map((o) => Dila.hod(o));
    const so = l[0]?.match(/ SO \d+$/)?.[0];
    return so && l.every((x) => x.endsWith(so)) ? l.map((x) => x.slice(0, -so.length)).join(" nebo ") + so : l.join(" nebo ");
  }
};

/* ------------------------------------------------------------------ */
/* Vykreslení                                                           */
/* ------------------------------------------------------------------ */

const CASTI = [
  ["bezne", "Běžné věci", "fa-flask"],
  ["dila", "Velká díla", "fa-scroll"],
  ["suroviny", "Suroviny", "fa-leaf"]
];

const tl = (dela, data, ikona, text, cls = "", dalsi = "") =>
  `<button type="button" class="${cls}" data-action="vyr" data-do="${dela}" ${Object.entries(data).map(([k, v]) => `data-${k}="${esc(v)}"`).join(" ")} ${dalsi}>${ikona ? `<i class="fa-solid ${ikona}"></i> ` : ""}${text}</button>`;

/** Řádek seznamu vlevo. */
const radek = (dela, data, vybrany, nazev, pod, stav = "", obr = "", hledej = "") =>
  `<button type="button" class="rup-vyr-radek ${stav} ${vybrany ? "vybrany" : ""}" data-action="vyr" data-do="${dela}" ${Object.entries(data).map(([k, v]) => `data-${k}="${esc(v)}"`).join(" ")} ${hledej ? `data-hledej="${esc(norm(hledej))}"` : ""} ${vybrany ? 'aria-current="true"' : ""}>${obr}<span><strong>${esc(nazev)}</strong><small>${pod}</small></span></button>`;

const surovinyHtml = (parts, pj) =>
  `<ul class="rup-vyr-suroviny">${parts
    .map((p) => {
      const ok = p.have >= p.qty;
      const odkud = kde()[p.name];
      return `<li class="${ok ? "ok" : "bad"}"><i class="fa-solid ${ok ? "fa-check" : "fa-xmark"}"></i><span><strong>${p.qty}× ${esc(p.name)}</strong><small>${pj ? "má" : "máš"} ${p.have}${ok || !odkud ? "" : `. Kde vzít: ${esc(odkud)}.`}</small></span></li>`;
    })
    .join("")}</ul>`;

export const Vyroba = {
  init(pomocne) {
    H = pomocne;
  },
  stav: () => ({ actor: null, cast: "bezne", recept: null, kouzlo: null, dilo: null, detail: false, kusu: 1, sber: null, sberCr: "1", odeslano: null }),

  actors() {
    return game.user.isGM ? H.partyActors() : game.actors.filter((a) => a.type === "character" && a.isOwner);
  },
  actor(S) {
    const l = this.actors();
    const a = l.find((x) => x.id === S.actor) ?? l.find((x) => x.id === game.user.character?.id) ?? l[0] ?? null;
    S.actor = a?.id ?? null;
    return a;
  },

  async render(S) {
    const pj = game.user.isGM;
    const a = this.actor(S);
    if (!a) return `<p>${pj ? "Žádná hráčská postava." : "Nemáš žádnou postavu."}</p>`;
    const cekaDila = (pj ? this.actors() : [a]).reduce((s, x) => s + Dila.rozdelana(x).length, 0);
    const casti = CASTI.filter(([id]) => id !== "dila" || bcApi());
    if (!casti.some(([id]) => id === S.cast)) S.cast = "bezne";
    const postavy = this.actors();
    const hlava = `<div class="rup-vyr-hlava"><div class="rup-podnav" role="group" aria-label="Části výroby">${casti
      .map(([id, t, i]) => `<button type="button" class="${S.cast === id ? "vybrane" : ""}" data-action="vyr" data-do="cast" data-id="${id}" ${S.cast === id ? 'aria-current="page"' : ""}><i class="fa-solid ${i}"></i> ${t}${id === "dila" && cekaDila ? ` <b class="rup-pocet">${cekaDila}</b>` : ""}</button>`)
      .join("")}</div>${postavy.length > 1 ? `<label>Vyrábí <select name="vyrActor">${postavy.map((x) => `<option value="${x.id}" ${x.id === a.id ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select></label>` : `<span class="rup-hint">Vyrábí ${esc(a.name)}</span>`}</div>`;
    const telo = S.cast === "dila" ? await this.dila(S, a, pj) : S.cast === "suroviny" ? await this.suroviny(S, a, pj) : this.bezne(S, a, pj);
    return `<div class="rup-vyroba ${S.detail ? "detail" : ""}" data-cast="${S.cast}">${hlava}${telo}</div>`;
  },

  dvojice: (seznam, detail) => `<div class="rup-vyr-dva"><div class="rup-vyr-seznam">${seznam}</div><div class="rup-vyr-detail">${tl("zpet", {}, "fa-chevron-left", "Zpět na seznam", "rup-vyr-zpet")}${detail}</div></div>`,

  /* --- Běžné věci --- */

  bezne(S, a, pj) {
    const C = H.Crafting;
    const vse = receptyPro(pj).map((r) => ({ r, s: C.status(a, r), umi: C.umi(a, r), tajny: pj && !viditelny(r) }));
    if (!vse.length) return `<p class="rup-hint">Zatím neznáš žádný recept. Objeví se sám, jakmile najdeš suroviny.</p>`;
    const jde = vse.filter((x) => x.s.ok && (pj || x.r.result !== null)).sort((x, y) => Number(y.umi) - Number(x.umi));
    const vybrany = vse.find((x) => x.r.id === S.recept) ?? jde[0] ?? vse[0];
    S.recept = vybrany.r.id;
    const pod = (x) => {
      if (!pj && x.r.result === null) return "jen s PJ";
      if (x.s.ok) return x.umi ? `${pj ? "má" : "máš"} vše` : `${pj ? "má" : "máš"} vše, ale bez cviku`;
      const chybi = x.s.parts.filter((p) => p.have < p.qty).length;
      return chybi ? `chybí ${pocet(chybi, "surovina", "suroviny", "surovin")}` : "chybí vhodné kouzlo";
    };
    const r1 = (x) => radek("recept", { id: x.r.id }, x === vybrany, x.r.name, `${pod(x)}${x.tajny ? ", hráči nevidí" : ""}`, x.s.ok ? (x.umi ? "jde" : "jde pozor") : "", obrazek(C.img(x.r), "fa-flask"), [x.r.name, x.r.cat, ...(x.r.parts ?? []).map((p) => p.name)].join(" "));
    const zbytek = vse.filter((x) => !jde.includes(x));
    const kat = [...new Set(zbytek.map((x) => x.r.cat))];
    const seznam = `${hledani(S, "Hledat věc nebo surovinu")}<h3>${pj ? "Může hned" : "Můžeš hned"} (${jde.length})</h3>${jde.map(r1).join("") || `<p class="rup-hint">Zatím nic. Vyber věc níž a uvidíš, co ${pj ? "postavě" : "ti"} chybí.</p>`}
${kat.map((k) => `<h3>${esc(k)}</h3>${zbytek.filter((x) => x.r.cat === k).map(r1).join("")}`).join("")}`;
    return this.dvojice(seznam, this.beznyDetail(S, a, pj, vybrany));
  },

  beznyDetail(S, a, pj, { r: zaklad, s, umi, tajny }) {
    const C = H.Crafting;
    const vic = jdeVic(zaklad);
    if (!vic) S.kusu = 1;
    const r = nasob(zaklad, S.kusu);
    if (r !== zaklad) s = C.status(a, r);
    const nastroj = maNastroj(a, r);
    const ceka = S.odeslano && S.odeslano.actor === a.id;
    const jenPJ = !pj && r.result === null;
    const hodi = `${esc(C.checkLabel(r))}, SO ${r.dc}`;
    const zabere = /den|dn[íy]/.test(r.time) ? `${esc(r.time)} volna` : esc(r.time);
    const tlacitko = jenPJ
      ? `<p class="rup-hint">Magické předměty vznikají jen po domluvě. Řekni PJ, co chceš vyrobit.</p>`
      : tl("vyrobit", {}, ceka ? "fa-hourglass-half" : "fa-hammer", ceka ? "Hod odeslán, výsledek přijde do chatu" : "Vyrobit a hodit", "rup-primary", s.ok && !ceka ? "" : "disabled") + (tajny ? tl("ukazat", { id: zaklad.id }, "fa-eye", "Ukázat hráčům") : "");
    return `<h2>${obrazek(C.img(r), "fa-flask", "velky")}${esc(zaklad.name)}${r.result?.qty > 1 ? ` <small>${r.result.qty} ks</small>` : ""}</h2>
<dl class="rup-vyr-udaje"><div><dt>Zabere</dt><dd>${zabere}</dd></div><div><dt>Hod</dt><dd>${hodi}</dd></div></dl>
${r.requires ? `<p><strong>Podmínka:</strong> ${esc(r.requires)}</p>` : ""}
${umi ? "" : `<p class="rup-warn"><i class="fa-solid fa-triangle-exclamation"></i> ${esc(a.name)} nemá cvik (zdatnost) s tímhle: ${esc(C.checkLabel(r))}. ${r.check?.tool ? "Hází se jen vlastnost, takže to bude těžší." : "Bonus k hodu bude menší."}</p>`}
${nastroj === false ? `<p class="rup-warn"><i class="fa-solid fa-toolbox"></i> ${esc(a.name)} nemá v batohu nástroj: ${esc(C.checkLabel(r))}. ${pj ? "Domluv se s hráčem, jestli si ho půjčí." : "Domluv se s PJ, od koho si ho půjčíš."}</p>` : ""}
${vic ? `<div class="rup-form"><label>Kolik kusů <select name="vyrKusu">${VOLNO.map(([n, t, v]) => `<option value="${n}" ${n === S.kusu ? "selected" : ""}>${zaklad.result?.qty > 1 ? `${n * zaklad.result.qty} ks` : t} (${v})</option>`).join("")}</select></label></div>` : ""}
<h3>Suroviny</h3>${surovinyHtml(s.parts, pj)}
${C.spellSelect(a, r, S.kouzlo)}
${r.risk ? `<p class="rup-warn"><i class="fa-solid fa-biohazard"></i> ${esc(r.risk.text)} (SO ${r.risk.dc})</p>` : ""}
<div class="rup-vyr-akce">${tlacitko}</div>
<p class="rup-hint">Když hod nevyjde, přijdeš o čas. Když chybí 5 a víc, i o suroviny.${pj ? " Suroviny i výrobek se zapíšou samy." : " Nejdřív se domluv s PJ, že máš na výrobu volno."}</p>
${r.note ? `<p class="rup-hint">${esc(r.note)}</p>` : ""}`;
  },

  /* --- Velká díla --- */

  async dila(S, a, pj) {
    const moje = Dila.rozdelana(a);
    const cizi = pj ? this.actors().filter((x) => x !== a).flatMap((x) => Dila.rozdelana(x)) : [];
    const bezi = [...moje, ...cizi];
    const hotova = Dila.vsechna(a).filter((x) => x.c.status !== "running").sort((x, y) => (y.c.endedAt ?? 0) - (x.c.endedAt ?? 0));
    const plany = Dila.plany(a);
    for (const p of plany) p.recept = await bcApi().recipeOf(p.uuid);
    const kb = (x) => `b/${x.actor.id}/${x.klic}`;
    // Sama se nabídne jen práce zvolené postavy, aby PJ omylem neházel za někoho jiného.
    const klice = [...moje.map(kb), ...plany.map((p) => `p/${p.uuid}`), ...cizi.map(kb), ...hotova.map((x) => `h/${a.id}/${x.klic}`)];
    if (!klice.includes(S.dilo)) S.dilo = klice[0] ?? null;
    if (!S.dilo) return `<p class="rup-hint">Zatím tu není žádný plán. Velká díla, třeba postříbřená zbraň nebo mapa, trvají víc kroků a plán na ně ${pj ? "postava" : "dostaneš"} ve hře${pj ? " dostane od tebe" : ""}.</p>`;
    const r1 = (k, ...z) => radek("dilo", { id: k }, S.dilo === k, ...z);
    const rb = (x) => r1(kb(x), x.c.recipe.name, `${pj ? `${esc(x.actor.name)}, ` : ""}hotovo ${x.c.checks?.hits ?? 0} z ${Dila.soucet(x.c.recipe) || 1}`, "jde", obrazek(x.c.recipe.img, "fa-scroll"));
    const rp = (p) => {
      const n = Dila.chybi(a, p.recept);
      const zna = p.tajny ? Dila.znaji(p.id) : [];
      const pod = p.tajny ? (zna.length ? `${esc(a.name)} ho nezná, umí ho ${esc(zna.join(", "))}` : "nikdo z hráčů ho nezná") : !p.smi ? "zatím neumí" : n ? `chybí ${pocet(n, "věc", "věci", "věcí")}` : "může začít";
      return r1(`p/${p.uuid}`, p.name, pod, !p.tajny && p.smi && !n ? "jde" : "", obrazek(p.img, "fa-scroll"));
    };
    const seznam = [
      moje.length ? `<h3>Rozdělaná</h3>${moje.map(rb).join("")}` : "",
      `<h3>Plány</h3>${plany.filter((p) => !p.tajny).map(rp).join("") || `<p class="rup-hint">Zatím žádný plán.</p>`}`,
      plany.some((p) => p.tajny) ? `<h3><i class="fa-solid fa-eye-slash"></i> Skryté před hráči</h3>${plany.filter((p) => p.tajny).map(rp).join("")}` : "",
      cizi.length ? `<h3>Rozdělaná u ostatních</h3>${cizi.map(rb).join("")}` : "",
      hotova.length ? `<h3>Dokončená</h3>${hotova.map((x) => r1(`h/${a.id}/${x.klic}`, x.c.recipe.name, x.c.status === "succeeded" ? "povedlo se" : "nevyšlo")).join("")}` : ""
    ].join("");
    const [druh, ...zb] = S.dilo.split("/");
    let detail;
    if (druh === "p") {
      const p = plany.find((x) => x.uuid === zb.join("/"));
      detail = await this.planDetail(S, a, pj, p, p.recept);
    } else {
      const x = [...bezi, ...hotova].find((y) => y.actor.id === zb[0] && y.klic === zb[1]);
      detail = await this.diloDetail(x, pj);
    }
    return this.dvojice(seznam, detail);
  },

  /** Skupiny věcí z plánu: každá má jednu nebo víc možností. */
  veci(l, a, pocitat) {
    return l
      .map((g) => (g.options ?? []).map((o) => ({ name: o.name, qty: Number(o.qty ?? o.quantity) || 1, pocita: pocitat && Dila.predmet(o), have: pocitat ? H.itemQty(a, o.name) : 0 })))
      .filter((g) => g.length)
      .map((g) => {
        const jiste = pocitat && g.every((o) => o.pocita); // mince a jiné podmínky neumíme spočítat
        const ok = !jiste || g.some((o) => o.have >= o.qty);
        const pod = !jiste ? "" : `${game.user.isGM ? "má" : "máš"} ${g.map((o) => o.have).join(" / ")}${!ok && kde()[g[0].name] ? `. Kde vzít: ${esc(kde()[g[0].name])}.` : ""}`;
        return `<li class="${jiste ? (ok ? "ok" : "bad") : ""}"><i class="fa-solid ${!pocitat ? "fa-gift" : !jiste ? "fa-circle" : ok ? "fa-check" : "fa-xmark"}"></i><span><strong>${g.map((o) => `${o.qty}× ${esc(o.name)}`).join(" nebo ")}</strong>${pod ? `<small>${pod}</small>` : ""}</span></li>`;
      })
      .join("");
  },
  kroky(recept, hits = -1) {
    let od = 0;
    return `<ol class="rup-vyr-kroky">${(recept.checks?.steps ?? [])
      .map((k) => {
        const n = Number(k.hits) || 1;
        const splneno = hits >= od + n;
        const ted = hits >= 0 && !splneno && hits >= od;
        const zbyva = ted ? od + n - hits : n;
        od += n;
        return `<li class="${splneno ? "ok" : ted ? "ted" : ""}">${esc(Dila.hody(k))}${n > 1 && !splneno ? ` <small>(${ted ? "ještě " : ""}${pocet(zbyva, "úspěch", "úspěchy", "úspěchů")})</small>` : ""}</li>`;
      })
      .join("")}</ol>`;
  },
  jakNaTo(recept) {
    const n = Dila.soucet(recept);
    if (!n) return "Bez hodu, jen čas a suroviny.";
    const f = Math.max(1, Number(recept.checks?.fails) || 1);
    const vic = (recept.checks?.steps ?? []).some((k) => k.options?.length > 1) ? " Když je na výběr víc hodů, vyber, co postavě jde líp." : "";
    return `${n === 1 ? "Potřebuješ 1 úspěch." : `Potřebuješ ${pocet(n, "úspěch", "úspěchy", "úspěchů")}, každý hod je jeden krok.`} Po ${f === 1 ? "prvním nezdaru" : `${f} nezdarech`} dílo selže${{ propadnou: " a suroviny propadnou", cast: " a část surovin propadne", vrati: ", ale suroviny dostaneš zpátky" }[Dila.poNezdaru(recept)] ?? ""}.${vic}`;
  },
  async planDetail(S, a, pj, p, recept) {
    const n = Dila.chybi(a, recept);
    const treba = this.veci(recept.requires ?? [], a, true);
    const vezme = this.veci(recept.costs ?? [], a, true);
    const da = this.veci(recept.results ?? [], a, false);
    const akce = p.smi
      ? tl("zacit", { uuid: p.uuid }, "fa-hammer", "Začít dílo", "rup-primary", n ? "disabled" : "") + (pj && p.vzit ? tl("vzit", { id: p.vzit }, "fa-rotate-left", "Vzít plán zpět") : "")
      : pj
        ? tl("naucit", { id: p.id }, "fa-user-graduate", `Dát plán postavě ${esc(a.name)}`, "rup-primary")
        : `<p class="rup-hint">Tenhle plán ${esc(a.name)} ještě neumí.</p>`;
    return `<h2>${obrazek(p.img, "fa-scroll", "velky")}${esc(p.name)}</h2>${recept.instruction ? `<div class="rup-vyr-popis">${await popis(recept.instruction)}</div>` : ""}
${treba ? `<h3>Musí být po ruce</h3><ul class="rup-vyr-suroviny">${treba}</ul>` : ""}
${vezme ? `<h3>Suroviny</h3><ul class="rup-vyr-suroviny">${vezme}</ul>` : ""}
${(recept.checks?.steps ?? []).length ? `<h3>Postup</h3>${this.kroky(recept)}` : ""}
${da ? `<h3>Vznikne</h3><ul class="rup-vyr-suroviny">${da}</ul>` : ""}
<div class="rup-vyr-akce">${akce}</div><p class="rup-hint">${this.jakNaTo(recept)}${p.smi && vezme ? " Suroviny se odečtou hned na začátku." : ""}</p>`;
  },
  async diloDetail({ c, klic, actor }, pj) {
    const R = c.recipe;
    const max = Dila.soucet(R);
    const hits = c.checks?.hits ?? 0;
    const fails = c.checks?.fails ?? 0;
    const bezi = c.status === "running";
    const krok = Dila.krok(c);
    const maxF = Math.max(1, Number(R.checks?.fails) || 1);
    const data = { actor: actor.id, klic };
    return `<h2>${obrazek(R.img, "fa-scroll", "velky")}${esc(R.name)}</h2><p class="rup-hint">${esc(actor.name)}${bezi ? "" : c.status === "succeeded" ? ", hotovo" : ", nevyšlo"}</p>
${max ? `<dl class="rup-vyr-udaje"><div><dt>Úspěchy</dt><dd>${hits} z ${max}</dd></div><div class="${fails ? "bad" : ""}"><dt>Nezdary</dt><dd>${fails} z ${maxF}</dd></div></dl><h3>Postup</h3>${this.kroky(R, hits)}` : ""}
${bezi ? `<div class="rup-vyr-akce">${krok ? (krok.options ?? []).map((o, i) => tl("krok", { ...data, volba: i }, "fa-dice-d20", `Hodit ${pj ? `za postavu ${esc(actor.name)}` : ""}: ${esc(Dila.hod(o))}`.replace(" :", ":"), "rup-primary")).join("") : tl("krok", data, "fa-check", "Dokončit dílo", "rup-primary")}${tl("vzdat", data, "fa-xmark", "Vzdát to")}</div><p class="rup-hint">${this.jakNaTo(R)}</p>` : `<div class="rup-vyr-akce">${tl("uklidit", data, "fa-broom", "Odstranit ze seznamu")}</div>`}
${bezi && R.instruction ? `<details class="rup-more" data-keep="vyr-${esc(klic)}"><summary>Co se vyrábí</summary><div class="rup-vyr-popis">${await popis(R.instruction)}</div></details>` : ""}`;
  },

  /* --- Suroviny --- */

  async suroviny(S, a, pj) {
    const plany = [];
    if (bcApi()) for (const p of Dila.plany(a)) if (!p.tajny) plany.push({ name: p.name, veci: ((await bcApi().recipeOf(p.uuid)).costs ?? []).flatMap((g) => g.options ?? []).filter(Dila.predmet).map((o) => o.name) });
    const recepty = receptyPro(pj);
    const vlastni = H.Crafting.recipes().flatMap((r) => (r.parts ?? []).map((p) => p.name)).filter((n) => H.itemQty(a, n) > 0);
    const jmena = [...new Set([...recepty.flatMap((r) => (r.parts ?? []).map((p) => p.name)), ...vlastni, ...plany.flatMap((p) => p.veci)])].sort((x, y) => x.localeCompare(y, "cs"));
    const naCo = (n) => [...plany.filter((p) => p.veci.includes(n)), ...recepty.filter((r) => r.parts?.some((p) => p.name === n))].map((r) => r.name);
    const r1 = (n) => {
      const co = naCo(n);
      return `<tr data-hledej="${esc(norm([n, ...co].join(" ")))}"><td><strong>${esc(n)}</strong></td><td class="rup-num">${H.itemQty(a, n)}</td><td>${esc(kde()[n] ?? "zeptej se PJ")}</td><td>${esc(co.slice(0, 3).join(", "))}${co.length > 3 ? ` a ještě ${co.length - 3}` : ""}</td></tr>`;
    };
    const ma = jmena.filter((n) => H.itemQty(a, n) > 0);
    const nema = jmena.filter((n) => !ma.includes(n));
    const tab = (l) => `<table class="rup-table rup-vyr-tab"><thead><tr><th>Surovina</th><th class="rup-num">Kusů</th><th>Kde ji vzít</th><th>K čemu je</th></tr></thead><tbody>${l.map(r1).join("")}</tbody></table>`;
    return `${pj ? this.sberPJ(S, a) : `<div class="rup-vyr-karta"><div><strong>Chceš sbírat?</strong><p>Z poražené nestvůry, nebo den hledání bylin. Hodíš si, až to PJ potvrdí.</p></div>${tl("prosba", {}, "fa-hand", "Říct si PJ o sběr")}</div>`}
${hledani(S, "Hledat surovinu nebo co se z ní vyrábí")}<h3>${pj ? `${esc(a.name)} má` : "Máš"} (${ma.length})</h3>${ma.length ? tab(ma) : `<p class="rup-hint">Zatím žádnou surovinu na výrobu.</p>`}
<h3>Další suroviny</h3>${tab(nema)}`;
  },
  sberPJ(S, a) {
    const l = H.harvestList();
    const t = H.Harvest.targetToken();
    const h = t?.actor ? H.Harvest.guess(t.actor) : null;
    const uz = t?.getFlag("world", "rupHarvested");
    const co = !t ? "Najeď na tělo nestvůry na mapě a zmáčkni T. Druh i obtížnost se poznají samy." : uz ? `${esc(t.name)}: odsud už se suroviny sebraly.` : h ? `Označeno: ${esc(t.name)} (${esc(h.parts.map((p) => p.name).join(", "))}).` : `${esc(t.name)}: nic použitelného z toho nejde získat.`;
    return `<div class="rup-vyr-karta"><div><strong>Sběr z nestvůry</strong><p>${co} Hodí ${esc(a.name)}.</p></div>${tl("sberToken", {}, "fa-skull", "Sebrat suroviny", "rup-primary", t && h && !uz ? "" : "disabled")}</div>
<details class="rup-more" data-keep="vyr-sber"><summary>Byliny a jiný sběr bez označené nestvůry</summary><div class="rup-form"><label>Co se sbírá <select name="vyrSber">${l.map((x) => `<option value="${x.id}" ${x.id === S.sber ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select></label>
<label>Obtížnost <select name="vyrSberCr">${[["1", "SO 12 (byliny, slabá nestvůra)"], ["4", "SO 15 (nebezpečnost 3 až 6)"], ["8", "SO 18 (nebezpečnost 7 a víc)"]].map(([v, x]) => `<option value="${v}" ${v === S.sberCr ? "selected" : ""}>${x}</option>`).join("")}</select></label>${tl("sber", {}, "fa-leaf", "Hodit na sběr")}</div></details>`;
  },

  /* --- Ovládání --- */

  bind(el, S, prekresli) {
    const na = (n, f) => el.querySelector(`select[name="${n}"]`)?.addEventListener("change", (ev) => f(ev.target.value));
    na("vyrActor", (v) => {
      Object.assign(S, { actor: v, kouzlo: null, dilo: null });
      prekresli();
    });
    na("vyrKusu", (v) => {
      S.kusu = Number(v) || 1;
      prekresli();
    });
    na("vyrSber", (v) => (S.sber = v));
    na("vyrSberCr", (v) => (S.sberCr = v));
    const hl = el.querySelector('input[name="vyrHledat"]');
    if (hl) {
      hl.addEventListener("input", () => {
        S.hledat = hl.value;
        this.filtruj(el, S.hledat);
      });
      hl.addEventListener("keydown", (ev) => ev.key === "Enter" && ev.preventDefault());
      this.filtruj(el, S.hledat);
    }
    const k = el.querySelector('select[name="craftSpell"]');
    if (k) {
      S.kouzlo = k.value;
      k.addEventListener("change", () => (S.kouzlo = k.value));
    }
  },

  /** Schová, co neodpovídá hledání, i s nadpisem prázdné skupiny. Bez překreslení, aby pole neztratilo kurzor. */
  filtruj(el, text) {
    const slova = norm(text).split(/\s+/).filter(Boolean);
    for (const x of el.querySelectorAll(".rup-vyroba [data-hledej]")) x.hidden = !slova.every((w) => x.dataset.hledej.includes(w));
    for (const h of el.querySelectorAll(".rup-vyr-seznam h3")) {
      let n = h.nextElementSibling, vidi = !slova.length;
      for (; n && n.tagName !== "H3"; n = n.nextElementSibling) vidi ||= !!n.dataset.hledej && !n.hidden;
      h.hidden = !vidi;
    }
  },

  /** Vrací true, když se má okno překreslit od začátku stránky. */
  async action(S, t, prekresli) {
    const d = t.dataset;
    const a = this.actor(S);
    switch (d.do) {
      case "cast":
        Object.assign(S, { cast: d.id, detail: false, hledat: "" });
        break;
      case "zpet":
        S.detail = false;
        break;
      case "recept":
        if (S.recept !== d.id) Object.assign(S, { kouzlo: null, kusu: 1 });
        Object.assign(S, { recept: d.id, detail: true });
        break;
      case "dilo":
        Object.assign(S, { dilo: d.id, detail: true });
        break;
      case "vyrobit": {
        const zaklad = H.Crafting.recipes().find((x) => x.id === S.recept);
        const r = zaklad && nasob(zaklad, S.kusu);
        t.disabled = true;
        if (a && r && (await H.Crafting.craft(a, r, { spellId: S.kouzlo })) === "odeslano") {
          const o = (S.odeslano = { actor: a.id });
          // Kdyby odpověď nedorazila (PJ zrovna vypadl), tlačítko se samo odemkne.
          setTimeout(() => S.odeslano === o && ((S.odeslano = null), prekresli()), 20000);
        }
        break;
      }
      case "ukazat":
        await denik()?.setFlag("world", "odhaleneRecepty", [...new Set([...odhalene(), d.id])]);
        await H.Crafting.render?.(denik());
        ui.notifications.info("Hráči recept teď uvidí ve Výrobě.");
        break;
      case "zacit": {
        t.disabled = true;
        const v = await bcApi().craft(a.uuid, d.uuid, { time: "interaction" });
        const id = v?.crafting?.id;
        if (id) S.dilo = `b/${a.id}/${id.replace(/\./g, "-")}`;
        break;
      }
      case "krok": {
        const kdo = game.actors.get(d.actor);
        const hrac = game.user.isGM && Dila.hrac(kdo);
        // Dva hody najednou by si přepsaly postup, proto se PJ u přítomného hráče nejdřív zeptáme.
        if (hrac && !(await foundry.applications.api.DialogV2.confirm({ window: { title: "Hodit místo hráče?" }, content: `<p>${esc(hrac.name)} je ve hře a může si hodit v okně Výroba. Opravdu hodit místo něj? Nesmíte házet oba najednou.</p>`, yes: { label: "Ano, hodit" }, no: { label: "Ne, nechat na hráči", default: true }, rejectClose: false }))) break;
        t.disabled = true;
        const v = await Dila.hodit(kdo, d.klic, d.volba);
        if (v?.crafting && v.crafting.status !== "running") {
          S.dilo = `h/${d.actor}/${d.klic}`;
          S.actor = d.actor;
        }
        break;
      }
      case "vzdat": {
        const ano = await foundry.applications.api.DialogV2.confirm({ window: { title: "Vzdát dílo?" }, content: "<p>Dosavadní práce i všechny použité suroviny propadnou. Opravdu to vzdát?</p>", yes: { label: "Ano, vzdát" }, no: { label: "Ne, pokračovat", default: true }, rejectClose: false });
        if (ano) await this.smaz(d);
        break;
      }
      case "uklidit":
        await this.smaz(d);
        break;
      case "naucit": {
        const i = game.items.get(d.id);
        const data = i.toObject();
        delete data._id;
        foundry.utils.setProperty(data, "_stats.duplicateSource", i.uuid);
        const [novy] = (await a.createEmbeddedDocuments("Item", [data])) ?? [];
        if (novy) {
          S.dilo = `p/${novy.uuid}`;
          ui.notifications.info(`${a.name} teď umí plán ${i.name}.`);
        }
        break;
      }
      case "vzit": {
        const i = a.items.get(d.id);
        const vzor = game.items.find((x) => jePlan(x) && puvod(i).includes(x.uuid)) ?? game.items.find((x) => jePlan(x) && x.name === i.name);
        await i.delete();
        S.dilo = vzor ? `p/${vzor.uuid}` : null;
        ui.notifications.info(`${a.name} už plán ${i.name} neumí.`);
        break;
      }
      case "sberToken":
        await H.Harvest.fromToken(a, H.Harvest.targetToken());
        break;
      case "sber": {
        const h = H.harvestList().find((x) => x.id === S.sber) ?? H.harvestList()[0];
        await H.Harvest.run(a, h, Number(S.sberCr) || 1);
        break;
      }
      case "prosba":
        t.disabled = true;
        await ChatMessage.create({
          speaker: ChatMessage.getSpeaker({ actor: a }),
          whisper: game.users.filter((u) => u.isGM).map((u) => u.id),
          content: card({ kind: "harvest", icon: "fa-leaf", title: "Prosba o sběr surovin", body: `<p>${esc(a.name)} chce sbírat suroviny.</p>`, buttons: [{ label: "Otevřít sběr", icon: "fa-leaf", action: "sber", arg: a.id }] })
        });
        ui.notifications.info("PJ dostal tvoji prosbu.");
        break;
    }
    return ["cast", "recept", "dilo", "zpet"].includes(d.do);
  },
  async smaz({ actor, klic }) {
    const a = game.actors.get(actor);
    const cesta = `flags.${BC}.crafting`;
    const Smazani = foundry.data?.operators?.ForcedDeletion;
    await a.update(Smazani ? { [`${cesta}.${klic}`]: new Smazani() } : { [`${cesta}.-=${klic}`]: null });
  }
};

/** Otevře výrobu u dané postavy (tlačítko v kartě od hráče). */
CARD_ACTIONS.sber = (actorId) => H.otevriPJ({ actor: actorId, cast: "suroviny", detail: false });

/** Změna v batohu, rozdělaném díle nebo označení nestvůry se hned ukáže. */
export function hlidejVyrobu(okna) {
  let cas = null;
  const obnov = (actor) => {
    if (actor && actor.type !== "character") return;
    clearTimeout(cas);
    cas = setTimeout(() => {
      for (const o of okna()) if (o?.rendered && !o.vyrabi) o.render();
    }, 150);
  };
  for (const h of ["createItem", "updateItem", "deleteItem"]) Hooks.on(h, (i) => i.parent?.documentName === "Actor" ? obnov(i.parent) : i.parent ? null : obnov());
  // Nový recept nebo poznaná surovina se hned ukáže i hráčům.
  Hooks.on("updateJournalEntry", (j) => j.getFlag("world", "rupRole") === "recipes" && obnov());
  // Jen nová věc v batohu; samotná změna počtu kusů nic neodemyká.
  Hooks.on("createItem", (i) => {
    if (!game.users.activeGM?.isSelf) return;
    rada = rada.then(() => novaSurovina(i)).catch((e) => console.error(MOD, e));
  });
  Hooks.on("updateActor", (a, zmeny) => zmeny?.flags?.[BC] && obnov(a));
  for (const h of ["controlToken", "targetToken"]) Hooks.on(h, () => game.user?.isGM && obnov());
}

