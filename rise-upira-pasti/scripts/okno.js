/** Okno pro vypravěče: vyber obrázek pasti, klikni na mapu. Dole je seznam pastí na téhle mapě. */
import { ID, TYP, DRUHY, STAVY, esc, najdi, druh, pastiSceny, soVsimnout } from "./spolecne.js";
import { pripravBytost } from "./karty.js";
import { spust, odhal, nastraz, zneskodni, smaz } from "./jadro.js";
import { mojeFigurka } from "./hrac.js";

const { ApplicationV2 } = foundry.applications.api;

/** Založí past na mapě. x, y = levý horní roh v bodech mapy; sirka a vyska v polích. smer = úhel ohně ve stupních. */
export async function poloz(scena, { druh: klic, x, y, sirka, vyska, smer, tvar, ...system }) {
  const d = DRUHY[klic], g = scena.grid.size;
  if (!d) throw Error(`neznámý druh pasti ${klic}`);
  await pripravBytost();
  const w = (sirka ?? d.vel[0]) * g, h = (vyska ?? d.vel[1]) * g;
  const spolecne = { color: "#b3261e", visibility: CONST.REGION_VISIBILITY.GAMEMASTER, flags: { [ID]: { past: true } } };
  let ucinek = system.ucinek ?? "";
  if ((d.kuzel || d.kruh) && !ucinek) {
    const sx = x + w / 2, sy = y + h / 2, r = (d.kuzel ?? d.kruh) * g, bod = (u, k = 1) => [sx + k * r * Math.cos(u), sy + k * r * Math.sin(u)];
    const a = Math.toRadians(smer ?? 90), pul = Math.atan(0.5), k = 1 / Math.cos(pul);
    const points = d.kuzel ? [sx, sy, ...bod(a - pul, k), ...bod(a + pul, k)] : Array.from({ length: 24 }, (_v, i) => bod(i * Math.PI / 12)).flat();
    const [o] = await scena.createEmbeddedDocuments("Region", [{ ...spolecne, name: `${d.nazev} – kam dopadne`, color: "#e07b1a", shapes: [{ type: "polygon", points, hole: false }] }]);
    ucinek = o.id;
  }
  const [oblast] = await scena.createEmbeddedDocuments("Region", [{
    ...spolecne, name: `Past: ${d.nazev}`, shapes: tvar ?? [{ type: "rectangle", x, y, width: w, height: h, rotation: 0, hole: false }],
    behaviors: [{ name: d.nazev, type: TYP, system: { druh: klic, zbyva: d.nabiti, spoustec: d.spoustec ?? "vstup", kdo: "hrdinove", ...system, ucinek } }]
  }]);
  return oblast.behaviors.contents[0];
}

let klade = null; // druh, který čeká na kliknutí do mapy
function zrusKladeni() { klade = null; document.body.classList.remove("rupast-klade"); }
function kliknutiDoMapy(ev) {
  if (!klade || ev.target?.id !== "board" && ev.target?.tagName !== "CANVAS") return;
  ev.preventDefault(); ev.stopPropagation();
  if (ev.button !== 0) return zrusKladeni();
  const { klic, prvni } = klade, d = DRUHY[klic], g = canvas.grid.size, b = canvas.canvasCoordinatesFromClient({ x: ev.clientX, y: ev.clientY });
  if (d.spoustec === "dvere") {
    const dv = nejblizsiDvere(canvas.scene, b);
    if (!dv) return ui.notifications.info("Tady žádné dveře nejsou. Klikni přímo na ně.");
    zrusKladeni();
    return hotovo(poloz(canvas.scene, { druh: klic, x: dv.x - g / 2, y: dv.y - g / 2 }), d);
  }
  if (d.kuzel && !prvni) { klade.prvni = b; return ui.notifications.info("Teď klikni tam, kam má oheň šlehnout."); }
  const kde = prvni ?? b, [w, h] = d.vel, roh = canvas.grid.getTopLeftPoint({ x: kde.x - ((w - 1) / 2) * g, y: kde.y - ((h - 1) / 2) * g });
  const smer = prvni ? Math.toDegrees(Math.atan2(b.y - prvni.y, b.x - prvni.x)) : undefined;
  zrusKladeni();
  hotovo(poloz(canvas.scene, { druh: klic, x: roh.x, y: roh.y, smer }), d);
}
const hotovo = (slib, d) => slib.then(() => ui.notifications.info(`${d.nazev}: nastraženo. Hráči to nevidí.`)).catch(e => { console.error(ID, e); ui.notifications.error("Past se nepodařilo položit."); });
/** Střed dveří, na které se kliklo (do jednoho a půl pole). */
export function nejblizsiDvere(scena, bod) {
  const dvere = scena.walls.filter(w => w.door > 0).map(w => ({ x: (w.c[0] + w.c[2]) / 2, y: (w.c[1] + w.c[3]) / 2 }));
  const d = m => Math.hypot(m.x - bod.x, m.y - bod.y), n = dvere.sort((a, b) => d(a) - d(b))[0];
  return n && d(n) <= 1.5 * scena.grid.size ? n : null;
}

export class OknoPasti extends ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: "rise-upira-pasti", classes: ["rupast-okno"], window: { title: "Pasti", icon: "fa-solid fa-burst", resizable: true }, position: { width: 460, height: 620 },
    actions: { vyber: OknoPasti.#vyber, udelej: OknoPasti.#udelej }
  };
  async _renderHTML() {
    const pasti = pastiSceny(canvas.scene), t = (co, p, popis) => `<button type="button" data-action="udelej" data-co="${co}" data-past="${p.uuid}">${popis}</button>`;
    return `<p>Klikni na past a pak na mapu. Hráči ji neuvidí, dokud ji nenajdou nebo na ni nešlápnou.</p>
      <div class="rupast-mrizka">${Object.entries(DRUHY).map(([k, d]) => `<button type="button" class="${klade?.klic === k ? "aktivni" : ""}" data-action="vyber" data-druh="${k}"><img src="${d.obr}" alt=""><span>${esc(d.nazev)}</span></button>`).join("")}</div>
      <h3>Na téhle mapě</h3>${pasti.length ? pasti.map(p => { const s = p.system.stav, zivaJe = s === "nastrazena" || s === "odhalena"; return `<section class="rupast-radek" data-stav="${s}"><div><strong>${esc(druh(p).nazev)}</strong><small>${STAVY[s]} · všimnou si na ${soVsimnout(p)}</small></div><div>${t("ukaz", p, "Najít")}${s === "nastrazena" ? t("odhal", p, "Odhalit") : ""}${zivaJe ? t("spust", p, "Spustit") + t("zneskodni", p, "Zneškodnit") : ""}${s !== "nastrazena" ? t("nastraz", p, "Znovu nastražit") : ""}${t("smaz", p, "Smazat")}</div></section>`; }).join("") : "<p>Zatím žádná.</p>"}`;
  }
  _replaceHTML(html, obsah) { obsah.innerHTML = html; }
  static #vyber(_ev, el) {
    const klic = el.dataset.druh;
    klade = klade?.klic === klic ? null : { klic };
    document.body.classList.toggle("rupast-klade", !!klade);
    if (klade) ui.notifications.info(DRUHY[klic].spoustec === "dvere" ? "Klikni na dveře. Pravé tlačítko výběr zruší." : "Klikni na mapu. Pravé tlačítko výběr zruší.");
    this.render();
  }
  static async #udelej(_ev, el) {
    const p = najdi(el.dataset.past);
    if (!p) return this.render();
    const b = p.parent.bounds ?? p.parent.object.bounds;
    if (el.dataset.co === "ukaz") return canvas.animatePan({ x: b.x + b.width / 2, y: b.y + b.height / 2, duration: 400 });
    if (el.dataset.co === "spust") {
      const token = mojeFigurka(p.parent.parent);
      if (!token && druh(p).cil === "jeden" && !druh(p).bezHodu) return ui.notifications.info("Nejdřív vyber figurku, kterou má past chytit.");
      await spust(p, { token, rucne: true });
    } else await { odhal, nastraz, zneskodni, smaz }[el.dataset.co](p);
    this.render();
  }
  _onClose(o) { super._onClose(o); zrusKladeni(); }
}
let okno = null;
export function otevri() { if (!game.user.isGM) return null; okno ??= new OknoPasti(); okno.render({ force: true }); return okno; }

export function initOkno() {
  const prekresli = foundry.utils.debounce(() => { if (okno?.rendered) okno.render(); }, 150);
  for (const h of ["createRegion", "deleteRegion", "updateRegionBehavior", "canvasReady"]) Hooks.on(h, prekresli);
  window.addEventListener("pointerdown", kliknutiDoMapy, true);
}
export function initTlacitko() {
  Hooks.on("getSceneControlButtons", ovladani => {
    if (!game.user.isGM || !ovladani.tokens?.tools) return;
    ovladani.tokens.tools.rupastPasti = { name: "rupastPasti", title: "Pasti", icon: "fa-solid fa-burst", button: true, visible: true, order: 99, onChange: () => otevri() };
  });
}
