# Projektplan: Prison Tycoon (Arbeitstitel)

Basis: [konzept.md](konzept.md). Dieses Dokument hält fest, was wir daraus **wirklich** bauen – und was nicht.

**Spielen:** https://da4vi1d.github.io/tycoon_game/

## Stand

| Phase | Status |
|---|---|
| 0 – Design-Entscheidungen | läuft (siehe unten) |
| 1 – Zahlenkern | ✅ fertig, online |
| Styleguide | ✅ steht ([styleguide.md](styleguide.md)) – 🟡-Punkte sind Arbeitsstand |
| 2 – Die Pixelwelt | ✅ fertig, online |
| 3 – Bedürfnisse & Konflikt | ✅ umgesetzt (3a–3e online, 3f Personal-Menü + Balancing im letzten PR) – Details unten |
| 3h – Strom & Wasser | ✅ umgesetzt (vor der Gefängnis-Bewertung) |
| 3i – Gefängnis & Umgebung | ✅ umgesetzt (4a–4h, ein großes Update) – Details unten |
| 4 – Grafik & Spielgefühl | **als Nächstes** |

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

**Umgesetzt (Stand):**
- **Raster & Tiefe:** isometrisch, Kachel 64×32, Linien 2:1; Figuren, Wände und Möbel werden per `zIndex` sortiert – Figuren laufen hinter Wänden (Cutaway-Wände 20 px, 8 px dick).
- **Kamera:** Ziehen mit der Maus (oder WASD/Pfeile) verschiebt, Mausrad bzw. `+`/`−`/Knöpfe zoomen in ganzen Stufen 1×–6×, `Pos1`/⌂ zentriert. Alles in echten Bildschirmpixeln (`devicePixelRatio`), Nearest Neighbor. Startzoom: 4K mit 125 % → 2×, Full-HD → 1×.
- **Zellenblock:** Betten ÷ 2 = Zellen (3×3 Kacheln – **ein Hochbett** (1×2, Leiter am Fußende) an der Westwand, Klo neben der Tür, Ostseite hinten frei für spätere sichtbare Upgrades; Styleguide-Minimum ist 2×3. Pro Zelle weiterhin 2 Schlafplätze: unten steht der Häftling neben dem Bett, oben auf der Matratze – zwischen beiden steigt er die Leiter hoch und runter). Jeder Zellen-Kauf baut sichtbar eine Zelle an; je 6 Zellenpaare ein Zellengang, danach der nächste Gang darunter. Layout wächst nur nach hinten, nichts wandert.
- **Männchen:** `src/world/figures.ts` – modular (Hautton, Frisur, Haarfarbe, Oberteil, Hose, Mütze), 4 Richtungen einzeln gezeichnet, Stehen 2 / Laufen 4 Frames, selektive Outline automatisch, Schlagschatten 40 %. Rollen: Häftling, **Wache** und **Koch** sind schon im Generator (noch nicht im Spiel). Musterblatt zum Draufschauen: `figuren.html` (lokal `npm run dev` → `/figuren.html`).
- **Gewusel:** Neuzugänge erscheinen am Tor, laufen durch Aufnahme und Flur zu ihrem Bett und wuseln dann herum (Zelle, Gang). Nach langer Abwesenheit laufen nur die letzten 6 Neuen ein, der Rest „ist schon da“. Mehr als 300 Figuren werden nicht gezeichnet (die Zahl in der Leiste stimmt trotzdem).
- **Räume klickbar:** Zelle → „Zelle bauen“, Aufnahme → „Aufnahmeschalter“, Verwaltung → „Staatsvertrag“. Hover zeigt Namen am Mauszeiger.
- **Pixel-UI (Styleguide Abschnitt 7):** Leiste, Panels, Dialoge und Zoom-Knöpfe in Jersey 10 (selbst gehostet, `tabular-nums`), nur Palettenfarben (Flächen aus `#2e222f`–`#7f708a`, Geld/Hauptaktion Gold `#f9c22b`, Gefahr `#e83b3b`), Rahmen mit eingekerbten Ecken und Licht von links oben, Icons als Pixel-SVG. Ein UI-Pixel = ganze Bildschirmpixel (`src/ui/scale.ts`: Full HD 1, 4K mit 125 % → 2). Die Pixelwelt ist auf max. **30 FPS** begrenzt (`MAX_FPS` in `world.ts`).
- **Absicherung:** Tests prüfen u. a. Palette (nur `resurrect-64`), exklusive Rollenfarben, Figurmaße, keine Wand-Durchgänge, jede Zelle vom Tor aus erreichbar, ganzzahliger Zoom.

**Vorschläge / Fragen an dich (nicht eigenmächtig entschieden):**
1. **Verwaltung als Raum für den Staatsvertrag** – ich brauchte einen klickbaren Raum für das dritte Upgrade und habe einen Platzhalter (Schreibtisch + Schrank, nördlich der Aufnahme) gebaut. Passt das, oder soll der Vertrag woanders „wohnen“?
2. ✅ **Cutaway-Wände** – entschieden: bleiben bei 20 px, Wandhöhe ist egal, solange nichts durch Wände geht. **Folgeregel:** Zellen-Upgrades (Phase 3 ff.) müssen in der Welt **sichtbar** sein. Sie kommen als eigene Möbel/Details an Stellen, die nicht hinter der vorderen Wand verschwinden (Rückwand, Mittelgang, Betten selbst) und brauchen Platz im 3×3-Raster.
3. **Bodenfarben:** Aufnahme/Verwaltung nutzen ein gedämpftes Rot-Violett (`#694f62`), damit man die Räume vom Beton unterscheidet. Der Styleguide kennt dafür nur die Beton-Rampe – übernehmen oder zurück auf Beton?
4. **Möbel-Platzhalter** (Bett, Klo, Tisch) sind bewusst schlichte Klötze; die echten KI-Grafiken folgen in Phase 4.
5. **Zellen-Anbau-Effekt:** Neue Zellen erscheinen sofort. Eine Bau-Animation/Bauzeit wäre Phase 5 (Bauzeit für neue Räume) – bis dahin so?

### Phase 3 – Bedürfnisse & Konflikt
Ziel: Der Prison-Twist – Profit gegen Sicherheit gegen Bedürfnisse.
- 3 Bedürfnisse: Schlaf, Hunger, Hygiene
- Räume: Zellen, Kantine, Duschen (je mit Kapazität und Upgrades) – direkt in der Welt; **jedes Upgrade ist in der Welt sichtbar** (z. B. bessere Betten, Regal, Fernseher in der Zelle)
- Personal mit laufendem Gehalt: Wachen, Köche (als eigene Männchen-Varianten)
- Stress-Level der Insassen
- Riot-Mechanik (nach Design-Entscheidung, s. u.) inkl. Browser-Benachrichtigung
- Tagesrhythmus sichtbar: Essenszeit → Kantine, Nacht → Zellen, Riot → Chaos
- Engpässe: mehr Häftlinge → Kantine/Wachen reichen nicht mehr

**Umgesetzt (Stand, in sechs Schritten 3a–3f):**
- **Spieluhr & Gehälter (3a):** Ein Spieltag dauert **12 Minuten** (Uhr in der Leiste). Personal kostet laufend Gehalt. Die Kasse geht **nie ins Minus**: Ist sie leer, **streikt** das Personal (keine Wirkung, kein Gehalt, kein Nachzahlen).
- **Kantine & Hunger (3b):** Eine große Kantine für alle. Drei Mahlzeiten am Tag (7, 12, 18 Uhr). Köche (weiß, Kochmütze) kochen Portionen, Tische begrenzen den Platz (Upgrade „Kantine“, sichtbar bis 6 Tische). Ein Koch ist von Anfang an da.
- **Zellenblöcke & Duschen (3c):** Max. **12 Zellen (24 Betten) je Block**, jeder Block hat eigene Duschen am Gangende. Neuer Block per Upgrade „Neuer Zellenblock“ (teuer, ×4). Dreck steigt, Duschen bauen ihn ab (Upgrade „Duschen“).
- **Zellen-Ausstattung (3d, in 3f aufgeteilt):** Jeder Gegenstand einzeln: **Bessere Betten** (2 Stufen: dickere Matratze, Wolldecke) senken den Schlafmangel. **Regal** und **Fernseher** (braucht das Regal) geben **Zufriedenheit** (0–100 %), die Stress abzieht (bis −20). Alles sichtbar in jeder Zelle.
- **Wachen, Unruhe, Riot, Alarm (3e):** Wachen (blau, Schirmmütze) im Wachraum an der Aufnahme einstellen, sie laufen Streife. Liegt der Stress über 50 %, füllt sich die **Unruhe**; bei 100 % gibt es einen **Riot**: keine Pauschale (ca. 20 Min., mit Wachen kürzer), danach **Reparatur** (ca. 5 Min. Einnahmen, nie ins Minus) und eine Ruhephase. Alarm: Desktop-Benachrichtigung (im Menü einschaltbar) + blinkender Tab-Titel + roter Rahmen und Banner im Spiel.
- **Schutzausrüstung (3g):** Upgrade im Wachraum, 3 Stufen, in der Welt sichtbar: Weste, Helm, Schild. Jede Stufe macht Riots bei voller Bewachung kürzer (−4 %) und die Reparatur 20 % billiger.
- **Riots offline:** Während du weg bist, höchstens **ein** Riot (ab 5 Min. Abwesenheit). Das Willkommen-Fenster sagt, was passiert ist.
- **Personal-Menü (3f):** Eigener Knopf „Personal“ in der Leiste mit allen Angestellten, Gehältern und ob es genug sind. Rotes „!“ am Knopf, wenn irgendwo Personal fehlt.
- **Stress** = Hunger 50 % + Dreck 30 % + Schlafmangel 20 % + **bis zu 25 Punkte, wenn Wachen fehlen** (3f, siehe Balancing) − Zufriedenheit × 0,2. Hoher Stress kürzt die Pauschale (bei 100 % um die Hälfte).
- **Strom & Wasser (3h):** Zwei neue Räume südlich des Wachraums: **Stromraum** (Generatoren, Upgrade „Generator ausbauen“) und **Wasserwerk** (Pumpen/Tanks, Upgrade „Pumpen ausbauen“), beide sichtbar bis 4 Stück. Eigenes Menü **„Versorgung“** mit zwei Balken (Verbrauch gegen Leistung). **Hart:** Reicht die Leistung nicht, fällt das ganze System aus, kein halber Strom. **Die Pumpen hängen am Strom:** Stromausfall = auch kein Wasser. Stromausfall gibt +15 Stress; ohne Wasser fallen die Duschen ganz aus und die Küche läuft nur halb. Betriebskosten laufen wie Gehälter; ist die Kasse leer, wird der Strom abgestellt. Ältere Spielstände bekommen genug Generatoren/Pumpen geschenkt. Alle Zahlen in `balance.ts` (Abschnitt „Strom & Wasser“).
- **Simulation aggregiert:** Bedürfnisse sind Durchschnittswerte (0–100), die Männchen spielen sie nur nach (Sprechblasen für Hunger/Dreck/Wut).
- Alle Zahlen in `src/game/balance.ts`, alte Spielstände laufen weiter.

### Phase 3i – Gefängnis & Umgebung (Menüs, Außenwelt, Tagesablauf, Hof)
Auslöser: Davids Wunsch nach einer lebendigeren Welt. In einem großen Update umgesetzt (Entwurf: `phase4/plan-entwurf.md` im Projektordner).

- **Menüs:** Statt „Bauen“ ein Leistenknopf pro Gruppe mit Pixel-Icon: **Zellen** (Zelle, Block, Betten, Regal, TV), **Versorgung** (Küche, Duschen, Strom, Wasser), **Freizeit** (Hof, Basketball, Gym, Bibliothek), **Sicherheit** (Schutz), **Verwaltung** (Aufnahme, Vertrag), dazu **Personal**. Kurznamen, Badge = wie viele Upgrades bezahlbar sind. Icons: `src/ui/icons.ts` (9×9-Textraster).
- **Außenwelt:** Gelände in Grün, Mauer mit Zaun und vier Wachtürmen, Straße vor dem Tor, Bäume. Hof, Bibliothek und Schleuse liegen nördlich am Flur. Bestehende Räume und Zellen wandern nicht.
- **Ankunft:** Neuzugänge kommen im Gefangenenbus (ab 3 Leuten) oder Polizeiauto an der Straße an, steigen vor dem Tor aus und gehen durchs Mauer-Tor. Nie zwei Fahrzeuge gleichzeitig (`src/world/vehicles.ts`, Fahrplan in `crowd.ts`).
- **Tagesablauf** (Tabelle `tagesplan` in `balance.ts`, 1 Spielstunde = 30 s): 22–6 Nachtruhe · 6 Wecken · 7 Frühstück · 8 Einschluss · 10 Duschen · 11 Einschluss · 12 Mittag · 13–16 Freizeit · 16 Einschluss · 18 Abendessen · 19 Freizeit innen · 20 Einschluss. Reine Darstellung: Hunger, Dreck usw. rechnen weiter gleichmäßig.
- **Türen & Gitter:** Zellen, Kantine, Duschräume, Schleuse (zwei Gittertüren), Bibliothek und das Mauer-Tor haben Gittertüren. Sie sind nach Tagesphase auf oder zu, bleiben aber offen, solange jemand davorsteht. Beim Riot sind alle offen. Wachen gehen in der Freizeit mit in den Hof.
- **Renovieren statt Bauen:** Hof und Bibliothek sind erst **Ruinen** (Schutt, rissiger Boden, dunkle Wände, Gittertüren zu) und werden durch den Kauf renoviert. Alte Spielstände starten sie als Ruine (Felder fehlen = 0).
- **Zustand ranzig → top:** Jeder Raum hat eine Stufe 0–3 (nur Optik: Boden, Wände), abhängig von seinen Upgrades (Schwellen in `balance.ts → zustandSchwellen`). Alle bestehenden Räume starten „ranzig“.
- **Hof & Freizeit (Wirkung in `balance.ts → freizeit`):** Hof (Sitzbereich) senkt Stress, braucht aber **25 % mehr Wachen**. **Basketball** senkt Stress und macht zufriedener. **Gym** senkt den Stress am stärksten, macht Riots aber **25 % länger**. **Bibliothek** (2 Stufen) macht zufrieden, auch abends nutzbar. In der Freizeit entscheidet jeder Häftling: Hof, Bibliothek oder in der Zelle bleiben.
- **Grafik:** Neue Iso-Blöcke (Zaun, Gittertüren, Hantelbank, Klimmzugstange, Korb, Bank, Bücherregal, Schutt, Wachturm, Baum, Bus, Polizeiauto) und Böden (Gras, Straße, Basketballplatz, Hof, Bibliothek, Schleuse, Ruine) in Palettenfarben. Polizeiauto ohne Blau (Wachen-Blau bleibt exklusiv).
- **Offen / Vorschläge:** Gras-Grün und Ruinen-Look sind 🟡 Arbeitsstand (Davids Geschmack). Die Gefängnis-Bewertung (Phase 5) kann auf `roomCondition()` aufbauen.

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
- **Wohlfühl-Räume** (Pausenraum für Wachen usw.): kosten laufend Geld und bringen nur über die Bewertung etwas – deshalb zusammen mit ihr bauen (Davids Idee).
- **Gefängnis-Bewertung** (Idee aus Phase 3): Das Gefängnis wird bewertet (z. B. Sterne/Inspektion). Dann zählt die Zufriedenheit auch, wenn der Stress schon bei 0 ist.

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
  - Plan B (umgesetzt): blinkender Tab-Titel „⚠ RIOT!“, roter Rahmen und Banner im Spiel.
- **Riots offline:** blockieren statt zerstören – Pauschale steht still, danach Reparatur. Höchstens ein Riot pro Abwesenheit.
- **Kasse nie im Minus:** leere Kasse → Personal streikt.
- **Zellenblöcke:** max. 12 Zellen je Block, eigene Duschen je Block, eine große Kantine für alle.

## Offene Design-Entscheidungen

| # | Frage | Bis wann |
|---|---|---|
| 1 | **30-Sekunden-Session:** Ich wechsle kurz in den Tab – was sehe ich zuerst, was klicke ich? *(Grundlayout steht, Feinschliff beim Spielen)* | laufend |
| 3 | **Das eine eigene Feature:** Was macht es zu *meinem* Spiel statt zu einer Kopie? *(Stand 3: nichts Konkretes, Spielfluss des Vorbilds ohne Werbung)* | irgendwann |
| 6 | **Name** des Spiels (eigener Name, nicht an das Vorbild angelehnt) | irgendwann |

## Balancing-Notizen

- **Kosten wachsen exponentiell, Einkommen nur linear.** Im Test brachten 2 Std. Abwesenheit ~470.000 €, während Upgrades ~300 € kosteten (mit künstlichen Testwerten, aber das Grundproblem bleibt). Beim Spielen beobachten, ab wann es kippt.
- **Phase 3 (Bot-Durchlauf, 4 Std. Spielzeit, kauft immer das billigste Upgrade):**
  - Ohne Wachen-Stress waren Wachen nutzlos: Wer Duschen und Betten ausbaut, kam nie über 43 % Stress, also nie ein Riot. Deshalb macht **fehlende Bewachung jetzt selbst Stress** (`stressUnbewacht: 25`). Wachen lohnen sich so ab etwa 12 Häftlingen.
  - Wer Köche und Wachen ignoriert, bekommt jetzt etwa alle 30–45 Min. einen Riot; mit leerer Kasse streikt dann auch der Koch und es schaukelt sich hoch, bis der Riot vorbei ist. Hart, aber selbst verschuldet – beim Spielen beobachten.
  - Wer Personal mitzieht: kein Riot, ~50.000 €/Min. nach 2 Std., 5 Blöcke. Danach wird der nächste Block (640.000 €) zum langen Sparziel.
  - „Bequemere Zellen“ war nach ~15 Min. ausgebaut → aufgeteilt in Betten (400/1.200 €), Regal (1.500 €), Fernseher (6.000 €).

---

## Etappe 3 des 3D-Umbaus: Verwaltungs- und Versorgungsflügel ✅ (lokal, noch nicht gepusht)

- **Verwaltungsflügel (Nordwesten):** Büro (Staatsvertrag), Wärterbüro (Wachen starten hier), Umkleide mit Abgabe-Tresen und Spinden, Krankenstation mit Arzt. Querflur dahinter, Schleuse zum Hauptflur.
- **Versorgungsflügel (Südwesten):** Wäscherei, Lager, Wasserwerk, Stromraum (Strom/Wasser sind hierher gezogen), eigene Schleuse.
- **Rückgabe** südlich der Aufnahme (statt des alten Wachraums): Schalter, Beutelregal, eigener Ausgang für Entlassene.
- **Funktionale Schleusen:** Figuren warten vor geschlossenen Gittertoren. Pro Schleuse ist immer nur ein Tor offen (nach kurzem Summer). Zu Essen, Duschen, Freizeit, Einschluss und bei Riots stehen die Tore der Zellenblöcke (bzw. des Hofs) offen, solange jemand in der Nähe ist; nachts zu. Wachen haben einen Schlüssel. Logik in `crowd.ts` (`updateGates`), Tore als `layout.gates`.
- **Ablauf Aufnahme:** Schalter → Schleuse → Hauptflur nach Norden → Schleuse → Abgabe, Umziehen (Zivil → Häftlingskleidung) → Krankencheck → zurück → Zelle. **Entlassung:** Zelle → Umkleide (Zivil an) → Rückgabe-Schalter → Ausgang.
- Türen: Feuertür (Polyfork `fire-door-set`) für Büros und Technik, Gitter-Schiebetür für Schleusen.

---

## Etappe 4 des 3D-Umbaus: Kantine, Küche, Hof, Bibliothek ✅ (lokal, noch nicht gepusht)

- **Küche + Kantine (Nordosten):** Die Küche (13 × 4) liegt nördlich vom Speisesaal (13 × 7). In der Wand dazwischen ist die Durchreiche (5 Ausgabe-Stücke), die Köche stehen in der Küche dahinter. Küche mit Herden und Abzugshaube, Arbeitstischen, Kühlschrank, Regalen, Geschirrwagen, Mülltrennung; Dienst-Tür zum Hauptflur. Zugang für Häftlinge über eine **Kantinen-Schleuse**, die zur Essenszeit offen steht.
- **Hof (Nordosten, 28 × 7):** Asphalt, nur **Maschendrahtzaun** (keine Betonwand mehr), Schleuse am Nordende des Hauptflurs (Freigang). Sitzbereich (Bänke, Mülleimer), Basketballfeld mit Linien und zwei Körben, Gym (Hantelbänke, Klimmzugstange, Trainingsschlitten, Ballwagen), zwei Flutlichttürme (nachts an), Einkaufswagen und Mülltonnen als Dreck. Als Ruine liegt Schutt herum.
- **Bibliothek (Westseite des Hauptflurs, zwischen Verwaltungsflügel und Aufnahme):** Offene Bücherregale an Nord- (und ab Stufe 2 West-)Wand, Lesetische mit Lampe, Büchern und Stühlen, Schleuse zum Hauptflur (offen in der Freizeit).
- Neue Raumart `kueche` (gehört zum Kantine-Upgrade, Köche-Panel). Neue Schleusen-Arten in `Gate.mass`: `essen`, `bib`.
- Teile aus den Polyfork-Kits einzeln herausgelöst (Kits nicht im Repo), Hof-Teile grau verwittert: siehe `assets/models/CREDITS.md`.
- Offen: Die freie Kiesfläche südlich des Hofs (neben der Kantine) ist ungenutzt – David entscheidet, ob dort etwas hinkommt (Hof erweitern, Besucherbereich, Lager).

