# Game Design Konzept: Browser Prison Tycoon

Dieses Dokument beschreibt die grundlegenden Mechaniken von (Idle-)Tycoon-Spielen nach dem Vorbild von *Prison Empire Tycoon* und überträgt diese auf ein modernes **Browsergame-Konzept**.

---

## 1. Grundlagen von (Idle-)Tycoon-Spielen

Tycoon-Spiele im Stil von Codigames kombinieren klassische Wirtschaftssimulationen mit **Idle- (Leerlauf-) und Incremental-Mechaniken**. Das Ziel ist es, ein kleines Unternehmen durch Reinvestition von Gewinnen zu einem riesigen Imperium auszubauen.

### Der Core-Gameplay-Loop
1. **Kapital generieren:** Ein Grundprozess erzeugt kontinuierlich Geld (z. B. staatliche Zuschüsse für verwahrte Häftlinge).
2. **Investieren & Upgraden:** Das verdiente Geld wird in neue Räume, bessere Ausstattung oder mehr Personal gesteckt.
3. **Effizienz steigern:** Durch Upgrades steigen die Einnahmen pro Minute (Income/Min) und die Kapazitäten.
4. **Engpässe (Bottlenecks) lösen:** Mehr Kunden/Häftlinge führen zu Überlastung in anderen Bereichen (z. B. zu wenig Essen oder zu wenig Wachen), was neue Investitionen erfordert.
5. **Expansion / Prestige:** Ist ein Standort maximal ausgebaut, wechselt der Spieler zum nächsten, größeren Standort (Soft-Reset mit permanenten Boni).

### Typische Mechaniken
* **Exponentielles Wachstum:** Kosten für Upgrades steigen exponentiell (z. B. $\text{Kosten} = \text{Basis} \times 1.15^{\text{Level}}$), während die Einnahmen ebenfalls stark skalieren.
* **Offline-Fortschritt:** Da das Spiel im Browser läuft, sollte es auch weiterlaufen, wenn der Tab geschlossen ist (berechnet über Zeitstempel beim erneuten Login).
* **Automatisierung:** Anfangs klickt der Spieler vielleicht selbst (z. B. Häftlinge einchecken), später übernehmen angestellte Manager oder Personal diese Aufgaben vollautomatisch.
* **Karten- / Sammelsystem:** Spezielle Charaktere oder Boni (z. B. ein erfahrener Gefängnisdirektor), die dauerhafte Multiplikatoren bieten.

---

## 2. Deep Dive: Das "Prison Tycoon" Setting

Das Gefängnis-Thema bietet im Vergleich zu einem Supermarkt- oder Freizeitpark-Tycoon eine spannende Besonderheit: **Konflikt- und Risikomanagement**. Die "Kunden" wollen nicht freiwillig dort sein.

### Die Balance: Profit vs. Sicherheit vs. Rehabilitation
Der Spieler muss ständig drei Faktoren im Gleichgewicht halten:
1. **Einnahmen (Profit):** Geld kommt durch den Einzug neuer Häftlinge und deren tägliche Verpflegungspauschale durch den Staat sowie durch erfolgreiche Resozialisierung (Entlassungs-Boni).
2. **Sicherheit (Security):** Verhindert Ausbrüche und Schlägereien. Wird durch Wachen, Kameras, Metalldetektoren und Sicherheitsstufen bestimmt.
3. **Bedürfnisse (Rehabilitation):** Häftlinge sind keine reinen Geldmaschinen, sondern haben Bedürfnisse. Werden diese ignoriert, steigt das **Stress-Level**.

### Häftlings-Bedürfnisse & Konsequenzen
Jeder Häftling hat Statuswerte, die durch Räume im Gefängnis befriedigt werden müssen:
* **Schlaf / Ruhe:** Zellen (Betten, Matratzen, Toiletten, Waschbecken).
* **Hunger:** Kantine (Essensausgabe, Tische, Qualität der Zutaten).
* **Hygiene:** Duschräume (Duschköpfe, Warmwasserboiler).
* **Freizeit / Fitness:** Gefängnishof (Hantelbänke, Basketballkörbe, Telefone).
* **Gesundheit:** Krankenstation (Betten, Medikamente).

> **Die Konsequenz (Riot-Mechanik):** Sinkt die Zufriedenheit zu stark, brechen **Aufstände (Riots)** aus. Häftlinge zerstören Inventar, verletzen Personal und legen den Betrieb lahm. Das kostet viel Geld für Reparaturen und stoppt die Einnahmen, bis Wachen die Situation unter Kontrolle bringen.

### Sicherheitsstufen (Progression)
Das Spiel gliedert sich in verschiedene Gefängnisse, die nacheinander freigeschaltet werden:
1. **Low-Security (Niedrige Sicherheitsstufe):** Kleinkriminelle, geringe Ausbruchsgefahr, Fokus auf schnelle Resozialisierung und Basis-Aufbau.
2. **Medium-Security (Mittlere Sicherheitsstufe):** Längere Haftstrafen, höhere Anforderungen an die Kantine und Freizeit, erste Bandenbildungen.
3. **Maximum-Security (Hochsicherheitstrakt):** Schwerverbrecher, extreme Gewaltbereitschaft, Einzelhaftzellen (Solitary Confinement), schwer bewaffnete Wachen und hohe staatliche Kopfgelder.

### Personal-Management
Personal kostet laufend Gehalt (Unterhaltskosten), ist aber zwingend notwendig:
* **Wärter (Guards):** Patrouillieren, eskortieren Häftlinge und schlagen Aufstände nieder.
* **Köche (Cooks):** Bereiten Mahlzeiten in der Küche zu.
* **Hausmeister (Janitors):** Putzen Zellen und reparieren beschädigte Objekte.
* **Ärzte (Doctors):** Heilen verletzte oder kranke Insassen.
* **Bauarbeiter (Builders):** Werden benötigt, um neue Zellenblöcke oder Upgrades physisch zu errichten (Bauzeit-Mechanik).

---

## 3. Anpassung für den Browser (Web-Spezifika)

Ein Mobile-Game wie *Prison Empire Tycoon* ist auf kurze Sessions (2–5 Minuten) ausgelegt. Im Browser spielen Nutzer oft länger oder lassen das Spiel im Hintergrund auf einem zweiten Monitor laufen.

### Unterschiede & Chancen im Browser
* **Größerer Bildschirm (UI/UX):** Im Browser hat man viel Platz. Statt verschachtelter Mobile-Menüs kannst du ein übersichtliches **Dashboard** bauen (z. B. permanente Leiste für Finanzen, Stress-Barometer der Insassen und Schnellzugriff auf Personal).
* **Tiefere Simulation statt reines "Idle":** Browser-Spieler schätzen oft etwas mehr strategische Tiefe. Du könntest einen **Tagesablauf-Planer (Regime)** einbauen (z. B. Festlegen, wann Essenszeit, Hofgang oder Einschluss ist – ähnlich wie bei *Prison Architect*, nur zugänglicher).
* **Kein "Pay-to-Win"-Zwang:** Mobile-Games finanzieren sich über aggressive Werbung und Mikrotransaktionen (Wartezeiten überspringen). Im Browser kannst du auf ein faires Modell setzen (z. B. kosmetische Anpassungen, einmaliger Kauf oder freiwillige Supporter-Boni) und dafür die Bauzeiten spielerfreundlicher gestalten.
* **Community & Ranglisten:** Browsergames profitieren stark von Multiplayer-Elementen. Eine globale Rangliste ("Sicherstes Gefängnis", "Meiste resozialisierte Häftlinge") oder ein Handelssystem (z. B. Gefängnis-Werkstätten produzieren Waren, die an andere Spieler verkauft werden) sorgt für Langzeitmotivation.

---

## 4. Technische Umsetzung (Tech-Stack Empfehlung)

Für ein solches Browsergame bieten sich moderne Web-Technologien an, je nachdem, ob du 2D- oder 3D-Grafik bevorzugst:

* **Frontend / UI (Menüs, Dashboards, Statistiken):** 
  * **React** oder **Vue.js** (ideal für komplexe UI-Elemente, Upgrade-Listen und Echtzeit-Updates der Geldwerte).
* **Spielwelt / Rendering (Die wuselnden Häftlinge & das Gefängnis):**
  * **2D / Isometrisch (Empfohlen für den Start):** **PixiJS** oder **Phaser.js**. Performant, leicht zu erlernen und perfekt für Wuselfaktor-Grafiken.
  * **3D (Wie das Original von Codigames):** **Three.js** oder **Babylon.js** (erfordert jedoch 3D-Modelle und Animationen).
* **Backend & Speicherung:**
  * **Node.js** + **PostgreSQL / MongoDB** (wichtig, um Spielstände sicher zu speichern, Betrug bei den Geldwerten zu verhindern und den Offline-Fortschritt serverseitig zu berechnen).