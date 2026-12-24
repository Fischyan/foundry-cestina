/** Umístí lištu mezi seznam hráčů vlevo a psaní zpráv vpravo. Když se nevejde, zmenší ji. */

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

export function umisti() {
  const obal = document.getElementById("bg3-hotbar-container");
  if (!obal || obal.dataset.position !== "center") return;
  const casti = [...obal.querySelectorAll(".bg3-hud-region > *")].map(p => p.getBoundingClientRect()).filter(r => r.width);
  if (!casti.length) return;
  const ted = Number(getComputedStyle(obal).scale.split(" ")[0]) || 1;
  const posunuto = parseFloat(obal.style.translate) || 0;
  const stred = innerWidth / 2;
  const kJedne = x => (x - posunuto - stred) / ted;

  // Samotné #players je ve Foundry užší než seznam v něm.
  const hraci = ["#players", "#players-active", "#players-inactive"].map(meze).filter(Boolean).map(r => r.right);
  const zpravy = [meze("#chat-message"), meze("#sidebar")].filter(Boolean).map(r => r.left);
  const { velikost, posun } = spocitej(
    { vlevo: kJedne(Math.min(...casti.map(r => r.left))), vpravo: kJedne(Math.max(...casti.map(r => r.right))) },
    { od: Math.max(0, ...hraci) + OKRAJ - stred, do: Math.min(innerWidth, ...zpravy) - OKRAJ - stred },
    game.settings.get(JADRO, "autoScale") ? innerHeight / 1500 : game.settings.get(JADRO, "uiScale") / 100
  );
  if (Math.abs(velikost - ted) > 0.005) obal.style.setProperty("--bg3-scale-ui", velikost.toFixed(3));
  if (Math.abs(posun - posunuto) > 1) obal.style.translate = `${Math.round(posun)}px 0`;
}

let casovac = null;
export function umistiBrzy() {
  clearTimeout(casovac);
  casovac = setTimeout(umisti, 60);
}
