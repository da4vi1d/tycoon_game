/**
 * BALANCING – alle Spielwerte an einem Ort.
 *
 * Hier darfst (und sollst) du rumschrauben. Wert ändern, speichern,
 * im Browser neu laden, fühlen ob es besser ist. Erster Entwurf, nichts davon ist heilig.
 *
 * Kostenformel für alle Upgrades:  Kosten = basisKosten × kostenFaktor ^ Level
 */

export const BALANCE = {
  /** Startkapital in € */
  startGeld: 50,

  /** Betten, die schon vor dem ersten Zellen-Upgrade da sind */
  startBetten: 4,

  /** Staatliche Pauschale pro Häftling, in € pro Sekunde */
  pauschaleProHaeftling: 1,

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
   * Personal mit laufendem Gehalt. Kommt ab Schritt 3b (Köche, später Wachen).
   * Ist die Kasse leer, STREIKT das Personal: es arbeitet nicht, kriegt aber auch
   * kein Gehalt. Keine Schulden, kein Nachzahlen.
   * Eintrag-Muster:  koch: { name: 'Koch', gehaltProMinute: 30 },
   */
  personal: {} as Record<string, { name: string; gehaltProMinute: number }>,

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
