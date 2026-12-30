// Říše upíra – vypínače nových funkcí. Každá novinka jde vypnout samostatně bez změny kódu.
const MOD = "rise-upira-pj";
const KLIC = "funkce";

/** Zapíše nastavení světa. Volá se jednou z init v main.js. */
export function registrujFunkce() {
  game.settings.register(MOD, KLIC, { scope: "world", config: false, type: Object, default: {} });
}

/** Je novinka zapnutá? Co není výslovně vypnuté (false), je zapnuté. */
export function zapnuto(id) {
  try {
    return game.settings.get(MOD, KLIC)?.[id] !== false;
  } catch {
    return false;
  }
}

/** Zapnout nebo vypnout (jen PJ). Změna platí hned, funkce se na zapnuto() ptají při každém použití. */
export async function prepni(id, ano) {
  const s = { ...(game.settings.get(MOD, KLIC) ?? {}), [id]: !!ano };
  return game.settings.set(MOD, KLIC, s);
}
