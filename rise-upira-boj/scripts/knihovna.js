/**
 * Knihovna: co se má u kterého kouzla nebo schopnosti dít samo. Klíč je stálé označení (system.identifier), takže
 * platí pro hrdiny i nestvůry a nezáleží na českém názvu. Funkce jen přepíše data předmětu, do hry nic nezapisuje.
 * Vrací nová data, nebo null, když na předmětu není co měnit. Míry jsou v metrech.
 */
export const ID = "rise-upira-boj";
export const VERZE = 3; // zvednout, když se změní obsah knihovny; předměty se pak přepíší znovu

const kopie = o => structuredClone(o);
const sluc = (a, b) => {
  for (const [k, v] of Object.entries(b)) {
    if (v && typeof v === "object" && !Array.isArray(v)) a[k] = sluc(a[k] && typeof a[k] === "object" && !Array.isArray(a[k]) ? a[k] : {}, v);
    else a[k] = v;
  }
  return a;
};
const id16 = s => `rub${s}`.padEnd(16, "0").slice(0, 16);

/* ------------------------------ stavební kameny ------------------------------ */

const seznam = p => Object.values(p.system.activities ?? {});
const prvni = (p, ...typy) => seznam(p).find(a => typy.includes(a.type));
const zmena = (key, value, type = "override", dalsi = {}) => ({ key, value: String(value), type, phase: "initial", priority: null, ...dalsi });

/** Účinek předmětu. Existující upraví, nový založí. */
function ucinek(p, id, data) {
  p.effects ??= [];
  let u = p.effects.find(e => e._id === id);
  if (!u) {
    u = { _id: id, name: p.name, img: p.img, type: "base", disabled: false, transfer: false, statuses: [], description: "", duration: { value: null, units: "seconds", expiry: null }, system: { changes: [] }, flags: {} };
    p.effects.push(u);
  }
  sluc(u, data);
  return u;
}
/** Přidá změny k účinku a stejné klíče nahradí. */
function zmeny(u, ...nove) {
  u.system ??= {};
  const klice = new Set(nove.map(z => z.key));
  u.system.changes = [...(u.system.changes ?? []).filter(z => !klice.has(z.key)), ...nove];
}
const ucinkyAktivity = (p, a) => (a?.effects ?? []).map(e => p.effects?.find(u => u._id === e._id)).filter(Boolean);

/** SO, proti kterému se hází: vlastní číslo činnosti, jinak kouzelnické SO toho, kdo kouzlí. */
const so = a => {
  const { calculation: c, formula: f } = a?.save?.dc ?? {};
  if (c && c !== "spellcasting") return `@abilities.${c}.dc`;
  return c === "spellcasting" || !f ? "@attributes.spell.dc" : f;
};
const nazevBezCarky = s => String(s).replace(/[,#="]/g, " ");

/** Po úspěšné záchraně má účinek opravdu zmizet (jinak se jen vypne) a s ním i soustředění na něj. */
const zmiziPoUspechu = u => sluc(u, { flags: { dae: { expiryMode: "delete" } } });
/** Na konci každého tahu cíl opakuje záchranu a při úspěchu účinek skončí. */
function opakujZachranu(p, a, vlastnost, kdy = "end") {
  for (const u of ucinkyAktivity(p, a)) {
    const v = vlastnost ?? [a.save?.ability].flat()[0];
    zmeny(zmiziPoUspechu(u), zmena("flags.midi-qol.OverTime", `turn=${kdy}, saveDC=${so(a)}, saveAbility=${v}, ${p.type === "spell" ? "saveMagic=true, " : ""}saveCount=1-, allowIncapacitated=true, label=${nazevBezCarky(p.name)}`, "override", { phase: "final", replacement: "origin" }));
  }
}
/** Na začátku tahu se hra zeptá, jestli se cíl akcí vyprostí. Může k tomu přidat zranění. */
function vyprosteni(p, a, { dovednost = "ath", zraneni = "" } = {}) {
  for (const u of ucinkyAktivity(p, a)) {
    zmeny(zmiziPoUspechu(u), zmena("flags.midi-qol.OverTime", `turn=start, ${zraneni}saveDC=${so(a)}, saveAbility=${dovednost}, rollType=skill, actionSave=dialog, saveCount=1-, label=${nazevBezCarky(p.name)}`, "override", { phase: "final", replacement: "origin" }));
  }
}

/** Činnost, kterou spouští jen hra: nestojí pozici ani použití, nemá vlastní plochu a v nabídce není vidět. */
function samocinna(a, znacka, name) {
  sluc(a, {
    name: name ?? a.name,
    activation: { type: "", value: null, condition: a.activation?.condition ?? "", override: true },
    consumption: { spellSlot: false, targets: [], scaling: { allowed: false } },
    duration: { value: "", units: "inst", concentration: false, override: true },
    range: { value: "", units: "any", override: true },
    target: { override: true, prompt: false, template: { type: "", size: "", count: "", contiguous: false }, affects: { type: "creature", count: "1", choice: false } },
    midiProperties: { automationOnly: true, identifier: znacka, confirmTargets: "never", forceConsumeDialog: "never", triggeredActivityId: "none" }
  });
  // Zranění na výběr (zářivé/nekrotické) by se ptalo při každém zásahu, proto platí jedno.
  for (const d of a.damage?.parts ?? []) if (d.types?.length > 1) d.types = [d.types.includes("radiant") ? "radiant" : d.types[0]];
  a.behaviors = [];
  a.regionBehavior = { ...(a.regionBehavior ?? {}), enabled: false, rules: [] };
  return a;
}

/** Když kouzlo při seslání rovnou hází, rozdělí ho na seslání (jen plocha) a samočinný zásah. */
function rozdel(p, a, name = "Zásah v ploše", znacka = "zasah", ponech = []) {
  const zasah = kopie(a);
  zasah._id = id16("Zasah");
  zasah.sort = (a.sort ?? 0) + 100;
  samocinna(zasah, znacka, name);
  p.system.activities[zasah._id] = zasah;
  a.type = "utility";
  a.name = a.name && !/z[áa]chran|zran[ěe]n/i.test(a.name) ? a.name : "Seslat";
  a.effects = (a.effects ?? []).filter(e => ponech.includes(e._id));
  a.roll = { formula: "", name: "", prompt: false, visible: false };
  for (const k of ["save", "damage", "attack", "healing"]) delete a[k];
  return zasah;
}

/**
 * Plocha, která žije sama.
 * pravidla: [[kdy, čin, cíl]], kdy = entry | exit | turnStart | turnEnd, čin = useActivity | applyEffect | removeEffect
 * koho: 0 všichni, -1 nepřátelé, 1 spojenci
 */
function plocha(a, { pravidla = [], koho = 0, vynechSebe = false, teren = false, drzSe, zdi, posun, svetlo } = {}) {
  a.regionBehavior = sluc(a.regionBehavior ?? {}, {
    enabled: pravidla.length > 0, dispositionFilter: koho, excludeSource: vynechSebe, oncePerTurn: true,
    wallRestriction: zdi ?? "none", regionVisibility: 2, attachToken: drzSe ?? "default",
    moveDistance: posun?.o ?? 0, moveDirection: posun?.kam ?? "away", moveTiming: posun?.kdy ?? "start"
  });
  a.regionBehavior.rules = pravidla.map(([trigger, action, targetId]) => ({ trigger, action, targetId }));
  if (a.type === "utility" && pravidla.length) sluc(a, { midiProperties: { confirmTargets: "never" } });
  if (teren) a.behaviors = [...(a.behaviors ?? []).filter(b => b.type !== "difficultTerrain"), { _id: id16("Teren"), type: "difficultTerrain", name: "Těžký terén", level: {}, config: teren === true ? {} : teren }];
  if (svetlo) a.regionLight = sluc(a.regionLight ?? {}, { enabled: true, ...svetlo });
}

/** Typ činnosti, která plochu zakládá: první, kterou nespouští jen hra. */
const sesilaci = p => seznam(p).find(a => !a.midiProperties?.automationOnly);
/** Karta, kde se kouzlo sesílá jednou činností a zraňuje druhou: najde tu, která zakládá plochu. */
const zakladaPlochu = p => seznam(p).find(a => a.type === "utility" && !a.midiProperties?.automationOnly && (a.target?.override ? a.target.template?.type : p.system.target?.template?.type));
const vlajka = (p, data) => { p.flags ??= {}; p.flags[ID] = sluc(p.flags[ID] ?? {}, data); };

/** Zásah při vstupu a v daném okamžiku tahu. Základ většiny ploch. */
function zraniVPlose(p, { kdy = ["entry", "turnEnd"], jmeno, ...dalsi } = {}) {
  const zaklad = zakladaPlochu(p), hod = prvni(p, "save", "damage");
  if (zaklad && hod) {
    samocinna(hod, "zasah");
    plocha(zaklad, { pravidla: kdy.map(k => [k, "useActivity", "zasah"]), ...dalsi });
    return true;
  }
  const a = sesilaci(p);
  if (!a || !["save", "damage"].includes(a.type)) return false;
  rozdel(p, a, jmeno);
  plocha(a, { pravidla: kdy.map(k => [k, "useActivity", "zasah"]), ...dalsi });
  return true;
}
/** Účinek jen po dobu, kdy je bytost uvnitř. */
function uvnitr(p, u, dalsi = {}) {
  const a = sesilaci(p);
  if (!a) return false;
  a.effects = (a.effects ?? []).filter(e => e._id !== u._id);
  a.effects.push({ _id: u._id, uuid: null, level: {} });
  plocha(a, { pravidla: [["entry", "applyEffect", u._id], ["exit", "removeEffect", u._id]], ...dalsi });
  return true;
}
// Do hluboké tmy nebo mlhy není vidět, takže výhoda proti oslepenému se vyruší s nevýhodou toho, kdo nevidí na cíl.
const VE_TME = [zmena("flags.midi-qol.grants.disadvantage.attack.all", 1)];
const tma = (p, name, popis, img) => {
  const u = ucinek(p, id16("Zastreno"), { name, img: img ?? p.img, statuses: ["blinded"], description: `<p>${popis}</p>` });
  zmeny(u, ...VE_TME);
  return u;
};

/** Úder, který se sešle po zásahu zbraní. cim: "zbran" | "blizko" | "dalka" */
function poZasahu(p, cim, dalsi = {}) {
  const a = sesilaci(p);
  if (!a) return false;
  sluc(a, {
    range: { value: "", units: "any", override: true },
    target: { override: true, prompt: false, template: { type: "", size: "", count: "" }, affects: { type: "creature", count: dalsi.okoli ? "" : "1", choice: false } }
  });
  vlajka(p, { poZasahu: { cim, okoli: dalsi.okoli ?? 0 } });
  return a;
}

/* ------------------------------ knihovna ------------------------------ */

const OPAKUJE = { "hold-person": 0, "hold-monster": 0, "blindness-deafness": 0, slow: 0, confusion: 0, "crown-of-madness": 0, "phantasmal-killer": 0, weird: 0, "ray-of-enfeeblement": 0, "tashas-hideous-laughter": 0, "hideous-laughter": 0, "dominate-beast": 0, "ray-of-sickness": 1, "flesh-to-stone": 1, "power-word-stun": 1 };

export const KNIHOVNA = {
  /* --- plochy hrdinů --- */
  "hunger-of-hadar"(p) {
    const a = sesilaci(p), chlad = prvni(p, "damage"), kyselina = prvni(p, "save");
    if (!a || !chlad || !kyselina || a === chlad || a === kyselina) return false;
    samocinna(chlad, "zacatek", "Zranění chladem");
    samocinna(kyselina, "konec");
    // Vyšší pozice přidává jen jednomu ze dvou zranění.
    for (const d of kyselina.damage?.parts ?? []) d.scaling = { mode: "", number: 1, formula: "" };
    const u = tma(p, "Pohlcený tmou", "Uvnitř koule nic nevidíš. Zmizí to, jakmile z ní vyjdeš.");
    plocha(a, { teren: true, pravidla: [["entry", "applyEffect", u._id], ["exit", "removeEffect", u._id], ["entry", "useActivity", "zacatek"], ["turnStart", "useActivity", "zacatek"], ["turnEnd", "useActivity", "konec"]] });
    vlajka(p, { azVstupem: true }); // domácí pravidlo: chlad zraní i při vstupu, nejvýš jednou za tah; při seslání ne
  },
  "fog-cloud": p => uvnitr(p, tma(p, "V mlze", "Přes hustou mlhu nevidíš a nikdo nevidí tebe.")),
  darkness: p => uvnitr(p, tma(p, "V magické tmě", "Do magické tmy ani z ní není vidět.")),
  silence(p) {
    const u = p.effects?.find(e => e.statuses?.includes("deafened"));
    return u ? uvnitr(p, u) : false;
  },
  entangle(p) {
    const a = prvni(p, "save");
    if (!a) return false;
    vyprosteni(p, a);
    plocha(a, { teren: true });
    vynechKouzlice(p);
  },
  web(p) {
    const a = prvni(p, "save");
    if (!a) return false;
    doplnStav(p, a, "restrained", "Zadržený pavučinou", 3600);
    vyprosteni(p, a);
    const stav = kopie(a.effects ?? []);
    const z = rozdel(p, a, "Pavučina chytá");
    z.effects = stav;
    plocha(a, { teren: true, pravidla: [["entry", "useActivity", "zasah"], ["turnStart", "useActivity", "zasah"]] });
    vlajka(p, { azVstupem: true });
  },
  "spike-growth"(p) {
    const a = sesilaci(p);
    if (!a) return false;
    if (a.type === "damage") rozdel(p, a, "Trny pod nohama");
    plocha(a, { teren: true });
    vlajka(p, { pohyb: { kostky: "2d4", typ: "piercing", za: 1.5 } });
  },
  "gust-of-wind"(p) {
    const a = prvni(p, "save");
    if (!a) return false;
    const z = kopie(a);
    z._id = id16("Zasah");
    samocinna(z, "zasah", "Vítr na konci tahu");
    p.system.activities[z._id] = z;
    plocha(a, { pravidla: [["turnEnd", "useActivity", "zasah"]], vynechSebe: true, drzSe: "caster" });
    vlajka(p, { odtlac: 4.5 });
    vynechKouzlice(p);
  },
  "cordon-of-arrows"(p) {
    const z = prvni(p, "save"), a = prvni(p, "utility");
    if (!a || !z) return false;
    samocinna(z, "zasah", "Šíp vyletí");
    a.consumption = { ...(a.consumption ?? {}), spellSlot: true, targets: [] };
    // Karta plochu nemá; šípy hlídají 9 metrů kolem sebe.
    sluc(a, { range: { value: "1.5", units: "m", override: true }, target: { override: true, prompt: true, template: { type: "sphere", size: "9", units: "m", count: "", contiguous: false }, affects: { type: "", count: "", choice: false } } });
    plocha(a, { koho: -1, vynechSebe: true, pravidla: [["entry", "useActivity", "zasah"], ["turnEnd", "useActivity", "zasah"]] });
    vlajka(p, { naboje: { zaklad: 4, navic: 2, od: 2 }, azVstupem: true });
  },

  /* --- údery po zásahu --- */
  "ensnaring-strike"(p) {
    const a = prvni(p, "save");
    if (!a || !poZasahu(p, "zbran")) return false;
    a.damage = { ...(a.damage ?? {}), parts: [], onSave: "none" };
    const d = prvni(p, "damage");
    if (d) samocinna(d, "zraneni");
    vyprosteni(p, a, { zraneni: "damageRoll=(@spellLevel)d6, damageType=piercing, " });
    vlajka(p, { velkyMaVyhodu: true, konciUspechem: true });
  },
  "wrathful-smite"(p) {
    const a = prvni(p, "save");
    if (!a || !poZasahu(p, "blizko")) return false;
    opakujZachranu(p, a);
  },
  "hail-of-thorns": p => !!poZasahu(p, "dalka", { okoli: 1.5 }),
  "searing-smite"(p) {
    const a = poZasahu(p, "blizko");
    return !!a;
  },
  "thunderous-smite": p => !!poZasahu(p, "blizko"),
  "divine-smite"(p) {
    // Zranění navíc proti nemrtvým a běsům zůstává jako samostatné tlačítko na kartě.
    const navic = seznam(p).filter(a => a.type === "damage" && /bezbož|fiend|undead/i.test(a.name ?? ""));
    for (const a of navic) sluc(a, { midiProperties: { automationOnly: true } });
    return !!poZasahu(p, "blizko");
  },
  "blinding-smite": p => { const a = poZasahu(p, "blizko"); if (!a) return false; opakujZachranu(p, a, "con"); },
  "staggering-smite": p => !!poZasahu(p, "blizko"),
  "branding-smite": p => !!poZasahu(p, "zbran"),
  "shining-smite": p => !!poZasahu(p, "blizko"),
  "banishing-smite": p => !!poZasahu(p, "blizko"),

  /* --- kletby a značky: počítají se jen tomu, kdo je seslal --- */
  "hunters-mark"(p) {
    const u = p.effects?.find(e => e.statuses?.includes("marked"));
    if (!u) return false;
    zmeny(u, zmena("flags.automated-conditions-5e.grants.damage.bonus", "bonus=1d6[force]; effectOriginTokenId === tokenId && hasAttack;", "custom"));
    const d = prvni(p, "damage");
    if (d) samocinna(d, "zraneni");
    for (const a of seznam(p).filter(x => x.type === "utility")) sluc(a, { range: { value: "27", units: "m", override: true }, target: { override: true, prompt: false, template: { type: "" }, affects: { type: "creature", count: "1", choice: false } } });
    const presun = seznam(p).filter(x => x.type === "utility")[1];
    if (presun) sluc(presun, { consumption: { spellSlot: false, targets: [] }, duration: { units: "inst", concentration: false, override: true } });
  },
  hex(p) {
    const u = p.effects?.find(e => !e.transfer);
    if (!u) return false;
    zmeny(u, zmena("flags.automated-conditions-5e.grants.damage.bonus", "bonus=1d6[necrotic]; effectOriginTokenId === tokenId && hasAttack;", "custom"));
  },
  "hexblades-curse"(p) {
    const a = prvni(p, "utility");
    if (!a) return false;
    const u = ucinek(p, id16("Prokleti"), { name: "Prokletý", img: p.img, description: "<p>Černokněžník proti tobě zraňuje víc a kritický zásah má už na 19. Když zemřeš, vyléčí se.</p>", duration: { value: 60, units: "seconds", expiry: "turnStart" }, flags: { [ID]: { druh: "kletba" } } });
    zmeny(u,
      zmena("flags.automated-conditions-5e.grants.attack.criticalThreshold", "set=19; effectOriginTokenId === tokenId", "custom"),
      zmena("flags.automated-conditions-5e.grants.damage.bonus", "bonus=rollingActor.attributes.prof; effectOriginTokenId === tokenId;", "custom"));
    a.effects = [{ _id: u._id, uuid: null, level: {} }];
    sluc(a, { target: { override: true, prompt: false, template: { type: "" }, affects: { type: "creature", count: "1", choice: false } }, duration: { value: "1", units: "minute", override: true } });
  },
  "faerie-fire"(p) {
    const a = prvni(p, "save"), u = ucinkyAktivity(p, a)[0];
    if (!u) return false;
    zmeny(u, zmena("flags.midi-qol.grants.advantage.attack.all", 1), zmena("token.light.dim", 3, "upgrade", { phase: "final" }), zmena("token.light.color", "#9b5de5", "override", { phase: "final" }));
  },

  /* --- hrdinové, ostatní --- */
  "vampiric-touch"(p) {
    const a = prvni(p, "attack");
    if (!a) return false;
    const z = kopie(a);
    z._id = id16("Znovu");
    z.sort = 100;
    sluc(z, { name: "Znovu vysát", consumption: { spellSlot: false, targets: [] }, duration: { units: "inst", concentration: false, override: true }, midiProperties: { automationOnly: true, identifier: "znovu" } });
    p.system.activities[z._id] = z;
    vlajka(p, { vysaj: 0.5, znovu: z._id });
  },
  "armor-of-agathys"(p) {
    const a = prvni(p, "heal"), d = prvni(p, "damage");
    if (!a || !d) return false;
    samocinna(d, "odveta");
    const u = ucinek(p, id16("Agathys"), { name: "Zbroj Agathysu", img: p.img, description: "<p>Kdo tě zasáhne útokem na blízko, dokud máš dočasné životy, utrpí chladné zranění.</p>", duration: { value: 3600, units: "seconds", expiry: null }, flags: { dae: { selfTarget: true, stackable: "noneName" }, [ID]: { druh: "agathys" } } });
    a.effects = [{ _id: u._id, uuid: null, level: {} }];
    sluc(a, { target: { override: true, prompt: false, template: { type: "" }, affects: { type: "self", count: "", choice: false } } });
  },
  light(p) {
    const a = sesilaci(p);
    if (!a) return false;
    const u = ucinek(p, id16("Svetlo"), { name: "Světlo", img: p.img, description: "<p>Jasné světlo do 6 metrů a šero do dalších 6.</p>", duration: { value: 3600, units: "seconds", expiry: null }, flags: { [ID]: { druh: "svetlo" } } });
    zmeny(u, ...[["bright", 6], ["dim", 12], ["color", "#ffe9a8"], ["alpha", 0.25]].map(([k, v]) => zmena(`token.light.${k}`, v, "override", { phase: "final" })));
    for (const k of ["profiles", "summon", "match", "creatureSizes", "creatureTypes", "bonuses", "tempHP"]) delete a[k];
    sluc(a, { type: "utility", name: "Seslat", roll: { formula: "", name: "", prompt: false, visible: false }, range: { value: "", units: "touch", override: true }, target: { override: true, prompt: false, template: { type: "" }, affects: { type: "creature", count: "1", choice: false } } });
    a.effects = [{ _id: u._id, uuid: null, level: {} }];
    vlajka(p, { jenJedno: true });
  },
  guidance: vyberUcinek,
  "enhance-ability": vyberUcinek,
  "wrath-of-the-wild"(p) {
    const aura = seznam(p).find(a => a.type === "save");
    if (!aura) return false;
    samocinna(aura, "aura", aura.name);
    aura.target.affects.count = "";
    vlajka(p, { auraNaZacatku: { dosah: 3 } });
  },
  "savage-attacker"(p) {
    const u = ucinek(p, id16("Dvakrat"), { name: p.name, img: p.img, transfer: true, description: "<p>Jednou za tah hodíš kostky zranění zbraně dvakrát a platí lepší.</p>" });
    zmeny(u, zmena("flags.automated-conditions-5e.damage.advantage", "oncePerTurn; hasAttack && itemType === 'weapon'; addTo=base", "custom"));
  },

  // Reakce se nabídne jen ve chvíli, kdy se opravdu dá použít. Ručně jde seslat pořád.
  "feather-fall": p => reakce(p, "nikdy"),

  /* --- vybavení --- */
  torch(p) {
    const a = prvni(p, "attack");
    if (!a || seznam(p).length > 1) return false;
    sluc(a, { name: "Udeřit pochodní", target: { override: true, prompt: false, template: { type: "", size: "" }, affects: { type: "creature", count: "1", choice: false } }, range: { value: "1.5", units: "m", override: true }, duration: { units: "inst", override: true } });
    zapal(p, a, { bright: 6, dim: 12, sekund: 3600, name: "Hořící pochodeň", anim: "torch" });
  },
  lamp(p) {
    const a = prvni(p, "utility");
    if (!a) return false;
    const u = svetelny(p, { bright: 4.5, dim: 13.5, sekund: 21600, name: "Rozsvícená lampa", anim: "torch" });
    a.effects = [{ _id: u._id, uuid: null, level: {} }];
    sluc(a, { target: { override: true, prompt: false, template: { type: "", size: "" }, affects: { type: "self", count: "", choice: false } } });
  },
  caltrops(p) {
    vlajka(p, { plochaZVeci: true });
    const a = prvni(p, "save");
    if (!a) return false;
    const stav = kopie(a.effects ?? []);
    rozdel(p, a, "Šlápnutí na ježky").effects = stav;
    a.name = "Rozsypat";
    sluc(a, { duration: { value: "10", units: "minute", override: true } });
    plocha(a, { pravidla: [["entry", "useActivity", "zasah"]] });
  },
  "ball-bearings"(p) {
    vlajka(p, { plochaZVeci: true });
    const a = prvni(p, "save");
    if (!a) return false;
    const stav = kopie(a.effects ?? []);
    rozdel(p, a, "Uklouznutí").effects = stav;
    a.name = "Rozsypat";
    sluc(a, { duration: { value: "10", units: "minute", override: true } });
    plocha(a, { pravidla: [["entry", "useActivity", "zasah"]] });
  },
  oil(p) {
    vlajka(p, { plochaZVeci: true });
    const hod = prvni(p, "save"), a = prvni(p, "damage");
    if (hod) {
      const u = ucinek(p, id16("Polity"), { name: "Politý olejem", img: p.img, description: "<p>Ohnivé zranění ti způsobí o 5 víc. Potom olej shoří.</p>", duration: { value: 60, units: "seconds", expiry: "turnStart" }, flags: { dae: { specialDuration: ["isDamaged.fire"], stackable: "noneName" } } });
      zmeny(u, zmena("system.traits.dm.amount.fire", 5, "add"));
      hod.effects = [{ _id: u._id, uuid: null, level: {}, onSave: false }];
    }
    if (a) {
      const jmeno = "Polít a zapálit plochu";
      rozdel(p, a, "Hořící olej");
      a.name = jmeno;
      // Dvě kola zapsaná jako 12 sekund: plochu s trváním v kolech Midi neumí samo uklidit.
      sluc(a, { duration: { value: "0.2", units: "minute", override: true } });
      plocha(a, { pravidla: [["entry", "useActivity", "zasah"], ["turnEnd", "useActivity", "zasah"]], svetlo: { bright: 1.5, dim: 4.5, color: "#ff8c2a", animationType: "torch" } });
    }
    return !!(hod || a);
  },
  "unarmed-strike"(p) {
    const chvat = seznam(p).find(a => a.type === "save" && ucinkyAktivity(p, a).some(u => u.statuses?.includes("grappled")));
    if (!chvat) return false;
    const dc = "8 + @abilities.str.mod + @attributes.prof";
    for (const u of ucinkyAktivity(p, chvat)) zmeny(zmiziPoUspechu(u), zmena("flags.midi-qol.OverTime", `turn=start, saveDC=${dc}, saveAbility=ath|acr, rollType=skill, actionSave=dialog, saveCount=1-, label=Vyprostit se z chvatu`, "override", { phase: "final", replacement: "origin" }));
  },

  /* --- plochy nestvůr a dalších úrovní --- */
  moonbeam: p => zraniVPlose(p),
  "cloud-of-daggers": p => zraniVPlose(p),
  cloudkill: p => zraniVPlose(p, { teren: false, posun: { o: 3, kam: "away", kdy: "start" } }),
  "insect-plague": p => zraniVPlose(p, { teren: true }),
  "spirit-guardians": p => zraniVPlose(p, { koho: -1, vynechSebe: true, drzSe: "caster" }),
  "create-bonfire": p => zraniVPlose(p),
  "wall-of-fire"(p) {
    // Vztyčení stěny hází záchranu, potom už pálí bez záchrany.
    const zar = prvni(p, "damage"), stavby = seznam(p).filter(a => a.type === "save");
    if (!zar || !stavby.length) return zraniVPlose(p);
    samocinna(zar, "zasah", "Žár stěny");
    for (const a of stavby) plocha(a, { pravidla: [["entry", "useActivity", "zasah"], ["turnEnd", "useActivity", "zasah"]] });
  },
  "black-tentacles": p => plochaSeStavem(p, ["entry", "turnEnd"], { teren: true }),
  "evards-black-tentacles": p => plochaSeStavem(p, ["entry", "turnEnd"], { teren: true }),
  grease: p => plochaSeStavem(p, ["entry", "turnEnd"], { teren: true }, ["prone", "Ležící"]),
  "sleet-storm": p => plochaSeStavem(p, ["entry", "turnStart"], { teren: true }, ["prone", "Ležící"]),
  "stinking-cloud": p => plochaSeStavem(p, ["turnStart"], {}),
  "plant-growth"(p) { const a = sesilaci(p); if (!a) return false; plocha(a, { teren: true }); }
};

for (const [k, i] of Object.entries(OPAKUJE)) KNIHOVNA[k] ??= p => {
  const a = seznam(p).filter(x => x.type === "save")[0];
  if (!a || !ucinkyAktivity(p, a).length || i) return false;
  opakujZachranu(p, a);
};

/** Karta stav jen popisuje, ale nepřidává: doplní účinek. */
function doplnStav(p, a, stav, name, sekund = null) {
  if (ucinkyAktivity(p, a).some(u => u.statuses?.includes(stav))) return;
  const u = ucinek(p, id16("Stav"), { name, img: p.img, statuses: [stav], duration: { value: sekund, units: "seconds", expiry: null } });
  a.effects = [...(a.effects ?? []), { _id: u._id, uuid: null, level: {}, onSave: false }];
}
/** Schopnosti nestvůr mimo knihovnu: text říká, že se záchrana na konci tahu opakuje, ale karta to nedělala. */
const OPAKUJE_TEXT = /na konci (?:každého )?(?:svého )?tahu[^.]{0,50}(?:záchran|hod)[^.]{0,30}opak/i;
function opakujePodleTextu(p) {
  const text = String(p.system.description?.value ?? "").replace(/<[^>]*>/g, "").replace(/&nbsp;|\s+/g, " ");
  const hody = seznam(p).filter(a => a.type === "save");
  if (hody.length !== 1 || !OPAKUJE_TEXT.test(text)) return false;
  const u = ucinkyAktivity(p, hody[0]);
  if (!u.length || u.some(x => x.system?.changes?.some(z => /OverTime/.test(z.key)))) return false;
  opakujZachranu(p, hody[0]);
  return true;
}

/** Plocha, kde se hází a při neúspěchu přijde stav (ležící, zadržený, otrávený). */
function plochaSeStavem(p, kdy, dalsi, stavNavic) {
  const a = prvni(p, "save");
  if (!a) return false;
  if (stavNavic) doplnStav(p, a, ...stavNavic);
  const stav = kopie(a.effects ?? []);
  rozdel(p, a).effects = stav;
  plocha(a, { pravidla: kdy.map(k => [k, "useActivity", "zasah"]), ...dalsi });
}
function reakce(p, kdy) {
  const a = sesilaci(p);
  if (!a || a.useConditionText) return false;
  a.useConditionText = `reaction === "${kdy}"`;
}
/** Kouzelníka vlastní plocha nezasáhne. Zápis „-self“ zná Midi. */
function vynechKouzlice(p) {
  sluc(p.system, { target: { affects: { type: p.system.target?.affects?.type || "creature", special: "-self" } } });
}
/** Kouzlo s více možnostmi: hra se zeptá, kterou chceš. Jinak by cíl dostal všechny. */
function vyberUcinek(p) {
  const a = seznam(p).find(x => (x.effects?.length ?? 0) > 1);
  if (!a) return false;
  sluc(a, { midiProperties: { chooseEffects: true } });
}
function svetelny(p, { bright, dim, sekund, name, anim }) {
  const u = ucinek(p, id16("Svetlo"), { name, img: p.img, description: "<p>Zhasneš ji tak, že účinek zrušíš.</p>", duration: { value: sekund, units: "seconds", expiry: null }, flags: { dae: { selfTarget: true, stackable: "noneName" } } });
  zmeny(u, ...[["bright", bright], ["dim", dim], ["color", "#ffb433"], ["alpha", 0.25], ["animation.type", anim]].map(([k, v]) => zmena(`token.light.${k}`, v, "override", { phase: "final" })));
  return u;
}
function zapal(p, vzor, svetlo) {
  const u = svetelny(p, svetlo), z = id16("Zapal");
  p.system.activities[z] = {
    _id: z, type: "utility", name: "Zapálit", sort: -100, activation: { type: "action", value: 1, condition: "", override: true },
    consumption: { spellSlot: false, scaling: { allowed: false }, targets: [] }, duration: { value: "1", units: "hour", override: true },
    range: { units: "self", override: true }, target: { override: true, prompt: false, template: { type: "" }, affects: { type: "self", count: "", choice: false } },
    effects: [{ _id: u._id, uuid: null, level: {} }]
  };
}

/** Oslabené hejno: jedna činnost, kostky se změní samy, když hejnu klesnou životy na polovinu. */
function hejno(p) {
  if (p.type !== "weapon") return false;
  const utoky = seznam(p).filter(a => a.type === "attack"), slaby = utoky.find(a => /^oslab|bloodied/i.test(a.name ?? ""));
  const silny = utoky.find(a => a !== slaby), plne = p.system.damage?.base, pul = slaby?.damage?.parts?.[0];
  if (!slaby || !silny || !silny.damage?.includeBase || !plne?.number || !pul?.number || plne.denomination !== pul.denomination || plne.custom?.enabled) return false;
  const jeSilne = "max(0, min(1, floor((2 * @attributes.hp.value - 1) / @attributes.hp.max)))";
  const stalaPlne = plne.bonus ? ` + ${plne.bonus}` : "";
  if ((plne.bonus ?? "") !== (pul.bonus ?? "") && pul.bonus) return false;
  plne.custom = { enabled: true, formula: `(${pul.number} + ${plne.number - pul.number} * ${jeSilne})d${plne.denomination}${stalaPlne}` };
  sluc(slaby, { midiProperties: { automationOnly: true } });
  return true;
}

/* ------------------------------ doplňky (druhé kolo) ------------------------------ */
// Běží až po knihovně a smí běžet i na předmětu, který už knihovna jednou upravila.

/** Skončí, jakmile cíl utrpí jakékoli zranění. */
const konciZranenim = u => u && sluc(zmiziPoUspechu(u), { flags: { dae: { specialDuration: ["isDamaged"] } } });
const vsechnyKonciZranenim = p => { const a = prvni(p, "save"), u = ucinkyAktivity(p, a); if (!u.length) return false; u.forEach(konciZranenim); };
/** Neviditelnost padá, když její držitel zaútočí, zraní nebo sešle jiné kouzlo. */
const prozradiSe = p => { const u = p.effects?.find(e => e.statuses?.includes("invisible")); if (!u) return false; sluc(u, { flags: { [ID]: { konciCinem: true } } }); };
/** Stálá vlastnost přímo na kartě. */
const stale = (p, ...z) => { zmeny(ucinek(p, id16("Stale"), { name: p.name, img: p.img, transfer: true, disabled: false, duration: { value: null, units: "seconds", expiry: null } }), ...z); };
const vyhodaProti = (...stavy) => p => stale(p, zmena("flags.automated-conditions-5e.save.advantage", stavy.map(s => `riderStatuses.${s}`).join(" || "), "custom"));
const sveti = (u, bright, dim, barva = "#ffb433", anim = "torch") => zmeny(u, ...[["bright", bright], ["dim", dim], ["color", barva], ["alpha", 0.25], ["animation.type", anim]].map(([k, v]) => zmena(`token.light.${k}`, v, "override", { phase: "final" })));
/** Opravdová tma nebo mlha: do plochy ani z ní není vidět, figurky uvnitř zmizí. */
const zastreno = (barva, animace) => p => { vlajka(p, { tma: { barva, animace } }); };
/** Zdroj světla, který hoří jen určený čas a pak spotřebuje kus nebo olej. */
function hori(p, { sekund, bright, dim, jmeno, druh, olej }) {
  const a = seznam(p).find(x => x.type === "utility");
  if (!a) return false;
  const u = ucinek(p, id16("Svetlo"), { name: jmeno, img: p.img, transfer: false, description: "<p>Zhasneš ji dalším kliknutím na předmět. Zbylý čas zůstane na příště.</p>", duration: { value: sekund, units: "seconds", expiry: null }, flags: { dae: { selfTarget: true, stackable: "noneName" }, [ID]: { druh: "ohen" } } });
  sveti(u, bright, dim);
  a.effects = [{ _id: u._id, uuid: null, level: {} }];
  sluc(a, { name: druh === "pochoden" ? "Zapálit nebo zhasnout" : "Rozsvítit nebo zhasnout", consumption: { spellSlot: false, targets: [], scaling: { allowed: false } }, target: { override: true, prompt: false, template: { type: "", size: "" }, affects: { type: "self", count: "", choice: false } }, midiProperties: { identifier: "svetlo" } });
  vlajka(p, { svetlo: { druh, sekund, olej: !!olej } });
}
/** Zranění na začátku tahu, dokud ho někdo akcí neuhasí. */
function horiCil(u, kostky, typ = "fire") {
  zmeny(zmiziPoUspechu(u), zmena("flags.midi-qol.OverTime", `turn=start, damageRoll=${kostky}, damageType=${typ}, saveDC=-10, saveAbility=dex, actionSave=dialog, saveCount=1-, label=Uhasit oheň akcí`, "override", { phase: "final", replacement: "origin" }));
}
/** Bytost, která to má na kartě: samo se spustí v daný okamžik. kdy = zacatek | konec | kdoZacne | smrt */
function samoSeDeje(p, kdy, dosah, dalsi = {}) {
  const a = prvni(p, "save", "damage");
  if (!a) return false;
  samocinna(a, "aura", a.name || p.name);
  a.target.affects.count = "";
  vlajka(p, { aura: { kdy, dosah, ...dalsi } });
  return a;
}
function novaCinnost(p, data) {
  const id = id16("Cinnost");
  p.system.activities ??= {};
  return (p.system.activities[id] ??= sluc({ _id: id, type: "damage", name: p.name, sort: 0, activation: { type: "", value: null, condition: "", override: true }, consumption: { spellSlot: false, targets: [], scaling: { allowed: false } }, effects: [] }, data));
}
const kostky = (number, denomination, type, bonus = "") => ({ number, denomination, bonus, types: [type], custom: { enabled: false, formula: "" }, scaling: { mode: "", number: null, formula: "" } });
/** Podlý útok nestvůr: jednou za tah, s výhodou nebo se spojencem u cíle. */
const podly = k => p => {
  const d = prvni(p, "damage");
  if (d) samocinna(d, "zraneni");
  stale(p, zmena("flags.automated-conditions-5e.damage.bonus", `bonus=${k}; oncePerTurn; hasAttack && itemType === 'weapon' && (hasAdvantage || (!hasDisadvantage && checkNearby(opponentId, 'enemy', 1.5, {count: (distance <= 1.5 ? 2 : 1)})))`, "custom"));
};
const vzdor = kolik => p => { vlajka(p, { vzdor: kolik }); };
const unik = (p, dc, zraneni = "") => {
  const u = p.effects?.find(e => e.statuses?.includes("grappled"));
  if (!u) return false;
  zmeny(zmiziPoUspechu(u), zmena("flags.midi-qol.OverTime", `turn=start, ${zraneni}saveDC=${dc}, saveAbility=ath|acr, rollType=skill, actionSave=dialog, saveCount=1-, label=Vyprostit se`, "override", { phase: "final", replacement: "origin" }));
};

const lampa = { sekund: 21600, bright: 4.5, dim: 13.5, jmeno: "Rozsvícená lampa", druh: "lampa", olej: true };
export const DOPLNKY = {
  /* --- světla, která hoří --- */
  torch: p => hori(p, { sekund: 3600, bright: 6, dim: 12, jmeno: "Hořící pochodeň", druh: "pochoden" }),
  lamp: p => hori(p, lampa),
  "hooded-lantern": p => hori(p, { ...lampa, bright: 9, dim: 18, jmeno: "Rozsvícená lucerna" }),
  "bullseye-lantern": p => hori(p, { ...lampa, bright: 18, dim: 36, jmeno: "Rozsvícená lucerna" }),
  candle: p => hori(p, { sekund: 3600, bright: 0, dim: 1.5, jmeno: "Hořící svíčka", druh: "pochoden" }),
  "produce-flame"(p) {
    const a = prvni(p, "utility");
    if (!a) return false;
    const u = ucinek(p, id16("Svetlo"), { name: "Plamen v dlani", img: p.img, duration: { value: 600, units: "seconds", expiry: null }, flags: { dae: { selfTarget: true, stackable: "noneName" } } });
    sveti(u, 6, 12);
    a.effects = [{ _id: u._id, uuid: null, level: {} }];
  },
  daylight(p) { const a = sesilaci(p); if (!a) return false; plocha(a, { svetlo: { bright: 18, dim: 18, color: "#fff4cf" } }); },
  moonbeam(p) { const a = sesilaci(p); if (!a) return false; plochaJenSvetlo(a, { bright: 0, dim: 1.5, color: "#bcd2ff" }); },
  "wall-of-fire"(p) { for (const a of seznam(p).filter(x => !x.midiProperties?.automationOnly)) plochaJenSvetlo(a, { bright: 6, dim: 12, color: "#ff7a2a", animationType: "torch" }); },
  "create-bonfire"(p) { const a = sesilaci(p); if (!a) return false; plochaJenSvetlo(a, { bright: 6, dim: 12, color: "#ff8c2a", animationType: "torch" }); },

  /* --- tma a mlha --- */
  "hunger-of-hadar": zastreno("#07000f", "magicalGloom"),
  darkness: zastreno("#000000", "magicalGloom"),
  "fog-cloud": zastreno("#8d959c", "denseSmoke"),
  "stinking-cloud": zastreno("#8a8f3c", "denseSmoke"),
  cloudkill: zastreno("#5f7a2e", "denseSmoke"),
  "sleet-storm": zastreno("#a9bccb", "denseSmoke"),
  "incendiary-cloud": zastreno("#5a3a2a", "denseSmoke"),
  "rup-dymovnice": p => dym(p, "V dýmu", 3, "9"),
  "j:Oblak mlhy": p => (p.system.identifier ? false : dym(p, "V mlze", 6, "18")),

  /* --- lektvary a předměty --- */
  "potion-of-invisibility": prozradiSe,
  invisibility: prozradiSe,
  "alchemists-fire"(p) {
    const u = p.effects?.find(e => /^Hoř/.test(e.name));
    if (!u) return false;
    sluc(u, { name: "Hoření", description: "<p>Na začátku svého tahu utrpíš 1k4 ohnivého zranění. Akcí si lehneš a oheň uhasíš.</p>" });
    horiCil(u, "1d4");
  },
  "holy-water"(p) { vlajka(p, { jenNa: ["undead", "fiend"] }); },
  "cloak-of-elvenkind"(p) {
    stale(p, zmena("system.skills.ste.roll.mode", 1, "add"));
  },

  /* --- hrdinové --- */
  "fighting-style-great-weapon-fighting": p => stale(p, zmena("flags.automated-conditions-5e.damage.modifier", "modifier=min3; twoHanded && mwak", "custom")),
  "lightning-resistance": p => stale(p, zmena("system.traits.dr.value", "lightning", "add")),
  "protection-from-poison"(p) {
    const u = p.effects?.find(e => !e.transfer);
    if (!u) return false;
    zmeny(u, zmena("flags.automated-conditions-5e.save.advantage", "riderStatuses.poisoned", "custom"));
    vlajka(p, { sejmi: ["poisoned"] });
  },
  "guiding-bolt"(p) {
    const u = ucinkyAktivity(p, prvni(p, "attack"))[0];
    if (!u) return false;
    sluc(zmiziPoUspechu(u), { flags: { dae: { specialDuration: ["isAttacked"] } } });
    zmeny(u, zmena("flags.midi-qol.grants.advantage.attack.all", 1));
  },
  "chill-touch"(p) {
    const u = ucinkyAktivity(p, prvni(p, "attack"))[0];
    if (!u) return false;
    zmeny(u, zmena("system.traits.di.value", "healing", "add"));
  },

  /* --- kouzla --- */
  sleep(p) {
    const a = prvni(p, "save"), u = ucinkyAktivity(p, a)[0];
    if (!u) return false;
    sluc(zmiziPoUspechu(u), { name: "Usíná", flags: { [ID]: { druh: "usina" }, dae: { specialDuration: ["isDamaged"] } } });
    zmeny(u, zmena("flags.midi-qol.OverTime", `turn=end, saveDC=${so(a)}, saveAbility=wis, saveMagic=true, allowIncapacitated=true, saveCount=1-, failCount=1+function.rubUsnul, label=Spánek`, "override", { phase: "final", replacement: "origin" }));
  },
  "hypnotic-pattern": vsechnyKonciZranenim,
  "charm-person": vsechnyKonciZranenim,
  suggestion: vsechnyKonciZranenim,
  "animal-friendship": vsechnyKonciZranenim,
  "dominate-person": poZraneniZnovu,
  "dominate-monster": poZraneniZnovu,
  "dominate-beast": poZraneniZnovu,
  "melfs-acid-arrow"(p) {
    const a = prvni(p, "attack"), u = ucinkyAktivity(p, a)[0], d = prvni(p, "damage");
    if (!u) return false;
    if (d) samocinna(d, "zraneni");
    sluc(zmiziPoUspechu(u), { duration: { value: 12, units: "seconds", expiry: null } });
    zmeny(u, zmena("flags.midi-qol.OverTime", "turn=end, damageRoll=(@spellLevel)d4, damageType=acid, removeCondition=true, label=Kyselina", "override", { phase: "final", replacement: "origin" }));
  },
  regenerate(p) {
    const u = ucinkyAktivity(p, prvni(p, "heal"))[0];
    if (!u) return false;
    zmeny(u, zmena("flags.midi-qol.OverTime", "turn=start, damageRoll=1, damageType=healing, label=Regenerace", "override", { phase: "final" }));
  },
  thunderwave(p) { if (!prvni(p, "save")) return false; vlajka(p, { odtlac: 3 }); vynechKouzlice(p); },
  "power-word-stun"(p) {
    const u = p.effects?.find(e => e.statuses?.includes("stunned")), a = prvni(p, "utility");
    if (!u || !a) return false;
    zmeny(zmiziPoUspechu(u), zmena("flags.midi-qol.OverTime", "turn=end, saveDC=@attributes.spell.dc, saveAbility=con, saveMagic=true, allowIncapacitated=true, saveCount=1-, label=Slovo moci", "override", { phase: "final", replacement: "origin" }));
    if (a.effects?.length > 1) sluc(a, { midiProperties: { chooseEffects: true } });
  },
  "death-ward"(p) {
    const u = p.effects?.find(e => !e.transfer);
    if (!u) return false;
    sluc(u, { flags: { [ID]: { druh: "znameni" } } });
  },
  "protection-from-evil-and-good"(p) {
    const u = p.effects?.find(e => !e.transfer);
    if (!u) return false;
    zmeny(u, zmena("flags.automated-conditions-5e.grants.attack.disadvantage", "['aberration', 'celestial', 'elemental', 'fey', 'fiend', 'undead'].some(t => rollingActor.creatureType.includes(t));", "custom"));
  },
  "mirror-image"(p) {
    const u = (p.effects ?? []).filter(e => /^Dvojník/.test(e.name));
    if (!u.length) return false;
    for (const e of u) sluc(e, { flags: { [ID]: { druh: "dvojnik" } } });
  },
  sanctuary(p) {
    const u = p.effects?.find(e => !e.transfer);
    if (!u) return false;
    sluc(u, { flags: { [ID]: { druh: "azyl", konciCinem: true } } });
  },

  /* --- nestvůry --- */
  "fire-aura": p => !!samoSeDeje(p, "konec", 1.5),
  "death-burst": (p) => {
    const metru = Number(textu(p).match(/do (\d+(?:,\d+)?) m/)?.[1]?.replace(",", ".")) || 1.5;
    return !!samoSeDeje(p, "smrt", metru, { vsichni: true });
  },
  "j:Fialová boule"(p) {
    novaCinnost(p, { type: "save", name: "Boule praskne (neúspěch: 1 stupeň kontaminace)", save: { ability: ["con"], dc: { calculation: "", formula: "12" } }, damage: { onSave: "none", parts: [] } });
    return !!samoSeDeje(p, "smrt", 1.5, { vsichni: true });
  },
  "j:Studí"(p) {
    novaCinnost(p, { damage: { parts: [{ ...kostky(null, null, "cold"), custom: { enabled: true, formula: "5" } }] } });
    return !!samoSeDeje(p, "zacatek", 3);
  },
  "j:Oslepivé svítání"(p) {
    const a = samoSeDeje(p, "kdoZacne", 6, { pohled: true });
    if (!a) return false;
    const u = ucinek(p, id16("Oslepen"), { name: "Oslepený svítáním", img: p.img, statuses: ["blinded"], duration: { value: 6, units: "seconds", expiry: "targetStart" } });
    a.effects = [{ _id: u._id, uuid: null, level: {}, onSave: false }];
  },
  "radiant-gaze"(p) {
    const a = prvni(p, "save"), d = prvni(p, "damage");
    if (!a) return false;
    if (d) { a.damage = { onSave: "half", parts: kopie(d.damage?.parts ?? []) }; samocinna(d, "zraneni"); }
    return !!samoSeDeje(p, "kdoZacne", 9, { pohled: true });
  },
  gibbering: p => !!samoSeDeje(p, "kdoZacne", 6, { tabulka: { kostka: "1d8", radky: [[4, "nedělá nic"], [6, "nemá akci ani bonusovou akci a celý pohyb jde náhodným směrem"], [8, "zaútočí zblízka na náhodnou bytost v dosahu, nebo nedělá nic"]] } }),
  whelm: p => unik(p, 14, "damageRoll=2d8, damageType=bludgeoning, "),
  smother: p => unik(p, 13, "damageRoll=2d6+3, damageType=bludgeoning, "),
  "thunder-blast"(p) {
    const a = prvni(p, "save");
    if (!a) return false;
    doplnStav(p, a, "prone", "Ležící");
    vlajka(p, { odtlac: 3 });
    vynechKouzlice(p);
  },
  evasion: p => (p.effects?.some(e => e.system?.changes?.some(z => /superSaver/.test(z.key))) ? false : stale(p, zmena("flags.midi-qol.superSaver.dex", 1))),
  devotion: vyhodaProti("charmed", "frightened"),
  bravery: vyhodaProti("frightened"),
  "undead-fortitude": p => { vlajka(p, { houzevnatost: true }); },
  "vzdor-1": vzdor(1), "vzdor-2": vzdor(2), "vzdor-3": vzdor(3),
  "j:Dvakrát ne": vzdor(2),
  "sneak-attack-1-turn": p => { const k = textu(p).match(/(\d+)d6/)?.[1]; return k ? podly(`${k}d6`)(p) : false; },
  "j:Ze zálohy": podly("1d6[piercing]"),
  "j:Křehký kámen": p => stale(p, zmena("system.traits.dv.value", "thunder", "add"), zmena("system.traits.dv.value", "bludgeoning", "add", { _id: "rubDvBludgeon000" })),
  "legendary-resistance": p => { vlajka(p, { vzdor: Number(p.name.match(/(\d)/)?.[1]) || 3, legendarni: true }); },
  "undeniable-faith": p => stale(p, zmena("flags.automated-conditions-5e.concentration.success", 1, "custom")),
  "blurred-form": p => stale(p, zmena("flags.automated-conditions-5e.grants.attack.disadvantage", "!opponentActor.statuses.incapacitated", "custom")),

  /* --- léčení stavů, ochrany a vzácné věci --- */
  "lesser-restoration": p => { vlajka(p, { sejmi: ["paralyzed", "blinded", "poisoned", "deafened"], sejmiJeden: true }); },
  "greater-restoration": p => { vlajka(p, { sejmi: ["petrified", "charmed", "cursed"], sejmiJeden: true }); },
  heal: p => { vlajka(p, { sejmi: ["blinded", "deafened", "poisoned"] }); },
  "keoghtoms-ointment": p => { vlajka(p, { sejmi: ["poisoned"] }); },
  "mind-blank"(p) { const u = p.effects?.find(e => !e.transfer) ?? pridejUcinek(p, "Ukrytá mysl", 86400); return u ? zmeny(u, zmena("system.traits.di.value", "psychic", "add"), zmena("system.traits.ci.value", "charmed", "add")) : false; },
  "freedom-of-movement"(p) { const u = p.effects?.find(e => !e.transfer) ?? pridejUcinek(p, "Volnost pohybu", 3600); return u ? zmeny(u, zmena("system.traits.ci.value", "paralyzed", "add"), zmena("system.traits.ci.value", "restrained", "add")) : false; },
  haste(p) { const u = p.effects?.find(e => e.name === "Zrychlený"); if (!u) return false; sluc(u, { flags: { [ID]: { druh: "rychlost" } } }); },
  "delerium-blast"(p) {
    const a = prvni(p, "save");
    if (!a) return false;
    if (!a.damage?.parts?.length) a.damage = { onSave: "half", parts: [{ ...kostky(10, 6, "psychic"), scaling: { mode: "whole", number: 2, formula: "" } }] };
    const u = ucinek(p, id16("Stav"), { name: "Ochromená mysl", img: p.img, statuses: ["incapacitated"], duration: { value: 12, units: "seconds", expiry: "targetEnd" } });
    a.effects = [...(a.effects ?? []), { _id: u._id, uuid: null, level: {}, onSave: false }];
  },
  "cloak-of-protection": p => (p.effects?.some(e => e.system?.changes?.some(z => /save\.bonus/.test(z.key))) ? false : stale(p, zmena("system.rolls.ability.save.bonus", "+1", "add"))),
  "lord-commanders-badge"(p) {
    const u = ucinek(p, id16("Rozkaz"), { name: "Rozkaz lorda velitele", img: p.img, description: "<p>Výhoda k útokům a záchranám, dokud máš dočasné životy.</p>", duration: { value: 3600, units: "seconds", expiry: null }, flags: { [ID]: { druh: "agathys" } } });
    zmeny(u, zmena("flags.midi-qol.advantage.attack.all", 1), zmena("flags.midi-qol.advantage.save.all", 1));
    p.system.uses = { max: "1", spent: 0, recovery: [{ period: "dawn", type: "recoverAll" }] };
    novaCinnost(p, { type: "heal", name: "Zahřmít rozkaz", activation: { type: "action", value: 1, override: true }, consumption: { spellSlot: false, targets: [{ type: "itemUses", target: "", value: "1", scaling: {} }] }, healing: { ...kostky(null, null, "temphp"), custom: { enabled: true, formula: "20" } }, range: { value: "90", units: "m", override: true }, target: { override: true, prompt: false, template: { type: "" }, affects: { type: "ally", count: "12", choice: false } }, effects: [{ _id: u._id, uuid: null, level: {} }] });
  },
  "bottled-comet"(p) {
    novaCinnost(p, { type: "save", name: "Hodit (neúspěch: i 1 stupeň kontaminace)", activation: { type: "action", value: 1, override: true }, range: { value: "9", units: "m", override: true }, target: { override: true, prompt: true, template: { type: "sphere", size: "6", units: "m", count: "" }, affects: { type: "creature", count: "", choice: false } }, save: { ability: ["con"], dc: { calculation: "", formula: "15" } }, damage: { onSave: "none", parts: [kostky(8, 6, "necrotic")] } });
  },
  "refined-delerium-dust"(p) {
    const u = ucinek(p, id16("Prach"), { name: "Delerijní opojení", img: p.img, duration: { value: 60, units: "seconds", expiry: "turnStart" }, flags: { dae: { selfTarget: true } } });
    zmeny(u, zmena("flags.midi-qol.advantage.attack.msak", 1), zmena("flags.midi-qol.advantage.attack.rsak", 1), zmena("flags.midi-qol.magicResistance.all", 1));
    novaCinnost(p, { type: "utility", name: "Pozřít celý váček (1 stupeň kontaminace)", activation: { type: "action", value: 1, override: true }, range: { units: "self", override: true }, target: { override: true, prompt: false, template: { type: "" }, affects: { type: "self", count: "" } }, roll: { formula: "", name: "", prompt: false, visible: false }, effects: [{ _id: u._id, uuid: null, level: {} }] });
  },
  "j:Dech zimy": p => { vlajka(p, { zhasina: 3 }); }
};
/** Kouzlo, které účinek jen popisovalo: založí ho a připojí k seslání. */
function pridejUcinek(p, name, sekund) {
  const a = sesilaci(p);
  if (!a) return null;
  const u = ucinek(p, id16("Ucinek"), { name, img: p.img, duration: { value: sekund, units: "seconds", expiry: null } });
  a.effects = [...(a.effects ?? []), { _id: u._id, uuid: null, level: {} }];
  return u;
}
/** Svitek, který kouzlo jen popisoval: sešle ho opravdu a spotřebuje se. */
function svitek(p) {
  const text = String(p.system.description?.value ?? ""), uuid = text.match(/@UUID\[(Compendium\.[^\]]*\.Item\.[^\]]+)\]/)?.[1];
  if (!uuid || seznam(p).length) return false;
  const cislo = (r, jinak) => Number(textu(p).match(r)?.[1]) || jinak;
  novaCinnost(p, { type: "cast", name: "Seslat ze svitku", activation: { type: "", override: false }, consumption: { spellSlot: false, targets: [{ type: "itemUses", target: "", value: "1", scaling: {} }] }, spell: { uuid, spellbook: false, challenge: { override: true, save: cislo(/SO záchranného hodu\s*:?\s*(\d+)/, 13), attack: cislo(/Bonus k útoku\s*:?\s*\+?(\d+)/, 5) } } });
}
const textu = p => String(p.system.description?.value ?? "").replace(/<[^>]*>/g, " ");
/** Jen světlo, pravidla plochy zůstanou, jak byla. */
const plochaJenSvetlo = (a, s) => { a.regionLight = sluc(a.regionLight ?? {}, { enabled: true, ...s }); };
/** Podrobený hází znovu pokaždé, když ho něco zraní. */
function poZraneniZnovu(p) {
  const a = prvni(p, "save"), u = ucinkyAktivity(p, a);
  if (!u.length) return false;
  for (const e of u) sluc(e, { flags: { [ID]: { poZraneni: { vlastnost: [a.save?.ability].flat()[0] ?? "wis" } } } });
}
/** Dýmovnice nebo mlha, která na kartě neměla plochu. */
function dym(p, name, polomer, dostrel) {
  const a = prvni(p, "utility");
  if (!a) return false;
  sluc(a, { duration: { value: "1", units: "minute", override: true }, range: { value: dostrel, units: "m", override: true }, target: { override: true, prompt: true, template: { type: "sphere", size: String(polomer), units: "m", count: "" }, affects: { type: "", count: "", choice: false } } });
  if (p.type === "consumable") vlajka(p, { plochaZVeci: true });
  vlajka(p, { tma: { barva: "#8d959c", animace: "denseSmoke" } });
  return uvnitr(p, tma(p, name, "Přes hustý dým nebo mlhu nevidíš a nikdo nevidí tebe."));
}
const doplnek = p => {
  for (const k of [p.system?.identifier, `j:${p.name}`]) if (k && Object.hasOwn(DOPLNKY, k)) return DOPLNKY[k];
  if (/^spell-scroll-/.test(p.system?.identifier ?? "")) return svitek;
  return null;
};

/**
 * Přepíše jeden předmět. Vstup jsou čistá data (item.toObject()), vrací upravenou kopii, nebo null.
 * Předmět z prvního kola dostane jen doplňky, nový obojí. Pasti má na starosti jiný modul.
 */
export function uprav(data) {
  const oznaceni = data.system?.identifier, verze = Number(data.flags?.[ID]?.verze) || 0;
  if (!data.system || verze >= VERZE || data.flags?.["rise-upira-pasti"]) return null;
  const dopln = doplnek(data), zaklad = !verze && Object.hasOwn(KNIHOVNA, oznaceni);
  if (!data.system.activities && !zaklad && !dopln) return null;
  let p = kopie(data), ano = false;
  const zkus = fn => {
    const q = kopie(p);
    try { if (fn(q) === false) return; } catch (e) { console.error(`${ID} | knihovna ${oznaceni || data.name}`, e); return; }
    p = q;
    ano = true;
  };
  if (zaklad) zkus(KNIHOVNA[oznaceni]);
  if (!verze && !ano && data.system.activities) zkus(q => hejno(q) || opakujePodleTextu(q));
  if (dopln) zkus(dopln);
  if (!ano) return null;
  vlajka(p, { verze: VERZE });
  return p;
}
