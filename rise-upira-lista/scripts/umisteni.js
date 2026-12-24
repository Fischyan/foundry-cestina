/**
 * Umístí lištu mezi seznam hráčů vlevo a psaní zpráv vpravo. Když by se kvůli tomu musela zmenšit,
 * seznam hráčů se zvedne nad ni. Teprve když nestačí ani to, lišta se zmenší.
 */

const JADRO = "bg3-hud-core";
const OKRAJ = 8;
const NEJMENSI = 0.5;

const meze = vyber => {
  const prvek = document.querySelector(vyber);
  const r = prvek?.checkVisibility() ? prvek.getBoundingClientRect() : null;
  return r?.width ? r : null;
};

/**
 * @param {{vlevo:number, vpravo:number}} lista  okraje při velikosti 1, měřené od středu obrazovky
 * @param {{od:number, do:number}} misto  volné místo, také od středu obrazovky
 * @param {number} prani  velikost, kterou by hráč chtěl
 */
export function spocitej(lista, misto, prani) {
  const velikost = Math.max(NEJMENSI, Math.min(prani, (misto.do - misto.od) / (lista.vpravo - lista.vlevo)));
  const od = lista.vlevo * velikost;
  const kam = lista.vpravo * velikost;
  let posun = 0;
  if (od < misto.od) posun = misto.od - od;
  else if (kam > misto.do) posun = misto.do - kam;
  return { velikost, posun };
}

const HRACI = ["#players", "#players-active", "#players-inactive"]; // samotné #players je užší než seznam v něm

function zvedniHrace(oKolik) {
  const seznam = document.getElementById("players");
  if (seznam) seznam.style.translate = oKolik > 0 ? `0 ${-Math.round(oKolik)}px` : "";
}

export function umisti() {
  const obal = document.getElementById("bg3-hotbar-container");
  const casti = [...(obal?.querySelectorAll(".bg3-hud-region > *") ?? [])]
    .filter(p => p.checkVisibility({ visibilityProperty: true })).map(p => p.getBoundingClientRect()).filter(r => r.width);
  if (!casti.length || obal.dataset.position !== "center") return zvedniHrace(0);
  const ted = Number(getComputedStyle(obal).scale.split(" ")[0]) || 1;
  const posunuto = parseFloat(obal.style.translate) || 0;
  const stred = innerWidth / 2;
  const kJedne = x => (x - posunuto - stred) / ted;

  const hraci = HRACI.map(meze).filter(Boolean);
  const zvednuto = -(parseFloat(document.getElementById("players")?.style.translate.split(" ")[1]) || 0);
  const zpravy = [meze("#chat-message"), meze("#sidebar")].filter(Boolean).map(r => r.left);
  const lista = { vlevo: kJedne(Math.min(...casti.map(r => r.left))), vpravo: kJedne(Math.max(...casti.map(r => r.right))) };
  const prani = game.settings.get(JADRO, "autoScale") ? innerHeight / 1500 : game.settings.get(JADRO, "uiScale") / 100;
  const pravyOkraj = Math.min(innerWidth, ...zpravy) - OKRAJ - stred;
  let vysledek = spocitej(lista, { od: Math.max(0, ...hraci.map(r => r.right)) + OKRAJ - stred, do: pravyOkraj }, prani);
  let zvednout = 0;
  if (hraci.length && vysledek.velikost < prani) {
    vysledek = spocitej(lista, { od: OKRAJ - stred, do: pravyOkraj }, prani);
    const spodek = Math.max(...casti.map(r => r.bottom));
    const okrajHracu = Math.max(...hraci.map(r => r.right)) + OKRAJ;
    // Nad seznamem hráčů může být kromě portrétu i vyšší sloupec se zbraněmi.
    const nadHraci = casti.filter(r => kJedne(r.left) * vysledek.velikost + vysledek.posun + stred < okrajHracu);
    const vyska = nadHraci.length ? (spodek - Math.min(...nadHraci.map(r => r.top))) / ted : 0;
    zvednout = Math.max(...hraci.map(r => r.bottom)) + zvednuto - (spodek - vyska * vysledek.velikost) + OKRAJ;
  }
  zvedniHrace(zvednout);
  const { velikost, posun } = vysledek;
  if (Math.abs(velikost - ted) > 0.005) obal.style.setProperty("--bg3-scale-ui", velikost.toFixed(3));
  if (Math.abs(posun - posunuto) > 1) obal.style.translate = `${Math.round(posun)}px 0`;
}

let casovac = null;
export function umistiBrzy() {
  clearTimeout(casovac);
  casovac = setTimeout(umisti, 60);
}
