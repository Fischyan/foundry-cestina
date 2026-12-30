/**
 * Druhy pastí. Jen data a sestavení předmětů, do hry nic nezapisuje. Míry jsou v polích mapy (1 pole = 1,5 m).
 *
 * vel: velikost v polích · so: SO na všimnutí · hledat: dovednosti, kterými se dá najít · jenHledanim: pasivní Vnímání nestačí
 * nabiti: kolikrát sepne (null = pořád) · cil: "jeden" = kdo vstoupil, "vsichni" = všichni v oblasti účinku
 * kuzel, kruh: účinek dopadne do kužele nebo kruhu téhle velikosti · potom: kdo přijde do už spuštěné pasti, zraní jen jeho
 * podlaha: letící ji nespustí · zneskodni: možnosti [{popis, dov:[…], nastroj, so, volne}] · pokazi: "nic" | "o5" | "vzdy"
 * ven: jak se dostat z účinku · tah: před koncem tahu se hází znovu, "unava" přidá stupeň únavy
 */
export const ID = "rise-upira-pasti";
export const TYP = `${ID}.past`;
export const VERZE = 1;

const I = "icons/";
export const DRUHY = {
  sit: { nazev: "Padající síť", obr: "tools/fishing/net-simple-tan.webp", vel: [2, 2], so: 11, hledat: ["prc", "inv"], nabiti: 1, cil: "jeden", podlaha: true,
    text: "Nad hlavou zavrzalo dřevo. Pak se snesla síť.", zachrana: ["dex", 12], stav: { jmeno: "V síti", statuses: ["restrained"], minut: 60 },
    zneskodni: [{ popis: "Přestřihnout provázek", volne: true }], ven: { popis: "Dostat se ze sítě", dov: ["ath", "acr"], so: 12 } },
  oko: { nazev: "Železná čelist", obr: "environment/traps/trap-jaw-steel.webp", vel: [1, 1], so: 13, hledat: ["prc", "inv", "sur"], nabiti: 1, cil: "jeden", podlaha: true,
    text: "Pod nohou cvaklo železo.", zachrana: ["dex", 13], zraneni: [["2d6", "piercing"]], stav: { jmeno: "Noha v čelisti", statuses: ["restrained"], minut: 60 },
    zneskodni: [{ popis: "Sklapnout ji holí", volne: true }], ven: { popis: "Rozevřít čelist", dov: ["ath"], so: 13 } },
  podlaha: { nazev: "Shnilá podlaha", obr: "environment/traps/grate-steel.webp", vel: [2, 2], so: 15, hledat: ["inv", "prc"], jenHledanim: true, nabiti: null, cil: "jeden", podlaha: true, jama: true,
    text: "Prkna povolila bez varování. Dole je tma.", zraneni: [["3d6", "bludgeoning"]], stav: { jmeno: "Dole pod podlahou", statuses: ["prone"], stoji: true, minut: 60 },
    zneskodni: [{ popis: "Položit přes díru prkna", volne: true }], ven: { popis: "Vylézt nahoru", dov: ["ath"], so: 10 } },
  jama: { nazev: "Jáma s kůly", obr: "commodities/metal/fragments-steel-barbed.webp", vel: [2, 2], so: 15, hledat: ["inv", "sur", "prc"], nabiti: null, cil: "jeden", podlaha: true, jama: true,
    text: "Zem se propadla. Na dně někdo pečlivě zatloukl kůly.", zraneni: [["3d6", "bludgeoning"], ["3d8", "piercing"]], stav: { jmeno: "V jámě", statuses: ["prone"], stoji: true, minut: 60 },
    zneskodni: [{ popis: "Zakrýt jámu", volne: true }], ven: { popis: "Vylézt z jámy", dov: ["ath"], so: 13 } },
  strop: { nazev: "Padající strop", obr: "environment/settlement/building-rubble.webp", vel: [4, 4], so: 11, hledat: ["prc", "inv"], nabiti: 1, cil: "vsichni",
    text: "Prach padá v tenkém pramínku. Pak pramínek ztloustl.", zachrana: ["dex", 15], zraneni: [["4d10", "bludgeoning"]], polovina: true, tezkyTeren: true,
    zneskodni: [{ popis: "Podepřít trám", dov: ["ath", "inv"], so: 13 }], pokazi: "o5" },
  socha: { nazev: "Socha chrlící oheň", obr: "magic/fire/blast-jet-stream-splash.webp", vel: [2, 1], kuzel: 3, so: 15, hledat: ["prc", "inv", "arc", "rel"], nabiti: null, cil: "vsichni", podlaha: true,
    text: "Dlaždice klesla o prst. Kamenná ústa se nadechla.", zachrana: ["dex", 15], zraneni: [["4d10", "fire"]], polovina: true,
    zneskodni: [{ popis: "Porušit znamení na soše", dov: ["arc", "rel", "slt"], so: 13 }, { popis: "Zarazit hřeb pod dlaždici", dov: ["slt"], nastroj: "thief", so: 13 }], pokazi: "o5" },
  sipky: { nazev: "Otrávené šipky", obr: "skills/ranged/dart-thrown-poison-green.webp", vel: [2, 1], so: 15, hledat: ["prc", "inv"], nabiti: 3, cil: "jeden", podlaha: true,
    text: "Zeď si odplivla. Něco tenkého zasvištělo vzduchem.", zachrana: ["dex", 13], zraneni: [["4d6", "poison"]],
    zneskodni: [{ popis: "Zacpat dírky", dov: ["slt", "inv"], so: 13 }, { popis: "Zarazit hřeb pod dlaždici", dov: ["slt"], nastroj: "thief", so: 13 }], pokazi: "o5" },
  jehla: { nazev: "Jehla v zámku", obr: "tools/fasteners/pin-spiked.webp", vel: [1, 1], so: 15, hledat: ["prc", "inv"], nabiti: 1, cil: "jeden", spoustec: "dvere",
    text: "Zámek cvakl. A bodl.", zachrana: ["con", 13], zraneni: [["2d10", "poison"]], polovina: true, stav: { jmeno: "Otrava z jehly", statuses: ["poisoned"], minut: 60 },
    zneskodni: [{ popis: "Vytáhnout jehlu", dov: ["slt"], nastroj: "thief", so: 15 }], pokazi: "vzdy" },
  zvon: { nazev: "Valící se balvan", obr: "magic/earth/projectile-stone-boulder-brown.webp", vel: [2, 6], so: 13, hledat: ["prc", "inv"], nabiti: 1, cil: "vsichni",
    text: "Nahoře prasklo lano. Něco obrovského se rozhodlo, že půjde dolů.", zachrana: ["dex", 15], zraneni: [["4d10", "bludgeoning"]], stav: { jmeno: "Na zemi", statuses: ["prone"], minut: 1 },
    zneskodni: [{ popis: "Zaklínit ho", dov: ["ath"], so: 15 }], pokazi: "o5" },
  bahno: { nazev: "Bahnitá skluzavka", obr: "magic/control/silhouette-fall-slip-prone.webp", vel: [2, 3], so: 10, hledat: ["prc", "sur"], nabiti: null, cil: "jeden", podlaha: true,
    text: "Nohy jely dolů. Zbytek těla to zjistil o chvíli později.", zachrana: ["dex", 12], stav: { jmeno: "Na zemi", statuses: ["prone"], minut: 1 },
    zneskodni: [{ popis: "Natáhnout lano", volne: true }] },
  drat: { nazev: "Provázek s rolničkami", obr: "sundries/survival/rope-wrapped-brown.webp", vel: [2, 1], so: 12, hledat: ["prc", "inv"], nabiti: 1, cil: "jeden", podlaha: true, bezHodu: true,
    text: "O kotník se otřel provázek. Někde vepředu zacinkaly rolničky.", vzkaz: "Poplach: kdo je poblíž, ten o družině ví.",
    zneskodni: [{ popis: "Přestřihnout provázek", dov: ["slt"], so: 10 }], pokazi: "vzdy" },
  led: { nazev: "Tenký led", obr: "magic/water/barrier-ice-crystal-wall-jagged-blue.webp", vel: [4, 4], so: 12, hledat: ["sur", "nat", "prc"], nabiti: null, cil: "jeden", podlaha: true, jama: true, podminka: "led",
    text: "Led zazpíval. Pak přestal.", zachrana: ["dex", 13], stav: { jmeno: "V ledové vodě", statuses: [], stoji: true, minut: 60 }, tah: { popis: "Mráz", zachrana: ["con", 10], unava: true },
    zneskodni: [], ven: { popis: "Dostat se z vody", dov: ["ath"], so: 12 } },
  sliz: { nazev: "Sliz na stropě", obr: "magic/acid/dissolve-drip-droplet-smoke.webp", vel: [1, 1], so: 13, hledat: ["prc", "nat"], nabiti: 1, cil: "jeden",
    text: "Ze stropu se natáhla lesklá kapka a pustila se.", zachrana: ["dex", 12], zraneni: [["1d10", "acid"]], stav: { jmeno: "Sliz na těle", statuses: [], kazdyTah: ["1d10", "acid"], minut: 10 },
    zneskodni: [{ popis: "Spálit ho pochodní", volne: true }], ven: { popis: "Seškrábnout sliz", volne: true } },
  plisen: { nazev: "Plíseň, která krade teplo", obr: "magic/water/snowflake-ice-blue.webp", vel: [3, 3], so: 12, hledat: ["nat", "sur", "prc"], nabiti: null, cil: "jeden", setrvani: true,
    text: "V rohu je zima. Taková, co má hlad.", zachrana: ["con", 12], zraneni: [["3d10", "cold"]], polovina: true,
    zneskodni: [{ popis: "Zasypat ji solí", volne: true }] },
  trni: { nazev: "Živé trní", obr: "magic/nature/vines-thorned-curled-glow-green.webp", vel: [2, 2], so: 10, hledat: ["nat", "sur", "prc"], nabiti: null, cil: "jeden",
    text: "Trny jsou dlouhé jako prst a všechny se dívají stejným směrem.", zachrana: ["dex", 12], zraneni: [["2d10", "slashing"]],
    zneskodni: [{ popis: "Prosekat cestu", volne: true }] },
  znak: { nazev: "Strážný znak", obr: "magic/symbols/runes-star-pentagon-orange.webp", vel: [1, 1], kruh: 4, so: 15, hledat: ["inv", "arc"], jenHledanim: true, nabiti: 1, cil: "vsichni", spoustec: "dvere",
    text: "Na dřevě se rozsvítil znak. Zvuk přišel až potom.", zachrana: ["dex", 15], zraneni: [["5d8", "thunder"]], polovina: true,
    zneskodni: [{ popis: "Setřít znak", dov: ["arc"], so: 15 }], pokazi: "o5" },
  plyn: { nazev: "Jedovatý plyn", obr: "magic/air/fog-gas-smoke-dense-green.webp", vel: [4, 4], so: 14, hledat: ["prc", "inv"], nabiti: null, cil: "vsichni", potom: "jeden", setrvani: true, mlha: "#4f7a2a",
    text: "Něco zasyčelo. Vzduch zhoustl a zezelenal.", zachrana: ["con", 13], zraneni: [["4d8", "poison"]], polovina: true,
    zneskodni: [{ popis: "Ucpat trysky", dov: ["slt", "ath"], so: 13 }], pokazi: "o5" }
};
for (const d of Object.values(DRUHY)) d.obr = I + d.obr;
/** Kreslené díry na mapu; ostatní pasti ukazuje jejich ikona. */
const KRESBY = { podlaha: "jama", jama: "kuly", led: "led" };
export const obrazekNaMapu = druh => (KRESBY[druh] ? `modules/${ID}/obr/${KRESBY[druh]}.svg` : DRUHY[druh]?.obr);

const id16 = s => s.replace(/[^A-Za-z0-9]/g, "").padEnd(16, "0").slice(0, 16);
export const idKarty = druh => id16(`rupast${druh}`);
export const idCinnosti = (druh, co = "z") => id16(`rup${co}${druh}`);
export const idUcinku = druh => id16(`rupu${druh}`);

const kostky = ([vzorec, typ]) => { const [n, k] = vzorec.split("d").map(Number); return { number: n, denomination: k, bonus: "", types: [typ], custom: { enabled: false, formula: "" }, scaling: { mode: "", number: null, formula: "" } }; };
const cinnost = (_id, name, navic) => ({
  _id, name, sort: 0, activation: { type: "special", value: null, override: false, condition: "" }, consumption: { scaling: { allowed: false }, spellSlot: false, targets: [] },
  description: { chatFlavor: "" }, duration: { units: "inst", concentration: false, override: false }, range: { override: false, units: "any", special: "" },
  target: { template: { contiguous: false, units: "m", type: "" }, affects: { choice: false, count: "", type: "creature", special: "" }, override: true, prompt: false },
  uses: { spent: 0, recovery: [], max: "" }, effects: [], ...navic
});
const zachrana = (vlastnost, so) => ({ ability: [vlastnost], dc: { calculation: "", formula: String(so) } });
const zmena = (key, value, type, dalsi = {}) => ({ key, value: String(value), type, phase: "initial", priority: null, ...dalsi });

/** Předmět, ze kterého past hází. `uprava` umí změnit čísla pro jednu konkrétní past v příbězích (záchrana, zranění). */
export function predmet(druh, uprava = {}, klic = druh) {
  const d = { ...DRUHY[druh], ...uprava }, activities = {}, effects = [];
  if (d.stav) {
    const s = d.stav, changes = [];
    if (s.stoji) changes.push(zmena("system.attributes.movement.multiplier", 0, "multiply"));
    if (s.kazdyTah) changes.push(zmena("flags.midi-qol.OverTime", `turn=start, damageRoll=${s.kazdyTah[0]}, damageType=${s.kazdyTah[1]}, label=${s.jmeno}`, "override", { phase: "final" }));
    effects.push({ _id: idUcinku(klic), name: s.jmeno, img: d.obr, type: "base", disabled: false, transfer: false, statuses: s.statuses ?? [], description: "",
      duration: { value: s.minut ?? 60, units: "minutes", expiry: null }, system: { changes }, flags: { dae: { expiryMode: "delete" }, [ID]: { druh: klic, ven: !!d.ven } } });
  }
  const ucinky = effects.map(e => ({ _id: e._id, onSave: false }));
  if (!d.bezHodu) {
    const parts = (d.zraneni ?? []).map(kostky), _id = idCinnosti(klic);
    activities[_id] = d.zachrana
      ? cinnost(_id, d.nazev, { type: "save", save: zachrana(...d.zachrana), damage: { onSave: d.polovina ? "half" : "none", parts }, effects: ucinky })
      : cinnost(_id, d.nazev, { type: "damage", damage: { critical: { allow: false }, parts }, effects: ucinky.map(({ _id }) => ({ _id })) });
  }
  if (d.tah) { const _id = idCinnosti(klic, "t"); activities[_id] = cinnost(_id, d.tah.popis, { type: "save", sort: 1, save: zachrana(...d.tah.zachrana), damage: { onSave: "none", parts: [] } }); }
  return { _id: idKarty(klic), name: d.nazev, type: "feat", img: d.obr, effects, flags: { [ID]: { karta: klic, verze: VERZE } }, system: { identifier: `past-${klic}`, description: { value: `<p>${d.text}</p>`, chat: "" }, activities, type: { value: "monster", subtype: "" } } };
}
