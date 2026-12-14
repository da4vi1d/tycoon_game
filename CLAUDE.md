# CLAUDE.md – Prison Tycoon (Browser-Idle-Game)

Persönliches Projekt: ein isometrisches Pixel-Art-Idle-Tycoon im Gefängnis-Setting, gespielt im Browser auf einem Arbeits-PC.

## Rollen

- **Claude** schreibt den Code.
- **Der Projektinhaber** macht Design, Styleguide, Gebäude-Grafiken (KI-generiert + Nacharbeit) und Balancing. Er programmiert nicht selbst – erkläre Änderungen in verständlicher Sprache, ohne Fachjargon-Wüste.
- Kommunikation, Dokumentation, Commit-Messages und alle Texte im Spiel: **Deutsch**. Bezeichner im Code: Englisch. Kommentare: Deutsch.

## Vor jeder Arbeit lesen

1. `docs/plan.md` – Phasen, aktueller Stand, getroffene und offene Entscheidungen
2. `docs/styleguide.md` – **verbindlich** für alles Grafische (Raster, Palette, Licht, Figuren, UI)

Entscheidungen mit ✅ in Plan und Styleguide sind gesetzt – nicht eigenmächtig ändern. 🟡 gilt als Arbeitsstand. Wenn etwas nicht umsetzbar ist oder unklar: fragen, nicht raten. Offene Design-Fragen (⬜ / Tabelle „Offene Design-Entscheidungen“) nicht selbst entscheiden, sondern Vorschläge machen.

## Architektur

| Datei | Zweck |
|---|---|
| `src/game/balance.ts` | **Alle** Spielwerte. Neue Zahlen kommen hierhin, deutsch kommentiert – der Projektinhaber balanciert hier selbst |
| `src/game/sim.ts` | Simulation: reine Logik, kein DOM, keine Grafik |
| `src/game/save.ts` | Speichern/Laden (localStorage), Export/Import |
| `src/game/sim.test.ts` | Vitest-Tests der Simulation |
| `src/main.ts` | UI und Spielschleife |
| `src/ui/format.ts` | Zahlen-/Zeitformatierung (de-DE) |
| `src/ui/icons.ts` | Pixel-Icons (9×9-Textraster → SVG) für Leistenknöpfe und Karten |
| `src/ui/scale.ts` | UI-Pixel (`--px`) in ganzen Bildschirmpixeln, damit Rahmen und Pixel-Schrift scharf bleiben |
| `src/world/world.ts` | Pixelwelt (PixiJS): Szene, Kamera-Eingabe, Klick auf Räume. Liest nur `beds` + `prisoners` aus der Simulation |
| `src/world/layout.ts` | Grundriss der Welt (reine Geometrie): Räume, Wände, Türen, Möbel, Wege |
| `src/world/vehicles.ts` | Fahrzeuge (Bus, Polizeiauto) für die Ankunft – reine Darstellung, Fahrplan kommt aus `crowd.ts` |
| `src/world/crowd.ts` | Wo die Männchen laufen (reine Logik, rein darstellend) |
| `src/world/figures.ts` | Männchen-Generator (Pixeldaten, kein DOM) |
| `src/world/blocks.ts` | Platzhalter-Grafik: Boden, Wände, Möbel als Iso-Blöcke |
| `src/world/camera.ts`, `iso.ts`, `palette.ts`, `pixels.ts` | Kamera-Mathe, Isometrie-Mathe, Palette, Pixel-Painter (nimmt nur Palettenfarben) |
| `figuren.html` | Figuren-Musterblatt (Entwicklungswerkzeug) |
| `src/style.css` | Design-Tokens oben, dann Layout |
| `assets/palette/resurrect-64.hex` | Die einzige erlaubte Farbpalette |
| `assets/fonts/` | Jersey 10 (selbst gehostet, OFL) |

## Leitprinzipien (nicht verletzen)

1. **Simulation ≠ Grafik.** Die Simulation rechnet nur Zahlen. Die Pixelwelt *spielt nach*, was die Simulation sagt – Männchen sind nie die Logik. Die Simulation darf nichts aus `src/` importieren, was mit DOM oder PixiJS zu tun hat.
2. **Zeitbasiert.** Jede Berechnung nimmt die vergangene Zeit als Eingabe (`simulate(state, sekunden)`). So funktionieren gedrosselte Hintergrund-Tabs und Offline-Fortschritt identisch. Nie „pro Tick +X“ rechnen.
3. **Spielstände nicht kaputt machen.** Der Projektinhaber spielt aktiv. Wird `GameState` erweitert: neue Felder in `parse()` (`save.ts`) mit Standardwerten auffüllen; bei inkompatiblen Änderungen `version` erhöhen und alte Stände migrieren. Mit Test absichern.
4. **Jede Phase endet spielbar.**

## Grafik-Regeln (Kurzfassung – Details im Styleguide)

- PixiJS, isometrisches Raster, Bodenkachel **64×32 px**, Pixel-Linien 2:1, Tiefensortierung.
- Skalierung nur ganzzahlig und ohne Glättung (Nearest Neighbor), gerechnet in **echten Bildschirmpixeln** (`devicePixelRatio`; Zielsystem: 4K mit Windows-Skalierung 125 %).
- Nur Farben aus `resurrect-64.hex`. Einzige Ausnahme: Schlagschatten der Figuren (`#2e222f`, 40 %).
- Rollenfarben exklusiv: Häftling `#fb6b1d`, Wache `#4d9be6` + Schirmmütze. Koch `#ffffff` + Kochmütze (Weiß nicht exklusiv).
- **Männchen werden im Code generiert** (modular: Hautton, Frisur, Kleidung, Kopfbedeckung; 4 Richtungen einzeln erzeugt, nicht gespiegelt – Licht kommt immer von links oben).
- Gebäude/Möbel: bis echte Grafiken unter `assets/sprites/` liegen, einfache Iso-Blöcke in Palettenfarben.
- UI ebenfalls pixelig: Jersey 10, Zahlen mit `tabular-nums`, Geld in Gold `#f9c22b`, keine externen Font-Server oder CDNs.

## Arbeitsweise

- Auf dem vorgegebenen Feature-Branch arbeiten, nie direkt auf `main`. Push auf `main` (per Pull Request) deployt automatisch auf GitHub Pages.
- Vor jedem Push: `npm test` und `npm run build` müssen grün sein.
- UI-Änderungen im Browser prüfen (Playwright-Screenshot), Konsole auf Fehler checken.
- Neue Spielmechanik → Tests in `sim.test.ts`.
- Nach einer Phase: `docs/plan.md` (Stand, umgesetzter Umfang) aktualisieren.

## Befehle

```bash
npm install
npm run dev      # lokal starten
npm test         # Tests
npm run build    # Typprüfung + Build nach dist/
```
