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
      name: 'Koch',
      mehrzahl: 'Köche',
      beschreibung: 'Kocht in der Kantine. Ohne Köche gibt es nichts zu essen.',
      gehaltProMinute: 60,
      einstellKosten: 100,
    },
    wache: {
      name: 'Wache',
      mehrzahl: 'Wachen',
      beschreibung: 'Patrouilliert, bremst die Unruhe und beendet Riots schneller.',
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

  /** So viele Duschgänge pro Minute schafft ein Duschplatz je Ausbaustufe (3 Duschen × Stufe 3 = 9 Punkte je Block) */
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
   * Die Betten der Zellen (Durchschnitt aller Zellen) ziehen `zellenObjekte.bett.wirkung` je Stufe ab (nie unter 0).
   */
  schlafMangelBasis: 40,

  /**
   * Stress-Punkte obendrauf, wenn gar keine Wache da ist (halb bewacht = halb so viel).
   * Unbewachte Häftlinge werden nervös – ohne Wachen kürzt der Staat also immer etwas.
   * Lohnt sich ab etwa 12 Häftlingen. 0 = Wachen nur gegen Riots.
   */
  stressUnbewacht: 25,

  /**
   * Zufriedenheit 0–100 kommt aus der Zellen-Ausstattung (Regal, Fernseher – je `wirkung` Punkte, Durchschnitt aller Zellen).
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
   * Zellen zählen Betten + Regal + Fernseher (Durchschnitt je Zelle) zusammen, Fluren gilt der Zustand der Zellen. Duschräume: Summe der Stufen aller Objekte je Block ÷ 3.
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

  // ---------- Gefängnis-Bewertung (Sterne) ----------
  bewertung: {
    /** Wie stark jeder Teil zählt (zusammen 1). Alles wird auf 0–100 gebracht, daraus ergeben sich 1–5 Sterne. */
    gewichte: { zufrieden: 0.25, sauber: 0.2, essen: 0.2, sicherheit: 0.2, ausstattung: 0.15 },
    /** Pauschale: +/- so viel je Stern über oder unter 3 Sternen (0.04 → 5 Sterne = +8 %, 1 Stern = −8 %) */
    bonusProStern: 0.04,
    /** Für die Ausstattung zählen diese Räume (Zustand 0–3, siehe `zustandSchwellen`) */
    ausstattungRaeume: ['zelle', 'duschen', 'kantine'] as string[],
  },

  // ---------- Zufällige Ereignisse ----------
  ereignisse: {
    /** Erstes Ereignis frühestens nach so vielen Häftlingen (Anfangsschutz) */
    abHaeftlingen: 6,
    /** Abstand zwischen zwei Ereignissen in Sekunden (zufällig dazwischen) */
    abstandMin: 600,
    abstandMax: 1200,
    /** Inspektion: ab `inspektionSterne` Sterne gibt es eine Prämie, darunter eine Strafe (in Minuten der Pauschalen) */
    inspektionSterne: 3,
    inspektionPraemieMinuten: 4,
    inspektionStrafeMinuten: 2,
    /** Schmuggel: sind die Wachen nicht stark genug (Abdeckung unter `schmuggelAbdeckung`), steigt die Unruhe, sonst gibt es eine Prämie */
    schmuggelAbdeckung: 0.8,
    schmuggelUnruhe: 25,
    schmuggelPraemieMinuten: 2,
    /** Grippewelle: so lange (Sekunden) sinken die Einnahmen auf den Faktor */
    grippeDauer: 180,
    grippeFaktor: 0.75,
  },

  // ---------- Einzel-Upgrades: Zellen und Duschräume, mit Bauzeit ----------
  // Jede Zelle und jedes Objekt im Duschraum wird einzeln ausgebaut. Kosten und Dauer je Stufe stehen in den Listen
  // (erster Eintrag = Stufe 1, zweiter = Stufe 2 …). Dauer in Sekunden. Hier balancierst du.

  /** So viele Bauaufträge werden gleichzeitig gebaut, der Rest wartet in der Warteschlange (Geld ist dann schon bezahlt) */
  bauSlots: 3,

  /** Bauzeit für einen neuen Zellenblock in Sekunden (die Kosten stehen unter `upgrades.block`) */
  blockBauzeit: 120,

  /** Objekte in jeder Zelle */
  /** Jeder weitere Block macht alle Ausbauten darin um diesen Faktor teurer (Block A ×1, Block B ×1.8, Block C ×3.24 …) */
  kostenProBlock: 1.8,
  /** Alle Objekt-Kosten (Zellen und Duschräume) mit diesem Faktor malnehmen: der Hebel, um zu bestimmen, wie lange der Vollausbau dauert */
  kostenSkala: 20,
  /** Betten ab Stufe 3: + so viele Punkte Zufriedenheit je Stufe über 2 (Durchschnitt aller Zellen) */
  bettKomfort: 12,
  /** Unterhalt: so viel € pro Minute kostet jede ausgebaute Objektstufe (Betten, Regale, TVs, Duschen, Becken, Klos). Wird wie Strom und Wasser mitbezahlt. */
  unterhaltProStufeProMinute: 3,

  zellenObjekte: {
    bett: {
      name: 'Bett',
      kosten: [60, 180, 540, 1800, 6000],
      dauer: [30, 60, 100, 180, 300],
      /** − Punkte Schlafmangel pro Stufe (Durchschnitt aller Zellen). Mit 2 Stufen ist der Schlafmangel weg, Stufe 3 bis 5 bringen Zufriedenheit (`bettKomfort`) */
      wirkung: 20,
    },
    regal: {
      name: 'Regal',
      kosten: [200],
      dauer: [45],
      /** + Punkte Zufriedenheit (Durchschnitt aller Zellen) */
      wirkung: 40,
    },
    fernseher: {
      name: 'Fernseher',
      kosten: [800],
      dauer: [60],
      /** + Punkte Zufriedenheit (Durchschnitt aller Zellen); steht auf dem Regal, braucht es also zuerst */
      wirkung: 60,
    },
  },

  /** Objekte im Duschraum (je Block gibt es von jeder Sorte `duschraumAnzahl` Stück, Dusche und Klo bis Stufe 5, Waschbecken bis Stufe 3) */
  duschraumAnzahl: 3,
  duschraumObjekte: {
    dusche: {
      name: 'Dusche',
      kosten: [300, 900, 2700, 8100, 24300],
      dauer: [40, 60, 90, 150, 240],
    },
    waschbecken: {
      name: 'Waschbecken',
      kosten: [150, 450, 1350],
      dauer: [30, 45, 70],
      /** Anteil, um den ein Stufenpunkt den Duschbedarf senkt (wer sich die Hände wäscht, ist weniger dreckig). 0.04 × 9 Punkte = −36 % */
      wirkung: 0.04,
    },
    klo: {
      name: 'Klo',
      kosten: [150, 450, 1350, 4000, 12000],
      dauer: [30, 45, 70, 120, 200],
      /** − Stress-Punkte je Stufenpunkt (Durchschnitt der Blöcke) */
      wirkung: 0.5,
    },
  },
  /** Der erste Duschraum startet mit diesen Stufen (Block A: zwei Duschen auf Stufe 1, wie früher 2 Duschplätze) */
  duschraumStartErster: { dusche: [1, 1, 0], waschbecken: [0, 0, 0], klo: [0, 0, 0] },
  /** Jeder neue Block startet damit */
  duschraumStartNeu: { dusche: [1, 0, 0], waschbecken: [0, 0, 0], klo: [0, 0, 0] },

  /**
   * Kleine Aufträge (werden oben in der Leiste angezeigt, immer die ersten drei offenen).
   * Erledigt = Belohnung abholen, dann rückt der nächste nach. Reihenfolge = Reihenfolge der Liste.
   */
  auftraege: [
    { objekt: 'bett', stufe: 1, anzahl: 4, belohnung: 1500 },
    { objekt: 'klo', stufe: 1, anzahl: 3, belohnung: 2000 },
    { objekt: 'waschbecken', stufe: 1, anzahl: 3, belohnung: 2000 },
    { objekt: 'dusche', stufe: 2, anzahl: 3, belohnung: 5000 },
    { objekt: 'regal', stufe: 1, anzahl: 6, belohnung: 6000 },
    { objekt: 'klo', stufe: 3, anzahl: 3, belohnung: 15000 },
    { objekt: 'bett', stufe: 2, anzahl: 8, belohnung: 12000 },
    { objekt: 'fernseher', stufe: 1, anzahl: 6, belohnung: 25000 },
    { objekt: 'waschbecken', stufe: 3, anzahl: 3, belohnung: 15000 },
    { objekt: 'dusche', stufe: 3, anzahl: 3, belohnung: 30000 },
    { objekt: 'klo', stufe: 5, anzahl: 3, belohnung: 40000 },
    { objekt: 'bett', stufe: 5, anzahl: 6, belohnung: 120000 },
    { objekt: 'dusche', stufe: 5, anzahl: 3, belohnung: 250000 },
  ] as { objekt: string; stufe: number; anzahl: number; belohnung: number }[],

  upgrades: {
    zellen: {
      name: 'Zelle',
      beschreibung: 'Mehr Betten – mehr Häftlinge – mehr Pauschale.',
      basisKosten: 20,
      kostenFaktor: 1.15,
      /** Betten pro Level */
      wirkung: 2,
    },
    aufnahme: {
      name: 'Schalter',
      beschreibung: 'Ein weiterer Schalter in der Aufnahme: Verwaltungsangestellte arbeiten gleichzeitig.',
      basisKosten: 400,
      kostenFaktor: 3,
      /** Stufe 1 = 2 Schalter, 2 = 3, 3 = 4 (mehr passen nicht in die Halle) */
      maxStufe: 3,
    },
    computer: {
      name: 'Computer',
      beschreibung: 'Computer an den Schaltern: jeder Schalter fertigt schneller ab.',
      basisKosten: 250,
      kostenFaktor: 1.9,
      /** +X × Grundtempo pro Level (0.25 = +25 % schneller) */
      wirkung: 0.25,
      maxStufe: 4,
    },
    block: {
      name: 'Block',
      beschreibung: 'Ein weiterer Block mit Platz für 12 Zellen und eigenen Duschen.',
      basisKosten: 2500,
      kostenFaktor: 4,
      /** Blöcke pro Level */
      wirkung: 1,
    },
    generator: {
      name: 'Strom',
      beschreibung: 'Ein weiterer Generator im Stromraum: mehr Strom für Licht, Pumpen und neue Blöcke.',
      basisKosten: 200,
      kostenFaktor: 1.4,
      /** + kW pro Level */
      wirkung: 6,
    },
    pumpe: {
      name: 'Wasser',
      beschreibung: 'Eine weitere Pumpe samt Tank im Wasserwerk. Pumpen brauchen selbst Strom.',
      basisKosten: 150,
      kostenFaktor: 1.35,
      /** + Wasser-Einheiten/Min. pro Level */
      wirkung: 8,
    },
    ausruestung: {
      name: 'Schutz',
      beschreibung: 'Weste, Helm, Schild: Die Wachen beenden Riots schneller, die Reparatur wird billiger.',
      basisKosten: 800,
      kostenFaktor: 3,
      wirkung: 1,
      maxStufe: 3,
    },
    kantine: {
      name: 'Küche',
      beschreibung: 'Mehr Tische, mehr Ausgabe: mehr Portionen pro Minute (Köche braucht es trotzdem).',
      basisKosten: 120,
      kostenFaktor: 1.3,
      /** + Portionen pro Minute pro Level */
      wirkung: 2,
    },
    hof: {
      name: 'Hof',
      beschreibung: 'Den Hof renovieren: Sitzbereich im Freien. Häftlinge sind draußen ruhiger. Braucht mehr Wachen.',
      basisKosten: 3000,
      kostenFaktor: 1,
      wirkung: 1,
      maxStufe: 1,
    },
    basketball: {
      name: 'Basketball',
      beschreibung: 'Basketballplatz im Hof: weniger Stress, zufriedenere Häftlinge.',
      basisKosten: 6000,
      kostenFaktor: 1,
      wirkung: 1,
      maxStufe: 1,
      braucht: 'hof',
    },
    gym: {
      name: 'Gym',
      beschreibung: 'Hanteln und Klimmzugstange: baut den meisten Stress ab – aber stärkere Häftlinge machen Riots länger.',
      basisKosten: 10000,
      kostenFaktor: 1,
      wirkung: 1,
      maxStufe: 1,
      braucht: 'hof',
    },
    bibliothek: {
      name: 'Bibliothek',
      beschreibung: 'Bibliothek renovieren (Stufe 2: mehr Bücher). Macht zufrieden, auch abends nutzbar.',
      basisKosten: 4000,
      kostenFaktor: 3,
      wirkung: 1,
      maxStufe: 2,
    },
    vertrag: {
      name: 'Vertrag',
      beschreibung: 'Bessere Konditionen: höhere Pauschale pro Häftling.',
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
