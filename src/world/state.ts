/**
 * Schnittstelle zwischen Spiel und Welt: Was die Welt von der Simulation bekommt (`WorldState`) und
 * was sie zurückmeldet (`WorldHooks`). Die Welt liest nur und schreibt nie zurück.
 */
import type { Furnish, Room } from './layout';

export interface WorldHooks {
  /** Klick auf einen Raum (oder ins Leere → null) */
  onRoomClick(room: Room | null): void;
  /** Zeiger über einem Raum (null = keiner). x/y in CSS-Pixeln relativ zur Welt. */
  onHover?(room: Room | null, x: number, y: number): void;
}

export interface WorldState {
  /** Betten insgesamt (bestimmt die Zahl der Zellen) */
  beds: number;
  /** Häftlinge (ganze Zahl) */
  prisoners: number;
  /** Ausbaustufe der Kantine (bestimmt die Zahl der Tische) */
  kantineLevel: number;
  /** Angestellte Köche */
  cooks: number;
  /** Aufnahme: besetzte Schalter und Sekunden pro Häftling */
  counters?: number;
  serviceSeconds?: number;
  /** Hunger im Block 0–100 (so viel Prozent der Figuren zeigen die Hunger-Blase) */
  hunger: number;
  /** Dreck 0–100 (so viel Prozent zeigen die Dreck-Blase, wenn sie keinen Hunger zeigen) */
  dirt: number;
  /** Gebaute Zellenblöcke (je Block ein Gang mit Duschraum) */
  blocks: number;
  /** Duschplätze je Block (nur ohne `baths`; für Tests und Vorschau) */
  showerPlaces?: number;
  /** Stufe „Bequemere Zellen“ */
  /** Ausstattung der Zellen (für alle gleich; `cellUp` hat Vorrang) */
  furnish: Furnish;
  /** Ausbau jeder einzelnen Zelle */
  cellUp?: Furnish[];
  /** Ausbau der Duschräume je Block (Stufen von 3 Duschen, 3 Waschbecken, 3 Klos) */
  baths?: { dusche: number[]; waschbecken: number[]; klo: number[] }[];
  /** Sichtbare Generatoren (1 + Ausbaustufe) und Tanks/Pumpen (1 + Ausbaustufe) */
  generators: number;
  tanks: number;
  /** Duschzeit */
  shower: boolean;
  /** Riot läuft */
  riot: boolean;
  /** Angestellte Wachen */
  guards: number;
  /** Stufe der Schutzausrüstung der Wachen (0–3) */
  guardGear: number;
  /** Essenszeit (und die Kantine gibt etwas aus) */
  meal: boolean;
  /** Nachtruhe */
  night: boolean;
  /** Tagesphase aus dem Tagesplan (steuert Türen und Freizeit) */
  phase: string;
  /** Hof: false = Ruine; sitz = Hof renoviert; basket / gym = ausgebaut */
  hof: { sitz: boolean; basket: boolean; gym: boolean };
  /** Bibliothek: 0 = Ruine, 1 = renoviert, 2 = ausgebaut */
  bibliothek: number;
  /** Zustand der Räume je Raumtyp: -1 Ruine, 0 ranzig … 3 top */
  condition: Record<string, number>;
  /** Uhrzeit in Stunden (0–24, mit Bruchteil) – nur die 3D-Welt nutzt sie für das Tageslicht */
  hour?: number;
  /** Rechner-Ausbau der Aufnahme (0 = keine Monitore an den Schaltern) */
  computers?: number;
  /** Strom reicht (false = Ausfall: Lampen und Fernseher aus) */
  power?: boolean;
  /** Personal streikt (Wachen und Köche stehen still) */
  strike?: boolean;
  /** Gesamtstress 0–100 (für Statusbalken über Figuren beim Reinzoomen) */
  stress?: number;
  /** Laufende Zell-Bauaufträge (für 3D-Bau-Optik und Countdown, nur beim Kauf neuer Zellen) */
  activeCellBuilds?: { remaining: number; total: number }[];
  /** Laufender Bau eines neuen Zellenblocks (für 3D-Bau-Optik und Countdown) */
  activeBlockBuild?: { remaining: number; total: number } | null;
}

