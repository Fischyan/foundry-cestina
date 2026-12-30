/* Třetí kolo: zbytek zkoušek na kopiích. Vyžaduje ve-hre.js a kolo2.js, pak ZK.start() a ZK.start3(). */
Object.assign(window.ZK, (() => {
  const Z = window.ZK, ID = "rise-upira-boj", spi = Z.spi, F = { flags: { world: { zkouskaBoje: true } } };
  const zacniBoj = Z.boj; window.CHYBY ??= []; if (!Z.hlidam) { const ce = console.error; console.error = (...a) => { CHYBY.push(a.map(x => String(x?.stack ?? x).slice(0, 300)).join(" ")); ce(...a); }; Z.hlidam = true; }
  const rychle = (p, ms) => Promise.race([p, spi(ms)]);
  const kde = async (j, x, y) => { await Z.t(j).update({ x: x * 120, y: y * 120 }, { animate: false, teleport: true }); await spi(350); };
  const sloty = async () => { for (const j of Object.keys(Z.tok)) { const a = Z.t(j).actor, u = {}; for (const [k, v] of Object.entries(a.system.spells ?? {})) if (v.max) u[`system.spells.${k}.value`] = v.max; if (Object.keys(u).length) await a.update(u); } };
  const cist2 = async () => { if (Z.scena.regions.size) await Z.scena.deleteEmbeddedDocuments("Region", Z.scena.regions.map(r => r.id)); await spi(500); for (const j of Object.keys(Z.tok)) { const a = Z.t(j).actor; for (let k = 0; k < 6; k++) { const e = a.effects.find(q => !q.transfer); if (!e) break; try { await e.delete(); } catch {} } await Z.plno(j); } await sloty(); };
  const zach = (j, b) => Z.t(j).actor.update({ "system.bonuses.abilities.save": b });
  const okno = r => [...document.querySelectorAll("dialog, .application")].find(e => r.test(e.textContent) && e.querySelector("form, button") && !e.closest("#ui-left, #sidebar"));
  const pridejBytost = async (id, jm, x, y) => {
    if (Z.tok[jm]) return; const d = game.actors.get(id).toObject(); delete d._id; d.name = "ZK " + jm; d.folder = null; foundry.utils.mergeObject(d, F);
    const a = await Actor.implementation.create(d, { keepEmbeddedIds: true }), td = (await a.getTokenDocument({ x: x * 120, y: y * 120, disposition: -1, actorLink: false, hidden: false })).toObject();
    Z.tok[jm] = (await Z.scena.createEmbeddedDocuments("Token", [td]))[0];
  };
  const useknout = async (jm, f) => { const r = await Promise.race([f().catch(e => Z.over(jm, false, String(e.stack).slice(0, 300))), spi(36000).then(() => "čas")]); return { r, v: Z.vysledky.splice(0), ch: CHYBY.splice(0) }; };
  return { rychle, kde, sloty, cist2, zach, okno,
    start3: () => useknout("start3", async () => {
      await pridejBytost("GsDfHPolSQb7HpGJ", "Lenore", 20, 3); await pridejBytost("gXIACTv4bGYQAmZ1", "Zombie", 24, 3); await pridejBytost("53atW6m21dsKaAxn", "Matoha", 24, 8); await pridejBytost(game.actors.getName("Hrobník").id, "Hrobnik", 20, 18);
      const zen = Z.t("Zenis").actor, d = [];
      for (const u of ["Item.pjJShGXDDmmxcR0f", "Actor.2WSvtdMbnoNcnsrT.Item.fCp3JJKVleFomcJf", "Actor.7yIHeRGPJXnybvak.Item.SFyhKnxsR1EksNfK", "Actor.DM8X0giWGXJxCGE2.Item.A4rZBMkrmT8c1Xxy", "Item.ZW8GOH5ug7seFQCj"]) { const o = (await fromUuid(u)).toObject(); delete o._id; if (o.type === "spell") { o.system.method = "spell"; o.system.prepared = 2; o.system.uses = { max: "", spent: 0, recovery: [] }; } d.push(o); }
      await zen.createEmbeddedDocuments("Item", d); await spi(1500); return { zen: zen.items.filter(i => i.getFlag(ID, "verze")).map(i => i.name), novinky: ["prilezitost", "legendy", "kontaminace"].map(k => game.settings.get(ID, k)) };
    }),
    voda: () => useknout("voda", async () => {
      await cist2(); await kde("Zenis", 8, 12); await kde("Zombie", 9, 12); await kde("N1", 9, 11); await zach("Zombie", "-40"); await zach("N1", "-40"); const h = [Z.zije("Zombie"), Z.zije("N1")];
      const kus = Z.vec("Zenis", "holy-water"); await kus.update({ "system.quantity": 5 });
      await rychle(Z.sesli("Zenis", "holy-water", { cil: ["N1"], cekej: 900 }), 7000); const n = Z.zije("N1"); await rychle(Z.sesli("Zenis", "holy-water", { cil: ["Zombie"], cekej: 900 }), 7000);
      Z.over("svěcená voda", n === h[1] && Z.zije("Zombie") < h[0], { h, po: [Z.zije("Zombie"), n], kusy: Z.vec("Zenis", "holy-water")?.system.quantity });
    }),
    azyl: () => useknout("azyl", async () => {
      await cist2(); await kde("Zenis", 8, 12); await kde("Saya", 7, 12); await kde("Mirak", 7, 13); await rychle(Z.sesli("Zenis", "sanctuary", { cil: ["Saya"], cekej: 800 }), 7000); const u = Z.ucinky("Saya"); await zach("Mirak", "-40"); const h = Z.zije("Saya");
      await rychle(Z.sesli("Mirak", "greatsword", { cil: ["Saya"], cekej: 900 }), 7000); const p1 = Z.zije("Saya"), chat = Z.chat(2); await zach("Mirak", "+40");
      for (let i = 0; i < 3 && Z.zije("Saya") === h; i++) await rychle(Z.sesli("Mirak", "greatsword", { cil: ["Saya"], cekej: 700 }), 5000);
      Z.over("azyl", p1 === h && Z.zije("Saya") < h, { u, h, p1, p2: Z.zije("Saya"), chat }); await zach("Mirak", "");
    }),
    stavy: () => useknout("léčení stavů a svitek", async () => {
      await cist2(); await kde("Zenis", 8, 12); await kde("Saya", 7, 12); const a = Z.t("Saya").actor; await a.toggleStatusEffect("poisoned", { active: true }); await a.toggleStatusEffect("blinded", { active: true });
      await rychle(Z.sesli("Zenis", "lesser-restoration", { cil: ["Saya"], cekej: 1200 }), 7000); Z.over("nižší navrácení", !a.statuses.has("blinded") && a.statuses.has("poisoned"), Z.ucinky("Saya"));
      await rychle(Z.sesli("Zenis", "spell-scroll-bless", { cil: ["Saya"], cekej: 1500 }), 10000); Z.over("svitek", Z.ucinky("Saya").some(x => /Požehn/.test(x)) && !Z.vec("Zenis", "spell-scroll-bless"), { u: Z.ucinky("Saya"), zbyl: Z.vec("Zenis", "spell-scroll-bless")?.system.quantity, chat: Z.chat(2) });
    }),
    zmameni: () => useknout("zmámení a legendární odolnost", async () => {
      await cist2(); await kde("Zenis", 8, 12); await kde("Mirak", 9, 13); await zach("Mirak", "-40"); await rychle(Z.sesli("Zenis", "dominate-person", { cil: ["Mirak"], cekej: 1000 }), 8000); const u = Z.ucinky("Mirak"); await zach("Mirak", "+40"); await Z.t("Mirak").actor.applyDamage(3); await spi(2500);
      Z.over("podrobení končí zraněním", u.length > 0 && !Z.ucinky("Mirak").some(x => /charmed/.test(x)), { u, po: Z.ucinky("Mirak") }); await zach("Mirak", ""); await cist2();
      await zach("Hrobnik", "-40"); await kde("Hrobnik", 12, 12); await rychle(Z.sesli("Zenis", "sleep", { cil: ["Hrobnik"], xy: [12.5, 12.5], cekej: 2500 }), 9000); Z.over("legendární odolnost", !Z.ucinky("Hrobnik").some(x => /Usín/.test(x)) && /Vzdor/.test(Z.chat(3).join()), { u: Z.ucinky("Hrobnik"), chat: Z.chat(3) });
    }),
    kontam: () => useknout("kontaminace", async () => {
      await cist2(); await kde("Matoha", 9, 12); await kde("Zenis", 8, 12); await zach("Zenis", "-40"); const a = Z.t("Zenis").actor; await a.update({ "flags.world.contam": 0, "flags.world.kontamDen": null });
      const it = Z.t("Matoha").actor.items.find(i => i.type === "weapon"); for (let i = 0; i < 4 && !a.getFlag("world", "contam"); i++) await rychle(Z.sesli("Matoha", it.name, { cil: ["Zenis"], cekej: 1500 }), 7000);
      const st = a.getFlag("world", "contam"); Z.over("stupeň zapsán", st === 1, { st, u: Z.ucinky("Zenis"), hp: Z.zije("Zenis"), chat: Z.chat(3) }); await zach("Zenis", "");
    }),
    odchod: () => useknout("příležitostný útok", async () => {
      await cist2(); await kde("Mirak", 14, 20); await kde("Saya", 2, 2); await kde("N1", 10, 12); await kde("Zenis", 9, 12); for (const j of ["Lenore", "Hrobnik"]) await kde(j, 26, 20);
      if (!game.combat?.started) await zacniBoj("Zenis", "N1", "Hrobnik", "Lenore", "Mirak"); while (Z.boj.combatant.tokenId !== Z.t("Zenis").id) await Z.dal(700);
      const h = Z.zije("Zenis"); Z.jdi("Zenis", 5, 12); const o = await Z.pockej(() => okno(/odchází z dosahu/), 7000), text = o?.textContent.replace(/\s+/g, " ").trim().slice(0, 200); await spi(400); [...(o?.querySelectorAll("button") ?? [])].find(b => /Potvrdit/.test(b.textContent))?.click(); await spi(4500);
      Z.over("příležitostný útok", !!o && Z.ucinky("N1").some(x => /reak/i.test(x)), { text, h, po: Z.zije("Zenis"), n1: Z.ucinky("N1"), chat: Z.chat(2) });
    }),
    
    legenda: () => useknout("legendární akce", async () => {
      await zach("Hrobnik", ""); await kde("Hrobnik", 6, 12); const l = () => Z.t("Hrobnik").actor.system.resources.legact.value, l0 = l(), h = Z.zije("Zenis"); Z.dal(100); const o = await Z.pockej(() => okno(/Zbývá legendárních/), 9000), text = o?.textContent.replace(/\s+/g, " ").trim().slice(0, 500); await spi(400);
      [...(o?.querySelectorAll("button") ?? [])].find(b => /Provést/.test(b.textContent))?.click(); await spi(6000); Z.over("legendární akce", !!o && l() === l0 - 1, { text, l0, l1: l(), h, po: Z.zije("Zenis"), reakce: Z.ucinky("Hrobnik"), chat: Z.chat(3) });
    }),
    pohled: () => useknout("pohled", async () => {
      await kde("Lenore", 11, 20); await kde("Mirak", 14, 20); let i = 0; while (Z.boj.combatant.tokenId !== Z.t("Mirak").id && i++ < 8) { okno(/Zbývá legendárních|doupě/)?.querySelector('button[data-action="ne"]')?.click(); Z.boj.nextTurn(); await spi(1800); }
      await spi(5000); Z.over("pohled se spustil", /Zářivý pohled/i.test(Z.chat(6).join()) || Z.zije("Mirak") < Z.t("Mirak").actor.system.attributes.hp.max, { hp: Z.zije("Mirak"), max: Z.t("Mirak").actor.system.attributes.hp.max, u: Z.ucinky("Mirak"), kont: Z.t("Mirak").actor.getFlag("world", "contam"), chat: Z.chat(4) });
    })
  };
})()); "kolo3";
