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
