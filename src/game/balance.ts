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

  /** Wie viele Häftlinge pro Minute ankommen (ohne Upgrade) */
  aufnahmeProMinute: 4,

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
   * NUR DARSTELLUNG: Wann die Männchen in die Kantine gehen und wann Nachtruhe ist (Spielstunden).
   * Die Rechnung oben verteilt das Essen gleichmäßig über den Tag.
   */
  essenszeiten: [7, 12, 18],
  /** Duschzeit morgens (Spielstunde) und Dauer in Stunden */
  duschzeit: 6,
  duschDauerStunden: 1,
  essensDauerStunden: 1.5,
  nachtruhe: { von: 22, bis: 6 },

  upgrades: {
    zellen: {
      name: 'Zelle bauen',
      beschreibung: 'Mehr Betten – mehr Häftlinge – mehr Pauschale.',
      basisKosten: 20,
      kostenFaktor: 1.15,
      /** Betten pro Level */
      wirkung: 2,
    },
    aufnahme: {
      name: 'Aufnahmeschalter',
      beschreibung: 'Neue Häftlinge werden schneller eingecheckt.',
      basisKosten: 60,
      kostenFaktor: 1.25,
      /** +X × Grundtempo pro Level (0.5 = +50 %) */
      wirkung: 0.5,
    },
    block: {
      name: 'Neuer Zellenblock',
      beschreibung: 'Ein weiterer Block mit Platz für 12 Zellen und eigenen Duschen.',
      basisKosten: 2500,
      kostenFaktor: 4,
      /** Blöcke pro Level */
      wirkung: 1,
    },
    duschen: {
      name: 'Duschen ausbauen',
      beschreibung: 'Ein Duschplatz mehr – in jedem Block.',
      basisKosten: 80,
      kostenFaktor: 1.35,
      /** + Duschplätze pro Block und Level */
      wirkung: 1,
    },
    generator: {
      name: 'Generator ausbauen',
      beschreibung: 'Ein weiterer Generator im Stromraum: mehr Strom für Licht, Pumpen und neue Blöcke.',
      basisKosten: 200,
      kostenFaktor: 1.4,
      /** + kW pro Level */
      wirkung: 6,
    },
    pumpe: {
      name: 'Pumpen ausbauen',
      beschreibung: 'Eine weitere Pumpe samt Tank im Wasserwerk. Pumpen brauchen selbst Strom.',
      basisKosten: 150,
      kostenFaktor: 1.35,
      /** + Wasser-Einheiten/Min. pro Level */
      wirkung: 8,
    },
    komfort: {
      name: 'Bessere Betten',
      beschreibung: 'Erst dickere Matratzen, dann Wolldecken – in allen Zellen. Gut geschlafen = weniger Stress.',
      basisKosten: 400,
      kostenFaktor: 3,
      /** − Punkte Schlafmangel pro Level */
      wirkung: 20,
      /** Höchste Stufe */
      maxStufe: 2,
    },
    regal: {
      name: 'Regal',
      beschreibung: 'Ein Regal mit Büchern in jeder Zelle. Macht zufriedener.',
      basisKosten: 1500,
      kostenFaktor: 1,
      /** + Punkte Zufriedenheit */
      wirkung: 40,
      maxStufe: 1,
    },
    fernseher: {
      name: 'Fernseher',
      beschreibung: 'Ein kleiner Fernseher aufs Regal, in jeder Zelle. Macht deutlich zufriedener.',
      basisKosten: 6000,
      kostenFaktor: 1,
      /** + Punkte Zufriedenheit */
      wirkung: 60,
      maxStufe: 1,
      /** Steht auf dem Regal */
      braucht: 'regal',
    },
    ausruestung: {
      name: 'Schutzausrüstung',
      beschreibung: 'Weste, Helm, Schild: Die Wachen beenden Riots schneller, die Reparatur wird billiger.',
      basisKosten: 800,
      kostenFaktor: 3,
      wirkung: 1,
      maxStufe: 3,
    },
    kantine: {
      name: 'Kantine ausbauen',
      beschreibung: 'Mehr Tische, mehr Ausgabe: mehr Portionen pro Minute (Köche braucht es trotzdem).',
      basisKosten: 120,
      kostenFaktor: 1.3,
      /** + Portionen pro Minute pro Level */
      wirkung: 2,
    },
    vertrag: {
      name: 'Staatsvertrag',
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
