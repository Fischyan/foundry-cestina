/**
 * Výběr cíle jako v Baldur's Gate 3: klik na útok, klik na cíl a hotovo.
 * Jádro jinak čeká na potvrzení Enterem i tam, kde se vybírá jediný cíl.
 */

const PRODLEVA = 200; // jeden klik hlásí jádru změnu cílů i dvakrát a musí napřed celý doběhnout

const zrusCile = () => {
  for (const cil of [...game.user.targets]) cil.setTarget(false, { user: game.user, releaseOthers: false, groupSelection: true });
};

/** Jediný cíl v dosahu není co potvrzovat. Mimo dosah a u více cílů se na potvrzení čeká. */
export function lzePotvrdit(pozadavky, cile, vDosahu) {
  return !pozadavky?.hasTemplate && (pozadavky?.maxTargets ?? 1) === 1 && cile.length === 1 && vDosahu;
}

/** Vzdálenost v polích zaokrouhlenou na celé číslo by 1,5 m ukázalo jako 2 m. */
function vzdalenostCesky(pole) {
  const mrizka = canvas.scene.grid;
  return `${(Math.round(pole * mrizka.distance * 10) / 10).toLocaleString("cs")} ${mrizka.units}`;
}

/**
 * Oblast (mlha, ohnivá koule) jádro jen spočítá a na mapě ji nenechá, a k tomu za každou bytost v ní vypíše varování.
 * Foundry a Midi QOL ji umístí samy, i s náhledem, otáčením a zaměřením.
 */
function oblastiNechFoundry(pravidla) {
  if (!pravidla || pravidla.ruUpraveno) return;
  pravidla.ruUpraveno = true;
  const puvodni = pravidla.needsTargeting;
  pravidla.needsTargeting = udaje => {
    // Úder, který se jen připraví a spustí se sám po zásahu, cíl napřed nemá.
    const predmet = udaje.item ?? udaje.activity?.item;
    if (predmet?.flags?.["rise-upira-boj"]?.poZasahu && game.modules.get("rise-upira-boj")?.active) return false;
    if (!puvodni(udaje)) return false;
    if (udaje.activity) return !pravidla.getTargetRequirements(udaje).hasTemplate;
    const cinnosti = [...(udaje.item?.system?.activities?.values?.() ?? [])];
    return !pravidla.getTargetRequirements(udaje).hasTemplate && !cinnosti.some(c => c.target?.template?.type);
  };
}

export function upravVyberCile() {
  const vyber = ui.BG3HOTBAR?.targetSelectorManager;
  oblastiNechFoundry(vyber?.adapter?.targetingRules);
  if (!vyber?.ui || vyber.ruUpraveno) return;
  vyber.ruUpraveno = true;

  // Doplněk pro D&D porovnává metry s dosahem v polích, takže sousední pole hlásí jako mimo dosah.
  // Bez něj dosah spočítá jádro samo a správně.
  const udaje = vyber.ui._getTargetDisplayInfo.bind(vyber.ui);
  vyber.ui._getTargetDisplayInfo = figurka => udaje(figurka, null);

  const radek = vyber.ui._renderTargetItem.bind(vyber.ui);
  vyber.ui._renderTargetItem = (figurka, info) => {
    const html = radek(figurka, info);
    return info.distance == null ? html
      : html.replace(/(<span class="target-distance">)[^<]*/, (_, zacatek) => zacatek + vzdalenostCesky(info.distance));
  };

  const napoveda = vyber.ui._createInstructionsDisplay.bind(vyber.ui);
  vyber.ui._createInstructionsDisplay = pozadavky => {
    napoveda(pozadavky);
    if ((pozadavky.maxTargets ?? 1) === 1 && vyber.ui._instructionsElement) {
      vyber.ui._instructionsElement.textContent = "Klikni na cíl. Escape výběr zruší.";
    }
  };

  // Cíl z minulého útoku by jinak zabral místo novému.
  const zapni = vyber._activate.bind(vyber);
  vyber._activate = () => { zrusCile(); return zapni(); };

  let casovac = null;
  const zkusPotvrdit = async () => {
    const cile = [...vyber.selectedTargets];
    if (!vyber.isActive || cile.length !== 1) return;
    const { inRange } = await vyber.ui._getTargetDisplayInfo(cile[0]);
    if (vyber.isActive && vyber.selectedTargets[0] === cile[0] && lzePotvrdit(vyber.requirements, vyber.selectedTargets, inRange)) vyber.confirmSelection();
  };
  for (const nazev of ["toggleTarget", "syncWithFoundryTargets"]) {
    const puvodni = vyber[nazev].bind(vyber);
    vyber[nazev] = (...udajeVolani) => {
      const vysledek = puvodni(...udajeVolani);
      clearTimeout(casovac);
      casovac = setTimeout(zkusPotvrdit, PRODLEVA);
      return vysledek;
    };
  }
}
