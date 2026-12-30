# Říše upíra – souboj sám

Doplněk pro Foundry VTT 14, D&D 5e 6.1, Midi QOL a DAE. Kouzla a schopnosti se v boji počítají samy:

- plochy kouzel zraňují při vstupu, setrvání i na začátku nebo konci tahu (podle textu kouzla),
- stavy se samy přidají, opakují záchranu a skončí,
- údery (sesílané po zásahu) se připraví a spustí samy po zásahu,
- po boji se část vystřelených šípů najde, mrtví se v pořadí přeskakují.

Každou část lze vypnout v nastavení modulu. Karty předmětů se upraví až příkazem PJ `game.modules.get("rise-upira-boj").api.zapis()`; `api.nanecisto()` jen vypíše změny a `api.vrat()` vrátí původní stav ze zálohy.
