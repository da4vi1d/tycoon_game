# Styleguide: Pixelwelt

Gilt für **alle** Grafik im Spiel – die per Code generierten Männchen genauso wie die per KI generierten und nachbearbeiteten Gebäude, Räume und Möbel. Ziel: Alles sieht aus wie aus einem Guss.

Wer Grafik erstellt oder Code für die Welt schreibt, hält sich an dieses Dokument. Bei Widerspruch zwischen Styleguide und Asset gewinnt der Styleguide – das Asset wird angepasst.

Status-Legende: ✅ entschieden · 🟡 Vorschlag – gilt als Arbeitsstand, bis der Projektinhaber ihn ändert · ⬜ offen

---

## 1. Raster & Maße

| | Regel | Status |
|---|---|---|
| Projektion | Isometrisch, Pixel-Linien im Verhältnis **2:1** (2 px seitlich, 1 px hoch) | ✅ |
| Kachelgröße (Boden) | **64×32 px** (Raute). Grund: 4K-Monitor – genug Detail ohne absurden Zoom. Bedeutet ~4× so viele Pixel pro Fläche wie 32×16, also auch ~4× Nacharbeit bei KI-Grafik | ✅ |
| Maßstab | 1 Bodenkachel ≈ 1 × 1 m; 2 Figuren passen nebeneinander auf eine Kachel | ✅ |
| Wandhöhe | **Cutaway-Wände: ca. 20 px ≈ halbe Figurhöhe** (Hüfthöhe). Grund: Als Direktor will ich in die Räume schauen – volle Wände würden Figuren und Einrichtung verdecken. Wanddicke: ca. 8 px | ✅ |
| Figurengröße | **ca. 20 × 40 px** (B × H inkl. Kopf), Standfläche ≈ halbe Kachel | ✅ |
| Zellen-Mindestgröße | 2 × 3 Kacheln (Bett 1 × 2, Toilette 1 × 1, 1 Kachel frei zum Laufen) | ✅ |
| Skalierung im Spiel | Nur ganzzahlig (2×, 3×, 4×), ohne Glättung – gerechnet in **echten Bildschirmpixeln** (`devicePixelRatio` beachten: bei Windows-Skalierung 150 % ist „1 CSS-Pixel“ = 1,5 Bildschirmpixel und damit unscharf) | ✅ |
| Zielmonitor | 4K (3840×2160), **Windows-Skalierung 125 %** (`devicePixelRatio` = 1,25 → Browser rechnet mit 3072×1728). Richtwert: 64×32 bei 2× = 30 Kacheln Bildbreite, bei 3× = 20 | ✅ |

## 2. Farbpalette

| | Regel | Status |
|---|---|---|
| Palette | **Resurrect 64** von Kerrie Lake (lospec.com/palette-list/resurrect-64). Es werden **nur** Farben aus dieser Palette verwendet – KI-Grafiken werden darauf heruntergerechnet (indizierte Farbe). Palettendatei: `assets/palette/resurrect-64.hex`. **Ausnahme (David, 14.12.): Die 3D-Welt (`src/world3d/`, three.js) ist von der Palette befreit** und nutzt eigene Low-Poly-Farben (`COL` in `model.ts`). | ✅ |
| Anzahl Farben | 64 (nicht jedes Asset muss alle nutzen) | ✅ |
| Umgebung / Beton | Kühle, lila-graue Töne – dunkel, passt zum Gefängnis. Beton-Rampe von dunkel nach hell: `#2e222f` `#3e3546` `#625565` `#7f708a` `#9babb2` `#c7dcd0` | ✅ |
| Große Flächen | Böden und Wände nur aus den dunklen/mittleren Tönen `#2e222f`–`#7f708a`. Die hellen Töne `#9babb2` `#c7dcd0` nur für Kanten und Glanzlichter – auf ihnen verschwinden Orange und Weiß (Kneif-Test) | ✅ |
| Farbtrennung Figur ↔ Umgebung | Umgebung **gedämpft** (wenig Sättigung), Figuren **gesättigt**. Da beide selektive Outlines haben, trennt die Sättigung die Männchen vom Hintergrund | ✅ |
| Rollenfarbe Häftling | `#fb6b1d` (Orange) – exklusiv | ✅ |
| Rollenfarbe Wache | `#4d9be6` (helles Blau) – exklusiv, gleiches Kontrastprofil wie das Häftlings-Orange. Zusätzlich **Schirmmütze** als Silhouetten-Merkmal. Wasser (Duschen) nutzt stattdessen `#8fd3ff` oder Türkistöne | ✅ |
| Rollenfarbe Koch | `#ffffff` (Weiß) – **nicht exklusiv**, Weiß wird auch für Text und Glanzlichter gebraucht. Die Rolle erkennt man deshalb vor allem an der Silhouette (hohe Kochmütze). Regel: **keine weißen Wände** | ✅ |
| Reservierte Farben | Jede Rollenfarbe ist **exklusiv**: kein Gebäude, Möbel oder Boden nutzt sie. Sonst verschwindet z. B. ein Häftling vor einer gleichfarbigen Wand | ✅ |

## 3. Licht & Schatten

| | Regel | Status |
|---|---|---|
| Lichtrichtung | Licht von **links oben**: Oberseite hell, linke Seite mittel, rechte Seite dunkel – bei *jedem* Asset gleich (KI-Bilder bei der Nacharbeit angleichen) | ✅ |
| Schattierungsstufen pro Material | 3 Stufen: Oberseite = hell, linke Seite = mittel, rechte Seite = dunkel. Optional 1 Glanzlicht-Ton. Die Stufen stammen aus einer Farbrampe der Palette (z. B. Beton-Rampe) | 🟡 |
| Schlagschatten am Boden | Figuren: flache Ellipse unter den Füßen, `#2e222f` mit 40 % Deckkraft – **einzige erlaubte Halbtransparenz**. Gebäude/Möbel: keine Schlagschatten (vorerst) | 🟡 |

## 4. Konturen (Outlines)

| | Regel | Status |
|---|---|---|
| Outline-Stil | **Selektive Outline** für Figuren und Gebäude: Kontur = dunklere Variante der angrenzenden Flächenfarbe, an der Lichtseite heller. Kein reines Schwarz | ✅ |

## 5. Figuren (Code-Generator)

| | Regel | Status |
|---|---|---|
| Proportionen | Leicht verniedlicht: ca. 2,5 Kopfhöhen (Kopf ~16 px, Körper ~24 px). Großer Kopf = Platz für Mimik (Augenbrauen, Mund), sichtbar beim Reinzoomen | ✅ |
| Lesbarkeit (Kneif-Test) | Aus der Entfernung zählen nur **Farbe und Silhouette**. Rolle → Kleidungsfarbe + typisches Silhouetten-Merkmal (Mütze der Wache, Kochmütze). Stimmung → über **Symbole über dem Kopf** (Gesicht/Mimik nur als Bonus beim Reinzoomen) | ✅ |
| Austauschbare Teile | Hautton · Frisur + Haarfarbe · Oberteil · Hose · Kopfbedeckung. Rolle bestimmt Kleidung und Kopfbedeckung: Häftling = Overall `#fb6b1d`, keine Mütze · Wache = `#4d9be6`, Schirmmütze · Koch = `#ffffff`, hohe Kochmütze | 🟡 |
| Hauttöne | `#fdcbb0` `#fca790` `#cd683d` `#9e4539` `#6e2727` (jeweils mit 1 dunklerem Schattenton aus der Palette) | 🟡 |
| Haarfarben | `#2e222f` `#4c3e24` `#9e4539` `#f9c22b` `#c7dcd0` (grau) | 🟡 |
| Richtungen | 4 (rechts-unten, links-unten, rechts-oben, links-oben). Der Generator erzeugt **alle 4 einzeln** statt zu spiegeln – gespiegelt käme das Licht von rechts oben und widerspräche Abschnitt 3 | 🟡 |
| Animationen (Frames) | Stehen: 2 Frames (leichtes Atmen) · Laufen: 4 Frames pro Richtung · ca. 8 Bilder/Sek. Später: Essen, Schlafen, Prügeln | 🟡 |
| Stimmungssymbole | Kleine Sprechblase (ca. 12 × 12 px) über dem Kopf. **Nur bei Problemen** (wütend, hungrig, müde, krank, dreckig) – zufriedene Figuren zeigen nichts, sonst wird das Bild unruhig. Wut-Symbol in Rot `#e83b3b` | 🟡 |

## 6. Gebäude, Räume, Möbel (KI + Nacharbeit)

| | Regel | Status |
|---|---|---|
| Dateiformat | PNG mit transparentem Hintergrund | ✅ |
| Nacharbeit-Checkliste | 1. Auf Zielgröße verkleinern – **Pixelwiederholung / Nearest Neighbor**, nie bikubisch · 2. Indizierte Farbe mit `resurrect-64.hex`, **ohne Dithering** · 3. Kanten auf 2:1 prüfen und begradigen · 4. Licht angleichen (links oben, 3 Stufen) · 5. Schwarze Konturen durch selektive Outline ersetzen · 6. Hintergrund transparent, Kanten ohne Halbtransparenz · 7. Keine Rollenfarbe verwendet? · 8. Kneif-Test mit einer Figur davor | 🟡 |
| Prompt-Vorlage | Startpunkt, pro Tool anpassen: *„isometric pixel art game asset, 2:1 dimetric projection, [OBJEKT], prison, dark desaturated purple-grey concrete, light from top left, clean hard pixel edges, limited palette, no outline in black, transparent background“* | 🟡 |
| Dateinamen | Kleinbuchstaben, Bindestrich: `kategorie_name_variante.png`, z. B. `moebel_bett_01.png`, `wand_beton_links.png`. Ablage: `assets/sprites/<kategorie>/` | 🟡 |
| Größe & Ankerpunkt | Objekt mit Grundfläche N × M Kacheln → Bildbreite (N + M) × 32 px. Ankerpunkt = unterste Spitze der Grundfläche | 🟡 |

## 7. UI vs. Welt

| | Regel | Status |
|---|---|---|
| Schrift | **Jersey 10** (SIL Open Font License), selbst gehostet: `assets/fonts/Jersey10-Regular.ttf` + Lizenz `assets/fonts/Jersey10-OFL.txt`. Zahlen immer mit `font-variant-numeric: tabular-nums` (gleich breite Ziffern, sonst springt die Kasse). Keine externen Font-Server | ✅ |
| UI-Look | **Pixelig**, passend zur Welt: Pixel-Schrift, Rahmen in Pixel-Optik, nur Farben aus der Palette (dunkle Betontöne als Flächen). Geld-Akzent **Gold `#f9c22b`** statt Orange, damit das Häftlings-Orange exklusiv bleibt | ✅ |

---

## Prüf-Checkliste für jedes neue Asset

- [ ] Nur Farben aus `resurrect-64.hex` (Ausnahme: Figuren-Schatten mit 40 %)
- [ ] Kanten im 2:1-Verhältnis, Grundfläche passt auf das 64×32-Raster
- [ ] Licht von links oben: oben hell, links mittel, rechts dunkel
- [ ] Selektive Outline, kein reines Schwarz
- [ ] Keine Rollenfarbe (`#fb6b1d`, `#4d9be6`) an Gebäuden/Möbeln, keine weißen Wände
- [ ] Große Flächen nur aus `#2e222f`–`#7f708a`
- [ ] Transparenter Hintergrund, keine halbtransparenten Kanten
- [ ] Dateiname und Ablageort nach Schema
- [ ] Kneif-Test: Figur davor bleibt erkennbar
