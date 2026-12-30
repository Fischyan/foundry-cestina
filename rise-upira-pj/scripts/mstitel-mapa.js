// Říše upíra – mstitel na mapě: nepřítel, který přežil, dostane vlastní figurku. Putuje mezi městy, chodí o něm zvěsti a hráči ho můžou najít sami.
// Figurku vidí jen PJ. K hráčům jde až zvěst, kterou PJ pošle, a v ní nikdy není jméno, jen podle čeho ho poznají.
import { zapnuto } from "./funkce.js";
import { Mstitel, JIZVY } from "./mstitel.js";
import { Figurky, cestyZ, delkaTrasy, kdeJeDruzina } from "./figurky.js";
import { cisloDneOd } from "./obchodnik.js";

const MOD = "rise-upira-pj";
const ID = "mstitelMapa";
const KM_ZA_DEN = 25;
const STOJI = 10; // dní na jednom místě
const BLIZKO = 40;
const DALEKO = 260;
const PRED = "mstitel-";

const otisk = (s) => [...String(s)].reduce((h, c) => ((h * 33) ^ c.codePointAt(0)) >>> 0, 5381);
/** Podle čeho ho lidé poznají, bez jména. */
export const popis = (z, clovek = true) => {
  const j = JIZVY.find((x) => x.id === z.jizva) ?? JIZVY.find((x) => String(z.co).toLocaleLowerCase("cs").includes(x.nazev.toLocaleLowerCase("cs")));
  return `${clovek ? "Někdo" : "Něco"} ${j?.poznat ?? "s čerstvou jizvou"}`;
};
/**
 * Kudy půjde: dvě města v dosahu a zpátky tam, kde to začalo. Celé se spočítá najednou a zapíše jako povely s datem,
 * proto snese skok o týdny i vrácení času.
 */
export function cesta(start, den, mapa, klic) {
  const mesta = Object.entries(mapa.mesta ?? {});
  // První den je pryč z mapy, ať panel hned po boji nehlásí, že stojí vedle družiny.
  const povely = [{ od: den, trasa: [start], kam: "", pryc: true }];
  let kde = start, kdy = den + 1, byl = new Set();
  for (let i = 0; i < 2; i++) {
    const z = cestyZ(kde, mapa);
    const l = mesta.map(([jmeno, bod]) => ({ jmeno, ...z(bod) })).map((x) => ({ ...x, km: delkaTrasy(x.trasa) })).filter((x) => !x.voda && !byl.has(x.jmeno) && x.km >= BLIZKO && x.km <= DALEKO).sort((a, b) => a.jmeno.localeCompare(b.jmeno, "cs"));
    if (!l.length) break;
    const c = l[otisk(`${klic}-${i}`) % l.length];
    byl.add(c.jmeno);
    povely.push({ od: kdy, trasa: c.trasa, kam: c.jmeno, kmZaDen: KM_ZA_DEN });
    kdy += Math.ceil(c.km / KM_ZA_DEN) + STOJI;
    kde = c.trasa.at(-1);
  }
  if (povely.length > 1) povely.push({ od: kdy, trasa: cestyZ(kde, mapa)(start).trasa, kam: "místo, odkud utekl", kmZaDen: KM_ZA_DEN });
  return povely;
}

let pracuje = Promise.resolve();
export const MstitelMapa = {
  /** Srovná figurky se seznamem mstitelů: chybějící založí, mrtvé a vrácené odebere. */
  srovnej() {
    pracuje = pracuje.then(async () => {
      if (!game.users.activeGM?.isSelf || !zapnuto(ID) || !zapnuto("figurky") || !Figurky.denik()) return;
      const s = await Mstitel.stav();
      if (!s) return;
      const zivi = s.seznam.filter((z) => Mstitel.zije(z));
      const d = Figurky.data();
      const smi = new Set(zivi.map((z) => PRED + z.actorId));
      const figury = d.figury.filter((f) => !f.id.startsWith(PRED) || smi.has(f.id));
      let zmena = figury.length !== d.figury.length;
      for (const z of zivi) {
        const id = PRED + z.actorId;
        if (figury.some((f) => f.id === id)) continue;
        const start = kdeJeDruzina() ?? d.mapa.domov ?? null;
        if (!start) continue;
        const typ = game.actors.get(z.actorId)?.system?.details?.type?.value;
        const kdo = popis(z, ["humanoid", "undead", undefined].includes(typ));
        figury.push({
          id, jmeno: z.jmeno, hracum: kdo, znak: "mstitel", kmZaDen: KM_ZA_DEN, dohled: true,
          vety: [`${kdo} se po vás ptá. Naposledy {kde}.`, `${kdo} platí za každou zprávu o vás. Naposledy {kde}.`, `${kdo} vypráví, jak vám utekl${typ && !["humanoid", "undead"].includes(typ) ? "o" : ""}. Naposledy {kde}.`],
          povely: cesta(start, cisloDneOd(), d.mapa, z.actorId)
        });
        zmena = true;
      }
      if (zmena) await Figurky.uloz({ ...d, figury, zvesti: d.zvesti.filter((x) => !String(x.fig).startsWith(PRED) || smi.has(x.fig)) });
    }).catch((e) => console.error(MOD, "Mstitel na mapě:", e));
    return pracuje;
  }
};

export function initMstitelMapa() {
  Hooks.on("riseUpira.mstitel", () => void MstitelMapa.srovnej());
  Hooks.on("updateWorldTime", () => { if (game.user.isGM) void MstitelMapa.srovnej(); });
  Hooks.once("ready", () => { if (game.user.isGM) void MstitelMapa.srovnej(); });
}
