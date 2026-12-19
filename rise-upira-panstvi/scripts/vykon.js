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
// takže vznikala chyba za chybou a žetony přestávaly reagovat. Kolize se zdmi
// spočítáme klasickým ClockwiseSweepPolygon; omezení vidění na hexy zůstává.
Hooks.once("setup", () => {
  const Polygon = CONFIG.Canvas.polygonBackends?.sight;
  if (!Polygon || Polygon.name !== "HexSightPolygon") return;
  if (Object.prototype.hasOwnProperty.call(Polygon.prototype, "_testCollision")) return;
  const Sweep = foundry.canvas.geometry.ClockwiseSweepPolygon;
  Polygon.prototype._testCollision = function (ray, mode) {
    const config = this.config ?? {};
    return Sweep.testCollision(ray.A, ray.B, { type: config.type ?? "sight", mode, source: config.source });
  };
});
