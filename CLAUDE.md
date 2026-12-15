# CLAUDE.md – Prison Tycoon (Browser-Idle-Game)

Persönliches Projekt: ein isometrisches Low-Poly-3D-Idle-Tycoon (Three.js + Pixel-UI) im Gefängnis-Setting, gespielt im Browser auf einem Arbeits-PC.

## Rollen

- **Claude** schreibt den Code.
- **Der Projektinhaber** macht Design, Gebäude-/Look-Feedback und Balancing. Er programmiert nicht selbst – erkläre Änderungen in verständlicher Sprache, ohne Fachjargon-Wüste.
- Kommunikation, Dokumentation und Commit-Messages: **Deutsch**. Alle Texte im Spiel (UI, Tooltips, Meldungen, Raumnamen): **Englisch** (Davids Entscheidung vom 14.12.), Zahlen englisch formatiert (`€12,345`, `7.5`). Code-Bezeichner überwiegend Englisch (bestehende deutsch benannte 3D-/Welt-Helfer wie `zellenblock.ts` oder `tageszeit.ts` konsistent beibehalten). Kommentare: **Deutsch**.

## Vor jeder Arbeit lesen

1. `docs/plan.md` – Phasen, aktueller Stand (inkl. 3D-Umbau & Komplex-Feinschliff), getroffene und offene Entscheidungen
2. `docs/3d-umbau.md` – Aktueller Stand der 3D-Welt (Three.js, Licht, Komplex-Architektur, GLB-Assets)
3. `docs/styleguide.md` – **verbindlich** für UI, Pixel-Icons, Schrift (`Jersey 10`) und Rollenfarben (die 3D-Welt nutzt Three.js + Polyfork-GLBs statt PixiJS)

Entscheidungen mit ✅ in Plan und Styleguide sind gesetzt – nicht eigenmächtig ändern. 🟡 gilt als Arbeitsstand. Wenn etwas nicht umsetzbar ist oder unklar: fragen, nicht raten. Offene Design-Fragen (⬜ / Tabelle „Offene Design-Entscheidungen“) nicht selbst entscheiden, sondern Vorschläge machen.

## Architektur

| Datei | Zweck |
|---|---|
| `src/game/balance.ts` | **Alle** Spielwerte. Neue Zahlen kommen hierhin, deutsch kommentiert – der Projektinhaber balanciert hier selbst |
| `src/game/sim.ts` | Simulation: reine Logik, kein DOM, kein Three.js |
| `src/game/save.ts` | Speichern/Laden (`localStorage`), Export/Import |
| `src/game/sim.test.ts`, `freizeit.test.ts` | Vitest-Tests der Simulation |
| `src/main.ts`, `index.html`, `src/style.css` | UI, Panels, Raum-Inspektor, Geld-Popups, Spielschleife & Design-Tokens |
| `src/ui/format.ts`, `icons.ts`, `scale.ts`, `alarm.ts` | Zahlen-/Zeitformatierung (`en-US`), Pixel-SVG-Icons (`9×9`), ganzzahliges UI-Pixelraster (`--px`), Riot-Alarm (+ `icons.test.ts`, `scale.test.ts`) |
| `src/world/layout.ts` | Grundriss der Welt (reine Geometrie): Komplexe, Räume, Zäune, Wände, Türen, Schleusen, Möbel, Spawns |
| `src/world/crowd.ts` | Wegfindung & Tagesabläufe von Häftlingen und Wachen (`Crowd`, `Patrol`), gekoppelte Schleusenlogik |
| `src/world/vehicles.ts` | Fahrzeuge (Bus, Polizeiauto) für die Ankunft im `FAHRZEUGHOF` |
| `src/world/state.ts`, `iso.ts`, `rng.ts` | Schnittstelle `WorldState`/`WorldHooks`, Isometrie-Helfer, deterministischer PRNG (+ 6 Welt-Testsuiten in `src/world/*.test.ts`) |
| `src/world3d/world3d.ts` | Three.js-3D-Welt: orthografische Iso-Kamera, Licht, Figuren-Update, Picking, Overlays (`.fig-bar`, Bau-Labels) |
| `src/world3d/zellenblock.ts`, `props.ts` | Diorama-Bau (Böden, Wände, Zäune, Sicherheitsbrücken, Bauslots, Ausgabegitter, Tribünen & GLB-/Prozedural-Requisiten) |
| `src/world3d/gelaende.ts` | Rasenflecken außerhalb der Mauer (Farbe hängt an der Tageszeit); Bäume/Felsen davor kommen aus `layout.ts` |
| `src/world3d/agent.ts`, `model.ts`, `tageszeit.ts` | Polyfork-GLB-Loader inkl. `UNGENUTZT`-Filter & `FigurAgent`-Animation, Mesh-`Sammler`, Tag-/Nacht-Beleuchtung |
| `proto3d.html`, `figuren3d.html` | Lokale Entwicklungs-Vorschauen (`src/world3d/proto.ts`, `figuren-test.ts`) |
| `assets/models/` | 61 Polyfork-GLB-Assets (CC BY 4.0, Credits in `assets/models/CREDITS.md` und im Burger-Menü); ungenutzte GLBs werden in `agent.ts` gefiltert |
| `assets/fonts/` | `Jersey 10` (selbst gehostet, OFL) |

## Leitprinzipien (nicht verletzen)

1. **Simulation ≠ Grafik.** Die Simulation rechnet nur Zahlen. Die 3D-Welt *spielt nach*, was die Simulation sagt – Männchen sind nie die Logik. Die Simulation darf nichts aus `src/` importieren, was mit DOM oder Three.js zu tun hat.
2. **Zeitbasiert.** Jede Berechnung nimmt die vergangene Zeit als Eingabe (`simulate(state, sekunden)`). So funktionieren gedrosselte Hintergrund-Tabs und Offline-Fortschritt identisch. Nie „pro Tick +X“ rechnen.
3. **Spielstände nicht kaputt machen.** Der Projektinhaber spielt aktiv. Wird `GameState` erweitert: neue Felder in `parse()` (`save.ts`) mit Standardwerten auffüllen; bei inkompatiblen Änderungen `version` erhöhen und alte Stände migrieren. Mit Test absichern.
4. **Jede Phase endet spielbar.**

## Grafik-Regeln (Kurzfassung – Details in `docs/3d-umbau.md` & `docs/styleguide.md`)

- **3D-Welt:** Three.js, orthografische Isometrie (35,26°), Zoom `0.75×–6×` (Auto-Fit auf `layout.mauer`, Drag-Pan, WASD/Pfeile). Tag/Nacht-Licht (`tageszeit.ts`) mit Punktlicht-Budget ≤ 13 `PointLight`s; `MAX_FIGUREN_3D = 40`.
- **Komplex-Diorama:** Klar getrennte Komplexe mit Zäunen, gepflasterten Wegen, Sicherheitsbrücken, gekoppelten Schleusen, sichtbaren Bauslots (`bauSlotsFuer`) und Rohbau-Zellenbuchten (`istRohbauZelle`). Möbel/Requisiten als Polyfork-GLBs oder prozedural (inkl. dreireihiger Hof-Tribünen und vergitterter Essensausgabe).
- **Rollenfarben unverändert:** Häftling Orange, Wache Blau + Schirmmütze, Koch Weiß + Kochmütze.
- **Pixel-UI:** `Jersey 10`, Zahlen mit `tabular-nums`, Geld in Gold `#f9c22b`, Gefahr `#e83b3b`, ganzzahlige UI-Pixel (`--px` in `scale.ts`), scrollbare obere Statusleiste (`#top-bar`), untere Aktionsleiste (`#bar`), `+$`/`-$`-Popups und haltungsgenaue `.fig-bar`-Balken ab Zoom `1.5×`. Keine externen Font-Server oder CDNs.

## Arbeitsweise

- `tsconfig.json` ist streng (`strict`, `noUnusedLocals`, `noUnusedParameters`) – keine unbenutzten Variablen oder Imports hinterlassen.
- Bei reinen 3D-/UI-Umbauten `src/game/sim.ts`, `src/game/balance.ts` und `src/game/save.ts` nicht anfassen.
- Auf einem Feature-Branch arbeiten, nie direkt auf `main`. Push auf `main` per Pull Request deployt automatisch auf GitHub Pages.
- Vor jedem Push: `npm test` (10 Suiten / 149 Tests) und `npm run build` (`tsc --noEmit && vite build`) müssen grün sein.
- UI-/3D-Änderungen möglichst im Browser prüfen, Konsole auf Fehler checken.
- Neue Spielmechanik → Tests in `sim.test.ts`.
- Nach einer Phase: `docs/plan.md` (Stand, umgesetzter Umfang) aktualisieren.

## Befehle

```bash
npm install
npm run dev      # lokal starten
npm test         # Tests
npm run build    # Typprüfung + Build nach dist/
```
