// Vymyšlené panství na prohlédnutí (tlačítko „Prohlédnout ukázku“ na straně PJ). Nikam se neukládá.
const b = (...typy) => typy.map((type, i) => ({ id: `u${i}`, type, status: "hotovo", readyAt: 0 }));
const hex = (key, terrain, improvement = null) => ({ key, i: 0, j: 0, sceneId: "", kraj: "E", terrain, improvement, blocked: false, territories: [], drawingId: null });

export function ukazka() {
  const t = game.time.worldTime;
  return {
    base: { name: "Vzorová tvrz", kraj: "E", place: "nad řekou", founded: t, lastTurn: t, turnNo: 12, treasury: 640, defenders: 6, morale: 4, unpaid: 0, storeId: null, rankOverride: 0 },
    facilities: [
      { id: "f1", type: "kovarna", name: "Kovárna", status: "hotovo", readyAt: 0, order: null, repeat: true, damaged: 0 },
      { id: "f2", type: "kuchyne", name: "Kuchyně", status: "hotovo", readyAt: 0, order: null, repeat: true, damaged: 0 }
    ],
    realm: {
      name: "Vzorové panství", color: "#8b1a1a", founded: t, lastTurn: t, turnNo: 5, unrest: 2, res: { jidlo: 9, drevo: 6, kamen: 4, ruda: 2, luxus: 1 }, roles: {}, queue: [], claims: 0, events: {},
      hexes: [hex("1,1", "reka", "cesta"), hex("1,2", "les", "pila"), hex("2,1", "hory", "dul"), hex("2,2", "pole", "farma")],
      settlements: [
        { id: "ukazka-mesto", name: "Vzorov", hexKey: "1,1", sceneId: "", buildings: b("domy", "domy", "domy", "mlyn", "trziste", "trziste", "hostinec", "chram", "chram", "hradby", "radnice", "kovarna", "skola", "strazni", "kasarna", "palac") },
        { id: "ukazka-mestecko", name: "Horní Lhota", hexKey: "2,1", sceneId: "", buildings: b("domy", "domy", "kovarna", "chram", "hostinec") },
        { id: "ukazka-ves", name: "Lesní Paseka", hexKey: "1,2", sceneId: "", buildings: b("domy", "mlyn") }
      ]
    },
    log: []
  };
}
