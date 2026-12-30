/** Okno pod kostkou u portrétu: po najetí na dovednost se ukáže stejné vysvětlení jako na kartě postavy. */
export function sVysvetlenim(Puvodni) {
  return class extends Puvodni {
    async renderContent() {
      const obsah = await super.renderContent();
      const podleJmena = new Map(Object.values(CONFIG.DND5E.skills).map(d => [d.label, d.reference]));
      for (const radek of obsah.querySelectorAll(".bg3-info-skill")) {
        const odkaz = podleJmena.get(radek.querySelector(".bg3-info-skill-name")?.textContent);
        if (!odkaz) continue;
        radek.dataset.tooltipHtml = `<section class="loading" data-uuid="${odkaz}"><i class="fas fa-spinner fa-spin-pulse" inert></i></section>`;
        radek.dataset.tooltipDirection = "UP";
      }
      return obsah;
    }
  };
}
