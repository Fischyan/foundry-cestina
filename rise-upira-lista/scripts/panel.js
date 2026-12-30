/**
 * Malý panel vedle portrétu má dvanáct políček a výběr sad zbraní zmizel (přání ze sezení 3).
 * Rozložení se upraví ve chvíli, kdy ho jádro načítá z postavy. Uloží se samo, až hráč na liště něco změní.
 */

export const RADKY_PANELU = 4;
const SLOUPCE = 3;

const naMriznich = stav => [...(stav.hotbar?.grids ?? []), ...(stav.quickAccess?.grids ?? [])]
  .flatMap(m => Object.values(m?.items ?? {})).map(v => v?.uuid).filter(Boolean);

/** Přidá řádky nahoru, takže dosavadní věci zůstanou na svém místě dole. Co bylo jen v sadách zbraní, přesune do volných políček. */
export function rozsirPanel(stav) {
  if (!stav?.hotbar) return stav;
  stav.quickAccess ??= {};
  if (!Array.isArray(stav.quickAccess.grids) || !stav.quickAccess.grids[0]) stav.quickAccess.grids = [{ rows: RADKY_PANELU, cols: SLOUPCE, items: {} }];
  const panel = stav.quickAccess.grids[0];
  const posun = RADKY_PANELU - (Number(panel.rows) || 2);
  if (posun > 0) {
    // Foundry při ukládání slučuje, vynechaný klíč by v postavě zůstal. Prázdné políčko proto musí být null.
    const nove = {};
    for (const klic of Object.keys(panel.items ?? {})) nove[klic] = null;
    for (const [klic, vec] of Object.entries(panel.items ?? {})) {
      const [sloupec, radek] = klic.split("-").map(Number);
      if (vec) nove[`${sloupec}-${radek + posun}`] = vec;
    }
    Object.assign(panel, { rows: RADKY_PANELU, items: nove });
  }
  panel.items ??= {};

  const uz = new Set(naMriznich(stav));
  for (const sada of stav.weaponSets?.sets ?? []) {
    for (const [klic, vec] of Object.entries(sada.items ?? {})) {
      if (!vec) continue;
      if (vec.uuid && !vec.isTwoHandedDuplicate && !uz.has(vec.uuid)) {
        const volne = Array.from({ length: panel.rows * panel.cols }, (_, n) => `${n % panel.cols}-${Math.floor(n / panel.cols)}`).find(k => !panel.items[k]);
        if (!volne) continue;
        panel.items[volne] = vec;
        uz.add(vec.uuid);
      }
      sada.items[klic] = null;
    }
  }
  return stav;
}

/** Zapojí úpravu do načítání. Když už lišta stojí postavená postaru, postaví ji znovu. */
export function upravPanel() {
  const lista = ui.BG3HUD_APP;
  const trida = lista?.persistenceManager?.constructor?.prototype;
  if (!trida?.loadState || trida.ruPanel) return;
  trida.ruPanel = true;
  const nacti = trida.loadState;
  trida.loadState = async function () {
    const stav = await nacti.call(this);
    return this.isGMHotbarMode() ? stav : rozsirPanel(stav);
  };
  const vychozi = trida._getDefaultState;
  trida._getDefaultState = function () { return rozsirPanel(vychozi.call(this)); };
  lista.persistenceManager.state = null;
  if (lista.components?.quickAccess && lista.components.controls) lista.refresh({ forceFull: true });
}
