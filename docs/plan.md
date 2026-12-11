# Projektplan: Prison Tycoon (Arbeitstitel)

Basis: [konzept.md](konzept.md). Dieses Dokument hält fest, was wir daraus **wirklich** bauen – und was nicht.

**Spielen:** https://da4vi1d.github.io/tycoon_game/

## Stand

| Phase | Status |
|---|---|
| 0 – Design-Entscheidungen | läuft (siehe unten) |
| 1 – Zahlenkern | ✅ fertig, online |
| Styleguide | **läuft** – gemeinsam erarbeiten ([styleguide.md](styleguide.md)) |
| 2 – Die Pixelwelt | als Nächstes, sobald Kachelgröße & Palette stehen |
| 3 – Bedürfnisse & Konflikt | danach |

**Reihenfolge geändert:** Pixelwelt vorgezogen (vorher Phase 3), weil ich schnell etwas sehen will. Die Welt visualisiert zuerst den Phase-1-Stand; Bedürfnisse & Riots kommen danach direkt in die sichtbare Welt.

**Nebenher:** Auf der Arbeit spielen und Stichpunkte notieren – Balancing (wann zu leicht/zu zäh?), 30-Sekunden-Blicke (finde ich, was ich suche?).

---

## Rahmen

| | |
|---|---|
| **Zweck** | Persönliches Projekt – ein Spiel, das ich selbst gerne spiele |
| **Wo gespielt** | Browser auf dem Arbeits-PC, Tab läuft nebenher, kurze Blicke zwischendurch |
| **Rollen** | Code: Claude (Umsetzung in eigenen Sessions) · Design, Styleguide, Gebäude-Grafik, Balancing: ich (mit Unterstützung) |
| **Look** | Soll nach Spiel aussehen: Pixelwelt mit kleinen Männchen, die rumwuseln. Eine unauffällige „Büro-Tarnung“ ist ausdrücklich **nicht** gewollt. |
| **Hosting** | GitHub Pages, Repo dafür öffentlich (enthält nichts Geheimes) |

## Gestrichen (bewusst)

- Backend, Datenbank, Anti-Cheat
- Rangliste, Handel zwischen Spielern, Multiplayer
- Monetarisierung jeder Art

## Leitprinzipien

1. **Simulation ≠ Grafik.** Die Simulation rechnet nur Zahlen (Geld, Bedürfnisse, Stress). Die Pixelmännchen *spielen nach*, was die Zahlen sagen – sie sind nicht die Logik.
2. **Zeitbasiert statt tickbasiert.** Jede Berechnung fragt „wie viel Zeit ist vergangen?“. Damit funktionieren Hintergrund-Tabs (vom Browser gedrosselt) und Offline-Fortschritt mit demselben Mechanismus.
3. **Platzhalter zuerst.** Echte Pixel Art erst, wenn die Mechanik Spaß macht.
4. **Jede Phase endet spielbar.** Lieber klein und läuft als groß und halb fertig.

## Tech-Stack

- **Vite + TypeScript** – Build-Tool und Sprache
- **HTML/CSS** – Menüs, Leisten, Panels
- **PixiJS** – Pixelwelt (ab Phase 2)
- **localStorage** – Spielstand im Browser, plus Export/Import als Text-Backup
- **Vitest** – Tests für die Simulationslogik (Balancing-Fehler früh finden)
- **GitHub Pages** – Hosting, Aufruf per URL, nichts installieren

---

## Phasen

### Phase 0 – Design-Entscheidungen *(ich)*
Siehe „Offene Design-Entscheidungen“ unten. Nicht alle müssen vor Phase 1 fertig sein – jeweils markiert, bis wann.

### Phase 1 – Der Zahlenkern (MVP) ✅
Ziel: Auf dem Arbeits-PC aufrufbar, Geld steigt, Upgrades kaufen fühlt sich gut an.
- Ein Zellenblock, Häftlinge kommen rein → staatliche Pauschale pro belegtem Bett
- Drei Upgrades mit exponentiellen Kosten (`Basis × Faktor^Level`):
  - **Zelle bauen** – mehr Betten
  - **Aufnahmeschalter** – schnellere Neuzugänge
  - **Staatsvertrag** – höhere Pauschale pro Häftling
- Erster Engpass: Betten vs. Aufnahmetempo
- Untere Leiste: Kasse, Einnahmen/Min., Häftlinge, Aufnahme/Min. · „Bauen“-Knopf · Burger-Menü
- Speichern/Laden (localStorage, Autosave), Export/Import im Burger-Menü
- Offline-Fortschritt (max. 12 Std.) mit Rückkehr-Meldung – auch beim Zurückwechseln in den Tab
- Deployment auf GitHub Pages (Push auf `main`)
- Welt nur als Platzhalter (ein Kästchen = ein Bett)
- Alle Spielwerte in `src/game/balance.ts`, Design-Tokens oben in `src/style.css`

### Phase 2 – Die Pixelwelt *(vorgezogen)*
Ziel: Es sieht aus wie ein Spiel.
**Voraussetzung:** Kachelgröße, Figurengröße und Palette im [Styleguide](styleguide.md) stehen.
- PixiJS-Welt mit isometrischem Raster, Tiefensortierung (Figuren laufen hinter Wänden/Objekten)
- Kamera: verschieben und zoomen (nur ganzzahlige Skalierung, damit Pixel scharf bleiben)
- Zellenblock sichtbar; jedes Zellen-Upgrade baut sichtbar eine Zelle an
- **Männchen gleich aus dem Code-Generator** (styleguide-konform) statt Klötzchen: Häftlinge kommen am Tor an, laufen zu ihrer Zelle, wuseln herum
- Gebäude vorerst als einfache Iso-Blöcke in Palettenfarben, bis KI-Grafiken fertig sind
- Klick auf Raum öffnet dessen Upgrade-Panel
- Die Welt spielt nur nach, was die Simulation sagt (Leitprinzip 1)

### Phase 3 – Bedürfnisse & Konflikt
Ziel: Der Prison-Twist – Profit gegen Sicherheit gegen Bedürfnisse.
- 3 Bedürfnisse: Schlaf, Hunger, Hygiene
- Räume: Zellen, Kantine, Duschen (je mit Kapazität und Upgrades) – direkt in der Welt
- Personal mit laufendem Gehalt: Wachen, Köche (als eigene Männchen-Varianten)
- Stress-Level der Insassen
- Riot-Mechanik (nach Design-Entscheidung, s. u.) inkl. Browser-Benachrichtigung
- Tagesrhythmus sichtbar: Essenszeit → Kantine, Nacht → Zellen, Riot → Chaos
- Engpässe: mehr Häftlinge → Kantine/Wachen reichen nicht mehr

### Phase 4 – Grafik & Spielgefühl *(Grafik: ich)*
- Echte isometrische Pixel Art für Räume & Objekte per KI + Nacharbeit (ich) ersetzt die Iso-Blöcke
- Männchen-Generator ausbauen: mehr Varianten, mehr Animationen (Essen, Schlafen, Prügeln …)
- Lauf-Animationen, Geld-Popups, kleine Effekte
- Feste Farbpalette und Pixelraster für einen einheitlichen Look

### Phase 5 – Mehr Tiefe
- Weitere Bedürfnisse: Freizeit (Hof), Gesundheit (Krankenstation)
- Weitere Personaltypen: Hausmeister, Ärzte
- Bauzeit für neue Räume
- Zufällige Ereignisse (Inspektion, Schmuggel, Grippewelle …)

### Phase 6 – Prestige
- Medium- und Maximum-Security als neue Standorte
- Wechsel = Soft-Reset mit dauerhaften Boni

### Parkplatz (vielleicht später, vielleicht nie)
- Tagesablauf-Planer (Regime)
- Karten-/Sammelsystem für Direktoren & Boni
- Bauarbeiter als eigenes Personal

---

## Getroffene Design-Entscheidungen

- **Layout:** Welt in der Mitte, eine **Leiste unten** mit Infos und Menü – wie bei Citybuildern/Life-Sims. Aufbau-Referenz: Prison Empire Tycoon (Mobile), angepasst aufs Querformat. Nur das Prinzip wird übernommen, nicht der Look.
- **Burger-Menü nur für System-Funktionen**, die mit dem Spiel selbst nichts zu tun haben (Speichern/Export/Import, Neues Spiel, Einstellungen). **Jede Spielfunktion bekommt ein eigenes Menü** mit eigenem Knopf in der Leiste (Bauen, Personal, Räume, Statistik …) – der breite Bildschirm hat Platz dafür.
- **Grafik: isometrische Pixel Art.** Gilt schon für die erste Welt in Phase 2 (isometrisches Raster, Tiefensortierung), damit später nur die Grafiken getauscht werden.
- **Grafik-Herkunft:**
  - **Männchen per Code generiert** (Claude): modularer Grundkörper + austauschbare Teile (Kleidung, Haare, Hautfarbe), Farbvarianten je Rolle (Häftling, Wache, Koch …), Laufanimation und Spiegelung automatisch.
  - **Gebäude, Räume, Möbel per KI generiert + Nacharbeit** (ich): spezialisierte Pixel-Tools testen; Nacharbeit für Palette, 2:1-Winkel, Kanten.
  - Damit beides wie aus einem Spiel aussieht, gilt für beide der gemeinsame [Styleguide](styleguide.md).
- **Riot-Alarm über Browser-Benachrichtigung** (Notification API) – erreicht mich auch, wenn der Tab im Hintergrund ist.
  - Braucht einmalig die Erlaubnis im Browser; ein- und ausschaltbar in den Einstellungen (Burger-Menü).
  - Funktioniert nur bei offenem Browser. Bei geschlossenem Tab gilt Frage 2 (Riots offline).
  - Im Hintergrund-Tab kann die Meldung bis ca. 1 Min. verzögert kommen (Browser-Drosselung).
  - Offen: Plan B, falls der Arbeits-PC Benachrichtigungen blockiert, und ein Alarm im Spiel selbst, wenn der Tab offen ist.

## Offene Design-Entscheidungen

| # | Frage | Bis wann |
|---|---|---|
| 1 | **30-Sekunden-Session:** Ich wechsle kurz in den Tab – was sehe ich zuerst, was klicke ich? *(Grundlayout steht, Feinschliff beim Spielen)* | laufend |
| 1c | **Alarm Plan B:** Wie merke ich einen Riot, wenn Benachrichtigungen blockiert sind – und wie sieht der Alarm im Spiel aus? | vor Phase 3 |
| 2 | **Riots:** Was passiert, wenn ein Riot ausbricht, während ich weg bin? Fair, aber spürbar. (Zerstören oder blockieren?) | vor Phase 3 |
| 3 | **Das eine eigene Feature:** Was macht es zu *meinem* Spiel statt zu einer Kopie? | vor Phase 3 |
| 5 | **Styleguide:** siehe [styleguide.md](styleguide.md) – gilt für Code-Männchen *und* KI-Gebäude | vor Phase 2 (Kachel, Figur, Palette), Rest vor Phase 4 |
| 6 | **Name** des Spiels (eigener Name, nicht an das Vorbild angelehnt) | irgendwann |

## Balancing-Notizen

- **Kosten wachsen exponentiell, Einkommen nur linear.** Im Test brachten 2 Std. Abwesenheit ~470.000 €, während Upgrades ~300 € kosteten (mit künstlichen Testwerten, aber das Grundproblem bleibt). Beim Spielen beobachten, ab wann es kippt.
