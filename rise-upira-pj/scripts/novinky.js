// Říše upíra – „Co je nového“: po aktualizaci nahoře v Sezení, dokud ho PJ neodklepne, potom v Nástrojích.
// Každý řádek říká, kde věc je, a tlačítko „Ukázat“ na ni rovnou skočí. Žádný děj sem nepatří.
import { zapnuto } from "./funkce.js";
import { pridej, naAkci } from "./mista.js";
import { Vesnice } from "./vesnice.js";
import { datum } from "./obchodnik.js";
import { cisloDne } from "./svet.js";

const MOD = "rise-upira-pj";
const ID = "novinky";
const KLIC = "novinkyVidel";
let D;
const esc = (s) => foundry.utils.escapeHTML(String(s ?? ""));

/** Nejbližší den, kdy se na mapě něco změní. */
function dalsiZmena() {
  const dnes = datum(game.time.worldTime);
  const l = Vesnice.vrstvy().flatMap((v) => (v.kdy ?? []).map(([od]) => od)).filter((d) => cisloDne(d) > dnes).sort((a, b) => cisloDne(a) - cisloDne(b));
  return l[0] ?? "";
}
/** kam: [záložka, stránka ve Frakcích, data-keep sbalené části] */
export const NOVINKY = [
  { verze: "1.20", l: [
    { t: "Po ruce", p: "V Sezení je vedle textu pět přepínačů: Večer, Hráči, Lidé, Místa a Tajemství. Text, který čteš, přitom zůstane stát. Na telefonu jsou dole.", kam: ["stul"] },
    { t: "Kdy říct které tajemství", p: "U tajemství je chvíle, kdy má přijít, a hotová věta. Nad textem scény vidíš jen ta, která do ní patří. Panel ti řekne, kdy už jich na večer bylo dost.", kam: ["stul"] },
    { t: "Předmět napřed vidíš jen ty", p: "Když ťukneš na Dát hráčům, otevře se náhled s obrázkem a celým textem. Hráči nic neuvidí, dokud v okně sám nedáš další krok. Na počítači stačí na odkaz najet.", kam: null },
    { t: "Hrajeme tady", p: "Scény jde hrát v jakémkoli pořadí. Hráčům se přitom nepřepne mapa, hudba ani čas, mapu jim ukážeš zvlášť.", kam: ["stul"] },
    { t: "Panel si pamatuje místo", p: "Když odskočíš na jinou scénu nebo záložku a vrátíš se, otevře se text tam, kde byl.", kam: null }
  ] },
  { verze: "1.19", l: [
    { t: "Vlastní sleva v obchodě", p: "Nahoře v okně obchodu nastavíš slevu v procentech a cena se ti při nákupu předvyplní nižší. Tlačítko Původní cena ji zruší. Totéž jde u jednoho nákupu v okně s nabídkou. Hráči nic z toho nevidí.", kam: null }
  ] },
  { verze: "1.18", l: [
    { t: "Efekty pro hráče", p: "Vlastní záložka: sníh, mlha, opar, jiskry, blesk, tlukot srdce, hejno vran a další. Pár nejvhodnějších je rovnou nahoře tady.", kam: ["efekty"] },
    { t: "Čas plyne sám", p: "Při sezení se posouvá spolu se hrou. Scéna si nastaví svou hodinu, boj a odpočinek se přičtou. Poslední posun jde vrátit.", kam: ["stul"] },
    { t: "Víc pravidel", p: "Na co si hodit, všechny stavy, co jde v jednom tahu, světlo, zranění od oka a cestování.", kam: ["rules"] }
  ] },
  { verze: "1.17", l: [
    { t: "Mapa vesnice se mění podle dne", p: () => { const d = dalsiZmena(); return `Sníh, stany a výzdoba přibývají samy.${d ? ` Nejbližší změna: ${d}.` : ""}`; }, kam: ["frakce", "svet", "vesnice"] },
    { t: "Zatímco jste byli pryč", p: "Když uběhne víc dní, panel ti nabídne krátké vyprávění, co se mezitím stalo.", kam: null },
    { t: "Poptávky kupců", p: "Karavany shánějí určité věci. Když je družina má, panel to nahlásí.", kam: ["more", null, "poptavky"] },
    { t: "Věci se vracejí", p: "Prodaná zbraň se může později objevit u nepřítele.", kam: ["fight", null, "navraty"] },
    { t: "Kdo utekl, vrátí se", p: "Nepřítel, který přežije, si družinu zapamatuje a hledá ji i na mapě kraje.", kam: ["fight", null, "mstitel"] }
  ] },
  { verze: "1.16", l: [
    { t: "Hod celé družiny", p: "Jedno ťuknutí a hodí si všichni najednou. V Sezení dole.", kam: ["stul", null, "druzina-hod"] },
    { t: "Hodiny pro hráče", p: "Kruhy na čas pro honičku nebo plížení, hráči je vidí.", kam: ["efekty"] },
    { t: "Boj na jedno klepnutí", p: "Celý boj začneš a ukončíš v panelu, mince se rozdělí samy.", kam: ["fight"] },
    { t: "Zakázky, dluhy a dražba", p: "Hlídají se samy a ozvou se v den splatnosti.", kam: ["more"] },
    { t: "Hvězdička inspirace", p: "U každé postavy v záložce Družina, i s nápadem za co.", kam: ["overview"] }
  ] }
];
const verze = () => (game.modules.get(MOD)?.version ?? "").split(".").slice(0, 2).join(".");
const videl = () => { try { return game.settings.get(MOD, KLIC); } catch { return ""; } };
const radek = (x, k) => `<li><span><strong>${esc(x.t)}</strong> ${esc(typeof x.p === "function" ? x.p() : x.p)}</span>${x.kam ? `<button type="button" class="rup-inline" data-action="misto" data-do="novUkaz" data-arg="${k}">Ukázat</button>` : ""}</li>`;
const blok = (n, i) => `<ul class="rup-novinky-l">${n.l.map((x, j) => radek(x, `${i}|${j}`)).join("")}</ul>`;

export const Novinky = {
  nove: () => videl() !== verze(),
  pruh() {
    if (!this.nove()) return "";
    return `<section class="rup-novinky"><header><strong><i class="fa-solid fa-gift"></i> Co je nového</strong><small>verze ${esc(game.modules.get(MOD)?.version)}</small><button type="button" class="rup-primary" data-action="misto" data-do="novVidel">Beru na vědomí</button></header>
${blok(NOVINKY[0], 0)}<details class="rup-more" data-keep="novinky-starsi"><summary>Co přibylo před tím a možná o tom nevíš (${NOVINKY.slice(1).reduce((a, n) => a + n.l.length, 0)})</summary>${NOVINKY.slice(1).map((n, i) => blok(n, i + 1)).join("")}</details></section>`;
  },
  nastroje() {
    return `<h3>Co panel umí</h3><p class="rup-hint">Verze ${esc(game.modules.get(MOD)?.version)}. Co přibylo a kde to najdeš:</p>${NOVINKY.map(blok).join("")}`;
  },
  async ukaz(panel, arg) {
    const [i, j] = String(arg).split("|").map(Number);
    const kam = NOVINKY[i]?.l[j]?.kam;
    if (!kam) return false;
    const [tab, stranka, cast] = kam;
    if (cast) { panel.opened ??= new Set(); panel.opened.add(cast); }
    await panel.show(tab, stranka ?? null);
    // Panel si rozbalené části čte ze staré stránky, proto se cílová otevře až po vykreslení.
    const d = cast ? panel.element.querySelector(`details[data-keep="${cast}"]`) : null;
    if (d) { d.open = true; d.scrollIntoView({ block: "start" }); }
    else if (cast) ui.notifications.info("Zatím tu nic není. Ukáže se samo, až bude co hlídat.");
    return false;
  }
};

export function initNovinky(deps) {
  D = deps;
  pridej("lista", ID, () => Novinky.pruh(), 1);
  pridej("nastroje", ID, () => Novinky.nastroje(), 90);
  naAkci("novVidel", async () => { await game.settings.set(MOD, KLIC, verze()); });
  naAkci("novUkaz", (panel, el) => Novinky.ukaz(panel, el.dataset.arg));
  Hooks.once("init", () => game.settings.register(MOD, KLIC, { scope: "client", config: false, type: String, default: "" }));
}
