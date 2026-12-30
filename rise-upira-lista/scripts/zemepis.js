/** Vzdálenosti a místa na mapě. Počítá se jen z dat figurek, takže to jde i na mapě, kterou zrovna nikdo nemá otevřenou. */

const VELIKOSTI = ["tiny", "sm", "med", "lg", "huge", "grg"];

export const mrizka = mapa => ({
  bod: Number(mapa?.grid?.size) || 100,
  krok: Number(mapa?.grid?.distance) || 1.5,
  stopy: /ft|feet|stop/i.test(String(mapa?.grid?.units ?? ""))
});

/** Obdélník figurky v bodech mapy. */
export function obdelnik(figurka, kde = figurka) {
  const { bod } = mrizka(figurka.parent);
  return { x: kde.x, y: kde.y, w: (Number(figurka.width) || 1) * bod, h: (Number(figurka.height) || 1) * bod };
}

export function stred(figurka, kde = figurka) {
  const o = obdelnik(figurka, kde);
  return { x: o.x + o.w / 2, y: o.y + o.h / 2 };
}

/** Kolik prázdných polí je mezi dvěma figurkami. 0 = stojí u sebe (i úhlopříčně). */
export function mezera(a, b, kdeB = b) {
  const { bod, krok } = mrizka(a.parent);
  const A = obdelnik(a), B = obdelnik(b, kdeB);
  const vedle = Math.max(0, B.x - (A.x + A.w), A.x - (B.x + B.w), B.y - (A.y + A.h), A.y - (B.y + B.h)) / bod;
  const vyska = Math.max(0, Math.abs((Number(a.elevation) || 0) - (Number(kdeB.elevation ?? b.elevation) || 0)) / krok - 1);
  return Math.max(vedle, vyska);
}

export const uSebe = (a, b) => mezera(a, b) < 0.5;

/** Kolik polí je daná vzdálenost v metrech. */
export function poli(mapa, metru) {
  const { krok, stopy } = mrizka(mapa);
  return (stopy ? metru / 0.3 : metru) / krok;
}

/** O kolik stupňů je cíl větší než útočník. */
export const vetsiO = (cil, utocnik) =>
  VELIKOSTI.indexOf(cil?.system?.traits?.size ?? "med") - VELIKOSTI.indexOf(utocnik?.system?.traits?.size ?? "med");

/** Kudy se dá projít: true = cesta je volná, null = nejde ověřit, protože tahle mapa tu není otevřená. */
export function volnaCesta(figurka, odkud, kam) {
  if (!globalThis.canvas?.ready || canvas.scene?.id !== figurka.parent?.id || !figurka.object?.checkCollision) return null;
  return !figurka.object.checkCollision(kam, { origin: odkud, type: "move", mode: "any" });
}

/**
 * Místo o 1,5 m dál od útočníka. Zkusí směr přímo od něj a pak oba sousední.
 * @returns {{x:number,y:number}|{duvod:string}}
 */
export function kamOdstrcit(utocnik, cil) {
  const mapa = cil.parent, { bod } = mrizka(mapa);
  const delka = bod * Math.max(1, Math.round(poli(mapa, 1.5)));
  const A = stred(utocnik), C = stred(cil);
  if (volnaCesta(cil, C, C) === null) return { duvod: "PJ nemá otevřenou tuhle mapu, posuňte figurku rukou" };
  // Odkud cíl ustupuje: rozdíl středů zaokrouhlený na osm směrů, u velkých figurek podle hrany.
  const A2 = obdelnik(utocnik), C2 = obdelnik(cil);
  const smer = (od, oDo, kam, kDo, sa, sc) => (kam >= oDo - 1 ? 1 : kDo <= od + 1 ? -1 : Math.abs(sc - sa) > bod ? Math.sign(sc - sa) : 0);
  let dx = smer(A2.x, A2.x + A2.w, C2.x, C2.x + C2.w, A.x, C.x);
  let dy = smer(A2.y, A2.y + A2.h, C2.y, C2.y + C2.h, A.y, C.y);
  if (!dx && !dy) dx = 1;
  const mozne = dx && dy ? [[dx, dy], [dx, 0], [0, dy]] : dx ? [[dx, 0], [dx, 1], [dx, -1]] : [[0, dy], [1, dy], [-1, dy]];
  const pole = mapa.dimensions?.sceneRect ?? null;
  let duvod = "za cílem je zeď";
  for (const [sx, sy] of mozne) {
    const kde = { x: cil.x + sx * delka, y: cil.y + sy * delka, elevation: cil.elevation };
    const o = obdelnik(cil, kde);
    if (pole && (o.x < pole.x - 1 || o.y < pole.y - 1 || o.x + o.w > pole.x + pole.width + 1 || o.y + o.h > pole.y + pole.height + 1)) { duvod = "za cílem mapa končí"; continue; }
    if (mezera(utocnik, cil, kde) <= mezera(utocnik, cil) + 0.4) continue;
    if (!volnaCesta(cil, C, stred(cil, kde))) continue;
    const prekazi = [...mapa.tokens].some(t => {
      if (t.id === cil.id || t.id === utocnik.id || t.hidden || t.actor?.statuses?.has("dead")) return false;
      const T = obdelnik(t);
      return o.x < T.x + T.w - 1 && T.x < o.x + o.w - 1 && o.y < T.y + T.h - 1 && T.y < o.y + o.h - 1 && Math.abs((t.elevation || 0) - (cil.elevation || 0)) < 0.1;
    });
    if (prekazi) { duvod = "za cílem někdo stojí"; continue; }
    return { x: kde.x, y: kde.y };
  }
  return { duvod };
}
