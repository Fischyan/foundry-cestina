// Říše upíra – hod celé družiny: PJ vybere dovednost nebo záchranu, hráčům přijde tlačítko a PJ uvidí, zda uspěla aspoň polovina.
// Stojí na žádosti o hod z dnd5e (zpráva typu „request“). SO je jen v kartě pro PJ, do žádosti se nezapisuje.
import { zapnuto } from "./funkce.js";
import { pridej, naAkci } from "./mista.js";
import { card, CARD_ACTIONS, MOD } from "./ui.js";

const ID = "hodDruziny";
const ID_OPAR = "oparDruziny";
const VLAJKA = "druzinaHod";
let D;

/** Kdy se proti Oparu hází. Stejné SO a denní strop jako makro Kontaminace a Opar. */
const OPAR = {
  dotek: { popis: "Dotek nebo výbuch deleria", so: 12, strop: 1 },
  husty: { popis: "Hustý opar", so: 15, strop: 2 },
  spanek: { popis: "Spánek v Oparu", so: 12, strop: 1 }
};

const esc = (s) => D.esc(s);
const proPJ = () => ChatMessage.getWhisperRecipients("GM").map((u) => u.id ?? u);

/** "s:ste" = dovednost, "z:con" = záchrana. */
export function rozeber(co) {
  const [druh, klic] = String(co ?? "").split(":");
  if (druh === "s" && CONFIG.DND5E.skills[klic]) return { handler: "skill", data: { skill: klic }, nazev: CONFIG.DND5E.skills[klic].label };
  if (druh === "z" && CONFIG.DND5E.abilities[klic]) return { handler: "save", data: { ability: klic }, nazev: `Záchrana: ${CONFIG.DND5E.abilities[klic].label}` };
  return null;
}

/** Hody zapsané v textu scény, třeba [[/check skill=ste dc=13]] nebo [[/save dex 15]]. */
export function hodyZeSceny(html) {
  const nasel = new Map();
  for (const [, prikaz, zbytek] of String(html ?? "").matchAll(/\[\[\/(check|skill|save)\s+([^\]]+)\]\]/gi)) {
    const slova = zbytek.replace(/&nbsp;/g, " ").trim().split(/\s+/).map((x) => x.replace(/^(skill|ability)=/i, ""));
    const so = Number(slova.find((x) => /^(dc=)?\d+$/i.test(x))?.replace(/dc=/i, ""));
    const seznam = prikaz.toLowerCase() === "save" ? CONFIG.DND5E.abilities : CONFIG.DND5E.skills;
    const klic = slova.flatMap((x) => x.split(/[|/]/)).find((x) => x in seznam);
    if (klic && so) nasel.set(`${prikaz.toLowerCase() === "save" ? "z" : "s"}:${klic}|${so}`, true);
  }
  return [...nasel.keys()].slice(0, 6).map((k) => { const [co, so] = k.split("|"); return { co, so: Number(so) }; });
}

function textSceny() {
  try {
    const prep = D.Stul.prep();
    if (!prep) return "";
    const ted = D.Stul.progress(prep).g.ted;
    return prep.pages.get(ted)?.text?.content ?? "";
  } catch {
    return "";
  }
}

const seznam = (o, predpona) => Object.entries(o).map(([k, v]) => [`${predpona}:${k}`, v.label]).sort((a, b) => a[1].localeCompare(b[1], "cs"))
  .map(([k, l]) => `<option value="${k}"${k === "s:ste" ? " selected" : ""}>${esc(l)}</option>`).join("");

function formular() {
  const rychle = hodyZeSceny(textSceny()).map((h) => {
    const r = rozeber(h.co);
    return `<button type="button" class="rup-inline" data-action="misto" data-do="dhHod" data-arg="${h.co}|${h.so}"><i class="fa-solid fa-dice-d20"></i> ${esc(r.nazev)}, SO ${h.so}</button>`;
  }).join("");
  const opar = zapnuto(ID_OPAR)
    ? `<div class="rup-form"><label>Opar <select name="dhOpar">${Object.entries(OPAR).map(([k, v]) => `<option value="${k}">${v.popis} (SO ${v.so})</option>`).join("")}</select></label>
<label><input type="checkbox" name="dhVyhoda"> Mají výhodu</label></div>
<div class="rup-buttons"><button type="button" data-action="misto" data-do="dhOpar"><i class="fa-solid fa-smog"></i> Záchrana proti Oparu</button></div>` : "";
  return `<details class="rup-more" data-keep="druzina-hod"${rychle ? " open" : ""}><summary><i class="fa-solid fa-users"></i> Hod celé družiny</summary><div data-dh>
${rychle ? `<p class="rup-hint">Z téhle scény:</p><div class="rup-buttons">${rychle}</div>` : ""}
<div class="rup-form"><label>Hod <select name="dhCo"><optgroup label="Dovednosti">${seznam(CONFIG.DND5E.skills, "s")}</optgroup><optgroup label="Záchrany">${seznam(CONFIG.DND5E.abilities, "z")}</optgroup></select></label>
<label>SO <input type="number" name="dhSo" value="13" min="1" max="40" style="width:4em"></label></div>
<div class="rup-buttons"><button type="button" class="rup-primary" data-action="misto" data-do="dhHod"><i class="fa-solid fa-dice-d20"></i> Poslat hráčům</button></div>
${opar}<p class="rup-hint">SO hráči neuvidí. Za toho, kdo tu není, klikni na jeho kostku v chatu sám.</p></div></details>`;
}

/** Pošle hráčům tlačítka a sobě kartu s výsledky. */
async function poslat({ co, so, opar = null, vyhoda = false }) {
  const r = rozeber(co);
  const lide = D.partyActors();
  if (!r) return ui.notifications.warn("Tenhle hod neznám.");
  if (!(so >= 1)) return ui.notifications.warn("Napiš SO.");
  if (!lide.length) return ui.notifications.warn("Ve hře není žádná postava hráče.");
  const nazev = opar ? "Záchrana proti Oparu" : r.nazev;
  const Zprava = ChatMessage.implementation;
  const zadost = await Zprava.create({
    type: "request",
    flavor: `Hod celé družiny: ${nazev}`,
    speaker: { alias: "Říše upíra" },
    system: {
      button: { icon: "fa-solid fa-dice-d20", label: `Hodit: ${nazev}` },
      data: { ...r.data, ...(vyhoda ? { advantage: true } : {}) },
      handler: r.handler,
      targets: lide.map((a) => ({ actor: a.uuid }))
    }
  });
  if (!zadost) return;
  const stav = { zadost: zadost.id, nazev, so, opar, zapsano: {} };
  await Zprava.create({ whisper: proPJ(), speaker: { alias: "Říše upíra" }, content: kartaPJ(stav, zadost), flags: { [MOD]: { [VLAJKA]: stav } } });
}

/** Výsledky jednotlivých postav ze žádosti. ok = null, dokud nehodila. */
function vysledky(stav, zadost) {
  return (zadost?.system?.targets ?? []).map((t) => {
    const a = fromUuidSync(t.actor);
    const hod = (typeof t.result === "string" ? game.messages.get(t.result) : t.result)?.rolls?.[0];
    const celkem = Number.isFinite(hod?.total) ? hod.total : null;
    return { id: a?.id, jmeno: a?.name ?? "?", celkem, ok: celkem === null ? null : celkem >= stav.so };
  });
}

/** Skupina uspěje, když uspěje aspoň polovina. null = ještě není rozhodnuto. */
export function skupina(vys) {
  const ano = vys.filter((v) => v.ok).length, ne = vys.filter((v) => v.ok === false).length, treba = vys.length / 2;
  if (vys.length && ano >= treba) return true;
  return ne > vys.length - treba ? false : null;
}

function kartaPJ(stav, zadost) {
  const vys = vysledky(stav, zadost);
  const radky = vys.map((v) => `<li><strong>${esc(v.jmeno)}</strong>: ${v.celkem === null ? "ještě nehodil" : `${v.celkem}, ${v.ok ? "uspěl" : "neuspěl"}`}${stav.zapsano[v.id] ? ` · ${esc(stav.zapsano[v.id])}` : ""}</li>`).join("");
  const s = skupina(vys), hotovo = vys.every((v) => v.ok !== null);
  const buttons = [];
  let zaver;
  if (stav.opar) {
    const zbyva = vys.filter((v) => v.ok === false && !stav.zapsano[v.id]);
    zaver = zbyva.length ? "Kdo neuspěl, dostane stupeň kontaminace, až to potvrdíš." : hotovo ? "Hotovo." : "Čeká se na hody.";
    for (const v of zbyva) buttons.push({ label: `Zapsat stupeň: ${v.jmeno}`, icon: "fa-biohazard", action: "dhStupen", arg: v.id });
    for (const v of zbyva) buttons.push({ label: `Nezapisovat: ${v.jmeno}`, icon: "fa-xmark", action: "dhNic", arg: v.id });
  } else zaver = s === null ? "Čeká se na hody." : `<strong>${s ? "Družina uspěla" : "Družina neuspěla"}</strong> (${vys.filter((v) => v.ok).length} z ${vys.length})${hotovo ? "" : ", další hody už na tom nic nezmění"}.`;
  return card({ title: stav.nazev, icon: stav.opar ? "fa-smog" : "fa-users", kind: "auto", sub: `SO ${stav.so}, jen pro tebe`, body: `<ul>${radky}</ul><p>${zaver}</p>`, buttons });
}

// Karta se přepisuje postupně, aby si dva hody ve stejnou chvíli výsledek nepřepsaly.
let fronta = Promise.resolve();
const poRade = (fn) => (fronta = fronta.then(fn).catch((e) => {
  console.error(MOD, "Hod družiny:", e);
  ui.notifications.error("Hod družiny se nezapsal, dořeš ho rukou.");
}));

const najdiKartu = (zadostId) => [...game.messages].findLast((m) => m.getFlag?.(MOD, VLAJKA)?.zadost === zadostId);
async function prekresli(karta, zapsano = null) {
  const stav = foundry.utils.deepClone(karta.getFlag(MOD, VLAJKA));
  stav.zapsano ??= {};
  if (zapsano) Object.assign(stav.zapsano, zapsano);
  await karta.update({ content: kartaPJ(stav, game.messages.get(stav.zadost)), flags: { [MOD]: { [VLAJKA]: stav } } });
}

/**
 * Zápis stupně dělá společná část makra „Kontaminace a Opar“ (vlajky, účinek na kartě, denní strop, mutace),
 * takže pravidla i texty zůstávají na jednom místě ve hře.
 */
async function zMakra() {
  const makro = game.macros.find((m) => m.name.includes("Kontaminace a Opar"));
  const konec = makro?.command.search(/^\/\* Makro /m) ?? -1;
  const spolecne = konec > 0 ? makro.command.slice(0, konec) : "";
  if (!/async function zmenKontaminaci\(/.test(spolecne) || !/const STUPNE\b/.test(spolecne)) return null;
  const Asynchronni = Object.getPrototypeOf(async function () {}).constructor;
  return new Asynchronni(`${spolecne}\nreturn { zmenKontaminaci, STUPNE };`)();
}

async function zapisStupen(actorId, karta) {
  const stav = karta.getFlag(MOD, VLAJKA);
  const a = game.actors.get(actorId);
  if (!stav?.opar || !a || stav.zapsano?.[actorId]) return;
  const m = await zMakra();
  if (!m) return ui.notifications.warn("Makro „Kontaminace a Opar“ tu není nebo je jiné. Zapiš stupeň přímo v něm.");
  const typ = OPAR[stav.opar];
  const z = await m.zmenKontaminaci(a, 1, { strop: typ.strop });
  await prekresli(karta, { [actorId]: z.strop ? "dnes už to horší nebude" : `zapsáno ${z.po}/6` });
  if (z.strop) return;
  const s = m.STUPNE[z.po] ?? {};
  const Zprava = ChatMessage.implementation;
  await Zprava.create({ speaker: { alias: "Říše upíra" }, content: card({ title: typ.popis, icon: "fa-biohazard", kind: "auto", body: `<p><strong>${esc(a.name)}</strong>: <em>${esc(s.znak)}</em> Kontaminace ${z.po}/6. ${esc(s.co)}</p>` }) });
  if (z.mutace || z.po === 6) {
    await Zprava.create({ whisper: proPJ(), speaker: { alias: "Říše upíra" }, content: card({
      title: "Kontaminace: jen pro tebe", icon: "fa-biohazard", kind: "auto",
      body: `${z.mutace ? `<p><strong>${esc(a.name)}</strong> může dostat mutaci: ${esc(z.mutace)} Je to nabídka, do scény se hodit nemusí.</p>` : ""}${z.po === 6 ? `<p><strong>${esc(a.name)}</strong> se mění. Do příštího svítání jde zachránit očištěním.</p>` : ""}` }) });
  }
}

export function initDruzinaHod(deps) {
  D = deps;
  pridej("sezeniDole", ID, () => formular(), 20);

  naAkci("dhHod", async (_panel, el) => {
    const f = el.closest("[data-dh]");
    const [co, so] = el.dataset.arg ? el.dataset.arg.split("|") : [f.querySelector('[name="dhCo"]').value, f.querySelector('[name="dhSo"]').value];
    await poslat({ co, so: Number(so) });
    return false;
  });
  naAkci("dhOpar", async (_panel, el) => {
    const f = el.closest("[data-dh]");
    const opar = f.querySelector('[name="dhOpar"]').value;
    await poslat({ co: "z:con", so: OPAR[opar].so, opar, vyhoda: f.querySelector('[name="dhVyhoda"]').checked });
    return false;
  });
  CARD_ACTIONS.dhStupen = (id, karta) => poRade(() => zapisStupen(id, karta));
  CARD_ACTIONS.dhNic = (id, karta) => poRade(() => prekresli(karta, { [id]: "nezapsáno" }));

  Hooks.on("updateChatMessage", (zadost, zmena) => {
    if (zadost.type !== "request" || !game.users.activeGM?.isSelf || !foundry.utils.hasProperty(foundry.utils.expandObject(zmena), "system.targets")) return;
    if (!najdiKartu(zadost.id)) return;
    poRade(() => { const karta = najdiKartu(zadost.id); return karta && prekresli(karta); });
  });
}
