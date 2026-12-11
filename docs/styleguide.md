# Styleguide: Pixelwelt

Gilt für **alle** Grafik im Spiel – die per Code generierten Männchen genauso wie die per KI generierten und nachbearbeiteten Gebäude, Räume und Möbel. Ziel: Alles sieht aus wie aus einem Guss.

Wer Grafik erstellt oder Code für die Welt schreibt, hält sich an dieses Dokument. Bei Widerspruch zwischen Styleguide und Asset gewinnt der Styleguide – das Asset wird angepasst.

Status-Legende: ✅ entschieden · 🟡 Vorschlag, noch zu bestätigen · ⬜ offen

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
| Palette | **Resurrect 64** von Kerrie Lake (lospec.com/palette-list/resurrect-64). Es werden **nur** Farben aus dieser Palette verwendet – KI-Grafiken werden darauf heruntergerechnet (indizierte Farbe). Palettendatei: `assets/palette/resurrect-64.hex` | ✅ |
| Anzahl Farben | 64 (nicht jedes Asset muss alle nutzen) | ✅ |
| Umgebung / Beton | Kühle, lila-graue Töne – dunkel, passt zum Gefängnis. Beton-Rampe von dunkel nach hell: `#2e222f` `#3e3546` `#625565` `#7f708a` `#9babb2` `#c7dcd0` | ✅ |
| Große Flächen | Böden und Wände nur aus den dunklen/mittleren Tönen `#2e222f`–`#7f708a`. Die hellen Töne `#9babb2` `#c7dcd0` nur für Kanten und Glanzlichter – auf ihnen verschwinden Orange und Weiß (Kneif-Test) | 🟡 |
| Farbtrennung Figur ↔ Umgebung | Umgebung **gedämpft** (wenig Sättigung), Figuren **gesättigt**. Da beide selektive Outlines haben, trennt die Sättigung die Männchen vom Hintergrund | ✅ |
| Rollenfarbe Häftling | `#fb6b1d` (Orange) – exklusiv | ✅ |
| Rollenfarbe Wache | `#4d65b4` gewählt – schwach auf mittlerem Beton (`#625565`, `#7f708a`). Alternative `#4d9be6` hat dasselbe Kontrastprofil wie das Häftlings-Orange | 🟡 |
| Rollenfarbe Koch | `#ffffff` (Weiß) – **nicht exklusiv**, Weiß wird auch für Text und Glanzlichter gebraucht. Die Rolle erkennt man deshalb vor allem an der Silhouette (hohe Kochmütze). Regel: **keine weißen Wände** | ✅ |
| Reservierte Farben | Jede Rollenfarbe ist **exklusiv**: kein Gebäude, Möbel oder Boden nutzt sie. Sonst verschwindet z. B. ein Häftling vor einer gleichfarbigen Wand | ✅ |

## 3. Licht & Schatten

| | Regel | Status |
|---|---|---|
| Lichtrichtung | Licht von **links oben**: Oberseite hell, linke Seite mittel, rechte Seite dunkel – bei *jedem* Asset gleich (KI-Bilder bei der Nacharbeit angleichen) | ✅ |
| Schattierungsstufen pro Material | | ⬜ |
| Schlagschatten am Boden | | ⬜ |

## 4. Konturen (Outlines)

| | Regel | Status |
|---|---|---|
| Outline-Stil | **Selektive Outline** für Figuren und Gebäude: Kontur = dunklere Variante der angrenzenden Flächenfarbe, an der Lichtseite heller. Kein reines Schwarz | ✅ |

## 5. Figuren (Code-Generator)

| | Regel | Status |
|---|---|---|
| Proportionen | Leicht verniedlicht: ca. 2,5 Kopfhöhen (Kopf ~16 px, Körper ~24 px). Großer Kopf = Platz für Mimik (Augenbrauen, Mund), sichtbar beim Reinzoomen | ✅ |
| Lesbarkeit (Kneif-Test) | Aus der Entfernung zählen nur **Farbe und Silhouette**. Rolle → Kleidungsfarbe + typisches Silhouetten-Merkmal (Mütze der Wache, Kochmütze). Stimmung → über **Symbole über dem Kopf** (Gesicht/Mimik nur als Bonus beim Reinzoomen) | ✅ |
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
