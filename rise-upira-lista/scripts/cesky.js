/** Texty, které mají autoři lišty napevno anglicky, takže na ně běžný překlad nestačí. */

const NASTAVENI = {
  "bg3-hud-core.debugLogging": ["Podrobný výpis", "Do konzole prohlížeče vypisuje, co lišta dělá. Jen pro hledání chyb."],
  "bg3-hud-core.infoContainerScale": ["Velikost okna dovedností (%)", "Velikost písma a ikon v okně s vlastnostmi, dovednostmi a záchranami."],
  "bg3-hud-core.collapseMacrobar": ["Původní lišta Foundry", "Kdy se má schovat původní lišta s makry.", { always: "Vždy schovat", never: "Neschovávat", whenHudVisible: "Schovat, když je vidět nová lišta", full: "Úplně vypnout" }],
  "bg3-hud-core.tooltipDelay": ["Zpoždění popisku (ms)", "Jak dlouho podržet myš nad políčkem, než se ukáže popisek."],
  "bg3-hud-core.enableGMHotbar": ["Zapnout lištu PJ", "Zvláštní lišta pro PJ, když není vybraná žádná figurka nebo jich je víc."],
  "bg3-hud-core.useWorldPortraitData": ["Údaje u portrétu stejné pro všechny", "Všichni hráči uvidí údaje, které nastavil PJ."],
  "bg3-hud-core.ignoreWorldPortraitData": ["Použít moje vlastní údaje", "Místo údajů od PJ se použijí tvoje."]
};

const KLAVESY = {
  "bg3-hud-core.toggleUI": ["Ukázat nebo schovat lištu z BG3", "Schová celou novou lištu a vrátí původní."],
  "bg3-hud-core.toggleGMHotbar": ["Přepnout na lištu PJ", "Přepíná mezi lištou figurky a lištou PJ (jen pro PJ)."]
};

const TEXTY = new Map(Object.entries({
  "Show/Hide HotBar UI": "Schovat nebo ukázat lištu",
  "Create New View": "Nové rozložení",
  "Delete Effect": "Zrušit účinek",
  "Pick an Icon": "Vybrat ikonu",
  "Pick an icon": "Vybrat ikonu",
  "Clear": "Vyčistit",
  "Close": "Zavřít",
  "Use Token Image": "Ukázat figurku",
  "Use Character Portrait": "Ukázat portrét",
  "Auto-Populate Container": "Naplnit podle druhu",
  "Auto-Populate Configuration": "Co patří do které části",
  "Select item types to populate this container with.": "Vyber druhy věcí, kterými se tahle část lišty naplní.",
  "Enable Portrait Data": "Ukázat údaje u portrétu",
  "Display data badges around the character portrait": "Malé štítky s údaji kolem portrétu",
  "Configure data badges to display around the portrait. Leave paths blank to hide a slot.": "Vyber, co se má kolem portrétu ukázat. Prázdné místo se neukáže.",
  "Examples:": "Příklady:",
  "Attribute Path": "Údaj",
  "Icon": "Ikona",
  "Icon Color": "Barva ikony",
  "Text Color": "Barva textu",
  "— Select —": "— Vybrat —"
}));

const VZORY = [
  [/^Switch to "(.*)" view<br>Right-click for options$/s, "Rozložení „$1“<br>Pravým tlačítkem další možnosti"],
  [/^Heroic Inspiration: Active<br>Left Click to Toggle$/, "Hrdinská inspirace: máš ji<br>Kliknutím ji zrušíš"],
  [/^Heroic Inspiration: Inactive<br>Left Click to Toggle$/, "Hrdinská inspirace: nemáš ji<br>Kliknutím ji přidáš"],
  [/<em>Click to expand<\/em>/, "<em>Kliknutím rozbalíš</em>"],
  [/^Left Click: Roll Death Save<br>.*<br>Right Click: Reset$/s, "Levým tlačítkem hodíš záchranu před smrtí<br>Pravým hody vynuluješ"],
  [/^Are you sure you want to delete the effect$/, "Opravdu zrušit účinek"]
];

export function cesky(text) {
  if (!text) return text;
  const cisty = text.trim().replace(/\s+/g, " ");
  if (TEXTY.has(cisty)) return TEXTY.get(cisty);
  for (const [vzor, nahrada] of VZORY) if (vzor.test(cisty)) return cisty.replace(vzor, nahrada);
  return text;
}

export function prelozNastaveni() {
  for (const [klic, [jmeno, popis, volby]] of Object.entries(NASTAVENI)) {
    const n = game.settings.settings.get(klic);
    if (!n) continue;
    n.name = jmeno;
    n.hint = popis;
    if (volby) n.choices = volby;
  }
  for (const [klic, [jmeno, popis]] of Object.entries(KLAVESY)) {
    const k = game.keybindings.actions.get(klic);
    if (k) Object.assign(k, { name: jmeno, hint: popis });
  }
}

const ZKRATKY = { STR: "SÍL", DEX: "OBR", CON: "ODO", INT: "INT", WIS: "MDR", CHA: "CHA" };

const ATRIBUTY = ["data-tooltip", "title", "placeholder"];

function prelozPrvek(prvek) {
  if (prvek.matches?.(".bg3-info-ability-label, .bg3-info-skill-ability")) {
    const zkratka = ZKRATKY[prvek.textContent];
    if (zkratka && zkratka !== prvek.textContent) prvek.textContent = zkratka;
  }
  for (const jmeno of ATRIBUTY) {
    const puvodni = prvek.getAttribute?.(jmeno);
    if (!puvodni) continue;
    const novy = cesky(puvodni);
    if (novy !== puvodni) prvek.setAttribute(jmeno, novy);
  }
}

/** Hlídá jen samotnou lištu, ne celou obrazovku. poPostaveni se zavolá, jakmile lišta existuje, poZmene kdykoli se překreslí. */
export function sledujTexty(poPostaveni, poZmene) {
  const lista = document.getElementById("bg3-hotbar");
  if (!lista) return void setTimeout(() => sledujTexty(poPostaveni, poZmene), 500);
  poPostaveni?.();
  const projdi = koren => {
    if (koren.nodeType !== Node.ELEMENT_NODE) return;
    prelozPrvek(koren);
    koren.querySelectorAll("[data-tooltip],[title],.bg3-info-ability-label,.bg3-info-skill-ability").forEach(prelozPrvek);
  };
  projdi(lista);
  const hlidac = new MutationObserver(zmeny => {
    for (const z of zmeny) {
      if (z.type === "attributes") prelozPrvek(z.target);
      else z.addedNodes.forEach(projdi);
    }
    if (zmeny.some(z => z.type === "childList")) poZmene?.();
  });
  const co = { subtree: true, childList: true, attributes: true, attributeFilter: ["data-tooltip", "title"] };
  hlidac.observe(lista, co);
  // Okno dovedností a nabídky batohů přidává jádro mimo lištu, přímo na stránku.
  new MutationObserver(zmeny => {
    for (const uzel of zmeny.flatMap(z => [...z.addedNodes])) {
      if (![...(uzel.classList ?? [])].some(t => t.startsWith("bg3-"))) continue;
      projdi(uzel);
      hlidac.observe(uzel, co);
    }
  }).observe(document.body, { childList: true });
}

function prelozTexty(koren) {
  const uzly = document.createTreeWalker(koren, NodeFilter.SHOW_TEXT);
  while (uzly.nextNode()) {
    const uzel = uzly.currentNode;
    const novy = cesky(uzel.data);
    if (novy !== uzel.data) uzel.data = ` ${novy} `;
  }
  prelozPrvek(koren);
  koren.querySelectorAll("[data-tooltip],[title],[placeholder]").forEach(prelozPrvek);
}

/** Okna lišty. Cizí okna nechává být. */
export function prelozOkno(okno, prvek) {
  const koren = prvek instanceof HTMLElement ? prvek : okno.element;
  if (!koren) return;
  const nadpis = String(okno.options?.window?.title ?? "");
  const patriListe = [...koren.classList].some(t => t.startsWith("bg3-"))
    || ["Delete Effect", "Pick an Icon"].includes(nadpis);
  if (patriListe) prelozTexty(koren);
}

const STITKY = [
  [/^Bonus Action$/i, "Bonusová akce"], [/^Action$/i, "Akce"], [/^Reaction$/i, "Reakce"],
  [/^(\d+) Actions$/, "$1 akce"], [/^(\d+) (Bonus Actions|Bonus)$/, "$1 bonusové akce"],
  [/^1 Minute$/, "1 minuta"], [/^(\d+) Minutes$/, "$1 min"], [/^1 Hour$/, "1 hodina"], [/^(\d+) Hours$/, "$1 h"],
  [/^Duration: (\d+)s$/, "Trvání: $1 s"], [/^Duration: (\d+) rounds$/, "Trvání v kolech: $1"], [/^Duration: (\d+) turns$/, "Trvání v tazích: $1"],
  [/^Concentration$/i, "Soustředění"], [/^Ritual$/i, "Rituál"], [/^Special$/, "Zvláštní"],
  [/^Cantrip\. (.*)$/s, "Trik. $1"], [/^Cantrip$/, "Trik"], [/^Level (\d+)\. (.*)$/s, "$1. stupeň. $2"]
];

export function stitek(text) {
  const cisty = text.trim();
  for (const [vzor, nahrada] of STITKY) if (vzor.test(cisty)) return cisty.replace(vzor, nahrada);
  return text;
}

/** Kartička předmětu nebo kouzla po najetí myší. */
export function prelozVykreslovacPopisku(api) {
  const popisky = api.getTooltipManager?.();
  const puvodni = popisky?.renderers?.get("dnd5e");
  if (!puvodni) return;
  popisky.registerRenderer("dnd5e", async (data, volby) => {
    const vysledek = await puvodni(data, volby);
    if (typeof vysledek?.content !== "string") return vysledek;
    const sablona = document.createElement("template");
    sablona.innerHTML = vysledek.content;
    for (const prvek of sablona.content.querySelectorAll(".bg3-tt-subtitle, .bg3-tt-pill > span")) {
      if (!prvek.children.length) prvek.textContent = stitek(prvek.textContent);
    }
    return { ...vysledek, content: sablona.innerHTML };
  });
}
