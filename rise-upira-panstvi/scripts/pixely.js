// Pixel art kreslený kódem: erb cechu. Žádné soubory, ukládá se jen pár čísel.

export const TVARY = ["Štít", "Pavéza", "Kruh"];
export const DELENI = ["Jednobarevný", "Půlený", "Dělený", "Šikmý", "Čtvrcený"];
export const BARVY = [
  ["Rudá", "#8e1b22"], ["Zlatá", "#c9a24a"], ["Černá", "#22222a"], ["Kost", "#e3d7bd"], ["Stříbrná", "#9aa3ad"],
  ["Modrá", "#2d4a74"], ["Zelená", "#3c6140"], ["Fialová", "#5d3a70"], ["Měděná", "#a5602f"], ["Vínová", "#4a0f16"]
];
const RADY = [
  // štít: do půlky rovný, pak se zužuje
  [[1, 15], [1, 15], [1, 15], [1, 15], [1, 15], [1, 15], [1, 15], [1, 15], [1, 15], [1, 15], [2, 14], [2, 14], [3, 13], [4, 12], [5, 11], [7, 9]],
  // pavéza: skoro obdélník se seříznutými rohy
  [[2, 14], [1, 15], [1, 15], [1, 15], [1, 15], [1, 15], [1, 15], [1, 15], [1, 15], [1, 15], [1, 15], [1, 15], [1, 15], [1, 15], [1, 15], [2, 14]],
  [[5, 11], [3, 13], [2, 14], [1, 15], [1, 15], [0, 16], [0, 16], [0, 16], [0, 16], [0, 16], [0, 16], [1, 15], [1, 15], [2, 14], [3, 13], [5, 11]]
];
export const ZNAKY = [
  ["Kladivo", ".#######.|.#######.|.#######.|....#....|....#....|....#....|....#....|....#....|....#...."],
  ["Meč", "....#....|...###...|...###...|...###...|...###...|...###...|.#######.|....#....|...###..."],
  ["Klíč", "..###....|.#...#...|.#...#...|..###....|...#.....|...#.....|...###...|...#.....|...###..."],
  ["Koruna", "#...#...#|#...#...#|##.###.##|#########|#########|.........|#########|.........|........."],
  ["Věž", "#.##.##.#|#########|.#######.|..#####..|..##.##..|..##.##..|..#####..|..##.##..|.###.###."],
  ["Měsíc", "..####...|.###.....|###......|###......|###......|###......|.###...#.|..#####..|...###..."],
  ["Kalich", ".#######.|.#######.|.#######.|..#####..|...###...|....#....|....#....|...###...|..#####.."],
  ["Oko", ".........|..#####..|.##...##.|##..#..##|#..###..#|##..#..##|.##...##.|..#####..|........."],
  ["Lebka", "..#####..|.#######.|##.###.##|##..#..##|#########|.###.###.|..#####..|..#.#.#..|..#.#.#.."],
  ["Plamen", "....#....|...##....|..###..#.|..####.##|.########|.###.####|.##...###|..##..##.|...####.."],
  ["Havran", ".........|.###.....|#####....|..#####..|..#######|...######|....###..|....#.#..|...##.##."],
  ["Růže", "..##.##..|.#######.|.##.#.##.|..#####..|...###...|....#....|.##.#.##.|..#####..|....#...."]
].map(([n, s]) => [n, s.split("|")]);
/** Rámeček erbu podle stupně cechu. */
const RAM = ["#4b3a2a", "#4b3a2a", "#a5602f", "#aeb6be", "#d8b24e", "#f2dc8c"];

export const VYCHOZI_ERB = { tvar: 0, deleni: 1, b1: 0, b2: 2, znak: 0 };
const cele = (v, n) => Math.max(0, Math.min(n - 1, Math.trunc(Number(v)) || 0));
export const cistyErb = (e = {}) => ({ tvar: cele(e.tvar, TVARY.length), deleni: cele(e.deleni, DELENI.length), b1: cele(e.b1, BARVY.length), b2: cele(e.b2, BARVY.length), znak: cele(e.znak, ZNAKY.length) });
export function nahodnyErb() {
  const n = (x) => Math.floor(Math.random() * x);
  const e = { tvar: n(TVARY.length), deleni: n(DELENI.length), b1: n(BARVY.length), b2: n(BARVY.length), znak: n(ZNAKY.length) };
  while (e.b2 === e.b1) e.b2 = n(BARVY.length);
  return e;
}

const jas = (h) => [1, 3, 5].reduce((s, i, k) => s + parseInt(h.slice(i, i + 2), 16) * [0.3, 0.59, 0.11][k], 0) / 255;
/** Body (x, y → barva) na obrázek SVG. Řady stejné barvy se spojí. */
function obrazek(w, h, bod) {
  let r = "";
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; ) {
      const b = bod(x, y);
      let k = x + 1;
      while (k < w && bod(k, y) === b) k++;
      if (b) r += `<path fill="${b}" d="M${x} ${y}h${k - x}v1h${x - k}z"/>`;
      x = k;
    }
  }
  return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w * 8}" height="${h * 8}" shape-rendering="crispEdges">${r}</svg>`)}`;
}

/** Erb jako adresa obrázku. stupen 1–5 určuje barvu rámečku. */
export function erb(e, stupen = 1) {
  const c = cistyErb(e);
  const rady = RADY[c.tvar];
  const v = (x, y) => y >= 0 && y < 16 && x >= rady[y][0] && x < rady[y][1];
  const [b1, b2] = [BARVY[c.b1][1], BARVY[c.b2][1]];
  const pole = (x, y) => [false, x >= 8, y >= 8, x + y >= 15, x >= 8 !== y >= 8][c.deleni];
  const maska = ZNAKY[c.znak][1];
  const z = (x, y) => maska[y - 3]?.[x - 4] === "#";
  const svetly = jas(b1) < 0.45;
  const [popredi, obrys] = svetly ? ["#f0e4c4", "#14141a"] : ["#1b1b22", "#f0e4c4"];
  return obrazek(18, 18, (X, Y) => {
    const [x, y] = [X - 1, Y - 1];
    if (!v(x, y)) return v(x - 1, y) || v(x + 1, y) || v(x, y - 1) || v(x, y + 1) ? RAM[stupen] ?? RAM[1] : null;
    if (z(x, y)) return popredi;
    if (z(x - 1, y) || z(x + 1, y) || z(x, y - 1) || z(x, y + 1)) return obrys;
    return pole(x, y) ? b2 : b1;
  });
}
