// Registrace českých překladů kompendií pro modul Babele.
Hooks.once('babele.init', (babele) => {
  babele.register({ module: 'cestina-fvtt', lang: 'cs', dir: 'compendium/cs' });
});
