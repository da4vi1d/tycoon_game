# Styleguide: Pixelwelt

Gilt für **alle** Grafik im Spiel – die per Code generierten Männchen genauso wie die per KI generierten und nachbearbeiteten Gebäude, Räume und Möbel. Ziel: Alles sieht aus wie aus einem Guss.

Wer Grafik erstellt oder Code für die Welt schreibt, hält sich an dieses Dokument. Bei Widerspruch zwischen Styleguide und Asset gewinnt der Styleguide – das Asset wird angepasst.

Status-Legende: ✅ entschieden · ⬜ offen

---

## 1. Raster & Maße

| | Regel | Status |
|---|---|---|
| Projektion | Isometrisch, Pixel-Linien im Verhältnis **2:1** (2 px seitlich, 1 px hoch) | ✅ |
| Kachelgröße (Boden) | **64×32 px** (Raute). Grund: 4K-Monitor – genug Detail ohne absurden Zoom. Bedeutet ~4× so viele Pixel pro Fläche wie 32×16, also auch ~4× Nacharbeit bei KI-Grafik | ✅ |
| Wandhöhe | | ⬜ |
| Figurengröße | | ⬜ |
| Skalierung im Spiel | Nur ganzzahlig (2×, 3×, 4×), ohne Glättung – gerechnet in **echten Bildschirmpixeln** (`devicePixelRatio` beachten: bei Windows-Skalierung 150 % ist „1 CSS-Pixel“ = 1,5 Bildschirmpixel und damit unscharf) | ✅ |
| Zielmonitor | 4K (3840×2160). Richtwert: 64×32 bei 2× = 30 Kacheln Bildbreite, bei 3× = 20 | ✅ |

## 2. Farbpalette

| | Regel | Status |
|---|---|---|
| Palette | | ⬜ |
| Anzahl Farben | | ⬜ |
| Rollenfarben (Häftling, Wache, Koch …) | | ⬜ |

## 3. Licht & Schatten

| | Regel | Status |
|---|---|---|
| Lichtrichtung | | ⬜ |
| Schattierungsstufen pro Material | | ⬜ |
| Schlagschatten am Boden | | ⬜ |

## 4. Konturen (Outlines)

| | Regel | Status |
|---|---|---|
| Outline-Stil | | ⬜ |

## 5. Figuren (Code-Generator)

| | Regel | Status |
|---|---|---|
| Proportionen | | ⬜ |
| Austauschbare Teile | | ⬜ |
| Richtungen | | ⬜ |
| Animationen (Frames) | | ⬜ |

## 6. Gebäude, Räume, Möbel (KI + Nacharbeit)

| | Regel | Status |
|---|---|---|
| Dateiformat | PNG mit transparentem Hintergrund | ✅ |
| Nacharbeit-Checkliste | | ⬜ |
| Prompt-Vorlage | | ⬜ |
| Dateinamen | | ⬜ |

## 7. UI vs. Welt

| | Regel | Status |
|---|---|---|
| Schrift | | ⬜ |
| UI-Look passend zur Pixelwelt? | | ⬜ |

---

## Prüf-Checkliste für jedes neue Asset

*(wird gefüllt, sobald die Regeln oben stehen)*
