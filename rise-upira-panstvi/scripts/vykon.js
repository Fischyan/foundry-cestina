// Říše upíra – výkon mapy
// Na mapách s tisíci dílků (Hexlands) Foundry v každém snímku prochází i neviditelné
// ovládací prvky všech dílků. Kreslíme je jen tehdy, když je zapnutá vrstva Dílky.
// Samotný obraz mapy (dílky v primární vrstvě) se tím nemění.

const LIMIT = 500;

function upravDilky() {
  const vrstva = canvas?.tiles;
  if (!vrstva?.objects) return;
  const mnoho = vrstva.placeables.length > LIMIT;
  vrstva.objects.renderable = !mnoho || vrstva.active;
  if (!mnoho) return;
  for (const dilek of vrstva.placeables) {
    if (dilek.mesh) dilek.mesh.cullable = true;
  }
}

Hooks.on("canvasReady", upravDilky);
Hooks.on("activateTilesLayer", upravDilky);
Hooks.on("deactivateTilesLayer", upravDilky);
Hooks.on("createTile", () => setTimeout(upravDilky, 0));

// Oprava pro modul Hexploration 1.1.1 na Foundry v14: jeho HexSightPolygon nemá metodu
// _testCollision. Foundry ji volá při každém pohybu myši nad mapou (test viditelnosti),
// takže vznikala chyba za chybou a žetony přestávaly reagovat. Hexploration si svou třídu
// nastavuje až později, proto metodu doplníme společnému předkovi PointSourcePolygon
// (zdědí ji jen třídy, které ji samy nemají). Kolize se zdmi spočítá ClockwiseSweepPolygon.
Hooks.once("init", () => {
  const { PointSourcePolygon, ClockwiseSweepPolygon } = foundry.canvas.geometry;
  PointSourcePolygon.prototype._testCollision = function (ray, mode) {
    const config = this.config ?? {};
    return ClockwiseSweepPolygon.testCollision(ray.A, ray.B, { type: config.type ?? "sight", mode, source: config.source });
  };
});
