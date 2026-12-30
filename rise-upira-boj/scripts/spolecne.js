/** Společné drobnosti: vypínače, posílání práce hlavnímu PJ, hledání zdroje účinku. */
import { ID } from "./knihovna.js";
export { ID };

export const VYPINACE = {
  noveKarty: ["Nová kouzla se nastaví sama", "Když na kartu přibyde kouzlo z knihovny, rovnou dostane plochy, stavy a časy."],
  poZasahu: ["Údery po zásahu", "Polapující úder, Krupobití trnů, Úder zloby a podobné: připraví se dopředu a spustí se samy, až zbraň zasáhne. Po zásahu se nabídnou i tlačítkem na kartě útoku."],
  plochy: ["Pohyb v trnech, odtlačení a Kordon šípů", "Trny zraňují za každých 1,5 metru, Poryv větru odtlačí a Kordonu šípů docházejí šípy."],
  odvety: ["Kletba, Zbroj Agathysu, Upíří dotyk", "Životy po smrti prokletého cíle, chladné zranění útočníkovi a vysávání životů."],
  kletbaDal: ["Kletba přejde na dalšího", "Když prokletý cíl zemře, zbytek minuty přejde kletba na dalšího nepřítele do 9 metrů. Je-li jich víc, vybere hráč."],
  svetla: ["Pochodně a lampy", "Kliknutím se zapálí nebo zhasnou, postupně dohořívají a samy spotřebují kus nebo olej."],
  tma: ["Opravdová tma a mlha", "Kouzla jako Tma, Oblak mlhy nebo Hadarova touha zakryjí figurky uvnitř."],
  dalsi: ["Obrany a stavy samy", "Vzdor, Nemrtvá houževnatost, Ochrana před smrtí, Azyl, Dvojníci, konec neviditelnosti a tvrdý spánek."],
  prilezitost: ["Příležitostné útoky", "Když někdo ve svém tahu odejde nepříteli z dosahu, hra nabídne útok reakcí a rovnou ho provede."],
  legendy: ["Legendární akce a doupě", "Po cizím tahu nabídne PJ, co legendární nestvůra udělá, a provede to."],
  kontaminace: ["Kontaminace se zapíše sama", "Po neúspěšné záchraně nebo po kontaminovaném kouzle dostane postava stupeň podle stejných pravidel jako v makru."],
  aury: ["Aury na začátku tahu", "Znepokojivá aura z Hněvu divočiny se spustí sama na začátku tahu."],
  sipy: ["Sbírání šípů po boji", "Když boj skončí, u každého vystřeleného šípu rozhodne náhoda, jestli se najde."],
  mrtvi: ["Přeskakovat mrtvé v pořadí", "Pořadí tahů samo přeskočí padlé nepřátele."],
  kurzor: ["Skrýt kurzor PJ před hráči", "Hráči neuvidí, kam PJ jezdí myší ani kam táhne skryté figurky."]
};
export const zapnuto = id => { try { return game.settings.get(ID, id) !== false; } catch { return false; } };
export function registrujVypinace() {
  for (const [id, [name, hint]] of Object.entries(VYPINACE)) game.settings.register(ID, id, { name, hint, scope: "world", config: true, type: Boolean, default: true, onChange: () => Hooks.callAll(`${ID}.zmena`, id) });
}

export const esc = s => foundry.utils.escapeHTML(String(s ?? ""));
export const doc = t => t?.document ?? t;
export const pole = s => [...(s ?? [])];
export const jsemPJ = () => game.users.activeGM?.isSelf === true;
export const zivoty = a => Number(a?.system?.attributes?.hp?.value);
export const najdi = uuid => { try { return typeof uuid === "string" ? fromUuidSync(uuid, { strict: false }) : null; } catch { return null; } };
/** Chyba v doplňku nesmí nikdy zastavit útok. */
export const bezpecne = fn => async (...a) => { try { return await fn(...a); } catch (e) { console.error(`${ID} |`, e); } };
export const cinnost = (item, znacka) => pole(item?.system?.activities?.values?.() ?? item?.system?.activities).map(a => (Array.isArray(a) ? a[1] : a)).find(a => a.midiProperties?.identifier === znacka) ?? null;

export const zprava = (actor, nadpis, text, navic = {}) => ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="rub-zprava"><h4>${esc(nadpis)}</h4><p>${text}</p></div>`, ...navic });

/** Otázka s výběrem pro toho, komu patří. Vrátí vyplněný formulář, nebo null. K hráči se po síti nedostane funkce, proto druh „input“. */
export async function otazka(kdo, title, content, tlacitko, timeout = 30000) {
  const config = { window: { title }, content, ok: { label: tlacitko }, rejectClose: false };
  try {
    const v = kdo.isSelf ? await foundry.applications.api.DialogV2.input(config) : await kdo.query("dialog", { type: "input", config }, { timeout });
    return v && typeof v === "object" ? v : null;
  } catch { return null; }
}

/** Předmět, ze kterého účinek vznikl. */
export function zdrojUcinku(u) {
  const o = u?.system?.origin ?? {};
  for (const adr of [o.item, o.activity, u?.origin]) {
    let z = najdi(adr);
    if (z?.documentName === "ActiveEffect") z = najdi(z.system?.origin?.item) ?? najdi(z.system?.origin?.activity) ?? najdi(z.flags?.dnd5e?.item?.uuid) ?? najdi(z.origin);
    if (z?.documentName === "Item") return z;
    if (z?.item) return z.item;
  }
  return null;
}
export const urovenUcinku = u => Number(u?.flags?.["midi-qol"]?.castData?.castLevel) || 0;

/* Práce, kterou smí jen PJ. Hráč ji pošle, PJ si ji sám ověří. */
const prace = {};
export const naPraci = (typ, fn) => { prace[typ] = fn; };
export function pozadej(typ, data) {
  if (jsemPJ()) return bezpecne(prace[typ])(data, game.user);
  game.socket.emit(`module.${ID}`, { typ, data });
}
export function zapojSocket() {
  game.socket.on(`module.${ID}`, ({ typ, data } = {}, odKoho) => {
    if (!jsemPJ() || !Object.hasOwn(prace, typ)) return;
    const user = game.users.get(odKoho?.id ?? odKoho);
    if (user) bezpecne(prace[typ])(data, user);
  });
}
export const smiZa = (user, actor) => !!actor && (user.isGM || actor.testUserPermission(user, "OWNER"));
