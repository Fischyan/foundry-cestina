/** Chování oblasti „Past“. Vstup figurky: kdo táhl, ten zastaví pohyb, vypravěč past vyhodnotí. */
import { TYP, DRUHY, STAVY, zapnuto, tykaSe, ziva, vzduchem, druh, jaVyhodnocuji, vyhodnocuje, bezpecne, spi, podminka } from "./spolecne.js";
import { spust } from "./jadro.js";

const { StringField, NumberField, BooleanField } = foundry.data.fields;

/** Pohyb se zastaví přesně na hraně pasti; figurku dotáhneme na celé políčko uvnitř. */
async function dokroc(p, token) {
  await spi(50);
  const { x, y } = token._source, cil = token.getSnappedPosition({ x, y, elevation: token._source.elevation });
  if ((cil.x === x && cil.y === y) || !token.testInsideRegion(p.parent, { x: cil.x, y: cil.y })) return;
  await token.update({ x: cil.x, y: cil.y }, { movement: { [token.id]: { autoRotate: false } } });
}

export class PastBehavior extends foundry.data.regionBehaviors.RegionBehaviorType {
  static defineSchema() {
    return {
      druh: new StringField({ required: true, initial: "sit", choices: Object.fromEntries(Object.entries(DRUHY).map(([k, d]) => [k, d.nazev])), label: "Druh pasti" }),
      karta: new StringField({ required: true, blank: true, initial: "", label: "Vlastní karta", hint: "Prázdné: čísla podle druhu. Jinak označení karty na bytosti „Pasti“." }),
      stav: new StringField({ required: true, initial: "nastrazena", choices: STAVY, label: "Stav" }),
      zbyva: new NumberField({ required: true, nullable: true, integer: true, min: 0, initial: null, label: "Kolikrát ještě sepne", hint: "Prázdné = pokaždé." }),
      kdo: new StringField({ required: true, initial: "hrdinove", choices: { hrdinove: "Jen hrdiny", vsichni: "Každého" }, label: "Koho chytí" }),
      spoustec: new StringField({ required: true, initial: "vstup", choices: { vstup: "Vstup na místo", dvere: "Otevření dveří", rucne: "Jen vypravěč" }, label: "Co ji spustí" }),
      so: new NumberField({ required: true, nullable: true, integer: true, min: 1, initial: null, label: "SO na všimnutí", hint: "Prázdné = podle druhu." }),
      soZneskodnit: new NumberField({ required: true, nullable: true, integer: true, min: 1, initial: null, label: "SO na zneškodnění", hint: "Prázdné = podle druhu." }),
      jenHledanim: new BooleanField({ required: true, nullable: true, initial: null, label: "Najde ji jen hledání" }),
      ucinek: new StringField({ required: true, blank: true, initial: "", label: "Oblast účinku", hint: "ID jiné oblasti na mapě, kam účinek dopadne." }),
      text: new StringField({ required: true, blank: true, initial: "", label: "Věta pro hráče", hint: "Prázdné = podle druhu." }),
      vzkaz: new StringField({ required: true, blank: true, initial: "", label: "Vzkaz jen pro vypravěče" }),
      dilek: new StringField({ required: true, blank: true, initial: "", label: "Dílek na mapě", hint: "Vyplní se samo." })
    };
  }

  static async #vstup(udalost) {
    const { token, movement } = udalost.data, p = this.behavior;
    if (!movement || !zapnuto() || !ziva(p) || p.system.spoustec !== "vstup" || !tykaSe(p, token)) return;
    const kroky = movement.passed?.waypoints ?? [], posledni = (movement.pending?.waypoints ?? []).at(-1) ?? movement.destination;
    const akce = kroky.at(-1)?.action ?? movement.destination?.action;
    if (akce === "displace" || vzduchem(p, akce, token) || !podminka(p, token)) return;
    if (akce === "jump" && druh(p).podlaha && !token.testInsideRegion(p.parent, { ...posledni })) return;
    if (udalost.user.isSelf && vyhodnocuje(token.parent)) { token.stopMovement?.(); bezpecne(dokroc)(p, token); }
    if (jaVyhodnocuji(token.parent)) bezpecne(spust)(p, { token });
  }

  /** Plíseň a podobné: zraní i toho, kdo v nich začne tah. */
  static async #zacatekTahu(udalost) {
    const { token } = udalost.data, p = this.behavior;
    if (!zapnuto() || !ziva(p) || !druh(p)?.setrvani || !tykaSe(p, token) || !jaVyhodnocuji(token.parent)) return;
    bezpecne(spust)(p, { token, tah: true });
  }

  static events = {
    [CONST.REGION_EVENTS.TOKEN_ENTER]: this.#vstup,
    [CONST.REGION_EVENTS.TOKEN_TURN_START]: this.#zacatekTahu
  };
}

export function registrujChovani() {
  CONFIG.RegionBehavior.dataModels[TYP] = PastBehavior;
  CONFIG.RegionBehavior.typeIcons[TYP] = "fa-solid fa-burst";
  CONFIG.RegionBehavior.typeLabels[TYP] = "Past";
}
