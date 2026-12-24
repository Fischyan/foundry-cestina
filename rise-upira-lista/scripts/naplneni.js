/** První naplnění lišty. Co si hráč poskládá sám, se už nikdy nepřepisuje. */

const RADKY = 3;
const probiha = new Set();

const aktivity = predmet => predmet.system?.activities?.size ?? Object.keys(predmet.system?.activities ?? {}).length;
const druh = predmet => predmet.system?.type?.value ?? "";
const podleJmena = (a, b) => a.name.localeCompare(b.name, "cs");

function kouzloJdeSeslat(kouzlo) {
  if (kouzlo.flags?.dnd5e?.cachedFor) return false;
  const zpusob = kouzlo.system.method ?? "";
  if (!zpusob) return false;
  if (zpusob !== "spell" || kouzlo.system.level === 0) return true;
  return Number(kouzlo.system.prepared ?? 0) !== 0;
}

/** Rozdělí věci postavy do tří částí lišty a do sad zbraní. */
export function roztridit(predmety) {
  const kouzelna = p => Number(!!p.system.properties?.has?.("mgc"));
  const zbrane = predmety.filter(p => p.type === "weapon")
    .sort((a, b) => Number(!!b.system.equipped) - Number(!!a.system.equipped)
      || kouzelna(b) - kouzelna(a) || druh(b).startsWith("martial") - druh(a).startsWith("martial") || podleJmena(a, b));
  const schopnosti = predmety.filter(p => p.type === "feat" && aktivity(p)).sort(podleJmena);
  const kouzla = predmety.filter(p => p.type === "spell" && kouzloJdeSeslat(p))
    .sort((a, b) => a.system.level - b.system.level || podleJmena(a, b));
  const poradi = ["potion", "scroll", "wand", "rod", "poison", "trinket", "food"];
  const spotrebni = predmety.filter(p => p.type === "consumable" && druh(p) !== "ammo" && aktivity(p) && (p.system.quantity ?? 1) > 0)
    .sort((a, b) => poradi.indexOf(druh(a)) - poradi.indexOf(druh(b)) || podleJmena(a, b));
  const vybava = predmety.filter(p => p.type === "equipment" && aktivity(p)).sort(podleJmena);

  const naDalku = p => ["simpleR", "martialR"].includes(druh(p));
  const vRuce = zbrane.filter(p => p.system.equipped);
  const zblizka = vRuce.filter(p => !naDalku(p));
  const strelne = vRuce.filter(naDalku);
  return {
    casti: [[...zbrane, ...schopnosti], kouzla, [...spotrebni, ...vybava]],
    sady: [zblizka.slice(0, 1), strelne.slice(0, 1), zblizka.slice(1, 2)]
  };
}

/**
 * @param {Actor} postava
 * @param {{znovu?: boolean}} [volby]  znovu = zahodit dosavadní rozložení
 * @returns {Promise<boolean>} jestli se něco zapsalo
 */
export async function naplnit(postava, { znovu = false } = {}) {
  const lista = ui.BG3HUD_APP;
  const prevod = ui.BG3HOTBAR?.api?.getActiveAdapter();
  if (!lista || !prevod || !postava?.isOwner || probiha.has(postava.uuid)) return false;
  probiha.add(postava.uuid);
  try {
    const sprava = lista.persistenceManager.constructor.forActor(postava);
    let stav = await sprava.loadState();
    if (znovu) stav = sprava._getDefaultState();
    else if (sprava.isAutoPopulateComplete(stav)) return false;

    const { casti, sady } = roztridit(Array.from(postava.items));
    if (!casti.some(c => c.length)) return false;
    for (let i = 0; i < casti.length; i++) {
      const sloupcu = Math.min(12, Math.max(i ? 2 : 4, Math.ceil(casti[i].length / RADKY)));
      const mrizka = stav.hotbar.grids[i];
      Object.assign(mrizka, { rows: RADKY, cols: sloupcu, items: {} });
      const vejdeSe = casti[i].slice(0, sloupcu * RADKY);
      for (let n = 0; n < vejdeSe.length; n++) {
        mrizka.items[`${n % sloupcu}-${Math.floor(n / sloupcu)}`] = await prevod.transformItemToCellData(vejdeSe[n]);
      }
    }
    for (let i = 0; i < sady.length; i++) {
      if (sady[i][0]) stav.weaponSets.sets[i].items = { "0-0": await prevod.transformItemToCellData(sady[i][0]) };
    }
    for (const pohled of stav.views?.list ?? []) if (pohled.name === "Default") pohled.name = "Základní";
    sprava.markAutoPopulateComplete(stav);
    await sprava.saveState(stav);
    if (lista.currentActor?.uuid === postava.uuid) await lista.refresh({ forceFull: true });
    return true;
  } finally {
    probiha.delete(postava.uuid);
  }
}

export async function naplnitKdyzPrazdna(postava) {
  if (!postava?.isOwner || postava.type === "group") return;
  const stav = postava.getFlag("bg3-hud-core", "hudState");
  if (stav?.autoPopulateComplete) return;
  try { await naplnit(postava); }
  catch (chyba) { console.error("rise-upira-lista | naplnění lišty", chyba); }
}
