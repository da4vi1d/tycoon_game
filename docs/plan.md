# Projektplan: Prison Tycoon (Arbeitstitel)

Basis: [konzept.md](konzept.md). Dieses Dokument hält fest, was wir daraus **wirklich** bauen – und was nicht.

---

## Rahmen

| | |
|---|---|
| **Zweck** | Persönliches Projekt – ein Spiel, das ich selbst gerne spiele |
| **Wo gespielt** | Browser auf dem Arbeits-PC, Tab läuft nebenher, kurze Blicke zwischendurch |
| **Rollen** | Code: Claude · Design, Pixel Art, Balancing: ich (mit Unterstützung) |
| **Look** | Soll nach Spiel aussehen: Pixelwelt mit kleinen Männchen, die rumwuseln |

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
- **PixiJS** – Pixelwelt (ab Phase 3)
- **localStorage** – Spielstand im Browser, plus Export/Import als Text-Backup
- **Vitest** – Tests für die Simulationslogik (Balancing-Fehler früh finden)
- **GitHub Pages** – Hosting, Aufruf per URL, nichts installieren

---

## Phasen

### Phase 0 – Design-Entscheidungen *(ich)*
Siehe „Offene Design-Entscheidungen“ unten. Nicht alle müssen vor Phase 1 fertig sein – jeweils markiert, bis wann.

### Phase 1 – Der Zahlenkern (MVP)
Ziel: Auf dem Arbeits-PC aufrufbar, Geld steigt, Upgrades kaufen fühlt sich gut an.
- Ein Zellenblock, Häftlinge kommen rein → staatliche Tagespauschale
- Upgrades mit exponentiellen Kosten (`Basis × 1,15^Level`)
- Anzeige Geld + Einnahmen/Minute
- Speichern/Laden (localStorage), Export/Import-Knopf
- Offline-Fortschritt mit Rückkehr-Meldung („Während du weg warst: +X €“)
- Deployment auf GitHub Pages
- UI nur HTML/CSS, noch keine Pixelwelt

### Phase 2 – Bedürfnisse & Konflikt
Ziel: Der Prison-Twist – Profit gegen Sicherheit gegen Bedürfnisse.
- 3 Bedürfnisse: Schlaf, Hunger, Hygiene
- Räume: Zellen, Kantine, Duschen (je mit Kapazität und Upgrades)
- Personal mit laufendem Gehalt: Wachen, Köche
- Stress-Level der Insassen
- Riot-Mechanik (nach Design-Entscheidung, s. u.)
- Engpässe: mehr Häftlinge → Kantine/Wachen reichen nicht mehr

### Phase 3 – Die Pixelwelt
Ziel: Es sieht aus wie ein Spiel.
- PixiJS-Welt mit Raster, Räume sichtbar
- Platzhalter-Männchen (farbige Klötzchen mit Augen), die den Simulationszustand nachspielen: Essenszeit → Kantine, Nacht → Zellen, Riot → Chaos
- Klick auf Raum öffnet dessen Upgrade-Panel

### Phase 4 – Grafik & Spielgefühl *(Grafik: ich)*
- Echte Pixel Art: Figuren, Räume, Objekte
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

## Offene Design-Entscheidungen

| # | Frage | Bis wann |
|---|---|---|
| 1 | **30-Sekunden-Session:** Ich wechsle kurz in den Tab – was sehe ich zuerst, was klicke ich? | vor Phase 1 (UI-Layout) |
| 2 | **Riots:** Was passiert, wenn ein Riot ausbricht, während ich weg bin? Fair, aber spürbar. (Zerstören oder blockieren?) | vor Phase 2 |
| 3 | **Das eine eigene Feature:** Was macht es zu *meinem* Spiel statt zu einer Kopie? | vor Phase 2 |
| 4 | **Perspektive:** Top-down oder isometrisch? | vor Phase 3 |
| 5 | **Look:** Pixelraster (16×16?), Farbpalette, eigene Grafik oder Asset-Pack als Start | vor Phase 4 |
| 6 | **Name** des Spiels (eigener Name, nicht an das Vorbild angelehnt) | irgendwann |
