# Čeština pro Foundry a D&D 5e

Český překlad rozhraní **Foundry VTT v14** a systému **D&D 5e 6.x** v jednom modulu.

- Základ: překlady [Lethrendise](https://github.com/Lethrendis) (MIT) – CzechTranslationFoundry a CzechTranslationDnD.
- Doplněno: všechny texty, které v nich pro Foundry 14 a dnd5e 6.1 chyběly (cca 1 760 položek).
- Pojmy sjednocené s českou Příručkou hráče: životy (žt), kostky životů, únava, pomůcky, stavy (uchvácený, zadržený, neschopný…), ověření vlastnosti, záchranný hod, obranné číslo (OČ).
- Okna modulu **Augur: Nexus** (obchody, spisy postav, míst a frakcí, postranní panel). Nexus nemá vlastní překlady, proto skript `scripts/nexus-cs.js` překládá jeho texty přímo v okně. Ceny ukazuje v zl / st / md.

## Instalace (Forge / Foundry)

1. Foundry → **Add-on Modules** → **Install Module**.
2. Do pole **Manifest URL** vlož:
   `https://raw.githubusercontent.com/Fischyan/foundry-cestina/main/module.json`
3. Ve světě zapni modul **Čeština pro Foundry a D&D 5e** a vypni moduly Lethrendise (czechtranslation…).
4. Nastavení → **Jazyk: Čeština**.

## Úpravy

Překlad se sestavuje skriptem `python -I tools/build.py` z podkladů ve složce `_work` (není v repozitáři). Při každé změně zvyš `version` v `module.json`, jinak Foundry aktualizaci nenabídne.

## Plán

1. ✅ Rozhraní Foundry + D&D 5e
2. Texty listu Tidy5e
3. Kompendia přes Babele (stavy, kouzla, předměty, nestvůry)
