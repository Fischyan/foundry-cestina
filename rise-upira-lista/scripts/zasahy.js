/**
 * Společné akce, které opravdu něco udělají: Odpoutání, Pomoc, Strčit nebo chytit, Skrývání.
 * Hráč mění jen svou postavu. Všechno na cizích figurkách dělá hlavní PJ, který si žádost napřed sám ověří.
 */
import { mrizka, mezera, uSebe, poli, vetsiO, volnaCesta, stred, kamOdstrcit } from "./zemepis.js";

const ID = "rise-upira-lista";
const SOKET = `module.${ID}`;
const CEKANI = 8000;
export const bezpecne = text => foundry.utils.escapeHTML(String(text ?? ""));

export function akceZaridi() {
  try { return game.settings.get(ID, "akceZaridi") !== false; } catch { return false; }
}

/* ------------------------------ společné ------------------------------ */

const NEZNAMA = "Neznámá bytost";
/** Jméno, které smí vidět hráč. Stejné pravidlo má pořadí boje v PJ panelu. */
export function jmenoProHrace(figurka) {
  if (figurka.actor?.hasPlayerOwner || [30, 50].includes(figurka.displayName)) return figurka.name;
  return NEZNAMA;
}

const SMERY = ["vpravo", "vpravo dole", "dole", "vlevo dole", "vlevo", "vlevo nahoře", "nahoře", "vpravo nahoře"];
function kdeStoji(od, figurka) {
  const a = stred(od), b = stred(figurka);
  return SMERY[(Math.round(Math.atan2(b.y - a.y, b.x - a.x) / (Math.PI / 4)) + 8) % 8];
}
/** Popisky do výběru. Stejná jména rozliší směr, stejný směr vzdálenost a pak pořadí. */
export function popisky(od, figurky) {
  const jmena = figurky.map(jmenoProHrace), kolik = (pole, x) => pole.filter(y => y === x).length;
  const smery = figurky.map((f, i) => (kolik(jmena, jmena[i]) > 1 ? `${jmena[i]} (${kdeStoji(od, f)}` : jmena[i]));
  const daleko = figurky.map((f, i) => {
    if (smery[i] === jmena[i]) return jmena[i];
    if (kolik(smery, smery[i]) < 2) return `${smery[i]})`;
    const { krok, stopy } = mrizka(od.parent), m = (Math.floor(mezera(od, f)) + 1) * krok * (stopy ? 0.3 : 1);
    return `${smery[i]}, ${String(Math.round(m * 10) / 10).replace(".", ",")} m)`;
  });
  return daleko.map((d, i) => (kolik(daleko, d) > 1 ? `${d.slice(0, -1)}, ${daleko.slice(0, i + 1).filter(y => y === d).length}.)` : d));
}

const souboj = figurka => {
  const boje = game.combats ? [...game.combats] : [game.combat].filter(Boolean);
  return boje.find(b => b.started && [...b.combatants].some(c => (c.token?.id ?? c.tokenId) === figurka.id)) ?? null;
};
const jeNaRade = (boj, figurka) => (boj?.combatant?.token?.id ?? boj?.combatant?.tokenId) === figurka.id;

export const bezvladny = postava => ["dead", "unconscious", "paralyzed", "petrified", "stunned", "incapacitated"].some(s => postava?.statuses?.has(s));

/** SO strčení a chycení: 8 + Síla + zdatnost, mnich smí použít Obratnost. */
export function soStrceni(postava) {
  const oprava = v => postava.system.abilities?.[v]?.mod ?? 0;
  const mnich = [...(postava.items ?? [])].some(p => p.system?.identifier === "martial-arts");
  return 8 + Math.max(oprava("str"), mnich ? oprava("dex") : -99) + (postava.system.attributes?.prof ?? 0);
}

export const karta = (ikona, nadpis, telo) => `<div class="ru-akce-zprava"><h4><i class="fa-solid ${ikona}"></i> ${nadpis}</h4>${telo}</div>`;
const tlacitka = seznam => `<div class="ru-karta-tlacitka">${seznam.map(([akce, popis, ikona]) =>
  `<button type="button" data-ru-lista="${akce}"><i class="fa-solid ${ikona}"></i> ${popis}</button>`).join("")}</div>`;

export const zprava = (figurka, content, navic = {}) => ChatMessage.implementation.create({
  speaker: ChatMessage.implementation.getSpeaker({ actor: figurka.actor, token: figurka }), content, ...navic
});
export const proPJ = () => game.users.filter(u => u.isGM).map(u => u.id);
const majitele = postava => game.users.filter(u => !u.isGM && postava.testUserPermission(u, "OWNER")).map(u => u.id);

/** Účinky, které založila lišta. */
const nase = (postava, druhy) => [...(postava?.effects ?? [])].filter(u => druhy.includes(u.flags?.[ID]?.druh));
async function uklid(postava, druhy) {
  const ids = nase(postava, druhy).map(u => u.id);
  if (ids.length) await postava.deleteEmbeddedDocuments("ActiveEffect", ids);
}

function dataUcinku(druh, { name, img, description, expiry, puvod, changes = [], statuses = [], flags = {} }) {
  const data = {
    name, img, description, disabled: false, transfer: false, statuses, origin: puvod,
    system: { changes }, duration: { value: null, units: "seconds", expiry }, flags: { [ID]: { druh, ...flags } }
  };
  const start = ActiveEffect.implementation?.getEffectStart?.();
  if (start) data.start = start;
  return data;
}

/* ------------------------------ hráč ------------------------------ */

const cekajici = new Map();

/** Pošle žádost hlavnímu PJ a počká na odpověď: {ok, text}. */
export function pozadej(typ, data) {
  if (!game.users.activeGM) return Promise.resolve({ ok: false, text: "PJ není ve hře, tuhle akci teď nemá kdo provést." });
  if (game.users.activeGM.isSelf) return prijmiZadost({ typ, ...data }, game.user);
  const cislo = foundry.utils.randomID();
  return new Promise(hotovo => {
    const casovac = setTimeout(() => { cekajici.delete(cislo); hotovo({ ok: false, text: "PJ neodpověděl. Zkus to znovu, nebo mu to řekni." }); }, CEKANI);
    cekajici.set(cislo, odpoved => { clearTimeout(casovac); cekajici.delete(cislo); hotovo(odpoved); });
    game.socket.emit(SOKET, { typ, cislo, ...data });
  });
}

export const okno = moznosti => foundry.applications.api.DialogV2.wait({ rejectClose: false, position: { width: 380 }, ...moznosti });
export const moznosti = (seznam, vybrano) => seznam.map(([hodnota, popis]) =>
  `<option value="${bezpecne(hodnota)}"${hodnota === vybrano ? " selected" : ""}>${bezpecne(popis)}</option>`).join("");

const pritomne = figurka => [...figurka.parent.tokens].filter(t =>
  t.id !== figurka.id && t.actor && !["group", "vehicle", "encounter"].includes(t.actor.type) && !t.hidden && !t.actor.statuses?.has("dead"));
export const viditelne = figurka => pritomne(figurka).filter(t => t.object?.isVisible !== false);
export const spojenec = (a, b) => (b.actor?.hasPlayerOwner && a.actor?.hasPlayerOwner) || (a.disposition === b.disposition && b.disposition !== 0);

async function odpoutani(figurka) {
  const postava = figurka.actor, boj = souboj(figurka);
  if (!boj) return void ui.notifications.info("Mimo boj se odpoutávat nemusíš, pohybuj se volně.");
  if (!jeNaRade(boj, figurka)) return void ui.notifications.warn("Odpoutat se můžeš jen ve svém tahu.");
  await uklid(postava, ["odpoutani"]);
  await postava.createEmbeddedDocuments("ActiveEffect", [dataUcinku("odpoutani", {
    name: "Odpoutání", img: "systems/dnd5e/icons/svg/action/disengage.svg", expiry: "turnEnd", puvod: postava.uuid, statuses: ["disengage"],
    description: "<p>Do konce tahu tvůj pohyb nevyvolá příležitostné útoky.</p>"
  })]);
  await zprava(figurka, karta("fa-person-walking-arrow-right", "Odpoutání", "<p>Do konce tahu jeho pohyb nevyvolá příležitostné útoky.</p>"));
  return true;
}

async function pomoc(figurka) {
  const postava = figurka.actor;
  const okolo = viditelne(figurka);
  const blizko = poli(figurka.parent, 9);
  // Družinu nabídnout i ve tmě: hráč o kamarádovi vedle sebe ví. Ostatní jen když je vidí, jinak by výběr prozradil skryté.
  const pratele = pritomne(figurka).filter(t => (t.actor.hasPlayerOwner || okolo.includes(t)) && spojenec(figurka, t) && mezera(figurka, t) < blizko);
  if (!pratele.length) return void ui.notifications.info("Do 9 metrů od tebe není žádný spojenec.");
  const nepratele = souboj(figurka) ? okolo.filter(t => !spojenec(figurka, t) && uSebe(figurka, t)) : [];
  const dovednosti = Object.entries(postava.system.skills ?? {}).filter(([, d]) => d.value > 0)
    .map(([klic]) => [`d:${klic}`, CONFIG.DND5E.skills[klic]?.label ?? klic]).sort((a, b) => a[1].localeCompare(b[1], "cs"));
  if (!nepratele.length && !dovednosti.length) return void ui.notifications.info("Pomoct s útokem jde jen proti nepříteli, u kterého stojíš.");
  const popisNepratel = popisky(figurka, nepratele), popisPratel = popisky(figurka, pratele);
  const oznaceny = [...game.user.targets].map(t => t.document?.uuid ?? t.uuid);
  const volba = await okno({
    window: { title: "Pomoc", icon: "fa-solid fa-handshake-angle" },
    content: `<div class="form-group"><label>Komu pomůžeš</label><select name="komu">${moznosti(pratele.map((t, i) => [t.uuid, popisPratel[i]]), pratele.find(t => oznaceny.includes(t.uuid))?.uuid)}</select></div>
<div class="form-group"><label>S čím</label><select name="cim">
${nepratele.length ? `<optgroup label="Útok na nepřítele u tebe">${moznosti(nepratele.map((t, i) => [`u:${t.uuid}`, popisNepratel[i]]))}</optgroup>` : ""}
${dovednosti.length ? `<optgroup label="Ověření, které sám umíš">${moznosti(dovednosti)}</optgroup>` : ""}</select></div>
<p class="hint">Dostane výhodu na jeden takový hod. Platí do začátku tvého dalšího tahu.</p>`,
    buttons: [
      { action: "ano", label: "Pomoct", icon: "fa-solid fa-check", default: true, callback: (_u, tlacitko) => ({ komu: tlacitko.form.elements.komu.value, cim: tlacitko.form.elements.cim.value }) },
      { action: "ne", label: "Zrušit", icon: "fa-solid fa-xmark" }
    ]
  });
  if (!volba?.komu || !volba.cim) return;
  return vyrid(await pozadej("pomoc", { kdo: figurka.uuid, ...volba }));
}

async function strceni(figurka) {
  const okolo = viditelne(figurka).filter(t => uSebe(figurka, t))
    .sort((a, b) => Number(spojenec(figurka, a)) - Number(spojenec(figurka, b)));
  if (!okolo.length) return void ui.notifications.info("Vedle tebe nikdo nestojí. Strčit nebo chytit jde jen sousední cíl.");
  const oznaceny = [...game.user.targets].map(t => t.document?.uuid ?? t.uuid);
  const popis = popisky(figurka, okolo);
  const tl = (action, label, icon) => ({ action, label, icon, callback: (_u, tlacitko) => ({ jak: action, cil: tlacitko.form.elements.cil.value }) });
  const volba = await okno({
    window: { title: "Strčit nebo chytit", icon: "fa-solid fa-hand-fist" },
    content: `<div class="form-group"><label>Koho</label><select name="cil">${moznosti(okolo.map((t, i) => [t.uuid, popis[i]]), okolo.find(t => oznaceny.includes(t.uuid))?.uuid)}</select></div>
<p class="hint">Cíl hází záchranu proti SO ${soStrceni(figurka.actor)}. Smí být nejvýš o jednu velikost větší než ty. K chycení potřebuješ volnou ruku.</p>`,
    buttons: [{ ...tl("srazit", "Srazit na zem", "fa-solid fa-person-falling"), default: true }, tl("odstrcit", "Odstrčit o 1,5 m", "fa-solid fa-arrows-left-right"), tl("chytit", "Chytit", "fa-solid fa-hand-back-fist")]
  });
  if (!volba?.cil) return;
  return vyrid(await pozadej("strceni", { kdo: figurka.uuid, ...volba }));
}

async function skryvani(figurka) {
  const hod = await figurka.actor.rollSkill({ skill: "ste" });
  if (!hod?.length) return;
  const odpoved = await pozadej("skryvani", { kdo: figurka.uuid, celkem: hod[0].total });
  // Hod už padl, akce je pryč i tehdy, když ho PJ nedostal.
  if (!odpoved.ok) ui.notifications.warn(odpoved.text);
  else ui.notifications.info("Výsledek má PJ. Ten řekne, jestli tě někdo vidí.");
  return true;
}

function vyrid(odpoved) {
  if (odpoved.text) ui.notifications[odpoved.ok ? "info" : "warn"](odpoved.text);
  // Dokud PJ jen zvažuje povolení, akce se neodečítá.
  return odpoved.ok && !odpoved.ceka;
}

export const ZARIDI = { odpoutani, pomoc, strceni, skryvani };

/* ------------------------------ PJ ------------------------------ */

export const figurkaZ = uuid => {
  const f = typeof uuid === "string" ? fromUuidSync(uuid) : null;
  return f?.documentName === "Token" && f.actor ? f : null;
};

/** Zkontroluje žádost. Vrací {duvod} nebo {provest, povolit}: povolit = proč to musí napřed odkliknout PJ. */
function over(z, uzivatel) {
  const kdo = figurkaZ(z.kdo);
  if (!kdo) return { duvod: "Tvoje figurka není na mapě." };
  if (!uzivatel.isGM && !kdo.actor.testUserPermission(uzivatel, "OWNER")) return { duvod: "Tohle není tvoje postava." };
  if (bezvladny(kdo.actor)) return { duvod: "V tomhle stavu nemůžeš nic udělat." };
  const boj = souboj(kdo);
  const povolit = uzivatel.isGM ? "" : !boj ? "mimo boj" : jeNaRade(boj, kdo) ? "" : "není na řadě";

  if (z.typ === "pomoc") {
    const komu = figurkaZ(z.komu);
    if (!komu || komu.parent !== kdo.parent || komu.id === kdo.id) return { duvod: "Spojenec není na stejné mapě." };
    if (mezera(kdo, komu) >= poli(kdo.parent, 9)) return { duvod: "Spojenec je moc daleko." };
    const [druh, ...zbytek] = String(z.cim).split(":");
    const co = zbytek.join(":");
    if (druh === "u") {
      const cil = figurkaZ(co);
      if (!cil || cil.parent !== kdo.parent || cil.id === komu.id || cil.id === kdo.id) return { duvod: "Nepřítel není na stejné mapě." };
      if (!uSebe(kdo, cil)) return { duvod: "U toho nepřítele nestojíš." };
      return { povolit, provest: () => provedPomoc(kdo, komu, { cil }) };
    }
    if (druh !== "d" || !CONFIG.DND5E.skills[co] || !(kdo.actor.system.skills?.[co]?.value > 0)) return { duvod: "Pomoct jde jen s tím, co sám umíš." };
    // Pomoc s ověřením mimo boj nikomu neublíží, tu není třeba povolovat.
    return { povolit: boj ? povolit : "", provest: () => provedPomoc(kdo, komu, { dovednost: co }) };
  }

  if (z.typ === "strceni") {
    const cil = figurkaZ(z.cil);
    if (!cil || cil.parent !== kdo.parent || cil.id === kdo.id || !["srazit", "odstrcit", "chytit"].includes(z.jak)) return { duvod: "Cíl není na stejné mapě." };
    if (!uSebe(kdo, cil)) return { duvod: "Cíl je moc daleko." };
    if (vetsiO(cil.actor, kdo.actor) > 1) return { duvod: "Cíl je na tebe moc velký." };
    if (volnaCesta(kdo, stred(kdo), stred(cil)) === false) return { duvod: "Mezi vámi je zeď." };
    if (z.jak === "srazit" && cil.actor.statuses?.has("prone")) return { duvod: "Cíl už na zemi leží." };
    if (z.jak === "chytit" && cil.actor.statuses?.has("grappled")) return { duvod: "Cíl už někdo drží." };
    if (z.jak === "odstrcit") {
      const kam = kamOdstrcit(kdo, cil);
      if (kam.duvod) return { duvod: `Odstrčit nejde: ${kam.duvod}.` };
    }
    return { povolit, provest: () => provedStrceni(kdo, cil, z.jak) };
  }

  if (z.typ === "skryvani") {
    if (!Number.isFinite(z.celkem)) return { duvod: "Hod se nepovedl." };
    return { povolit: "", provest: () => provedSkryvani(kdo, z.celkem) };
  }
  return { duvod: "Neznámá akce." };
}

const POPIS_JAK = { srazit: "srazit na zem", odstrcit: "odstrčit o 1,5 m", chytit: "chytit" };

async function prijmiZadost(z, uzivatel) {
  if (dalsiZadosti[z.typ]) return dalsiZadosti[z.typ](z, uzivatel);
  if (!akceZaridi()) return { ok: false, text: "PJ má tuhle pomůcku vypnutou." };
  const v = over(z, uzivatel);
  if (v.duvod) return { ok: false, text: v.duvod };
  if (!v.povolit) {
    // Odpověď odejde hned, provedení (hod, posun) ať hráče nezdržuje.
    Promise.resolve().then(v.provest).catch(ohlas);
    return { ok: true, text: "" };
  }
  const kdo = figurkaZ(z.kdo);
  const co = z.typ === "strceni" ? `chce ${POPIS_JAK[z.jak]}: ${bezpecne(figurkaZ(z.cil).name)}` : `chce pomoct: ${bezpecne(figurkaZ(z.komu).name)}`;
  await zprava(kdo, karta("fa-hand", `${bezpecne(kdo.name)} (${v.povolit})`, `<p>${bezpecne(kdo.name)} ${co}.</p>${tlacitka([["povolit", "Povolit", "fa-check"], ["zamitnout", "Ne", "fa-xmark"]])}`), {
    whisper: proPJ(), flags: { [ID]: { zadost: { ...z, uzivatel: uzivatel.id } } }
  });
  return { ok: true, ceka: true, text: "Napřed to musí povolit PJ." };
}

const ohlas = chyba => {
  console.error(`${ID} | společná akce`, chyba);
  ui.notifications.error("Společná akce se nedokončila, dořešte ji rukou.");
};

async function provedPomoc(kdo, komu, { cil, dovednost }) {
  const jmeno = cil ? jmenoProHrace(cil) : CONFIG.DND5E.skills[dovednost].label;
  await uklid(komu.actor, ["pomoc"]);
  await komu.actor.createEmbeddedDocuments("ActiveEffect", [dataUcinku("pomoc", {
    name: cil ? `Pomoc: výhoda na útok (${jmeno})` : `Pomoc: výhoda (${jmeno})`,
    img: "icons/svg/upgrade.svg", expiry: "sourceStart", puvod: kdo.actor.uuid,
    description: `<p>${bezpecne(kdo.name)} ti pomáhá. Výhoda platí na jeden hod, nejdéle do začátku jeho dalšího tahu.</p>`,
    changes: [cil
      ? { key: "flags.midi-qol.advantage.attack.all", type: "custom", value: `targetUuid === "${cil.uuid}"` }
      : { key: `system.skills.${dovednost}.roll.mode`, type: "add", value: 1, phase: "initial" }],
    flags: cil ? { cil: cil.uuid } : { dovednost }
  })]);
  await zprava(kdo, karta("fa-handshake-angle", "Pomoc", `<p>${bezpecne(komu.name)} má výhodu na ${cil ? `příští útok proti cíli <strong>${bezpecne(jmeno)}</strong>` : `příští ověření <strong>${bezpecne(jmeno)}</strong>`}.</p>`));
}

/** Cíl si vybírá, čím odolá: lepší ze Síly a Obratnosti. */
export function lepsiZachrana(postava) {
  const hodnota = v => {
    const s = postava.system.abilities?.[v];
    const zaklad = Number(typeof s?.save === "object" ? s.save?.value : s?.save);
    let h = Number.isFinite(zaklad) ? zaklad : (s?.mod ?? 0);
    if (v === "dex" && postava.statuses?.has("restrained")) h -= 5;
    if (v === "dex" && postava.statuses?.has("dodging")) h += 5;
    return h;
  };
  return hodnota("dex") > hodnota("str") ? "dex" : "str";
}

const imunni = (postava, stav) => !!postava.system.traits?.ci?.value?.has?.(stav);

/**
 * Hod se spočítá hned, ale zpráva může čekat na dokutálení 3D kostek a v okně na pozadí by nedoběhla.
 * Po třech vteřinách se proto vezme už známý výsledek a kostky ať dojedou samy.
 */
const rozhozene = new Map();
let nasloucha = false;
export async function hodBezCekani(hod, nejdele = 3000) {
  if (!nasloucha) {
    nasloucha = true;
    Hooks.on("dnd5e.postRollConfiguration", (hody, nastaveni) => { if (rozhozene.has(nastaveni?.ruHod)) rozhozene.set(nastaveni.ruHod, hody); });
  }
  const ruHod = foundry.utils.randomID();
  rozhozene.set(ruHod, null);
  const cely = Promise.resolve(hod({ ruHod }));
  cely.catch(() => {});
  let casovac;
  const zaChvili = new Promise(hotovo => {
    const zkus = () => {
      const hody = rozhozene.get(ruHod);
      if (hody?.length && hody.every(h => h._evaluated)) hotovo(hody);
      else casovac = setTimeout(zkus, 500);
    };
    casovac = setTimeout(zkus, nejdele);
  });
  try { return await Promise.race([cely, zaChvili]); }
  finally { clearTimeout(casovac); rozhozene.delete(ruHod); }
}

async function provedStrceni(kdo, cil, jak) {
  const so = soStrceni(kdo.actor), jmeno = bezpecne(jmenoProHrace(cil)), postava = cil.actor;
  const hrac = bezpecne(kdo.name);
  let odolal = false;
  // Bezvládný cíl v záchranách na Sílu a Obratnost propadá sám.
  if (!["unconscious", "paralyzed", "petrified", "stunned"].some(s => postava.statuses?.has(s))) {
    const hody = await hodBezCekani(znacka => postava.rollSavingThrow({ ability: lepsiZachrana(postava), target: so, ...znacka }, { configure: false },
      postava.hasPlayerOwner ? {} : { rollMode: "gm" }));
    const hod = Array.isArray(hody) ? hody[0] : hody;
    if (!hod) return void zprava(kdo, karta("fa-hand-fist", "Strčit nebo chytit", `<p>Záchrana se nehodila, dořešte ji rukou (SO ${so}).</p>`), { whisper: proPJ() });
    odolal = hod.options?.success ?? hod.isSuccess ?? hod.total >= so;
  }
  let text;
  if (odolal) text = `<strong>${jmeno}</strong> odolává.`;
  else if (jak === "srazit") {
    if (imunni(postava, "prone")) text = `<strong>${jmeno}</strong> neodolal, ale srazit nejde.`;
    else { await postava.toggleStatusEffect("prone", { active: true }); text = `${hrac} sráží cíl <strong>${jmeno}</strong> na zem.`; }
  } else if (jak === "odstrcit") {
    const kam = kamOdstrcit(kdo, cil); // figurky se mezitím mohly pohnout
    if (kam.duvod) text = `<strong>${jmeno}</strong> neodolal, ale odstrčit nejde: ${kam.duvod}.`;
    else {
      await cil.move([{ x: kam.x, y: kam.y, elevation: cil.elevation, action: "displace" }]);
      text = `${hrac} odstrkuje cíl <strong>${jmeno}</strong> o 1,5 metru.`;
    }
  } else if (imunni(postava, "grappled")) text = `<strong>${jmeno}</strong> neodolal, ale chytit nejde.`;
  else {
    const ucinek = await postava.toggleStatusEffect("grappled", { active: true });
    // Podle původu pozná automatika výhod, že proti tomu, kdo ho drží, nevýhodu nemá.
    if (ucinek?.update) await ucinek.update({ origin: kdo.actor.uuid, flags: { [ID]: { druh: "chyceni", drzi: kdo.uuid, so } } });
    text = `${hrac} drží cíl <strong>${jmeno}</strong>. Vyprostí se akcí: Atletika nebo Akrobacie proti SO ${so}.`;
  }
  const drzi = !odolal && jak === "chytit" && !imunni(postava, "grappled");
  await zprava(kdo, karta("fa-hand-fist", jak === "chytit" ? "Chycení" : "Strčení", `<p>${text}</p>${drzi ? tlacitka([["pustit", "Pustit", "fa-hand"]]) : ""}`),
    drzi ? { flags: { [ID]: { pustit: { kdo: kdo.uuid, cil: cil.uuid } } } } : {});
}

async function provedSkryvani(kdo, celkem) {
  const vsimavi = [...kdo.parent.tokens].filter(t => t.actor && !t.hidden && !spojenec(kdo, t) && !bezvladny(t.actor))
    .map(t => ({ jmeno: t.name, pv: Number(t.actor.system.skills?.prc?.passive) || 0 })).filter(t => t.pv > celkem);
  const stacilo = celkem >= 15;
  await zprava(kdo, karta("fa-user-ninja", `${bezpecne(kdo.name)} se skrývá: ${celkem}`,
    `<p>${stacilo ? "Hod stačí (SO 15)." : "Hod nestačí (SO 15)."} Skrýt se jde jen mimo dohled, za úplným nebo tříčtvrtečním krytem nebo v husté mlze či tmě.</p>
${stacilo && vsimavi.length ? `<p>Vyšší pasivní Vnímání má: ${vsimavi.map(t => `${bezpecne(t.jmeno)} (${t.pv})`).join(", ")}.</p>` : ""}
${tlacitka([["skryt", stacilo ? "Dát stav Skrytý" : "Přesto dát stav Skrytý", "fa-eye-slash"], ["neskryt", "Nedat", "fa-xmark"]])}`), {
    whisper: proPJ(), flags: { [ID]: { skryt: { kdo: kdo.uuid, celkem } } }
  });
}

/* ------------------------------ tlačítka v kartách ------------------------------ */

const bezTlacitek = (zpravaChatu, veta) => {
  const obal = document.createElement("div");
  obal.innerHTML = zpravaChatu.content;
  obal.querySelector(".ru-karta-tlacitka")?.remove();
  if (veta) obal.firstElementChild?.insertAdjacentHTML("beforeend", `<p><em>${veta}</em></p>`);
  return zpravaChatu.update({ content: obal.innerHTML });
};

const KARTY = {
  async povolit(m, f) {
    const v = over(f.zadost, game.users.get(f.zadost.uzivatel) ?? game.user);
    if (v.duvod) return bezTlacitek(m, `Už to nejde: ${bezpecne(v.duvod)}`);
    await bezTlacitek(m, "Povoleno.");
    await v.provest();
  },
  zamitnout: m => bezTlacitek(m, "Zamítnuto."),
  async skryt(m, f) {
    const kdo = figurkaZ(f.skryt.kdo);
    if (!kdo) return bezTlacitek(m, "Figurka už na mapě není.");
    const postava = kdo.actor;
    if (postava.statuses?.has("hiding")) await postava.toggleStatusEffect("hiding", { active: false });
    const ucinek = await postava.toggleStatusEffect("hiding", { active: true });
    // Midi QOL: SO pro hledání a konec po prvním útoku. Až dodatečně, jinak by samo psalo anglickou poznámku.
    if (ucinek?.update) await ucinek.update({ flags: { [ID]: { druh: "skryvani" }, "midi-qol": { hidden: { dc: f.skryt.celkem } }, dae: { specialDuration: ["1Attack"] } } });
    await bezTlacitek(m, "Dostal stav Skrytý.");
    await zprava(kdo, karta("fa-user-ninja", "Jsi skrytý", `<p>Kdo tě chce najít, hází Vnímání proti SO ${f.skryt.celkem}. Skončí to, když zaútočíš, uděláš hluk nebo sešleš kouzlo se slovní složkou.</p>`), { whisper: [...proPJ(), ...majitele(postava)] });
  },
  neskryt: m => bezTlacitek(m, "Zůstává vidět."),
  async pustit(m, f) {
    const cil = figurkaZ(f.pustit.cil);
    const drzeni = nase(cil?.actor, ["chyceni"]).find(u => u.flags[ID].drzi === f.pustit.kdo);
    if (drzeni) await drzeni.delete();
    await bezTlacitek(m, "Už ho nedrží.");
  }
};

function pripojTlacitka(m, html) {
  const koren = html instanceof HTMLElement ? html : html?.[0];
  const f = m.flags?.[ID] ?? {};
  for (const tlacitko of koren?.querySelectorAll("[data-ru-lista]") ?? []) {
    const akce = tlacitko.dataset.ruLista;
    const mojeDrzeni = akce === "pustit" && !game.user.isGM && figurkaZ(f.pustit?.kdo)?.actor.isOwner;
    if (!game.user.isGM && !mojeDrzeni) { tlacitko.remove(); continue; }
    tlacitko.addEventListener("click", async udalost => {
      udalost.preventDefault();
      if (tlacitko.disabled) return;
      tlacitko.disabled = true;
      try {
        if (mojeDrzeni) { const o = await pozadej("pustit", { zprava: m.id }); if (!o.ok) ui.notifications.warn(o.text); }
        else await KARTY[akce]?.(m, f);
      } catch (chyba) { ohlas(chyba); }
      finally { tlacitko.disabled = false; }
    });
  }
}

/* ------------------------------ napojení ------------------------------ */

/** Žádosti z jiných souborů: typ -> async (zadost, uzivatel) => {ok, text}. */
export const dalsiZadosti = {};

async function pustitZadost(z, uzivatel) {
  const m = game.messages.get(z.zprava), f = m?.flags?.[ID];
  // Kartu píše jen PJ, takže se jejím údajům dá věřit; ověřit stačí, že drží právě tenhle hráč.
  if (!f?.pustit || !m.author?.isGM || !figurkaZ(f.pustit.kdo)?.actor.testUserPermission(uzivatel, "OWNER")) return { ok: false, text: "Pustit může jen ten, kdo drží." };
  await KARTY.pustit(m, f);
  return { ok: true };
}

async function naSoket(z, odesilatel) {
  if (z?.typ === "odpoved") {
    if (z.komu === game.user.id && game.users.get(odesilatel)?.isGM) cekajici.get(z.cislo)?.(z.odpoved);
    return;
  }
  const uzivatel = game.users.get(odesilatel);
  if (!uzivatel || !z?.cislo || !game.users.activeGM?.isSelf) return;
  let odpoved;
  try { odpoved = z.typ === "pustit" ? await pustitZadost(z, uzivatel) : await prijmiZadost(z, uzivatel); }
  catch (chyba) { ohlas(chyba); odpoved = { ok: false, text: "Nepovedlo se to, řekni PJ." }; }
  game.socket.emit(SOKET, { typ: "odpoved", komu: odesilatel, cislo: z.cislo, odpoved });
}

/** Výhoda z Pomoci platí na jediný hod. Maže ji ten, kdo hodil: je to jeho postava. */
async function spotrebujPomoc(postava, podminka) {
  const pouzite = nase(postava, ["pomoc"]).filter(podminka).map(u => u.id);
  if (pouzite.length && postava.isOwner) await postava.deleteEmbeddedDocuments("ActiveEffect", pouzite);
}

export function registrujNastaveniAkci() {
  game.settings.register(ID, "akceZaridi", {
    name: "Společné akce opravdu působí",
    hint: "Odpoutání, Pomoc, Strčit nebo chytit a Skrývání samy dají účinek, hodí záchranu a posunou figurku. Vypnuto: jen napíšou zprávu jako dřív.",
    scope: "world", config: true, type: Boolean, default: true
  });
}

export function registrujZasahy() {
  game.socket.on(SOKET, naSoket);
  Hooks.on("dnd5e.rollSkill", (_hody, { skill, subject } = {}) => { if (subject?.effects) spotrebujPomoc(subject, u => u.flags[ID].dovednost === skill); });
  Hooks.on("midi-qol.AttackRollComplete", prubeh => {
    const cile = new Set([...(prubeh.targets ?? [])].map(t => t.document?.uuid ?? t.uuid));
    if (prubeh.actor) spotrebujPomoc(prubeh.actor, u => cile.has(u.flags[ID].cil));
  });
  // Pojistka, kdyby účinek na konci tahu nebo boje neodstranila sama hra.
  let minuly = game.combat?.combatant?.actor ?? null;
  Hooks.on("updateCombat", (boj, zmena) => {
    if (!("turn" in zmena || "round" in zmena)) return;
    const ted = boj.combatant?.actor ?? null, pred = minuly;
    minuly = ted;
    if (pred && pred.uuid !== ted?.uuid && game.users.activeGM?.isSelf) setTimeout(() => uklid(pred, ["odpoutani"]).catch(ohlas), 1500);
  });
  Hooks.on("deleteCombat", boj => {
    if (!game.users.activeGM?.isSelf) return;
    const postavy = [...boj.combatants].map(c => c.actor).filter(Boolean);
    setTimeout(async () => { for (const p of postavy) await uklid(p, ["odpoutani", "pomoc", "uhyb"]).catch(ohlas); }, 1500);
  });
}
// Karty v chatu se kreslí dřív, než je hra připravená.
Hooks.on("renderChatMessageHTML", pripojTlacitka);
