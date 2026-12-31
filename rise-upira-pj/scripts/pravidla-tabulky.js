// Říše upíra – tabulky „po ruce“ v záložce Pravidla. Vlastními slovy, podle pravidel 2024. Žádný děj ani domácí pravidla,
// ta leží v deníku jen pro PJ. Poslední sloupec s [heslo] otevře celé znění ve slovníčku.
const esc = (s) => foundry.utils.escapeHTML(String(s ?? ""));

/** Rychlá hesla podle toho, co se zrovna děje. Názvy musí sedět se slovníčkem. */
export const SKUPINY = [
  ["V boji", ["Kryt", "Příležitostné útoky", "Odpoutání", "Uchvácení", "Úder beze zbraně", "Skrývání", "Příprava", "Pomoc", "Úhyb", "Sprint", "Kritický zásah", "Překvapení", "Improvizované zbraně", "Omráčení bytosti", "Těžký terén", "Boj pod vodou"]],
  ["Když jde o život", ["Záchranný hod proti smrti", "Stabilizovaný", "Dočasné životy", "Pád", "Hoření", "Dušení", "Odolnost", "Zranitelnost"]],
  ["Kouzla", ["Soustředění", "Rituál", "Oblast účinku", "Sladění", "Iluze", "Svitek s kouzlem", "Sesílání ve zbroji"]],
  ["Svět kolem", ["Tma", "Šero", "Vidění ve tmě", "Skok do dálky", "Skok do výšky", "Šplhání", "Plavání", "Rozbíjení předmětů", "Nosnost", "Cestovní tempo", "Podvýživa", "Dehydratace", "Krátký odpočinek", "Dlouhý odpočinek"]],
  ["Lidé a hody", ["Ovlivnění", "Postoj", "Hledání", "Studium", "Pasivní vnímání", "Hrdinská inspirace", "Výhoda", "Nevýhoda"]]
];

export const TABULKY = [
  { id: "hod", nazev: "Na co si hodit", sl: ["Hráč chce…", "Hod", "Když nevíš"], r: [
    ["Zjistit, jestli někdo lže nebo co chce", "Vhled", "SO 13, nebo proti Klamání"],
    ["Najít háček ve smlouvě, stopu, tajné dveře", "Pátrání", "SO 12 až 15"],
    ["Všimnout si, zaslechnout, zahlédnout", "Vnímání", "SO 12 až 15"],
    ["Přemluvit po dobrém", "Přesvědčování", "SO 15, přítel 10"],
    ["Obelhat, zapřít, přetvářet se", "Klamání", "SO 13, nebo proti Vhledu"],
    ["Zastrašit", "Zastrašování", "SO 15, může být i ze Síly"],
    ["Zaujmout, zahrát, odvést pozornost", "Vystupování", "SO 13"],
    ["Schovat se, proplížit se", "Nenápadnost", "SO 15, mimo boj 12"],
    ["Něco nenápadně vzít nebo schovat", "Čachry", "SO 13, nebo proti Vnímání"],
    ["Šplhat, skákat, vyrazit dveře, vytáhnout", "Atletika", "SO 13 až 15"],
    ["Udržet rovnováhu, proklouznout", "Akrobacie", "SO 13"],
    ["Stopovat, najít cestu, poznat počasí", "Přežití", "SO 13"],
    ["Uklidnit zvíře, ovládnout koně", "Ovládání zvířat", "SO 12"],
    ["Ošetřit, poznat nemoc nebo příčinu smrti", "Lékařství", "SO 10 až 13"],
    ["Rozpoznat kouzlo, runy, magický předmět", "Mystika", "SO 13 až 15"],
    ["Vzpomenout si na dějiny, rody, války", "Historie", "SO 13"],
    ["Poznat znak víry, obřad, svatého", "Náboženství", "SO 13"],
    ["Poznat bylinu, zvíře, terén", "Příroda", "SO 12"],
    ["Otevřít zámek, zneškodnit past", "Obratnost se zlodějským náčiním", "SO 15"]
  ], pozn: "Hodí víc lidí najednou? Když uspěje aspoň polovina, povedlo se to všem. Neúspěch ať něco stojí, ale důležitou stopu dej vždycky." },
  { id: "nestvura", nazev: "Co postava ví o nestvůře", sl: ["Druh", "Hod"], r: [
    ["Nemrtví, běsi, nebešťané", "Náboženství"],
    ["Zrůdy, výtvory, elementálové, víly, obludy", "Mystika"],
    ["Zvířata, draci, slizy, rostliny", "Příroda"],
    ["Lidé, elfové a další humanoidi, obři", "Historie"]
  ], pozn: "SO 10 řekne, co to je. SO 15 přidá jednu slabinu nebo odolnost. SO 20 dvě. Během boje to stojí akci." },
  { id: "tah", nazev: "Co jde v jednom tahu", sl: ["Část tahu", "Co s ní"], r: [
    ["Pohyb", "Dá se rozdělit před akci, mezi útoky i za ni. Vstát stojí polovinu rychlosti."],
    ["Akce", "Útok, kouzlo, Sprint, Odpoutání, Úhyb, Pomoc, Skrývání, Hledání, Příprava nebo cokoli popsaného."],
    ["Bonusová akce", "Jen když ji něco dovoluje. Vypít nebo podat lektvar. Pořadí s akcí je jedno, může být první."],
    ["Reakce", "Jedna za kolo, i mimo svůj tah: příležitostný útok, štít, připravená akce."],
    ["Zdarma", "Pár slov, otevřít dveře, vzít jednu věc. Při útoku tasit nebo schovat jednu zbraň."],
    ["Dvě kouzla?", "Za jeden tah se smí utratit jen jedna pozice kouzel. Druhé kouzlo musí být trik nebo z předmětu."]
  ] },
  { id: "casto", nazev: "Na co se u stolu ptáme", sl: ["Otázka", "Odpověď"], r: [
    ["Připravená akce", "Hráč řekne spouštěč a co udělá. Když nastane, použije reakci. Kouzlo sešle hned a drží ho soustředěním, jinak propadne."],
    ["Zůstává v ploše kouzla", "Většina kouzel zraní jednou za tah: při vstupu, nebo když tam bytost tah začne či skončí. Přesně to říká popis kouzla."],
    ["Střelba do tmy", "Kdo nevidí cíl, má nevýhodu. Kdo není vidět, má výhodu. Když se nevidí navzájem, vyruší se to."],
    ["Střelba, když stojí nepřítel vedle", "Nevýhoda, dokud je do 1,5 m někdo, kdo střelce vidí a může jednat."],
    ["Víc výhod nebo nevýhod", "Nesčítají se. Jedna výhoda a jedna nevýhoda se vyruší, i kdyby jich bylo víc."],
    ["Hejno", "Vejde se na pole k někomu jinému a proleze malou dírou. Neléčí se a nedostane dočasné životy."],
    ["Odchod od nepřítele", "Vyprovokuje útok jako reakci. Ne s Odpoutáním, při teleportu nebo když ho někdo odstrčí."],
    ["Držet a být držen", "Vyprostit se stojí akci: Atletika nebo Akrobacie proti SO toho, kdo drží."],
    ["Zásah do ležícího na nule", "Jeden neúspěch proti smrti, při kritickém zásahu dva. Zblízka (do 1,5 m) je zásah vždy kritický."],
    ["Dvacítka a jednička", "Automaticky zasáhne nebo mine jen u útoku. U hodu proti smrti: 20 = postaví se s 1 životem, 1 = dva neúspěchy."]
  ] },
  { id: "stavy", nazev: "Stavy v kostce", sl: ["Stav", "Co dělá"], heslo: true, r: [
    ["Hluchý", "Neslyší. Co vyžaduje sluch, nevyjde."],
    ["Ležící", "Útočí s nevýhodou. Na něj zblízka výhoda, z dálky nevýhoda."],
    ["Neschopný", "Žádná akce, bonusová akce ani reakce. Soustředění končí."],
    ["Neviditelný", "Útočí s výhodou, na něj nevýhoda. Výhoda na iniciativu."],
    ["Ochromený", "Neschopný, na něj výhoda. Záchrana na Sílu a Obratnost nevyjde."],
    ["Otrávený", "Nevýhoda na útoky a ověření vlastností, ne na záchrany."],
    ["Paralyzovaný", "Jako ochromený, nehne se a zásah zblízka je vždy kritický."],
    ["Slepý", "Nevidí. Útočí s nevýhodou, na něj výhoda."],
    ["Uchvácený", "Rychlost 0. Nevýhoda na útoky proti všem kromě toho, kdo drží."],
    ["Únava", "Za každý stupeň −2 na hody k20 a −1,5 m. Šestý zabíjí. Dlouhý odpočinek sundá jeden."],
    ["V bezvědomí", "Leží, nic nedělá, na něj výhoda, zásah zblízka je vždy kritický."],
    ["Vystrašený", "Nevýhoda na útoky a ověření, dokud zdroj vidí. Nesmí se k němu přiblížit."],
    ["Zadržený", "Rychlost 0. Útočí s nevýhodou, na něj výhoda. Nevýhoda na záchranu na Obratnost."],
    ["Zkamenělý", "Neschopný, na něj výhoda, ale odolný vůči všem zraněním."],
    ["Zmámený", "Nesmí ublížit tomu, kdo ho zmámil. Ten má výhodu na přemlouvání."]
  ] },
  { id: "kryt", nazev: "Kryt, světlo a co je vidět", sl: ["Co", "Co to znamená"], r: [
    ["Poloviční kryt", "+2 k obrannému číslu a k záchraně na Obratnost. Stůl, zídka, jiná bytost."],
    ["Tříčtvrteční kryt", "+5 k obojímu. Střílna, silný strom."],
    ["Úplný kryt", "Nejde na něj přímo zamířit."],
    ["Šero, řídká mlha", "Jen nevýhoda na Vnímání zrakem."],
    ["Tma, hustá mlha", "Kdo do ní kouká, je pro ten účel slepý."],
    ["Svíčka", "Jasně 1,5 m, dalších 1,5 m šero. Vydrží hodinu."],
    ["Pochodeň, kouzlo Světlo", "Jasně 6 m, dalších 6 m šero. Pochodeň vydrží hodinu."],
    ["Lucerna", "Jasně 9 m, dalších 9 m šero. Láhev oleje na 6 hodin."]
  ] },
  { id: "zraneni", nazev: "Zranění od oka", sl: ["Co se stalo", "Kostky", "Třeba"], r: [
    ["Bolí to", "[[/gmr 1d10]]", "oheň v krbu, pád ze schodů, rozbité sklo"],
    ["Vážné", "[[/gmr 2d10]]", "hořící trám, jed, kopnutí koně"],
    ["Skoro smrt", "[[/gmr 4d10]]", "zřícený strop, výbuch, lavina"],
    ["Pád", "[[/gmr 1d6]] za 3 m", "a postava leží. Do vody půlka, když uspěje Atletika nebo Akrobacie SO 15."],
    ["Hoří", "[[/gmr 1d4]] na začátku tahu", "uhasit jde akcí, válením po zemi"]
  ], pozn: "Čísla sedí na 6. až 8. úroveň. Když se dá uhnout, dej záchranu na Obratnost SO 13, úspěch je polovina." },
  { id: "cesta", nazev: "Na cestě", sl: ["Tempo", "Hodina", "Den", "K tomu"], r: [
    ["Rychlé", "6 km", "45 km", "nevýhoda na Vnímání, Přežití a Nenápadnost"],
    ["Normální", "4,5 km", "36 km", "nevýhoda na Nenápadnost"],
    ["Pomalé", "3 km", "27 km", "výhoda na Vnímání a Přežití"]
  ], pozn: "Sníh, bahno a hory: poloviční vzdálenost. Nad 8 hodin chůze denně záchrana na Odolnost SO 10 a za každou další hodinu +1, neúspěch je stupeň únavy." }
];

const kostky = (s) => esc(s).replace(/\[\[\/gmr ([^\]]+)\]\]/g, (_m, k) => `<a class="rup-kostka" data-action="rule" data-do="hod" data-q="${k}" data-tooltip="Hodit jen pro sebe"><i class="fa-solid fa-dice"></i> ${k.replace("d", "k")}</a>`);
export function tabulka(t) {
  return `<section class="rup-prav-tab" data-prav="${t.id}"><h3>${esc(t.nazev)}</h3><table class="rup-table"><thead><tr>${t.sl.map((x) => `<th>${esc(x)}</th>`).join("")}</tr></thead><tbody>${t.r
    .map((r) => `<tr>${r.map((x, i) => `<td>${i ? kostky(x) : t.heslo ? `<a data-action="rule" data-do="ask" data-q="${esc(x)}"><b>${esc(x)}</b></a>` : `<b>${esc(x)}</b>`}</td>`).join("")}</tr>`)
    .join("")}</tbody></table>${t.pozn ? `<p class="rup-hint">${esc(t.pozn)}</p>` : ""}</section>`;
}
/** Hledání najde i řádek v tabulce. */
export function hledej(q, norm) {
  const nq = norm(q);
  if (nq.length < 3) return [];
  const slova = nq.split(" ").filter((w) => w.length > 2).map((w) => (w.length > 5 ? w.slice(0, -2) : w));
  return TABULKY.flatMap((t) => t.r.filter((r) => { const h = ` ${norm(r.join(" "))}`; return slova.length && slova.every((w) => h.includes(` ${w}`)); }).map((r) => ({ t, r }))).slice(0, 6)
    .map(({ t, r }) => `<li><b>${esc(r[0])}</b>: ${r.slice(1).map(kostky).join(" · ")} <small>${esc(t.nazev)}</small></li>`);
}
