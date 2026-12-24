// Říše upíra – Ukázat obrázek přes odkaz.
// PJ vloží odkaz, vybraným hráčům se obrázek otevře v okně. Prohlížeč každého hráče si ho načte
// rovnou z cizí stránky, do hry se nic neukládá. Uložení do hry je jen na výslovné tlačítko.

const MOD = "rise-upira-pj";
const SOCKET = `module.${MOD}`;
const W = "world";
const SLOZKA = ["Obrázky", "Obrázky/Ukázané"];
const CEKANI = 20000;
const STAV = {
  posila: ["fa-spinner", "načítá se"],
  vidi: ["fa-circle-check", "vidí ho"],
  chyba: ["fa-circle-xmark", "nenačetl se"],
  zavrel: ["fa-eye-slash", "zavřel okno"],
  mlci: ["fa-circle-question", "neodpovídá"],
  pryc: ["fa-plug-circle-xmark", "není ve hře"]
};

const esc = (s) => foundry.utils.escapeHTML(String(s ?? ""));
const { ApplicationV2 } = foundry.applications.api;

/* ------------------------------ Odkazy ------------------------------ */

/**
 * Z toho, co PJ vložil, udělá přímý odkaz na obrázek.
 * Vrací {url, jmeno?, pozn?} nebo {chyba}. Zda se obrázek opravdu načte, ukáže až náhled.
 */
export async function najdiObrazek(text) {
  const vstup = String(text ?? "").trim();
  if (!vstup) return { chyba: "" };
  if (/^(data|blob):/i.test(vstup)) return { chyba: "Tohle není odkaz, ale samotný obrázek. Klikni na obrázek pravým, dej Kopírovat obrázek a vlož ho sem." };
  let u;
  try {
    u = new URL(/^https?:\/\//i.test(vstup) ? vstup : `https://${vstup}`);
  } catch (e) {
    return { chyba: "Tohle nevypadá jako odkaz." };
  }
  if (!u.hostname.includes(".")) return { chyba: "Tohle nevypadá jako odkaz." };
  u.protocol = "https:"; // hra běží zabezpečeně, nezabezpečený obrázek by prohlížeč nepustil

  // Výsledek hledání Google obrázků má skutečnou adresu uvnitř.
  if (/(^|\.)google\.[a-z.]+$/.test(u.hostname) && u.searchParams.get("imgurl")) return najdiObrazek(u.searchParams.get("imgurl"));

  // Stránka souboru na Wikipedii nebo Wikimedia Commons.
  if (/(^|\.)(wikipedia|wikimedia)\.org$/.test(u.hostname)) {
    const soubor = u.pathname.match(/^\/wiki\/(?:File|Soubor|Datei|Image):(.+)$/i)?.[1];
    if (soubor) return { url: `https://${u.hostname}/wiki/Special:FilePath/${soubor}` };
  }

  if (/^(www\.)?pin\.it$/.test(u.hostname)) return { chyba: "Zkrácený odkaz z Pinterestu nejde přečíst. Otevři ho v prohlížeči a zkopíruj adresu, která se objeví nahoře." };
  const pin = /(^|\.)pinterest\.[a-z.]+$/.test(u.hostname) && u.pathname.match(/\/pin\/(?:[^/]*-)?(\d+)/)?.[1];
  if (pin) return pinterest(pin);

  if (/^(cdn|media)\.discordapp\.(com|net)$/.test(u.hostname)) return { url: u.href, pozn: "Odkazy z Discordu po čase přestanou fungovat. Na dnešek stačí, na později obrázek raději ulož do hry." };
  return { url: u.href };
}

async function pinterest(id) {
  try {
    const r = await fetch(`https://widgets.pinterest.com/v3/pidgets/pins/info/?pin_ids=${id}`);
    const img = (await r.json())?.data?.[0]?.images;
    const maly = (img?.["564x"] ?? Object.values(img ?? {})[0])?.url;
    // Pinterest má stejný obrázek i o něco větší, jen ho nenabízí.
    if (maly) return { url: maly.replace(/\/\d+x\//, "/736x/"), zaloha: maly };
  } catch (e) {
    console.warn(MOD, e);
  }
  return { chyba: "Pinterest tenhle obrázek nevydal. Klikni na něj pravým a dej Kopírovat adresu obrázku." };
}

/** Hráčům smí přijít jen zabezpečený odkaz nebo soubor uložený ve hře. */
const bezpecny = (u) => typeof u === "string" && (/^https:\/\//i.test(u) || /^[^:]+\.(webp|png|jpe?g|gif|avif|svg)$/i.test(u));
const adresa = (u) => (/^(https?|blob):/i.test(u) ? u : foundry.utils.getRoute(u));

/** Načte obrázek. Cizí stránce neříká, odkud se kdo dívá, některé by ho jinak nevydaly. */
function nacti(url) {
  return new Promise((ano, ne) => {
    const img = new Image();
    img.referrerPolicy = "no-referrer";
    img.onload = () => ano(img);
    img.onerror = () => ne(new Error("obrázek se nenačetl"));
    img.src = adresa(url);
  });
}

/* ------------------------------ Okno hráče ------------------------------ */

class OknoObrazku extends ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: "rup-obrazek",
    classes: ["rup-panel", "rup-obrazek"],
    window: { title: "Obrázek", icon: "fa-solid fa-image", resizable: false },
    position: { width: "auto", height: "auto" }
  };
  constructor(img, popisek, hotovo) {
    super({});
    Object.assign(this, { img, popisek, hotovo });
  }
  async _renderHTML() {
    const box = document.createElement("figure");
    this.img.alt = this.popisek || "Obrázek";
    box.append(this.img);
    if (this.popisek) {
      const cap = document.createElement("figcaption");
      cap.textContent = this.popisek;
      box.append(cap);
    }
    return box;
  }
  _replaceHTML(obsah, content) {
    content.replaceChildren(obsah);
  }
  _onClose(o) {
    super._onClose?.(o);
    this.hotovo?.();
  }
}

const Hrac = {
  okno: null,
  id: null,
  async ukaz(msg) {
    const hlas = (stav) => game.socket.emit(SOCKET, { type: "obrazekStav", id: msg.id, userId: game.user.id, stav });
    if (!bezpecny(msg.url)) return hlas("chyba");
    this.id = msg.id;
    try {
      const img = await nacti(msg.url);
      if (this.id !== msg.id) return; // mezitím přišel jiný obrázek nebo PJ okno zavřel
      if (this.okno) {
        this.okno.hotovo = null;
        await this.okno.close({ animate: false });
      }
      const okno = new OknoObrazku(img, String(msg.popisek ?? ""), () => {
        if (this.okno === okno) this.okno = null;
        hlas("zavrel");
      });
      this.okno = okno;
      await okno.render({ force: true });
      hlas("vidi");
    } catch (e) {
      console.warn(MOD, e);
      hlas("chyba");
    }
  },
  zavri() {
    this.id = null;
    if (this.okno) this.okno.hotovo = null;
    this.okno?.close();
    this.okno = null;
  }
};

/* ------------------------------ Uložené odkazy ------------------------------ */

const Sklad = {
  denik: () => game.journal.find((j) => j.getFlag(W, "rupRole") === "obrazky"),
  seznam() {
    return this.denik()?.getFlag(W, "obrazky") ?? [];
  },
  async zapis(seznam) {
    const j =
      this.denik() ??
      (await JournalEntry.create({
        name: "PJ – Obrázky k ukázání",
        ownership: { default: 0 },
        flags: { [W]: { rupRole: "obrazky" } },
        pages: [{ name: "K čemu to je", type: "text", text: { format: 1, content: "<p>Tady si PJ panel pamatuje odkazy na obrázky. Ukazují se z PJ panelu tlačítkem Ukázat obrázek.</p>" } }]
      }));
    await j.setFlag(W, "obrazky", seznam);
  },
  async pridej(o) {
    const s = this.seznam().filter((x) => x.id !== o.id && x.url !== o.url);
    await this.zapis([{ ...o, id: o.id ?? foundry.utils.randomID() }, ...s]);
  },
  async smaz(id) {
    await this.zapis(this.seznam().filter((x) => x.id !== id));
  }
};

/** Zmenší obrázek a nahraje ho do hry. Místa je na serveru málo, proto webp a nejvýš 1920 bodů. */
async function nahraj(blob) {
  const bmp = await createImageBitmap(blob);
  const k = Math.min(1, 1920 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(bmp.width * k));
  c.height = Math.max(1, Math.round(bmp.height * k));
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  const webp = await new Promise((ok) => c.toBlob(ok, "image/webp", 0.85));
  if (!webp) throw new Error("obrázek se nepodařilo převést");
  const FP = foundry.applications.apps.FilePicker.implementation;
  const kam = globalThis.ForgeVTT?.usingTheForge ? "forgevtt" : "data";
  for (const s of SLOZKA) await FP.createDirectory(kam, s).catch(() => {}); // složka už může být
  const soubor = new File([webp], `obrazek-${foundry.utils.randomID(10)}.webp`, { type: "image/webp" });
  const v = await FP.upload(kam, SLOZKA.at(-1), soubor, {}, { notify: false });
  if (!v?.path) throw new Error("hra soubor nepřijala");
  return v.path;
}

/* ------------------------------ Okno PJ ------------------------------ */

class OknoPJ extends ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: "rup-obrazky",
    classes: ["rup-panel", "rup-obrazky"],
    window: { title: "Ukázat obrázek", icon: "fa-solid fa-image", resizable: true },
    position: { width: 520, height: 680 },
    actions: {
      obrVybrani() { return this.ukaz(false); },
      obrVsem() { return this.ukaz(true); },
      obrZavrit() { return this.zavriHracum(); },
      obrOdkaz() { return this.ulozOdkaz(); },
      obrDoHry() { return this.ulozDoHry(); },
      obrVyber(_ev, t) { return this.vyber(t.dataset.id); },
      obrSmaz(_ev, t) { return this.smaz(t.dataset.id); }
    }
  };

  obr = null; // {url, ulozeno?, id?} – obrázek, který PJ právě vidí v náhledu
  soubor = null; // obrázek vložený ze schránky, dokud není uložený
  poradi = 0;
  ukazano = null; // {id, stavy: Map}

  q(s) {
    return this.element?.querySelector(s);
  }

  async _renderHTML() {
    const el = document.createElement("div");
    el.className = "rup-obr";
    el.innerHTML = `
      <label class="rup-obr-pole"><b>Odkaz na obrázek</b>
        <input type="text" name="obrUrl" placeholder="Vlož odkaz, nebo sem obrázek přetáhni z jiného okna" autocomplete="off" spellcheck="false" inputmode="url"></label>
      <div class="rup-obr-nahled" data-cast="nahled"></div>
      <p class="rup-hint" data-cast="hlaska" aria-live="polite"></p>
      <label class="rup-obr-pole"><b>Popisek pro hráče</b> <small>(nemusí být)</small>
        <input type="text" name="obrPopisek" maxlength="120" autocomplete="off"></label>
      <fieldset class="rup-obr-hraci"><legend>Komu</legend><div data-cast="hraci"></div></fieldset>
      <div class="rup-buttons">
        <button type="button" class="rup-primary" data-action="obrVybrani" data-treba="obrazek"><i class="fa-solid fa-eye"></i> Ukázat vybraným</button>
        <button type="button" data-action="obrVsem" data-treba="obrazek"><i class="fa-solid fa-users"></i> Ukázat všem</button>
        <button type="button" data-action="obrZavrit" hidden><i class="fa-solid fa-eye-slash"></i> Zavřít hráčům</button>
      </div>
      <h3>Na později</h3>
      <div class="rup-buttons">
        <button type="button" data-action="obrOdkaz" data-treba="obrazek"><i class="fa-solid fa-link"></i> Zapamatovat odkaz</button>
        <button type="button" data-action="obrDoHry" data-treba="ulozit"><i class="fa-solid fa-download"></i> Uložit obrázek do hry</button>
      </div>
      <div data-cast="seznam"></div>`;
    return el;
  }

  _replaceHTML(obsah, content) {
    content.replaceChildren(obsah);
    const vstup = obsah.querySelector('[name="obrUrl"]');
    vstup.addEventListener("input", () => {
      clearTimeout(this.casovac);
      this.poradi++;
      this.vycisti(); // hned, aby nešlo omylem poslat předchozí obrázek
      this.casovac = setTimeout(() => this.zkus(vstup.value), 250);
    });
    obsah.addEventListener("keydown", (ev) => ev.key === "Enter" && ev.target.matches("input") && ev.preventDefault());
    obsah.addEventListener("paste", (ev) => this.zeSchranky(ev));
    obsah.addEventListener("dragover", (ev) => {
      ev.preventDefault();
      obsah.classList.add("nad");
    });
    obsah.addEventListener("dragleave", (ev) => !obsah.contains(ev.relatedTarget) && obsah.classList.remove("nad"));
    obsah.addEventListener("drop", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      obsah.classList.remove("nad");
      this.pretazeno(ev.dataTransfer);
    });
    this.kresliHrace();
    this.kresliSeznam();
    this.tlacitka();
  }

  _onRender(c, o) {
    super._onRender?.(c, o);
    this.q('[name="obrUrl"]')?.focus();
  }

  _onClose(o) {
    super._onClose?.(o);
    clearTimeout(this.casovac);
    this.zahodSoubor();
    this.obr = null;
    this.poradi++;
  }

  rekni(text, druh = "") {
    const p = this.q('[data-cast="hlaska"]');
    if (!p) return;
    p.textContent = text ?? "";
    p.dataset.druh = druh;
  }

  tlacitka() {
    for (const b of this.element?.querySelectorAll("[data-treba]") ?? []) {
      b.disabled = b.dataset.treba === "obrazek" ? !this.obr : !(this.soubor || (this.obr && !this.obr.ulozeno));
    }
    const z = this.q('[data-action="obrZavrit"]');
    if (z) z.hidden = !this.ukazano;
  }

  zahodSoubor() {
    if (this.soubor) URL.revokeObjectURL(this.soubor.nahled);
    this.soubor = null;
  }

  vycisti() {
    this.zahodSoubor();
    this.obr = null;
    this.q('[data-cast="nahled"]')?.replaceChildren();
    this.tlacitka();
  }

  /** Najde obrázek za odkazem a ukáže náhled. Hráčům jde poslat, až když ho PJ sám vidí. */
  async zkus(text, navic = {}) {
    const p = ++this.poradi;
    this.vycisti();
    if (!String(text).trim()) return this.rekni("");
    this.rekni("Hledám obrázek…");
    const n = navic.ulozeno ? { url: text } : await najdiObrazek(text);
    if (p !== this.poradi) return;
    if (!n.url) return this.rekni(n.chyba, "chyba");
    for (const url of [n.url, n.zaloha].filter(Boolean)) {
      const img = await nacti(url).catch(() => null);
      if (p !== this.poradi) return;
      if (!img) continue;
      img.alt = "Náhled";
      this.q('[data-cast="nahled"]')?.replaceChildren(img);
      this.obr = { ...navic, url };
      this.rekni(n.pozn ?? "Tohle vidíš jen ty.");
      return this.tlacitka();
    }
    this.rekni("Pod odkazem není obrázek, nejspíš je to celá stránka. Klikni na obrázek pravým, dej Kopírovat adresu obrázku a vlož ji sem.", "chyba");
  }

  zeSchranky(ev) {
    const f = [...(ev.clipboardData?.files ?? [])].find((x) => x.type.startsWith("image/"));
    if (!f) return;
    ev.preventDefault();
    ev.stopPropagation();
    this.vlozSoubor(f);
  }

  vlozSoubor(f) {
    this.poradi++;
    this.vycisti();
    this.soubor = { blob: f, nahled: URL.createObjectURL(f) };
    const img = new Image();
    img.src = this.soubor.nahled;
    img.alt = "Náhled";
    this.q('[data-cast="nahled"]').replaceChildren(img);
    this.q('[name="obrUrl"]').value = "";
    this.rekni("Vložil jsi samotný obrázek, ne odkaz. Hráči ho uvidí, až ho uložíš do hry.", "pozor");
    this.tlacitka();
  }

  pretazeno(dt) {
    const html = dt.getData("text/html");
    const src = html && new DOMParser().parseFromString(html, "text/html").querySelector("img")?.getAttribute("src");
    const odkaz = dt.getData("text/uri-list").split(/\r?\n/).find((x) => x && !x.startsWith("#")) || dt.getData("text/plain");
    const url = src && /^https?:/i.test(src) ? src : odkaz;
    if (url) {
      this.q('[name="obrUrl"]').value = url;
      return this.zkus(url);
    }
    const f = [...dt.files].find((x) => x.type.startsWith("image/"));
    if (f) return this.vlozSoubor(f);
    this.rekni("Tohle nejde použít. Zkus adresu obrázku zkopírovat a vložit.", "chyba");
  }

  /* ---- hráči ---- */

  hraci() {
    return game.users.filter((u) => !u.isGM);
  }

  kresliHrace() {
    const box = this.q('[data-cast="hraci"]');
    if (!box) return;
    const vybrani = new Set([...box.querySelectorAll("input:checked")].map((i) => i.value));
    box.innerHTML =
      this.hraci()
        .map((u) => {
          const stav = this.ukazano?.stavy.get(u.id) ?? (u.active ? null : "pryc");
          const [ikona, text] = STAV[stav] ?? [];
          return `<label class="rup-pick"><input type="checkbox" value="${esc(u.id)}" ${vybrani.has(u.id) ? "checked" : ""}> <span><b>${esc(u.character?.name ?? u.name)}</b></span>${stav ? `<small class="rup-obr-stav" data-stav="${stav}"><i class="fa-solid ${ikona}"></i> ${text}</small>` : ""}</label>`;
        })
        .join("") || `<p class="rup-hint">Ve hře nejsou žádní hráči.</p>`;
  }

  ukaz(vsem) {
    if (!this.obr) return;
    const chci = vsem ? this.hraci() : this.hraci().filter((u) => this.q(`[data-cast="hraci"] input[value="${u.id}"]`)?.checked);
    if (!chci.length) return this.rekni(vsem ? "Není komu ho ukázat." : "Zaškrtni, komu ho ukázat.", "pozor");
    const komu = chci.filter((u) => u.active);
    if (!komu.length) return this.rekni("Nikdo z vybraných teď není ve hře.", "pozor");
    this.zavriHracum(); // kdo teď vybraný není, tomu starý obrázek zmizí
    const id = foundry.utils.randomID();
    const stavy = new Map(chci.map((u) => [u.id, u.active ? "posila" : "pryc"]));
    this.ukazano = { id, stavy };
    game.socket.emit(SOCKET, { type: "obrazekUkaz", id, url: this.obr.url, popisek: this.q('[name="obrPopisek"]').value.trim(), komu: komu.map((u) => u.id) });
    setTimeout(() => {
      if (this.ukazano?.id !== id) return;
      for (const [k, s] of stavy) if (s === "posila") stavy.set(k, "mlci");
      this.kresliHrace();
    }, CEKANI);
    this.rekni("Posláno. U jmen vidíš, komu se obrázek otevřel.");
    this.kresliHrace();
    this.tlacitka();
  }

  zavriHracum() {
    if (!this.ukazano) return;
    game.socket.emit(SOCKET, { type: "obrazekZavri", id: this.ukazano.id });
    this.ukazano = null;
    this.rekni("Hráčům se okno zavřelo.");
    this.kresliHrace();
    this.tlacitka();
  }

  stav(msg) {
    if (msg.id !== this.ukazano?.id || !(msg.stav in STAV) || !this.ukazano.stavy.has(msg.userId)) return;
    this.ukazano.stavy.set(msg.userId, msg.stav);
    this.kresliHrace();
  }

  /* ---- na později ---- */

  jmeno() {
    return this.q('[name="obrPopisek"]').value.trim();
  }

  async ulozOdkaz() {
    if (!this.obr) return;
    await Sklad.pridej({ id: this.obr.id, url: this.obr.url, jmeno: this.jmeno(), ulozeno: !!this.obr.ulozeno });
    this.rekni("Zapamatováno. Najdeš ho dole v seznamu.");
    this.kresliSeznam();
  }

  async ulozDoHry() {
    const { obr, soubor } = this;
    if (this.uklada || !(soubor || obr)) return;
    this.uklada = true;
    this.rekni("Ukládám do hry…");
    try {
      let blob = soubor?.blob;
      if (!blob) {
        const r = await fetch(obr.url, { cache: "reload", referrerPolicy: "no-referrer" }).catch(() => null);
        if (!r?.ok) return this.rekni("Tahle stránka uložení nedovolí. Klikni na obrázek pravým, dej Kopírovat obrázek, vlož ho sem (Ctrl+V) a ulož znovu.", "pozor");
        blob = await r.blob();
      }
      const url = await nahraj(blob);
      await Sklad.pridej({ id: obr?.id, url, jmeno: this.jmeno(), ulozeno: true });
      if (!this.rendered) return;
      this.kresliSeznam();
      if (this.obr !== obr || this.soubor !== soubor) return; // PJ mezitím vložil jiný obrázek
      this.q('[name="obrUrl"]').value = "";
      await this.zkus(url, { ulozeno: true, id: Sklad.seznam()[0].id });
      this.rekni("Uloženo ve hře. Teď nezáleží na tom, jestli odkaz zmizí.");
    } catch (e) {
      console.error(MOD, e);
      this.rekni(`Uložit se to nepovedlo: ${e.message}`, "chyba");
    } finally {
      this.uklada = false;
    }
  }

  kresliSeznam() {
    const box = this.q('[data-cast="seznam"]');
    if (!box) return;
    box.innerHTML = Sklad.seznam()
      .map(
        (o) => `<div class="rup-obr-radek"><button type="button" class="rup-obr-vyber" data-action="obrVyber" data-id="${esc(o.id)}"><img src="${esc(adresa(o.url))}" alt="" loading="lazy" referrerpolicy="no-referrer"><span>${esc(o.jmeno || "Bez popisku")}<small>${o.ulozeno ? "uložený ve hře" : "jen odkaz"}</small></span></button>
          <button type="button" class="rup-obr-smaz" data-action="obrSmaz" data-id="${esc(o.id)}" title="Odebrat ze seznamu" aria-label="Odebrat ze seznamu"><i class="fa-solid fa-trash"></i></button></div>`
      )
      .join("");
  }

  async vyber(id) {
    const o = Sklad.seznam().find((x) => x.id === id);
    if (!o) return;
    this.q('[name="obrUrl"]').value = o.ulozeno ? "" : o.url;
    this.q('[name="obrPopisek"]').value = o.jmeno ?? "";
    this.q(".rup-obr").parentElement.scrollTop = 0;
    await this.zkus(o.url, { id: o.id, ulozeno: o.ulozeno });
  }

  async smaz(id) {
    await Sklad.smaz(id);
    if (this.obr) delete this.obr.id;
    this.rekni("Odebráno ze seznamu.");
    this.kresliSeznam();
  }
}

/* ------------------------------ Napojení ------------------------------ */

export const Obrazky = {
  okno: null,
  /** Otevře PJ okno. S odkazem ho rovnou vyplní. */
  async open(url = "") {
    if (!game.user.isGM) return;
    this.okno ??= new OknoPJ();
    if (this.okno.rendered) this.okno.bringToFront?.();
    else await this.okno.render({ force: true });
    if (url) {
      this.okno.q('[name="obrUrl"]').value = url;
      await this.okno.zkus(url);
    }
    return this.okno;
  }
};

Hooks.once("ready", () => {
  game.socket.on(SOCKET, (msg, odesilatel) => {
    if (msg?.type === "obrazekStav") return Obrazky.okno?.stav(msg);
    if (msg?.type !== "obrazekUkaz" && msg?.type !== "obrazekZavri") return;
    // Foundry přidává, kdo zprávu poslal. Obrázky smí ukazovat jen PJ.
    if (typeof odesilatel === "string" && !game.users.get(odesilatel)?.isGM) return;
    if (msg.type === "obrazekZavri") return Hrac.zavri();
    if (Array.isArray(msg.komu) && msg.komu.includes(game.user.id)) Hrac.ukaz(msg);
  });
  if (game.user.isGM) Hooks.on("userConnected", () => Obrazky.okno?.rendered && Obrazky.okno.kresliHrace());
});
