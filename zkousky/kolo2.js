/* Druhé kolo: kroky zkoušky na kopiích. Vyžaduje ve-hre.js. */
Object.assign(window.ZK, (() => {
  const ID = "rise-upira-boj", api = () => game.modules.get(ID).api, spi = ms => new Promise(r => setTimeout(r, ms));
  const Z = window.ZK, vec = (j, id) => Z.t(j).actor.items.find(i => i.system.identifier === id || i.name === id);
  const eff = (j, r) => [...Z.t(j).actor.effects].filter(e => (r instanceof RegExp ? r.test(e.name) : e.flags?.[ID]?.druh === r));
  const pokus = async (jm, f) => { try { return await f(); } catch (e) { console.error(jm, e); return Z.over(jm, false, String(e.stack).slice(0, 300)); } };
  const zaber = () => Z.vysledky.splice(0);
  return {
    vec, eff, zaber,
    async start() {
      const r = await Z.priprav(["k3VaEDN85qVH3kzR", "wsgYiI6ugyOvSGjL", "uTXCcgPLfGJT2dWX"], "cQPSYcv1akZqxBeO", 4);
      const zen = Z.t(Object.keys(Z.tok)[0]).actor, base = game.actors.get(Z.t("N1").actorId);
      const kop = async (a, ...u) => a.createEmbeddedDocuments("Item", await Promise.all(u.map(async x => { const d = (await fromUuid(x)).toObject(); delete d._id; if (d.system.method) { d.system.method = "spell"; } if (d.system.prepared !== undefined) d.system.prepared = 2; if (d.type === "spell") d.system.uses = { max: "", spent: 0, recovery: [] }; return d; })));
      await kop(zen, "Actor.gYrYVvfXvYY2kegp.Item.xrsISoS7snWbOsmn", "Actor.k1HEr9ZItU6JqBFE.Item.X0viB6l24qbQcE3L", "Actor.JIdo6Pu9msPMXci9.Item.WtkPkswOBocOawkB", "Actor.ah19VaTLtHasXW6Y.Item.WxSE1HqQfSrrFqoq", "Actor.I7L9C24tW6THDTXN.Item.n9vzMR8tycuPbZDs", "Actor.ah19VaTLtHasXW6Y.Item.498Wn6lRRm3rztN2", "Actor.CzLEQA0YkVjAyFow.Item.H6bIGCC6ODMplN2R");
      const pred = new Set(game.journal.find(j => j.getFlag(ID, "zaloha")).pages.map(p => p.id));
      const z = await api().zapis({ jen: [...new Set(Object.keys(Z.tok).map(j => Z.t(j).actorId))] });
      const d = game.journal.find(j => j.getFlag(ID, "zaloha")), nove = d.pages.filter(p => !pred.has(p.id)).map(p => p.id);
      if (nove.length) await d.deleteEmbeddedDocuments("JournalEntryPage", nove);
      return { r, z, zen: zen.items.filter(i => i.getFlag(ID, "verze") === 3).map(i => i.name) };
    },
    svetla: jm => pokus("světla", async () => {
      const [j, id] = jm, a = Z.t(j).actor, i = () => vec(j, id), sv = () => [Z.t(j).light.bright, Z.t(j).light.dim];
      const olej = () => a.items.filter(x => x.system.identifier === "oil").reduce((s, x) => s + x.system.quantity, 0), o0 = olej(), k0 = i()?.system.quantity;
      await Z.sesli(j, id, { cinnost: "svetlo", cekej: 1500 });
      Z.over(id + " svítí", eff(j, "ohen").length === 1 && sv()[1] > 0, { sv: sv(), olej: [o0, olej()] });
      await Z.sesli(j, id, { cinnost: "svetlo", cekej: 1500 });
      Z.over(id + " zhasla", !eff(j, "ohen").length && !sv()[1], { sv: sv(), zbyva: i().getFlag(ID, "zbyva") });
      await Z.sesli(j, id, { cinnost: "svetlo", cekej: 1500 });
      const plny = sv(), pos = async s => { const e = eff(j, "ohen")[0]; await e.update({ [`flags.${ID}.ohen.konec`]: game.time.worldTime + s }); await game.time.advance(6); await spi(1500); };
      await pos(300); Z.over(id + " dohořívá", sv()[1] === plny[1] / 2, { plny, ted: sv() });
      await pos(3); Z.over(id + " dohořela", !eff(j, "ohen").length && !sv()[1], { sv: sv(), kusy: [k0, i()?.system.quantity ?? 0], olej: olej(), chat: Z.chat(3) });
    }),
    kletba: () => pokus("kletba", async () => {
      const j = "Zenis";
      await Z.kde("N1", 5, 2); await Z.kde("N2", 6, 4); await Z.kde("N3", 25, 20); await Z.kde("N4", 27, 20);
      await Z.sesli(j, "hexblades-curse", { cil: ["N1"] });
      Z.over("kletba na N1", eff("N1", "kletba").length === 1, Z.ucinky("N1"));
      await Z.t("N1").actor.update({ "system.attributes.hp.value": 0 }); await spi(2500);
      Z.over("kletba přešla na N2", eff("N2", "kletba").length === 1 && !eff("N1", "kletba").length, { n2: Z.ucinky("N2"), trva: eff("N2", "kletba")[0]?.duration.remaining, chat: Z.chat(3) });
    }),
    kletba2: () => pokus("kletba výběr", async () => {
      await Z.kde("N3", 5, 5); await Z.kde("N4", 4, 6);
      await Z.t("N2").actor.update({ "system.attributes.hp.value": 0 }); await spi(2000);
      const o = [...document.querySelectorAll("dialog, .application")].find(e => /Kam přejde/.test(e.textContent)), text = o?.textContent.replace(/\s+/g, " ").trim();
      const r = o?.querySelectorAll('input[name="cil"]'); if (r?.length > 1) r[1].checked = true;
      o?.querySelector('button[data-action="ok"], button[type="submit"]')?.click(); await spi(1500);
      Z.over("kletba s výběrem", !!o && eff("N3", "kletba").length + eff("N4", "kletba").length === 1, { text, n3: Z.ucinky("N3"), n4: Z.ucinky("N4") });
    }),
    tmy: (id, uroven, xy = [16, 12]) => pokus("tma " + id, async () => {
      const [j, spell] = id;
      await Z.sesli(j, spell, { xy, uroven, cekej: 3000 });
      const reg = Z.scena.regions.contents.at(-1), b = reg?.behaviors.find(x => x.type === "midi-qol.regionLight");
      Z.over(spell + " tma", !!b && Z.scena.lights.some(l => l.config.negative) && canvas.effects.darknessSources.size > 0, { plochy: Z.plochy(), svetla: Z.scena.lights.map(l => [l.config.negative, l.config.dim, l.config.animation.type]), zdroju: canvas.effects.darknessSources.size, anim: Object.keys(CONFIG.Canvas.darknessAnimations) });
    })
  };
})()); "kolo2";
