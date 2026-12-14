# Umbau auf Low-Poly-3D (Entwurf, Stand 14.12.)

Ziel: Die Spielwelt sieht aus wie ein poliertes isometrisches Low-Poly-Spiel (weiches Licht, Schatten, viele Requisiten). Die Inspirationsbilder sind nur Stilrichtung: isometrische Kamera, Low-Poly, aufgeräumt. Figuren, Räume, Farben machen wir selbst.

## Look v2 (14.12., nach Davids Feedback)
David: Richtung stimmt, aber kantiger, Figuren nicht wie Minecraft, und es soll rau nach Gefängnis/Crime aussehen statt kindlich. Umgesetzt: dunkle, entsättigte Farben, kaltes Mondlicht plus warme Zellenlampen und Neonlicht im Gang, kaum noch Rundungen, Stacheldraht, Strichlisten und Poster, Flecken, Risse, Blutfleck, Mülltonne. Figuren facettiert mit schmalem Körper, Schultern, gebeugter Haltung, finsteren Brauen; Wache mit Weste, Mütze, Sonnenbrille, Schlagstock. Farben bleiben Arbeitsstand.

## Tageszeit
`src/world3d/tageszeit.ts`: Sonne wandert (6 Uhr tief von links, mittags hoch, 18 Uhr tief von rechts), nachts Mond. Himmel, Gras, Lampen und Vignette blenden weich über. Die Stunde kommt aus der Spieluhr (`clock(state).hour`, Takt `tagInMinuten`, Start `startUhrzeit` in balance.ts), kein Regler. Im Prototyp läuft dieselbe Uhr alleine, `?zeit=12` hält sie an (für Screenshots). Später können die Tagesphasen (Wecken, Essen, Freizeit …) das Licht zusätzlich färben.

## Figuren und Lizenz
Figuren sind geriggte GLB-Modelle von Polyfork (CC BY 4.0), Details und Namensnennung in `assets/models/CREDITS.md`. Outfits, Haut, Haare werden per Teil-Einfärbung erzeugt (`src/world3d/agent.ts`), Häftlinge nutzen mehrere Modelle, Wachen die Polizisten-Modelle. **Pflicht beim Einbau ins Hauptspiel:** Credits im Burger-Menü mit Namensnennung, Lizenzlink und Hinweis auf Änderungen.

## Architektur
- **Simulation bleibt unverändert** (`sim.ts`, `balance.ts`, `save.ts`). Kein Spielstand geht kaputt.
- **`layout.ts` bleibt** (reine Geometrie: Räume, Wände, Türen, Möbel). Der Prototyp liest es unverändert.
- **Ersetzt wird nur die Darstellung:** `world.ts`, `blocks.ts`, `figures.ts`, `atlas.ts`, `pixels.ts` (PixiJS) werden durch `src/world3d/` (three.js) ersetzt. `crowd.ts` (wer läuft wohin) bleibt als Logik, liefert Positionen, die Figuren spielen sie nach.
- UI (Leiste, Panels, Jersey 10) bleibt HTML/CSS über dem Canvas.
- Prototyp: `proto3d.html` + `src/world3d/` (model.ts Bausteine, figure3d.ts Männchen, zellenblock.ts Szene, proto.ts Kamera/Licht/Schleife).

## Technik
- Orthografische Kamera, echte Isometrie (35,26°), Zoom und Verschieben wie bisher.
- Licht: Himmel/Boden-Licht + Sonne von links oben, weiche Schatten (4096er Schattenkarte), Filmic-Tonemapping.
- **Statische Welt = ein Mesh** (alle Wände, Böden, Möbel mit Vertexfarben zusammengefasst): 1 Zeichenaufruf. Beim Bauen/Renovieren wird nur der betroffene Raum neu gebaut.
- Figuren: eigene Low-Poly-Quader-Männchen, Gelenke animiert.

## Performance (Prototyp, Software-Renderer ohne Grafikkarte)
- 1 Zeichenaufruf für die Welt, aber ~650 für 20 Figuren, 415 k Dreiecke gesamt (200 k statisch).
- Das ist zu viel. Vor dem Ausbau: Figuren-Teile zusammenfassen oder Instancing, weniger Rundungssegmente, Schatten nur im Sichtfeld, Bildrate im Hintergrund-Tab drosseln (Simulation läuft zeitbasiert weiter, Grafik pausiert).
- Ziel: 60 fps auf dem Arbeits-PC bei 4K/125 %, im Hintergrund-Tab fast 0 % CPU.

## Pixel-Assets
- Pixel-Welt (`world.ts` & Co., Figuren-Generator, Atlas) fällt am Ende weg. Bis die 3D-Welt alles kann, bleibt sie im Code (Umschalter), danach löschen.
- `styleguide.md`: Raster 64×32, Nearest-Neighbor und Resurrect-64 gelten dann nicht mehr für die Welt, nur noch für die UI. Muss David bestätigen (✅-Entscheidungen).
- Rollenfarben bleiben: Häftling Orange, Wache Blau + Mütze.

## Reihenfolge (nach Davids OK zum Look)
1. Look festnageln (Palette, Wandstil, Figurenproportionen)
2. Ganzes Gelände: Flur, Aufnahme, Kantine, Hof, Bibliothek, Strom/Wasser, Mauer, Tor
3. Figuren-Bewegung aus `crowd.ts` anbinden, Klick auf Räume
4. Fahrzeuge, Tag/Nacht, Türen, Raumzustände (ranzig → top)
5. Performance, dann Pixelcode löschen

## Offene Fragen an David
- Look so okay, oder wohin (Farben, Wanddicke, Figuren eckiger/runder)?
- Palette: freie Farben für 3D statt Resurrect-64?
- PR 12 (Phase 4) vorher mergen?
