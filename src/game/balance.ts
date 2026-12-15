/**
 * BALANCING – alle Spielwerte an einem Ort.
 *
 * Hier darfst (und sollst) du rumschrauben. Wert ändern, speichern,
 * im Browser neu laden, fühlen ob es besser ist. Erster Entwurf, nichts davon ist heilig.
 *
 * Kostenformel für alle Upgrades:  Kosten = basisKosten × kostenFaktor ^ Level
 */

export type StaffId = 'koch' | 'wache';

export interface StaffDef {
  name: string;
  /** Mehrzahl für Überschriften („Köche“) */
  mehrzahl: string;
  beschreibung: string;
  /** € pro Minute und Kopf */
  gehaltProMinute: number;
  /** € einmalig beim Einstellen */
  einstellKosten: number;
}

export const BALANCE = {
  /** Startkapital in € */
  startGeld: 50,

  /** Betten, die schon vor dem ersten Zellen-Upgrade da sind */
  startBetten: 4,

  /** Staatliche Pauschale pro Häftling, in € pro Sekunde */
  pauschaleProHaeftling: 1,

  /**
   * Betten pro Zellenblock (12 Zellen à 2 Betten). Ist der Block voll, muss erst ein neuer
   * Block gebaut werden, bevor es wieder Zellen gibt. Jeder Block hat eigene Duschen.
   */
  bettenProBlock: 24,

  /**
   * Aufnahme: So lange braucht ein Schalter pro Häftling (Sekunden, ohne Computer).
   * Am Anfang gibt es einen Schalter: 60 s pro Häftling = 1 Häftling pro Minute.
   * Weitere Schalter kommen über das Upgrade „Schalter“, die Computer machen jeden Schalter schneller.
   */
  aufnahmeSekunden: 60,

  /**
   * Haftdauer: jeder Häftling bekommt bei der Aufnahme eine eigene, zufällige Strafe zwischen diesen
   * beiden Werten (in Spieltagen, 1 Spieltag = tagInMinuten). Danach wird er entlassen,
   * sein Bett wird frei und er bringt keine Pauschale mehr.
   */
  haftTageMin: 3,
  haftTageMax: 9,

  /** Wie lange Offline-Fortschritt maximal zählt (Stunden) */
  offlineMaxStunden: 12,

  /** Ab wie vielen Sekunden Abwesenheit die Rückkehr-Meldung kommt */
  rueckkehrMeldungAbSekunden: 60,

  /** Spieluhr: So viele echte Minuten dauert ein Spieltag (24 Spielstunden). 12 → 1 Spielstunde = 30 Sek. */
  tagInMinuten: 12,

  /** Uhrzeit (Spielstunde 0–24), mit der ein neues Spiel beginnt */
  startUhrzeit: 8,

  /** Die Uhr in der Leiste springt in Schritten von so vielen Spielminuten (ruhiger als jede Minute) */
  uhrSchrittMinuten: 10,

  /**
   * Personal mit laufendem Gehalt. Einstellen kostet einmalig, danach läuft das Gehalt.
   * Ist die Kasse leer, STREIKT das Personal: es arbeitet nicht, kriegt aber auch
   * kein Gehalt. Keine Schulden, kein Nachzahlen.
   */
  personal: {
    koch: {
      name: 'Cook',
      mehrzahl: 'Cooks',
      beschreibung: 'Cooks in the canteen. Without cooks, there is nothing to eat.',
      gehaltProMinute: 60,
      einstellKosten: 100,
    },
    wache: {
      name: 'Guard',
      mehrzahl: 'Guards',
      beschreibung: 'Patrols, calms unrest and ends riots faster.',
      gehaltProMinute: 90,
      einstellKosten: 200,
    },
  } as Record<StaffId, StaffDef>,

  /** Personal, mit dem ein neues Spiel startet (auch alte Spielstände bekommen es) */
  startPersonal: { koch: 1, wache: 0 } as Record<StaffId, number>,

  // ---------- Unruhe & Riot ----------

  /** Ab diesem Stress (%) füllt sich die Unruhe; darunter baut sie sich ab */
  riotSchwelle: 50,

  /** Unruhe-Punkte pro Minute je Stress-Punkt über der Schwelle (60 % Stress → 10 Punkte drüber → 10/Min.) */
  unruheProStresspunktProMinute: 1,

  /** So schnell baut sich Unruhe unter der Schwelle ab (Punkte pro Minute) */
  unruheAbbauProMinute: 10,

  /** Eine Wache hat so viele Häftlinge im Blick. „Voll bewacht“ = genug Wachen für alle */
  haeftlingeProWache: 12,

  /** Voll bewacht bremst die Unruhe um diesen Anteil (0.75 = steigt nur noch ein Viertel so schnell) */
  wachenBremse: 0.75,

  /** So lange dauert ein Riot ohne Wachen (echte Minuten). Voll bewacht: um `wachenRiotKuerzung` kürzer */
  riotDauerMinuten: 20,
  wachenRiotKuerzung: 0.8,

  /**
   * Schutzausrüstung der Wachen (Upgrade „Schutzausrüstung“, 3 Stufen: Weste, Helm, Schild):
   * Je Stufe kürzt sie Riots bei voller Bewachung zusätzlich um diesen Anteil …
   */
  ausruestungRiotKuerzung: 0.04,
  /** … und macht die Reparatur um diesen Anteil billiger (3 Stufen × 0.2 = 60 % billiger) */
  ausruestungReparaturRabatt: 0.2,

  /** Reparatur nach einem Riot: so viele Minuten der normalen Einnahmen */
  reparaturMinutenEinnahmen: 5,

  /** Nach einem Riot ist erst mal Ruhe: so viele Minuten lang ist der Stress um so viele Punkte niedriger */
  ruheNachRiotMinuten: 10,
  ruheStressSenkung: 20,

  /** Abwesenheit (ab so vielen Sekunden am Stück): höchstens 1 Riot, nichts geht dauerhaft kaputt */
  abwesendAbSekunden: 300,
  maxRiotsAbwesend: 1,

  // ---------- Bedürfnisse & Stress ----------

  /** Wie viele Mahlzeiten ein Häftling pro Spieltag braucht */
  mahlzeitenProTag: 3,

  /** So viele Portionen pro Minute schafft ein Koch */
  kochPortionenProMinute: 4,

  /** So viele Portionen pro Minute schafft die Kantine ohne Ausbau (Platz an Tischen und Ausgabe) */
  kantineBasisPortionenProMinute: 3,

  /** Wie oft ein Häftling pro Spieltag duschen muss */
  duschenProTag: 1,

  /** Duschplätze pro Block ohne Ausbau */
  duschPlaetzeBasis: 2,

  /** So viele Häftlinge schafft ein Duschplatz pro Minute */
  duschgaengeProPlatzProMinute: 0.6,

  /**
   * Wie schnell der Hunger seinem Zielwert folgt (Punkte pro Minute).
   * Zielwert = fehlender Anteil an Essen: 30 % zu wenig Portionen → Hunger läuft auf 30.
   */
  hungerTempoProMinute: 25,

  /** Dasselbe für Dreck (fehlende Duschen) – Dreck sammelt sich langsamer als Hunger */
  dreckTempoProMinute: 15,

  /**
   * Wie stark jedes Bedürfnis in den Stress eingeht (Summe = 1).
   * Hunger 100, Rest 0 → Stress 50.
   */
  stressGewichte: { hunger: 0.5, dreck: 0.3, schlaf: 0.2 },

  /**
   * Schlafmangel 0–100 durch unbequeme Zellen. Ohne Ausbau liegen alle auf blankem Metall-Hochbett.
   * Jede Stufe „Bessere Betten“ zieht `upgrades.komfort.wirkung` ab (nie unter 0).
   */
  schlafMangelBasis: 40,

  /**
   * Stress-Punkte obendrauf, wenn gar keine Wache da ist (halb bewacht = halb so viel).
   * Unbewachte Häftlinge werden nervös – ohne Wachen kürzt der Staat also immer etwas.
   * Lohnt sich ab etwa 12 Häftlingen. 0 = Wachen nur gegen Riots.
   */
  stressUnbewacht: 25,

  /**
   * Zufriedenheit 0–100 kommt aus der Zellen-Ausstattung (Regal, Fernseher – je `wirkung` Punkte).
   * Sie zieht Stress ab: 100 % Zufriedenheit × 0.2 = 20 Punkte weniger Stress.
   */
  zufriedenheitGegenStress: 0.2,

  /**
   * Bei 100 % Stress kürzt der Staat die Pauschale um diesen Anteil (0.5 = halbe Pauschale).
   * 0 = Stress kostet (noch) nichts. Riots kommen später dazu.
   */
  stressPauschaleAbzug: 0.5,

  // ---------- Strom & Wasser ----------
  // Strom treibt auch die Pumpen: Ohne Strom gibt es kein Wasser. Beides ist HART:
  // Reicht die Leistung nicht, fällt das ganze System aus (kein halbes Wasser).
  // Einheiten: Strom in kW, Wasser in Einheiten pro Minute.

  /** Strom, den der Generator ohne Ausbau liefert (kW) */
  stromBasis: 8,
  /** Grundverbrauch: Licht, Türen, Wachraum (kW) */
  stromGrund: 2,
  /** Verbrauch je Zellenblock (kW) */
  stromProBlock: 3,
  /** Verbrauch je Häftling (kW): Licht, Fernseher, Lüftung */
  stromProHaeftling: 0.1,
  /** Die Pumpen selbst: Strom ohne Ausbau und je Ausbaustufe (kW) */
  stromPumpeBasis: 1,
  stromProPumpenStufe: 1.5,

  /** Wasser, das die Pumpen ohne Ausbau fördern (Einheiten/Min.) */
  wasserBasis: 10,
  /** Bedarf je Häftling (Einheiten/Min.): Duschen, Klo, Küche */
  wasserProHaeftling: 0.5,
  /** Ohne Wasser läuft die Küche nur noch mit diesem Anteil (0.5 = halbe Portionen). Duschen fallen ganz aus */
  wasserKuecheAnteil: 0.5,

  /** Zusätzlicher Stress bei Stromausfall (Dunkelheit, Türen, Panik) */
  stressStromausfall: 15,

  /**
   * Betriebskosten, laufend wie Gehälter: Preis je kW bzw. je Wasser-Einheit und Minute.
   * Kann die Kasse die Rechnung nicht zahlen, wird der Strom abgestellt.
   */
  stromPreisProMinute: 2,
  wasserPreisProMinute: 1,

  /** Ab dieser Auslastung (0–1) warnt das Versorgungs-Menü, dass es knapp wird */
  versorgungWarnung: 0.85,

  /**
   * TAGESABLAUF (Spielstunden 0–24, 1 Stunde = 30 Sek. echte Zeit). Die Phasen sagen den Männchen, wo sie sein dürfen,
   * und welche Türen offen sind. Reine Darstellung: Hunger, Dreck usw. rechnen weiter gleichmäßig über den Tag.
   * `von` bis `bis` (bis ist exklusiv); die Nacht läuft über Mitternacht (22 → 6).
   * Phasen: nachtruhe · wecken (Zählappell) · essen · einschluss · duschen · freizeit (Hof, Bibliothek, Zelle) ·
   * freizeitInnen (nur Bibliothek/Gang, Hof zu). Es muss genau `mahlzeitenProTag` Mal „essen“ geben (Test).
   */
  tagesplan: [
    { von: 22, bis: 6, phase: 'nachtruhe' },
    { von: 6, bis: 7, phase: 'wecken' },
    { von: 7, bis: 8, phase: 'essen' },
    { von: 8, bis: 10, phase: 'einschluss' },
    { von: 10, bis: 11, phase: 'duschen' },
    { von: 11, bis: 12, phase: 'einschluss' },
    { von: 12, bis: 13, phase: 'essen' },
    { von: 13, bis: 16, phase: 'freizeit' },
    { von: 16, bis: 18, phase: 'einschluss' },
    { von: 18, bis: 19, phase: 'essen' },
    { von: 19, bis: 20, phase: 'freizeitInnen' },
    { von: 20, bis: 22, phase: 'einschluss' },
  ] as { von: number; bis: number; phase: 'nachtruhe' | 'wecken' | 'essen' | 'einschluss' | 'duschen' | 'freizeit' | 'freizeitInnen' }[],

  // ---------- Hof, Bibliothek, Freizeit ----------

  /**
   * Freizeit-Wirkung je Stufe (wirkt über den ganzen Tag gleichmäßig, nicht nur in der Freizeit):
   * `stress` = so viele Stress-Punkte weniger, `zufrieden` = so viele Punkte Zufriedenheit mehr
   * (Zufriedenheit zieht noch einmal Stress ab, siehe zufriedenheitGegenStress).
   */
  freizeit: {
    hof: { stress: 5, zufrieden: 0 },
    basketball: { stress: 8, zufrieden: 20 },
    gym: { stress: 15, zufrieden: 0 },
    bibliothek: { stress: 3, zufrieden: 30 },
  },

  /** Gym: stärkere Häftlinge – Riots dauern um diesen Anteil länger (0.25 = +25 %) */
  gymRiotAufschlag: 0.25,

  /** Mit Hof braucht es mehr Wachen: so viel Anteil mehr Wachen pro Häftling nötig (0.25 = +25 %) */
  hofWachenAufschlag: 0.25,

  /**
   * Zustand der Räume (nur Optik): „ranzig“ (0) bis „top“ (3). Jede Zahl ist eine Schwelle der Ausbaustufe des Raums:
   * [2, 6, 12] = ab Stufe 2 Zustand 1, ab Stufe 6 Zustand 2, ab Stufe 12 Zustand 3.
   * Zellen zählen Betten + Regal + Fernseher zusammen, Fluren gilt der Zustand der Zellen.
   */
  zustandSchwellen: {
    zelle: [1, 2, 4],
    kantine: [2, 6, 12],
    duschen: [2, 5, 9],
    strom: [1, 3, 5],
    wasser: [1, 3, 5],
    aufnahme: [2, 5, 9],
    verwaltung: [2, 5, 9],
    wachraum: [1, 2, 3],
    hof: [1, 2, 3],
    bibliothek: [1, 2, 2],
  } as Record<string, number[]>,

  upgrades: {
    zellen: {
      name: 'Cell',
      beschreibung: 'More beds, more prisoners, more state payments.',
      basisKosten: 20,
      kostenFaktor: 1.15,
      /** Betten pro Level */
      wirkung: 2,
    },
    aufnahme: {
      name: 'Counter',
      beschreibung: 'Another counter in intake: clerks work in parallel.',
      basisKosten: 400,
      kostenFaktor: 3,
      /** Stufe 1 = 2 Schalter, 2 = 3, 3 = 4 (mehr passen nicht in die Halle) */
      maxStufe: 3,
    },
    computer: {
      name: 'Computers',
      beschreibung: 'Computers at the counters: every counter processes faster.',
      basisKosten: 250,
      kostenFaktor: 1.9,
      /** +X × Grundtempo pro Level (0.25 = +25 % schneller) */
      wirkung: 0.25,
      maxStufe: 4,
    },
    block: {
      name: 'Block',
      beschreibung: 'Another block with room for 12 cells and its own showers.',
      basisKosten: 2500,
      kostenFaktor: 4,
      /** Blöcke pro Level */
      wirkung: 1,
    },
    duschen: {
      name: 'Showers',
      beschreibung: 'One more shower stall in every block.',
      basisKosten: 80,
      kostenFaktor: 1.35,
      /** + Duschplätze pro Block und Level */
      wirkung: 1,
    },
    generator: {
      name: 'Power',
      beschreibung: 'Another generator in the power room: more electricity for lights, pumps and new blocks.',
      basisKosten: 200,
      kostenFaktor: 1.4,
      /** + kW pro Level */
      wirkung: 6,
    },
    pumpe: {
      name: 'Water',
      beschreibung: 'Another pump and tank at the waterworks. Pumps need power themselves.',
      basisKosten: 150,
      kostenFaktor: 1.35,
      /** + Wasser-Einheiten/Min. pro Level */
      wirkung: 8,
    },
    komfort: {
      name: 'Beds',
      beschreibung: 'Thicker mattresses first, then wool blankets, in all cells. Good sleep means less stress.',
      basisKosten: 400,
      kostenFaktor: 3,
      /** − Punkte Schlafmangel pro Level */
      wirkung: 20,
      /** Höchste Stufe */
      maxStufe: 2,
    },
    regal: {
      name: 'Shelf',
      beschreibung: 'A shelf with books in every cell. Makes prisoners happier.',
      basisKosten: 1500,
      kostenFaktor: 1,
      /** + Punkte Zufriedenheit */
      wirkung: 40,
      maxStufe: 1,
    },
    fernseher: {
      name: 'TV',
      beschreibung: 'A small TV on the shelf in every cell. Makes prisoners much happier.',
      basisKosten: 6000,
      kostenFaktor: 1,
      /** + Punkte Zufriedenheit */
      wirkung: 60,
      maxStufe: 1,
      /** Steht auf dem Regal */
      braucht: 'regal',
    },
    ausruestung: {
      name: 'Gear',
      beschreibung: 'Vest, helmet, shield: guards end riots faster and repairs get cheaper.',
      basisKosten: 800,
      kostenFaktor: 3,
      wirkung: 1,
      maxStufe: 3,
    },
    kantine: {
      name: 'Kitchen',
      beschreibung: 'More tables, more serving: more meals per minute (you still need cooks).',
      basisKosten: 120,
      kostenFaktor: 1.3,
      /** + Portionen pro Minute pro Level */
      wirkung: 2,
    },
    hof: {
      name: 'Yard',
      beschreibung: 'Renovate the yard: outdoor seating. Prisoners are calmer outside. Needs more guards.',
      basisKosten: 3000,
      kostenFaktor: 1,
      wirkung: 1,
      maxStufe: 1,
    },
    basketball: {
      name: 'Basketball',
      beschreibung: 'Basketball court in the yard: less stress, happier prisoners.',
      basisKosten: 6000,
      kostenFaktor: 1,
      wirkung: 1,
      maxStufe: 1,
      braucht: 'hof',
    },
    gym: {
      name: 'Gym',
      beschreibung: 'Weights and a pull-up bar: removes the most stress, but stronger prisoners make riots last longer.',
      basisKosten: 10000,
      kostenFaktor: 1,
      wirkung: 1,
      maxStufe: 1,
      braucht: 'hof',
    },
    bibliothek: {
      name: 'Library',
      beschreibung: 'Renovate the library (level 2: more books). Keeps prisoners content and works in the evening too.',
      basisKosten: 4000,
      kostenFaktor: 3,
      wirkung: 1,
      maxStufe: 2,
    },
    vertrag: {
      name: 'Contract',
      beschreibung: 'Better terms: a higher payment per prisoner.',
      basisKosten: 150,
      kostenFaktor: 1.35,
      /** +X × Grundpauschale pro Level (0.25 = +25 %) */
      wirkung: 0.25,
    },
  },
} as const;

export type UpgradeId = keyof typeof BALANCE.upgrades;
export const UPGRADE_IDS = Object.keys(BALANCE.upgrades) as UpgradeId[];
export const STAFF_IDS = Object.keys(BALANCE.personal) as StaffId[];
