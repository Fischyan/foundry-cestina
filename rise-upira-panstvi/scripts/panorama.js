// Pohled na osadu složený z malých obrázků.
// Obrázky (styles/osady) a jejich rozestavění pocházejí z modulu Ultimate Kingdom Manager od Drxogs
// (https://github.com/Drxogs/ultimate-kingdom-manager), licence MIT, viz styles/osady/LICENSE-ultimate-kingdom-manager.txt.
import { MOD, esc } from "./util.js";
import { SETTLEMENT_SIZES } from "./data.js";

/** Rozměry obrázků v bodech. */
const ART_SIZES = Object.freeze({
  "army-0": [19, 15],
  "army-1": [32, 13],
  "army-2": [28, 30],
  "army-3": [37, 36],
  "army-pinnacle": [50, 46],
  "bg-forest": [576, 120],
  "bg-hills": [576, 120],
  "bg-mountains": [576, 120],
  "bg-plains": [576, 120],
  "bg-swamp": [576, 120],
  "commerce-0": [20, 15],
  "commerce-1": [36, 17],
  "commerce-2": [40, 16],
  "commerce-3": [39, 39],
  "commerce-pinnacle": [43, 71],
  "faith-0": [14, 15],
  "faith-1": [24, 28],
  "faith-2": [26, 39],
  "faith-3": [38, 52],
  "faith-pinnacle": [56, 63],
  "food-0": [12, 10],
  "food-1": [24, 20],
  "food-2": [30, 29],
  "food-3": [48, 40],
  "food-pinnacle": [53, 61],
  "governance-0": [18, 16],
  "governance-1": [30, 20],
  "governance-2": [26, 39],
  "governance-3": [56, 51],
  "governance-pinnacle": [58, 63],
  "homes-0-a": [14, 14],
  "homes-1-a": [16, 12],
  "homes-1-b": [16, 15],
  "homes-1-c": [15, 19],
  "homes-1-d": [22, 15],
  "homes-1-e": [16, 14],
  "homes-1-f": [20, 17],
  "homes-2-a": [18, 19],
  "homes-2-b": [18, 19],
  "homes-2-c": [18, 19],
  "homes-2-d": [18, 19],
  "homes-2-e": [18, 19],
  "homes-2-f": [18, 19],
  "homes-3-a": [16, 28],
  "homes-3-b": [16, 28],
  "homes-3-c": [16, 28],
  "homes-3-d": [16, 28],
  "homes-3-e": [16, 28],
  "homes-3-f": [16, 28],
  "industry-0": [16, 13],
  "industry-1": [24, 18],
  "industry-2": [30, 30],
  "industry-3": [40, 39],
  "industry-pinnacle": [63, 71],
  "learning-0": [20, 18],
  "learning-1": [23, 23],
  "learning-2": [26, 40],
  "learning-3": [32, 42],
  "learning-pinnacle": [60, 70],
  "performance-0": [20, 15],
  "performance-1": [28, 24],
  "performance-2": [29, 32],
  "performance-3": [40, 39],
  "performance-pinnacle": [52, 49],
  "publicworks-0": [11, 14],
  "publicworks-1": [48, 16],
  "publicworks-2": [48, 26],
  "publicworks-3": [41, 20],
  "publicworks-pinnacle": [96, 41],
  "walls-0-tile": [16, 12],
  "walls-1-cap-left": [13, 15],
  "walls-1-cap-right": [7, 15],
  "walls-1-tile": [28, 15],
  "walls-2-tile": [24, 14],
  "walls-2-tower": [15, 24],
  "walls-3-keep": [26, 48],
  "walls-3-tile": [13, 16],
  "walls-3-tower": [15, 34],
  "walls-pinnacle": [52, 63],
  "watch-0": [12, 24],
  "watch-1": [20, 24],
  "watch-2": [28, 27],
  "watch-3": [46, 38],
  "watch-pinnacle": [27, 64],
  "water": [576, 24]
});

const W = 576;
const H = 120;
const GROUND = 92;
/** Kde která stavba stojí: x = podíl šířky osady (−1 vlevo, 1 vpravo), back = řada (vyšší je dál). */
const PLOTS = {
  faith: { x: -0.55, back: 1 }, governance: { x: 0.05, back: 2 }, learning: { x: 0.5, back: 2 }, performance: { x: 0.72, back: 0 },
  commerce: { x: -0.08, back: -1 }, industry: { x: 0.92, back: 1 }, watch: { x: -0.32, back: -1 }, army: { x: -0.9, back: 0 },
  publicworks: { x: 0.3, back: -1 }, food: { x: 0.14, back: 0 }
};
const SPREAD = [56, 110, 170, 236];
const DEPTH = { 2: 8, 1: 4, 0: 3, [-1]: 2 };
const HOMES = [
  { rows: 1, rise: 0, overlap: 1, gap: 0.12 },
  { rows: 2, rise: 5, overlap: 1, gap: 0.1 },
  { rows: 3, rise: 6, overlap: 3, gap: 0.08 },
  { rows: 3, rise: 8, overlap: 2, gap: 0.05 }
];
/** Naše budovy → druh stavby na obrázku. */
const TRACK = {
  chram: "faith", radnice: "governance", palac: "governance", skola: "learning", hostinec: "performance", trziste: "commerce", pristav: "commerce",
  kovarna: "industry", dilny: "industry", strazni: "watch", kasarna: "army", spital: "publicworks", mlyn: "food"
};
const TERRAIN_BG = { les: "forest", hory: "mountains", kopce: "hills", bazina: "swamp" };

const pct = (v, of) => `${+((v / of) * 100).toFixed(3)}%`;

function seeded(text) {
  let seed = 7;
  for (const ch of String(text)) seed = (seed * 31 + ch.charCodeAt(0)) % 233280;
  return () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
}

/** Jeden obrázek: x je levý okraj, y spodní okraj (v bodech plátna 576 × 120). */
function sprite(name, x, y, { width, height } = {}) {
  const size = ART_SIZES[name];
  if (!size) return "";
  const w = width ?? size[0];
  const h = height ?? size[1];
  return `<i style="left:${pct(Math.round(x), W)};top:${pct(Math.round(y) - h, H)};width:${pct(w, W)};height:${pct(h, H)};background-image:url('modules/${MOD}/styles/osady/${name}.png')"></i>`;
}

/** Stupně staveb podle hotových budov v osadě. */
export function stages(S) {
  const done = S.buildings.filter((b) => b.status === "hotovo");
  const size = SETTLEMENT_SIZES.findLastIndex((s) => done.length >= s.min);
  const tracks = {};
  for (const b of done) {
    const t = TRACK[b.type];
    if (t) tracks[t] = (tracks[t] ?? 0) + 1;
  }
  // Větší osada staví i větší domy: jedna škola ve městě vypadá lépe než jedna škola ve vsi.
  for (const t of Object.keys(tracks)) tracks[t] = Math.min(3, tracks[t] + (size >= 2 ? 1 : 0));
  if (done.some((b) => b.type === "palac")) tracks.governance = 3;
  const walls = done.some((b) => b.type === "hradby") ? (size >= 3 ? 3 : 2) : size >= 1 ? 0 : -1;
  return { size, tracks, walls };
}

export function renderPanorama(S, terrain) {
  const { size, tracks, walls } = stages(S);
  const rnd = seeded(S.id ?? S.name);
  const mid = W / 2;
  const water = terrain === "reka" || S.buildings.some((b) => b.type === "pristav" && b.status === "hotovo");
  let back = sprite(`bg-${TERRAIN_BG[terrain] ?? "plains"}`, 0, H, { width: W, height: H });
  if (water) back += sprite("water", 0, H, { width: W });

  const things = Object.entries(tracks)
    .sort((a, b) => PLOTS[b[0]].back - PLOTS[a[0]].back)
    .map(([t, stage]) => {
      const p = PLOTS[t];
      const [w] = ART_SIZES[`${t}-${stage}`];
      const x = Math.round(mid + p.x * SPREAD[size] - w / 2);
      const y = GROUND - Math.round(DEPTH[p.back] * (p.back > 0 && size === 3 ? 1.5 : 1) + (size === 0 ? 6 : 0));
      return { x, w, html: sprite(`${t}-${stage}`, x, y) };
    });
  if (walls === 3) {
    const x = Math.round(mid - (SPREAD[size] + 14) * 0.8 - 16);
    things.unshift({ x, w: ART_SIZES["walls-3-keep"][0], html: sprite("walls-3-keep", x, GROUND - 9) });
  }
  const half = SPREAD[size] * 0.6;
  const left = Math.max(2, Math.min(mid - half, ...things.map((t) => t.x - 4)));
  const right = Math.min(W - 2, Math.max(mid + half, ...things.map((t) => t.x + t.w + 4)));

  // Domy v řadách, před velkými stavbami jen nižší.
  const shape = HOMES[size];
  const names = (n) => Object.keys(ART_SIZES).filter((k) => k.startsWith(`homes-${n}-`));
  const big = names(size);
  const low = size >= 2 ? names(size - 1) : big;
  const inFront = (x) => things.some((t) => x > t.x - 4 && x < t.x + t.w + 4);
  let homes = "";
  for (let r = shape.rows - 1; r >= 0; r--) {
    const from = Math.round(left + (mid - left) * 0.08 * r);
    const to = Math.round(right - (right - mid) * 0.08 * r);
    const y = GROUND + 2 - r * shape.rise;
    let x = from - Math.floor(rnd() * 4);
    while (x < to) {
      const pick = r === 0 && inFront(x + 8) ? low : big;
      const name = pick[Math.floor(rnd() * pick.length)];
      const [w] = ART_SIZES[name];
      if (r > 0 && (inFront(x + w / 2) || rnd() < shape.gap)) {
        x += Math.round(w * 0.7);
        continue;
      }
      homes += sprite(name, Math.min(x, to - w + 3), y + Math.floor(rnd() * 2));
      x += w - shape.overlap + (r > 0 ? Math.floor(rnd() * 3) : 0);
    }
  }

  let wall = "";
  if (walls >= 0) {
    const pad = walls === 0 ? 16 : 6;
    const l = Math.max(2, Math.round(left + 2 - pad));
    const r = Math.min(W - 2, Math.round(right - 2 + pad));
    const tile = `walls-${walls}-tile`;
    const [tw] = ART_SIZES[tile];
    const y = GROUND + 12;
    for (let x = l; x < r; x += tw) wall += sprite(tile, Math.min(x, r - tw), y);
    if (walls >= 2) {
      const [ow] = ART_SIZES[`walls-${walls}-tower`];
      const gaps = Math.max(1, Math.round((r - l) / 120));
      for (let i = 0; i <= gaps; i++) wall += sprite(`walls-${walls}-tower`, l + ((r - l) * i) / gaps - ow / 2, y + 1);
    }
  }
  return `<div class="rup-panorama" role="img" aria-label="Pohled na osadu ${esc(S.name)}">${back}${things.map((t) => t.html).join("")}${homes}${wall}</div>`;
}
