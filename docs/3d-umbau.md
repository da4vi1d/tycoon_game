# 3D-Welt (Low-Poly Three.js – Stand 15.12.2026 nach PR #21)

Ziel: Die Spielwelt ist ein poliertes isometrisches Low-Poly-Gefängnis-Diorama mit weichem Licht, Schatten, klar gegliederten Komplexen, Zäunen, sichtbaren Ausbau-Slots und stimmigen Requisiten.

## Aktueller Look & Atmosphäre (umgesetzt in PR #19–#21)
- Raue, geerdete Gefängnis-Optik: entsättigte Beton-/Asphalt-/Kiesfarben, Stacheldraht am Außenzaun (`perimeter-security-fence-run`), Maschendraht an Höfen/Korridoren/Sicherheitspuffern (`mesh-perimeter-fence-run`), Wasserflecken, Risse und Raumzustände von `-1` (Ruine) / `0` (ranzig) bis `3` (top).
- Figuren als geriggte Low-Poly-GLBs (Polyfork) mit Teil-Einfärbung in `src/world3d/agent.ts`: Häftlinge Orange (bzw. Zivilkleidung bei Ankunft/Entlassung), Wachen Blau + Mütze + Weste/Helm/Schild je Ausbaustufe, Köche Weiß + Kochmütze, Arzt im weißen Kittel.
- Haltungen & Animationen: Laufen, Stehen, Sitzen (Kantine, Bibliothek, 9 Tribünen-Plätze im Hof, Büro) und Liegen (untere & obere Matratze im Hochbett inkl. Bettdecke nachts).

## Tageszeit & Licht (`src/world3d/tageszeit.ts`, `world3d.ts`)
- Sonne wandert über den Tag, nachts Mondlicht; Himmel, Gras, Lampen und Vignette (`#vignette`) blenden weich über. Die Uhrzeit kommt aus `clock(state).hour`.
- **Punktlicht-Budget (≤ 13 `PointLight`s):** bis zu 4 warme Zellenlampen, 2 Tor-Flutlichter, 2 Eck-Flutlichtmasten im Hof (`floodlight-mast`, `variant: 15`, nachts aktiv) und bis zu 5 kalte Innenlichter (Zellengänge ab `CELL_X0`, Nordwest-Trakt, Küche/Kantine, Versorgung).
- Bei Stromausfall (`power === false`) sind Lampen und Flutlichter dunkel, Fernseher in den Zellen schwarz. Bei Streik (`strike === true`) bleiben Wachen und Köche stehen.

## Figuren, Assets und Lizenz
- Geriggte GLB-Modelle von Polyfork (CC BY 4.0) unter `assets/models/` (Details in `assets/models/CREDITS.md`, Hinweis im Burger-Menü von `index.html`).
- Nicht benötigte GLBs (u. a. `site-lighting-tower`, `abandoned-shopping-trolley`, `gate-seating-row`, `queue-barrier-stanchion-run`, `city-taxi`, `garbage-truck`) werden in `src/world3d/agent.ts` über das Set `UNGENUTZT` beim Laden übersprungen.

## Architektur
- **Simulation bleibt unverändert** (`src/game/sim.ts`, `balance.ts`, `save.ts`).
- **Grundriss & Wegfindung getrennt von Three.js:** `src/world/layout.ts`, `src/world/crowd.ts`, `src/world/vehicles.ts`, `src/world/state.ts`.
- **3D-Darstellung in `src/world3d/`:** `world3d.ts` (Szene, Iso-Kamera, Overlays), `zellenblock.ts` (Diorama-Komplexe, Bauslots, Rohbau, Zäune, Sicherheitsbrücken, Eingangs-Foyer, Ausgabegitter), `props.ts` (Möbel, GLB-Mapping, dreireihige Gefängnis-Tribünen `bank`, Flutlicht-Ersatz), `agent.ts` (`ladeAgent`, `FigurAgent`), `model.ts` (`Sammler`), `tageszeit.ts`.
- **PixiJS entfernt:** Die frühere 2D-Pixelwelt ist komplett durch `World3D` ersetzt; Dev-Testseiten sind `proto3d.html` und `figuren3d.html`.
- UI bleibt HTML/CSS (`index.html`, `src/style.css`, `src/main.ts`, `Jersey 10`).

## Technik, Diorama-Layout & UI (Stand nach PR #21)
- Orthografische Kamera (35,26° Isometrie), Zoomstufen `0.75×..6×` (Auto-Fit auf `layout.mauer`), Drag-Pan, `recenter()`/`Pos1`, `preserveDrawingBuffer: import.meta.env.DEV`, Pause im Hintergrund-Tab (`document.hidden`).
- Statische Architektur & Möbel werden über `Sammler` zu einem gemeinsamen Mesh gebündelt (`baueZellenblock`); je Raumtyp bleibt die Performance hoch, Figuren sind auf `MAX_FIGUREN_3D = 40` gedeckelt.
- **Komplex-Gliederung (`layout.ts`):**
  - `FAHRZEUGHOF` (`x = -26..-10`) mit gepflasterten, eingezäunten Ein-/Ausgangswegen, `GATE_X = -10`, `SPAWN = (-13.5, 1.5)`, `EXIT_SPOT = (-12.5, 9.5)`.
  - Vertikaler Aufnahme-Komplex (`x = -10..-2`): 2-Kacheln-Foyer mit Metalldetektor (`-9.0, 1.0`) → `aufnahme` (`y = -1..3`) → `UMKLEIDE` (`y = 3..7`, mit `'aufnahme'`-Schleuse zum Hauptflur) → `RUECKGABE` (`y = 7..11`, Westausgang).
  - Nordwest-Trakt (`BUERO`, erweiterter `WACHRAUM` mit `umkleidebank`, `KRANKENSTATION`), `BIBLIOTHEK` (`-14..-2, -15..-8`), `KUECHE`/`KANTINE` (`x = 0..15`, vergitterte Essensausgabe bei `AUSGABE_Y + 0.04` + Tablettgeländer), Versorgungsflügel im Südwesten.
  - `HOF` im Nordosten + großzügige Südost-Ecke (`HOF_RECTS` bis `x = 36`): Basketballplatz, SE-Gym (`x = 22..34.2, y = -15.6..-10.8`) auf Gummimatte (`28, -13`), 3 dreireihige Gefängnis-Tribünen (`bank`), genau 2 schlanke Eck-Flutlichtmasten (`floodlight-mast`).
  - Zellentrakte ab `CELL_X0 = 8` hinter 6-Kacheln-Sicherheitsbrücken (`x = 0..6`), 2-Tor-Blockschleusen (`block-w-w`/`block-w`), innerem Sicherheitszaun bei `x = 4` und Kontrollposten `(2.3, 4.3)`.
- **HUD & Feedback:** Haltungsgenaue `.fig-bar`-Balken über Figuren (ab Zoom `1.5×`), schwebende `+$`/`-$`-Popups (`raumBildschirmPos`), sichtbare Bauslots (`bauSlotsFuer`), horizontal scrollbare `#top-bar`, ruhige Tür-Trigger (`anyoneCrossingDoor`).

## Offene Punkte & Nächste Schritte
- **Live-Sichtung im Browser nach PR #21:** Tribünen-Sitzplätze, SE-Gym, Eingangs-Foyer, Ausgabegitter und Beleuchtung unter realen Bedingungen prüfen.
- **Asset-Bereinigung (optional):** Physisch ungenutzte GLBs aus `assets/models/` entfernen und `CREDITS.md` abgleichen.
- **Phase 5 (Gameplay-Tiefe):** Gefängnis-Bewertung (`roomCondition()` + Zufriedenheit), aktive Mechanik für Krankenstation/Wäscherei, Ereignisse, Prestige.

## Hof, Wärterbüro, Lampenmasten (15.12.)
- Hof-/Büro-Props haben eigene Helfer in `props.ts` (`zeichneHofProp`, `zeichneBueroProp`) und Paletten `COL.hof…`/`COL.buero…` in `model.ts`. GLB-Platzierung (Maßstab/Drehung/Höhe) steht in `PLATZIERUNG`.
- Wärterbüro: große Wärter-Spinde (`wachspind`), Schlüsselbrett, Aktenschrank. Hof-Gym: nur Hantelbank (mit Langhantel), Hantelständer, Klimmzugstange.
- Lampenmasten (`lampenmast`): glatter Rundmast ohne Gitter mit Strahlerkopf (geneigtes Scheinwerfergehäuse, drei Linsen), rund um den Außenzaun (15 Stück). Alle haben nachts leuchtende Linsen + weichen Lichtkegel am Boden; nur 2 (`variant 1`) haben ein echtes Punktlicht (Budget ≤ 13 PointLights: warm 4 + Tor 2 + Masten 2 + innen 5).
