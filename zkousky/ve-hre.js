/* Zkouška ve hře za PJ (Překlad). Vše běží na KOPIÍCH hrdinů a na vlastní mapě; ZK.uklid() je smaže. Pouští se po částech z konzole. */
window.ZK = (() => {
  const G = 120, ID = "rise-upira-boj", F = { flags: { world: { zkouskaBoje: true } } };
  const spi = ms => new Promise(r => setTimeout(r, ms));
  const pockej = async (f, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { const v = f(); if (v) return v; await spi(100); } return null; };
  const Z = { tok: {}, vysledky: [] };
  const stav0 = () => ({ actors: game.actors.size, items: game.items.size, journal: game.journal.size, scenes: game.scenes.size, folders: game.folders.size, messages: game.messages.size, combats: game.combats.size, svet: game.time.worldTime, aktivni: game.scenes.active?.id });
  async function priprav(hrdinove, nepritel, kolik = 3) {
    if (game.scenes.find(s => s.flags.world?.zkouskaBoje)) throw Error("stará zkouška není uklizená");
    Z.pred = stav0(); Z.zpravy = new Set(game.messages.map(m => m.id));
    const kopie = async (id, jm) => { const d = game.actors.get(id).toObject(); delete d._id; d.name = `ZK ${jm ?? d.name}`; d.folder = null; foundry.utils.mergeObject(d, F); return Actor.implementation.create(d, { keepEmbeddedIds: true }); };
    Z.scena = await Scene.implementation.create({ name: "ZK Zkouška souboje", width: 30 * G, height: 24 * G, padding: 0, grid: { type: 1, size: G, distance: 1.5, units: "m" }, tokenVision: false, ownership: { default: 0 }, navigation: false, ...F });
    let n = 0;
    for (const id of hrdinove) { const a = await kopie(id); Z.tok[a.name.split(" ")[1]] = await polozi(a, 2, 2 + 2 * n++, 1); }
    const k = await kopie(nepritel, "Nepřítel");
    for (let i = 0; i < kolik; i++) Z.tok[`N${i + 1}`] = await polozi(k, 12, 2 + 2 * i, -1, false);
    await Z.scena.view(); await pockej(() => canvas.ready && canvas.scene?.id === Z.scena.id, 30000);
    return { tokeny: Object.keys(Z.tok), pred: Z.pred };
  }
  async function polozi(a, x, y, disposition, actorLink = true) { const d = (await a.getTokenDocument({ x: x * G, y: y * G, disposition, actorLink, hidden: false })).toObject(); return (await Z.scena.createEmbeddedDocuments("Token", [d]))[0]; }
  const t = j => Z.scena.tokens.get(Z.tok[j].id);
  const zije = j => t(j).actor.system.attributes.hp.value + (t(j).actor.system.attributes.hp.temp || 0);
  const kde = async (j, x, y) => { await t(j).update({ x: x * G, y: y * G }, { animate: false, teleport: true, movementAction: "displace" }); await spi(400); };
  const jdi = async (j, x, y) => { await t(j).move({ x: x * G, y: y * G }, { method: "dragging", autoRotate: false }).catch(e => Z.vysledky.push(["move", e.message])); await spi(2500); };
  const plno = async (j, hp = 200) => { const a = t(j).actor; await a.update({ "system.attributes.hp": { value: Math.min(hp, a.system.attributes.hp.max || hp), temp: 0 } }); };
  const sesli = async (j, oznaceni, { cil = [], xy, uroven, cinnost, cekej = 2500 } = {}) => {
    const a = t(j).actor, i = a.items.find(q => q.system.identifier === oznaceni || q.name === oznaceni);
    if (!i) throw Error(`${j} nemá ${oznaceni}`);
    const akt = cinnost ? i.system.activities.find(q => q.name === cinnost || q.midiProperties?.identifier === cinnost) : i.system.activities.find(q => !q.midiProperties?.automationOnly);
    const puv = canvas.regions.placeRegions;
    if (xy) canvas.regions.placeRegions = async (regs, o) => { for (const r of regs) { const s = foundry.utils.deepClone(r.shapes[0]); const pos = { x: xy[0] * G, y: xy[1] * G }; if (s.type === "emanation") { const d = t(j).toObject(); Object.assign(s.base, { x: d.x, y: d.y, width: d.width, height: d.height }); o.preConfirm?.({ document: { toObject: () => ({ shapes: [s], attachment: { token: t(j).id } }) } }); } else { Object.assign(s, pos); o.preConfirm?.({ document: { toObject: () => ({ shapes: [s], attachment: { token: null } }) } }); } } return []; };
    try {
      const w = await MidiQOL.completeActivityUse(akt, { ...(uroven ? { spell: { slot: `spell${uroven}` } } : {}), midiOptions: { targetUuids: cil.map(c => t(c).uuid), ignoreUserTargets: true } }, { configure: false }, {});
      await spi(cekej); return w;
    } finally { canvas.regions.placeRegions = puv; }
  };
  const boj = async (...j) => { const c = await Combat.implementation.create({ scene: Z.scena.id, ...F }); await c.createEmbeddedDocuments("Combatant", j.map((q, n) => ({ tokenId: t(q).id, sceneId: Z.scena.id, actorId: t(q).actorId, initiative: 30 - n }))); await c.startCombat(); await spi(1500); return Z.boj = c; };
  const dal = async (cekej = 2500) => { await Z.boj.nextTurn(); await spi(cekej); return Z.boj.combatant?.name; };
  const ucinky = j => t(j).actor.appliedEffects.concat([...t(j).actor.effects]).filter((e, n, s) => s.indexOf(e) === n && !e.transfer).map(e => `${e.name}${e.disabled ? " (vyp)" : ""}[${[...e.statuses]}]`);
  const plochy = () => Z.scena.regions.map(r => ({ jm: r.name, tvar: r.shapes.map(s => `${s.type} ${s.radius ?? s.width ?? ""}`), chovani: r.behaviors.map(b => b.type + (b.disabled ? " (vyp)" : "")) }));
  const chat = (n = 6) => [...game.messages].filter(m => !Z.zpravy.has(m.id)).slice(-n).map(m => { const e = document.createElement("div"); e.innerHTML = m.content; return (m.flavor ? m.flavor + " | " : "") + e.textContent.replace(/\s+/g, " ").trim().slice(0, 220); });
  const okna = () => [...document.querySelectorAll(".application:not(#ui *), dialog")].map(e => e.querySelector(".window-title, header")?.textContent.trim().slice(0, 80)).filter(Boolean);
  const over = (jm, ok, info) => { Z.vysledky.push([ok ? "OK" : "CHYBA", jm, info]); return Z.vysledky.at(-1); };
  async function cisti() { for (const j of Object.keys(Z.tok)) { const a = t(j)?.actor; if (!a) continue; const e = a.effects.filter(q => !q.transfer).map(q => q.id); if (e.length) await a.deleteEmbeddedDocuments("ActiveEffect", e); await a.update({ "system.spells": Object.fromEntries(Object.entries(a.system.spells ?? {}).filter(([, s]) => s.max).map(([k, s]) => [k, { value: s.max }])) }); await plno(j); } if (Z.scena.regions.size) await Z.scena.deleteEmbeddedDocuments("Region", Z.scena.regions.map(r => r.id)); if (Z.boj && game.combats.get(Z.boj.id)) await Z.boj.delete(); await spi(800); }
  /* Maže jen to, co má značku zkoušky, a zprávy, které přibyly po jejím začátku. */
  async function uklid() {
    const m = s => s.flags?.world?.zkouskaBoje === true;
    for (const c of game.combats.filter(m)) await c.delete();
    const domu = game.scenes.get(Z.pred?.aktivni) ?? game.scenes.active; if (canvas.scene?.id !== domu?.id) await domu?.view();
    for (const s of game.scenes.filter(m)) await s.delete();
    const a = game.actors.filter(m).map(q => q.id); if (a.length) await Actor.implementation.deleteDocuments(a);
    if (Z.zpravy) { const z = game.messages.filter(q => !Z.zpravy.has(q.id) && q.author?.id === game.user.id).map(q => q.id); if (z.length) await ChatMessage.implementation.deleteDocuments(z); }
    return { pred: Z.pred, po: stav0() };
  }
  return Object.assign(Z, { priprav, t, zije, kde, jdi, plno, sesli, boj, dal, ucinky, plochy, chat, okna, over, cisti, uklid, spi, pockej, stav0 });
})(); "ZK pripraveno";
