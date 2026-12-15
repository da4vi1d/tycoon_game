/**
 * Layout der Pixelwelt – reine Geometrie, keine Grafik.
 *
 * Aus der Zellenzahl (die aus den Betten der Simulation folgt) entsteht der Grundriss:
 * Räume, Wände, Türen, Möbel und die Wege der Häftlinge. Das Layout wächst nur nach hinten
 * (neue Zellen kommen an), bestehende Räume wandern nie.
 *
 * Koordinaten in Kacheln (gx rechts-unten, gy links-unten, siehe iso.ts).
 *
 *   Verwaltungsflügel ─ Querflur            Hof (Nordosten, nur Maschendraht)
 *   Bibliothek ──────── Schleuse ┐          Küche + Kantine (Schleuse)
 *   Tor →  Aufnahme ─────── Flur ═══ Zellengang (Zellen links & rechts, je 4×4)
 *   Fahrzeughof                 │
 *                               ╞═══ weiterer Zellengang (ab 13. Zellenpaar) …
 */
import type { StaffId, UpgradeId } from '../game/balance';
import { UNITS } from './iso';

export interface Rect {
  x0: number;
  y0: number;
  /** exklusiv */
  x1: number;
  y1: number;
}

export type RoomType =
  | 'zelle' | 'flur' | 'aufnahme' | 'verwaltung' | 'kantine' | 'duschen' | 'wachraum' | 'strom' | 'wasser' | 'hof' | 'bibliothek' | 'schleuse'
  | 'umkleide' | 'krankenstation' | 'rueckgabe' | 'lager' | 'waescherei' | 'schalterbuero' | 'kueche';

export interface Room {
  id: string;
  type: RoomType;
  name: string;
  /** Welches Upgrade ein Klick auf den Raum öffnet (Flure: keins) */
  upgrade?: UpgradeId;
  /** Personal, das im Raum-Panel eingestellt werden kann */
  staff?: StaffId;
  rects: Rect[];
  /** Räume mit gleicher Gruppe haben keine Wand zwischeneinander */
  group: string;
}

export type Axis = 'x' | 'y';

/**
 * Zellenpaare pro Zellengang. Ein Gang = ein Zellenblock mit 12 Zellen (BALANCE.bettenProBlock = 24 Betten);
 * am Ende des Gangs liegt der Duschraum des Blocks.
 */
/**
 * Zelle: 4 × 4 Kacheln (Etappe 2, vorher 3×3). Ein Stockbett (1×2) an der Westwand, die Tür
 * in der zweiten Kachel der Vorderseite, das Klo vorne rechts, Regal und Fernseher an der Rückwand.
 */
export const CELL_W = 4;
export const CELL_D = 4;
export const CELL_X0 = 8;
export const PAIRS_PER_WING = 6;
/** Gang-Länge eines fertigen Blocks in Kacheln – dahinter beginnt der Duschraum */
export const WING_LEN = PAIRS_PER_WING * CELL_W;
/** Duschraum: so breit (x) und so viele Duschen passen sichtbar hinein */
export const SHOWER_W = 4;
export const MAX_SHOWERS = 8;
/** Abstand zwischen zwei Zellengängen in Kacheln (Zelle + Gang 2 + Zelle + 4 Kacheln Außenweg dazwischen) */
export const WING_PITCH = 14;
/**
 * Betten pro gezeichneter Zelle. Folgt aus dem Raumdesign (ein Hochbett = zwei Schlafplätze, unten und oben),
 * ist also kein Balancing-Wert. Die Welt zeichnet Betten ÷ 2 Zellen.
 */
export const BEDS_PER_CELL = 2;

/** Wo Häftlinge von draußen auftauchen / die Eingangstür steht */
export const GATE_X = -10;
/** Hierhin laufen Entlassene (draußen vor dem eigenen Ausgang), dort verschwinden sie */
export const EXIT_SPOT = { x: -12.5, y: 9.5 };
/** Hier steigen Neuzugänge aus dem Fahrzeug (draußen im Fahrzeughof, vor dem Eingangsweg) */
export const SPAWN = { x: -13.5, y: 1.5 };

/** Aufnahmeschalter: bis zu 4 Stück an der Nordwand der Aufnahme, dahinter sitzen die Verwaltungsangestellten */
export const MAX_SCHALTER = 4;
export const SCHALTER_X0 = -7.25;
export const SCHALTER_PITCH = 1.5;
/** Hier steht der Häftling vor dem Schalter / hier sitzt der Angestellte dahinter */
export const SCHALTER_STAND_Y = 0.45;
export const SCHALTER_STAFF_Y = -1.55;
/** Wartelinie vor den Schaltern: Plätze in zwei Reihen */
export function queueSpot(k: number): { x: number; y: number } {
  const row = Math.min(1, Math.floor(k / 5));
  const col = k % 5;
  return { x: -7.3 + col * 0.9 - (row ? 0.0 : 0), y: 1.7 + row * 0.9 };
}

/** Mauer um das Gelände: Westseite mit Tor (vier Kacheln breit), Rest rundherum */
export const MAUER_X0 = -26;
export const MAUER_Y0 = -30;
export const MAUER_X1 = 38;
/** Einfahrtstor in der Westmauer (vier Kacheln breit: y 0 bis 3, ein Bus passt mit Platz zum Wenden durch) */
export const TOR_Y = 0;
export const TOR_W = 4;
/** Fahrzeughof zwischen Tor und Aufnahme (Boden, kein Raum): hier hält und wendet der Bus */
export const FAHRZEUGHOF: Rect = { x0: -26, y0: -5, x1: -10, y1: 13 };
/** Straße vor dem Tor: läuft von Norden nach Süden (gy-Achse), Fahrbahn 3 Kacheln breit */
export const STRASSE: Rect = { x0: -32, y0: -40, x1: -29, y1: 40 };
/** Die Fahrzeuge fahren auf dieser x-Linie (Mitte der rechten Spur, Front zeigt nach +y) */
export const STRASSE_SPUR_X = -30.5;

/**
 * Hof (Nordosten, Freigelände innerhalb der Mauer): eine große Fläche, komplett von Maschendraht umgeben.
 * Die Hof-Schleuse sitzt am nördlichen Ende des Hauptflurs (Tore bei x = 0 und x = 2).
 */
export const HOF_RECTS: Rect[] = [
  { x0: 0, y0: -28, x1: 36, y1: -23 },
  { x0: 2, y0: -23, x1: 36, y1: -21 },
  // Südost-Ecke des Hofs (großzügiger Gym-Bereich mit Tribüne, abgesetzt von Küche/Kantine und Block A)
  { x0: 19, y0: -21, x1: 36, y1: -8 },
];
export const SCHLEUSE: Rect = { x0: 0, y0: -23, x1: 2, y1: -21 };
/** Weg zum Hof: Querlinie y der Schleuse */
export const SCHLEUSE_Y = -22;
/**
 * Bibliothek (Westseite des Hauptflurs, abgesetzt zwischen Verwaltungsflügel und Empfangskomplex).
 */
export const BIB_RECTS: Rect[] = [
  { x0: -14, y0: -15, x1: -2, y1: -12 },
  { x0: -14, y0: -12, x1: -4, y1: -10 },
  { x0: -14, y0: -10, x1: -2, y1: -8 },
];
export const BIB_SCHLEUSE: Rect = { x0: -4, y0: -12, x1: -2, y1: -10 };
export const BIBLIOTHEK: Rect = { x0: -14, y0: -15, x1: -2, y1: -8 };
/** Wege im Hof und in der Bibliothek laufen auf diesen freien Linien (zwischen den Möbeln) */
export const HOF_LANE_Y = -22.5;
export const BIB_LANE_Y = -11.5;
/** Basketballplatz im Hof (Boden mit Linien) */
export const PLATZ: Rect = { x0: 11, y0: -27, x1: 20, y1: -22 };

/** Höhe der oberen Matratze in Bildschirmpixeln: so weit steht eine Figur oben über dem Boden */
export const BUNK_LIFT = 22;

/** Kantine: Tische kommen mit dem Ausbau dazu (Stufe 0 = 1 Tisch), mehr passen nicht in den Raum */
export const MAX_TABLES = 6;
export const SEATS_PER_TABLE = 6;
/**
 * Küche und Kantine (Nordosten, östlich des Hauptflurs, abgesetzt südlich vom Hof und nördlich von Block A).
 */
export const KUECHE: Rect = { x0: 0, y0: -19, x1: 15, y1: -15 };
export const KANTINE_RECTS: Rect[] = [
  { x0: 0, y0: -15, x1: 15, y1: -13 },
  { x0: 2, y0: -13, x1: 15, y1: -11 },
  { x0: 0, y0: -11, x1: 15, y1: -8 },
];
export const KANTINE_SCHLEUSE: Rect = { x0: 0, y0: -13, x1: 2, y1: -11 };
export const KANTINE: Rect = { x0: 0, y0: -15, x1: 15, y1: -8 };
/** Weg in die Kantine: Linie y durch die Schleuse (zweite Kachel) und Gang in der Kantine zwischen Schleuse und Tischen */
export const KANTINE_DOOR_Y = -12.5;
export const KANTINE_AISLE_X = 3.0;
/** Wand zwischen Küche und Speisesaal; die Ausgabe sitzt in dieser Linie */
export const AUSGABE_Y = -15;
/**
 * Verwaltungs- und Medizinkomplex (Nordwesten): Querflur mit Schleuse zum Hauptflur,
 * nördlich Büro und großes Wärterbüro, südlich die Krankenstation.
 */
export const NORD_FLUR: Rect = { x0: -24, y0: -20, x1: -4, y1: -18 };
export const NORD_SCHLEUSE: Rect = { x0: -4, y0: -20, x1: -2, y1: -18 };
export const BUERO: Rect = { x0: -24, y0: -26, x1: -16, y1: -20 };
export const WACHRAUM: Rect = { x0: -16, y0: -26, x1: -4, y1: -20 };
export const KRANKENSTATION: Rect = { x0: -24, y0: -18, x1: -16, y1: -11 };
/** Wachen starten ihre Runde im Wärterbüro */
export const WACHRAUM_SPOT = { x: -14.5, y: -23.5 };
/** Hier läuft man im Querflur des Verwaltungsflügels (nördliche und südliche Kachel) */
export const NORD_LANE_W = -19.5;
export const NORD_LANE_O = -18.5;
/** Umkleide direkt südlich der Aufnahme (mit Abgabe-Tresen & Spinden) und Schleuse zum Hauptflur */
export const UMKLEIDE: Rect = { x0: -10, y0: 3, x1: -2, y1: 7 };
export const UMKLEIDE_DOOR_N = -2.5;
export const UMKLEIDE_DOOR_S = -7.5;
export const UMKLEIDE_LANE_Y = 5.5;
/** Krankenstation: Tür (x-Mitte) zum Querflur */
export const KRANK_DOOR_X = -18.5;
/** Rückgabe (Entlassung) direkt südlich der Umkleide: Ausgang nach Westen in den Fahrzeughof */
export const RUECKGABE: Rect = { x0: -10, y0: 7, x1: -2, y1: 11 };
export const RUECKGABE_LANE_Y = 9.5;
/** Versorgungs-Komplex (Südwesten, 4 Kacheln Abstand zum Fahrzeughof): Querflur mit Schleuse, Wäscherei, Lager, Wasserwerk, Stromraum */
export const SUED_FLUR: Rect = { x0: -22, y0: 23, x1: -4, y1: 25 };
export const SUED_SCHLEUSE: Rect = { x0: -4, y0: 23, x1: -2, y1: 25 };
export const WAESCHEREI: Rect = { x0: -22, y0: 17, x1: -14, y1: 23 };
export const LAGER: Rect = { x0: -14, y0: 17, x1: -8, y1: 23 };
export const WASSERWERK: Rect = { x0: -8, y0: 17, x1: -2, y1: 23 };
export const STROMRAUM: Rect = { x0: -22, y0: 25, x1: -10, y1: 30 };
/** Der Hauptflur läuft mindestens so weit nach Süden, dass er die Schleuse zum Versorgungs-Komplex erreicht */
export const SPINE_MIN_Y1 = 25;
/** So viele Generatoren/Tanks passen sichtbar in die Räume (der Ausbau darüber hinaus zählt trotzdem) */
export const MAX_GENERATORS = 4;
export const MAX_TANKS = 4;
/** Querflur-Linie, auf der alle zwischen Zellen, Tor und Kantine laufen */
export const SPINE_X = -1;

/** Rechteck für den nächsten baubaren Zellenblock (inkl. Duschen) */
export function nextBlockRect(wings: number): Rect {
  return { x0: CELL_X0, y0: wings * WING_PITCH - CELL_D, x1: CELL_X0 + WING_LEN + SHOWER_W, y1: wings * WING_PITCH + 2 + CELL_D };
}

export function tablesForLevel(level: number): number {
  return Math.min(MAX_TABLES, 1 + Math.max(0, Math.floor(level)));
}

export interface BedSpot {
  /** Stehpunkt: unten neben dem Hochbett auf dem Boden, oben auf der oberen Matratze */
  x: number;
  y: number;
  /** Höhe über dem Boden in Bildschirmpixeln (0 = unten, BUNK_LIFT = oben) */
  z: number;
  /** Fläche des Hochbetts in Kacheln (für die Tiefensortierung) */
  rect: Rect;
}

export interface CellGeom {
  index: number;
  wing: number;
  side: 'n' | 's';
  rect: Rect;
  /** Linke Kante der Zelle (Kachel-x) */
  col: number;
  /** Mitte der Tür (x) – die Tür ist eine Kachel breit, in der Zellenmitte */
  doorX: number;
  /** y-Linie des Gangs vor der Tür */
  laneY: number;
  /** Mittelpunkt der freien Kachel hinter der Tür */
  free: { x: number; y: number };
  /** Mittelgang neben dem Hochbett (Knotenpunkt für Wege, hier steht der untere Schläfer; Leiter ist daneben) */
  hub: { x: number; y: number };
  beds: [BedSpot, BedSpot];
  toilet: Rect;
}

export type PropKind =
  | 'hochbett' | 'klo' | 'tisch' | 'schrank' | 'tresen' | 'ausgabe' | 'dusche' | 'waschbecken' | 'regal' | 'fernseher' | 'generator' | 'tank'
  // Hof, Bibliothek, Außenwelt, Ruinen, Fahrzeuge (Grafik: blocks.ts)
  | 'hantelbank' | 'klimmzug' | 'korb' | 'bank' | 'buecherregal' | 'schutt' | 'wachturm' | 'baum' | 'bus' | 'polizeiauto'
  // Verwaltungs- und Versorgungsflügel (Etappe 3)
  | 'krankenbett' | 'medschrank' | 'lagerregal' | 'palette' | 'waschmaschine' | 'trockner' | 'schaltschrank' | 'umkleidebank'
  | 'spind' | 'wachspind' | 'hantelstaender' | 'lampenmast' | 'schluesselbrett' | 'waeschewagen' | 'rueckgabetresen' | 'aktenschrank' | 'stuhl' | 'tafel' | 'kasten' | 'ding';

/** Wer gehört zu welcher Tür (steuert, wann sie offen ist) */
export type DoorKind = 'zelle' | 'kantine' | 'duschen' | 'hof' | 'bibliothek' | 'tor' | 'schleuse' | 'feuertuer' | 'eingang';

/** Eine Gittertür in einer Wandkante (gleiche Kante wie die Wand: axis wie bei wallEdges) */
export interface Door {
  gx: number;
  gy: number;
  axis: Axis;
  kind: DoorKind;
  /** Mitte der Tür in Kacheln (für „ist jemand in der Nähe?“) */
  cx: number;
  cy: number;
  /** Schleusengitter: festes Gitter (öffnet nie) statt Schiebeflügel */
  fest?: boolean;
  /** Schleusengitter: in welche Richtung (gy) der Schiebeflügel beim Öffnen gleitet (Standard −1) */
  gleit?: 1 | -1;
  /** Zu welchem Schleusentor (`Gate.id`) das Gitter gehört */
  gate?: string;
}

/**
 * Ein Schleusentor: eine senkrechte Linie x = gx über [y0, y1] (zwei Kacheln), die Figuren nur im offenen
 * Zustand queren. Zwei Tore einer Schleuse (`partner`) sind nie gleichzeitig offen – außer zu Massenbewegungen.
 */
export interface Gate {
  id: string;
  gx: number;
  y0: number;
  y1: number;
  /** Das Gegentor derselben Schleuse (nie gleichzeitig offen) */
  partner: string | null;
  /** Wann das Tor von selbst offen steht: nie / tagsüber bei Massenbewegungen / im Freigang (Hof) / zum Essen (Kantine) / in der Freizeit (Bibliothek) */
  mass: 'nie' | 'tag' | 'hof' | 'essen' | 'bib';
}

/**
 * Zellen-Ausstattung, sichtbar in jeder Zelle:
 * Bett 1 = dicke Matratzen, 2 = Wolldecken · Regal mit Büchern an der Rückwand · Fernseher auf dem Regal.
 */
export interface Furnish {
  /** Stufe „Bessere Betten“ (sichtbar bis MAX_BED) */
  bed: number;
  shelf: boolean;
  /** Steht auf dem Regal – ohne Regal kein Fernseher */
  tv: boolean;
}
export const MAX_BED = 2;
export const NO_FURNISH: Furnish = { bed: 0, shelf: false, tv: false };
/** Alle sichtbar verschiedenen Ausstattungen (für Grafik-Vorrat und Tests) */
export const ALL_FURNISH: Furnish[] = [0, 1, 2].flatMap((bed) => [
  { bed, shelf: false, tv: false },
  { bed, shelf: true, tv: false },
  { bed, shelf: true, tv: true },
]);

export interface Prop {
  kind: PropKind;
  /** Fläche in Kacheln (auch Bruchteile) */
  rect: Rect;
  room: string;
  /** Hochbett: Kopfende am hinteren y-Ende statt am vorderen (Südzellen) */
  flip?: boolean;
  /** Ausbaustufe der Grafik (siehe propBoxes) */
  variant?: number;
  /** Drehung in Viertelschritten (0–3) für Modelle, die nicht nach Süden schauen sollen */
  rot?: number;
}

export interface Layout {
  cellCount: number;
  wings: number;
  rooms: Room[];
  cells: CellGeom[];
  props: Prop[];
  /** Wandsegmente (Kanten) und Pfostenpunkte (Gitterecken) */
  wallEdges: { gx: number; gy: number; axis: Axis; /** Raumtypen links/rechts der Wand (für den Zustand) */ a?: RoomType; b?: RoomType }[];
  /** Gittertüren (stehen in den Öffnungen der Wände) */
  doors: Door[];
  /** Schleusentore (Linien, die Figuren nur offen queren) */
  gates: Gate[];
  /** Zaun der Mauer (Kanten und Pfosten) – das Tor steht in `doors` */
  fenceEdges: { gx: number; gy: number; axis: Axis }[];
  fencePosts: { gx: number; gy: number }[];
  /** Mauer-Rechteck und die ganze Bodenfläche (Gelände, Straße) */
  mauer: Rect;
  ground: Rect;
  /** Plätze, an denen Häftlinge im Hof / in der Bibliothek stehen (nur gefüllt, wenn der Teil gebaut ist) */
  spots: { sitz: { x: number; y: number }[]; platz: { x: number; y: number }[]; gym: { x: number; y: number }[]; lesen: { x: number; y: number }[] };
  posts: { gx: number; gy: number }[];
  bounds: Rect;
  /** Sitzplätze in der Kantine (Stehpunkt der Figur), je Tisch 6 */
  seats: { x: number; y: number }[];
  /** Wo die Köche hinter der Essensausgabe stehen */
  cookSpots: { x: number; y: number }[];
  kantineTables: number;
  /** Duschplätze je Block (Index = Gang), Stehpunkt der Figur */
  showers: { x: number; y: number }[][];
  roomAt(gx: number, gy: number): Room | undefined;
  /** Länge des Gangs von Zellengang `wing` in Kacheln */
  wingLength(wing: number): number;
}

const key = (gx: number, gy: number) => `${gx},${gy}`;
/**
 * Tiefe (zIndex) in Einheiten. Größer = näher am Betrachter = wird später gezeichnet.
 * Wandstück: Mitte der Kante. Möbel: Mitte der Grundfläche, minus eine kleine Verschiebung –
 * ein Möbelstück, das an einer vorderen Wand (Ost/Süd) steht, hat sonst genau denselben Wert wie das
 * Wandstück und würde bei Gleichstand über die Wand gemalt (so ragten die Betten durch die Wand).
 */
export const PROP_DEPTH_BIAS = 4;
export const wallDepth = (e: { gx: number; gy: number; axis: Axis }): number =>
  e.axis === 'y' ? (e.gx + 0.5 + e.gy) * UNITS : (e.gx + e.gy + 0.5) * UNITS;
/**
 * Hochbett: liegt an der Westwand (die Wand ist HINTER dem Bett) und ist 2 Kacheln lang. Der Mittelpunkt
 * taugt hier nicht als Tiefe – das letzte Wandstück neben dem Bett hätte dann einen größeren Wert und
 * würde über das Fußende des Betts gemalt. Deshalb: knapp hinter dem letzten Wandstück der Westseite.
 */
export const bunkDepth = (r: Rect): number => (r.x0 + r.y1 - 0.5) * UNITS + 1;
export const propDepth = (p: { kind?: PropKind; rect: Rect }): number =>
  p.kind === 'hochbett'
    ? bunkDepth(p.rect)
    : ((p.rect.x0 + p.rect.x1) / 2 + (p.rect.y0 + p.rect.y1) / 2) * UNITS - PROP_DEPTH_BIAS;

export const edgeKey = (gx: number, gy: number, axis: Axis) => `${axis}:${gx},${gy}`;

/** Wie viele Zellen die Welt für so viele Betten zeichnet */
export function cellsForBeds(beds: number): number {
  return Math.max(1, Math.ceil(beds / BEDS_PER_CELL));
}

export interface LayoutOptions {
  /** Gebaute Zellenblöcke (mindestens so viele, wie die Zellen brauchen) */
  blocks?: number;
  /** Duschplätze je Block (sichtbar höchstens MAX_SHOWERS) */
  showers?: number;
  /** Ausstattung der Zellen (für alle gleich; `cellUp` hat Vorrang) */
  furnish?: Furnish;
  /** Ausbau jeder einzelnen Zelle (Index = Zellennummer): Betten-Stufe, Regal, Fernseher */
  cellUp?: Furnish[];
  /** Ausbau der Duschräume je Block: Stufen von je 3 Duschen, Waschbecken und Klos (0 = nicht gebaut) */
  baths?: { dusche: number[]; waschbecken: number[]; klo: number[] }[];
  /** Sichtbare Generatoren im Stromraum (mindestens 1, höchstens MAX_GENERATORS) */
  generators?: number;
  /** Sichtbare Tanks im Wasserwerk (mindestens 1, höchstens MAX_TANKS) */
  tanks?: number;
  /** Hof: false = Ruine; sitz = Hof renoviert (Bänke), basket = Basketballplatz, gym = Hanteln */
  hof?: { sitz: boolean; basket: boolean; gym: boolean };
  /** Bibliothek: 0 = Ruine, 1 = renoviert, 2 = mehr Bücher und Tische */
  bibliothek?: number;
  /** Ausbaustufe Computer an den Aufnahmeschaltern (0 = keine Monitore) */
  computers?: number;
  /** Besetzte Aufnahmeschalter (1–4) */
  counters?: number;
}

export function buildLayout(cellCount: number, kantineTables = 1, opts: LayoutOptions = {}): Layout {
  const tables = Math.max(1, Math.min(MAX_TABLES, Math.floor(kantineTables)));
  const cells = Math.max(1, Math.floor(cellCount));
  const pairs = Math.ceil(cells / 2);
  const wings = Math.max(Math.ceil(pairs / PAIRS_PER_WING), Math.floor(opts.blocks ?? 1));
  const showerCount = Math.max(1, Math.min(MAX_SHOWERS, Math.floor(opts.showers ?? 2)));
  const f = opts.furnish ?? NO_FURNISH;

  const rooms: Room[] = [];
  const props: Prop[] = [];
  const openings = new Set<string>();

  // --- Flure & Sicherheitsbrücken ---
  const flurRects: Rect[] = [];
  const pairsInWing = (w: number) => Math.max(0, Math.min(PAIRS_PER_WING, pairs - w * PAIRS_PER_WING));
  const blockSluices: Room[] = [];
  // Jeder gebaute Block hat eine umzäunte Sicherheitsbrücke (x=0..6), eine Schleuse (x=6..8), den Zellengang (x=8..32) und Duschen (x=32..36)
  for (let w = 0; w < wings; w++) {
    const wy = w * WING_PITCH;
    flurRects.push({ x0: 0, y0: wy, x1: CELL_X0 - 2, y1: wy + 2 });
    blockSluices.push({
      id: `schleuse-block-${w}`,
      type: 'schleuse',
      name: `Schleuse Block ${String.fromCharCode(65 + w)}`,
      rects: [{ x0: CELL_X0 - 2, y0: wy, x1: CELL_X0, y1: wy + 2 }],
      group: `schleuse-block-${w}`,
    });
    flurRects.push({ x0: CELL_X0, y0: wy, x1: CELL_X0 + WING_LEN, y1: wy + 2 });
  }
  // Hauptflur zwischen Empfang/Umkleide und den Zellengängen: nach Norden bis zur Hof-Schleuse (Verwaltungsflügel, Bibliothek, Küche, Kantine, Hof),
  // nach Süden bis zum Versorgungsflügel
  flurRects.push({ x0: -2, y0: 0, x1: 0, y1: Math.max(SPINE_MIN_Y1, (wings - 1) * WING_PITCH + 2) });
  flurRects.push({ x0: -2, y0: -23, x1: 0, y1: 0 });
  // Querflure der beiden Flügel (hinter je einer Schleuse)
  flurRects.push({ ...NORD_FLUR }, { ...SUED_FLUR });
  rooms.push({ id: 'flur', type: 'flur', name: 'Flur', rects: flurRects, group: 'flur' });

  // --- Aufnahme, Umkleide, Rückgabe und die beiden Flügel ---
  const aufnahme: Room = {
    id: 'aufnahme',
    type: 'aufnahme',
    name: 'Aufnahme',
    upgrade: 'aufnahme',
    rects: [{ x0: -10, y0: -1, x1: -2, y1: 3 }],
    group: 'aufnahme',
  };
  // Die Kabinen hinter den Aufnahmeschaltern (hier sitzen die Verwaltungsangestellten)
  const schalterbuero: Room = {
    id: 'schalterbuero',
    type: 'schalterbuero',
    name: 'Schalterbüro',
    upgrade: 'aufnahme',
    rects: [{ x0: -8, y0: -4, x1: -2, y1: -1 }],
    group: 'schalterbuero',
  };
  const umkleide: Room = { id: 'umkleide', type: 'umkleide', name: 'Umkleide', rects: [UMKLEIDE], group: 'umkleide' };
  const rueckgabe: Room = { id: 'rueckgabe', type: 'rueckgabe', name: 'Rückgabe', rects: [RUECKGABE], group: 'rueckgabe' };
  const kantine: Room = {
    id: 'kantine',
    type: 'kantine',
    name: 'Kantine',
    upgrade: 'kantine',
    staff: 'koch',
    rects: KANTINE_RECTS,
    group: 'kantine',
  };
  // Küche: eigener Raum nördlich der Kantine (Köche, Herde, Kühlung); gehört zum Kantine-Ausbau
  const kueche: Room = { id: 'kueche', type: 'kueche', name: 'Küche', upgrade: 'kantine', staff: 'koch', rects: [KUECHE], group: 'kueche' };
  const kantineSchleuse: Room = { id: 'schleuse-kantine', type: 'schleuse', name: 'Schleuse', rects: [KANTINE_SCHLEUSE], group: 'schleuse-kantine' };
  const bibSchleuse: Room = { id: 'schleuse-bib', type: 'schleuse', name: 'Schleuse', rects: [BIB_SCHLEUSE], group: 'schleuse-bib' };
  // Verwaltungsflügel: Büro (Staatsvertrag), großes Wärterbüro (Wachen), Krankenstation
  const verwaltung: Room = { id: 'verwaltung', type: 'verwaltung', name: 'Verwaltung', upgrade: 'vertrag', rects: [BUERO], group: 'verwaltung' };
  const wachraum: Room = { id: 'wachraum', type: 'wachraum', name: 'Wärterbüro', staff: 'wache', rects: [WACHRAUM], group: 'wachraum' };
  const krankenstation: Room = { id: 'krankenstation', type: 'krankenstation', name: 'Krankenstation', rects: [KRANKENSTATION], group: 'krankenstation' };
  const nordSchleuse: Room = { id: 'schleuse-nord', type: 'schleuse', name: 'Schleuse', rects: [NORD_SCHLEUSE], group: 'schleuse-nord' };
  // Versorgungsflügel: Wäscherei, Lager, Wasserwerk, Stromraum
  const waescherei: Room = { id: 'waescherei', type: 'waescherei', name: 'Wäscherei', rects: [WAESCHEREI], group: 'waescherei' };
  const lager: Room = { id: 'lager', type: 'lager', name: 'Lager', rects: [LAGER], group: 'lager' };
  const stromraum: Room = { id: 'stromraum', type: 'strom', name: 'Stromraum', upgrade: 'generator', rects: [STROMRAUM], group: 'stromraum' };
  const wasserwerk: Room = { id: 'wasserwerk', type: 'wasser', name: 'Wasserwerk', upgrade: 'pumpe', rects: [WASSERWERK], group: 'wasserwerk' };
  const suedSchleuse: Room = { id: 'schleuse-sued', type: 'schleuse', name: 'Schleuse', rects: [SUED_SCHLEUSE], group: 'schleuse-sued' };
  const hofOpt = opts.hof ?? { sitz: false, basket: false, gym: false };
  const bibLevel = Math.max(0, Math.min(2, Math.floor(opts.bibliothek ?? 0)));
  const hof: Room = { id: 'hof', type: 'hof', name: 'Hof', upgrade: 'hof', rects: HOF_RECTS, group: 'hof' };
  const bibliothek: Room = { id: 'bibliothek', type: 'bibliothek', name: 'Bibliothek', upgrade: 'bibliothek', rects: BIB_RECTS, group: 'bibliothek' };
  const schleuse: Room = { id: 'schleuse', type: 'schleuse', name: 'Schleuse', rects: [SCHLEUSE], group: 'schleuse' };
  rooms.push(
    aufnahme, schalterbuero, rueckgabe, kantine, verwaltung, wachraum, umkleide, krankenstation, nordSchleuse,
    waescherei, lager, stromraum, wasserwerk, suedSchleuse, hof, bibliothek, schleuse, kueche, kantineSchleuse, bibSchleuse,
    ...blockSluices,
  );
  const doors: Door[] = [];
  const gates: Gate[] = [];
  const doorPosts: { gx: number; gy: number }[] = [];
  const addDoor = (gx: number, gy: number, axis: Axis, kind: DoorKind) => {
    openings.add(edgeKey(gx, gy, axis));
    doors.push({ gx, gy, axis, kind, cx: axis === 'x' ? gx : gx + 0.5, cy: axis === 'x' ? gy + 0.5 : gy });
    doorPosts.push(axis === 'x' ? { gx, gy } : { gx, gy }, axis === 'x' ? { gx, gy: gy + 1 } : { gx: gx + 1, gy });
  };
  /**
   * Schleusentor: Gitter-Schiebetür über zwei Kacheln (ein festes Gitter, ein Schiebeflügel), steht in der Wandlinie x = gx.
   * `beweglich` sagt, welche der zwei Kacheln der Schiebeflügel ist (durch sie läuft man).
   */
  const addGate = (id: string, gx: number, y0: number, partner: string | null, mass: Gate['mass'], beweglich: 'zweite' | 'erste' = 'zweite') => {
    for (const k of [0, 1]) {
      addDoor(gx, y0 + k, 'x', 'schleuse');
      const d = doors[doors.length - 1];
      d.fest = beweglich === 'zweite' ? k === 0 : k === 1;
      d.gleit = beweglich === 'zweite' ? -1 : 1;
      d.gate = id;
    }
    gates.push({ id, gx, y0, y1: y0 + 2, partner, mass });
  };
  // Hof-Schleuse: zwei Gittertore hintereinander (Flur → Schleuse → Hof), nur im Freigang offen
  addGate('hof-w', 0, SCHLEUSE_Y - 1, 'hof-o', 'hof', 'erste');
  addGate('hof-o', 2, SCHLEUSE_Y - 1, 'hof-w', 'hof', 'erste');
  // Kantinen-Schleuse (Flur → Schleuse → Speisesaal): steht zur Essenszeit offen
  addGate('kant-w', 0, KANTINE_SCHLEUSE.y0, 'kant-o', 'essen', 'erste');
  addGate('kant-o', 2, KANTINE_SCHLEUSE.y0, 'kant-w', 'essen', 'erste');
  // Bibliotheks-Schleuse (Flur → Schleuse → Bibliothek): offen in der Freizeit
  addGate('bib-o', -2, BIB_SCHLEUSE.y0, 'bib-w', 'bib', 'erste');
  addGate('bib-w', -4, BIB_SCHLEUSE.y0, 'bib-o', 'bib', 'erste');
  // Verwaltungsflügel: Schleuse zwischen Hauptflur und Querflur (Tore bei x = −2 und x = −4)
  addGate('nord-o', -2, NORD_SCHLEUSE.y0, 'nord-w', 'nie');
  addGate('nord-w', -4, NORD_SCHLEUSE.y0, 'nord-o', 'nie');
  // Versorgungsflügel: dasselbe im Süden
  addGate('sued-o', -2, SUED_SCHLEUSE.y0, 'sued-w', 'nie');
  addGate('sued-w', -4, SUED_SCHLEUSE.y0, 'sued-o', 'nie');
  // Sicherheitsschleuse vom Eingangs-/Umkleidekomplex zum Hauptflur (y = 4..6)
  addGate('aufnahme', -2, 4, null, 'nie');
  // Zellentrakt-Schleusen: Doppelschleuse zwischen Sicherheitsbrücke (x = 6) und Zellengang (x = 8)
  for (let w = 0; w < wings; w++) {
    const wy = w * WING_PITCH;
    addGate(`block-${w}-w`, CELL_X0 - 2, wy, `block-${w}`, 'tag');
    addGate(`block-${w}`, CELL_X0, wy, `block-${w}-w`, 'tag');
  }

  // Feuertüren (Technik, Büros, Empfangsübergänge): einflügelig, öffnen bei Annäherung
  const feuertuer = (gx: number, gy: number, axis: Axis) => addDoor(gx, gy, axis, 'feuertuer');
  // Verwaltungsflügel: Türen vom Querflur nach Norden (Büro, Wärterbüro) und Süden (Krankenstation)
  feuertuer(-21, -20, 'y');
  feuertuer(-15, -20, 'y');
  feuertuer(-19, -18, 'y');
  // Versorgungsflügel: Türen vom Querflur
  feuertuer(-18, 23, 'y');
  feuertuer(-11, 23, 'y');
  feuertuer(-7, 23, 'y');
  feuertuer(-16, 25, 'y');
  // Empfangskomplex: Aufnahme → Umkleide → Rückgabe direkt nebeneinander
  feuertuer(-3, 3, 'y');
  feuertuer(-8, 7, 'y');
  // Ausgang der Rückgabe nach Westen: Doppeltür (zwei Kacheln) auf den Fahrzeughof
  addDoor(GATE_X, 9, 'x', 'eingang');
  addDoor(GATE_X, 10, 'x', 'eingang');

  // Generatoren an der Nordwand des Stromraums, Tanks und Pumpen im Wasserwerk
  const gens = Math.max(1, Math.min(MAX_GENERATORS, Math.floor(opts.generators ?? 1)));
  for (let i = 0; i < gens; i++) {
    const x0 = -21.5 + i * 2.5;
    props.push({ kind: 'generator', rect: { x0, y0: 25.4, x1: x0 + 1.4, y1: 27 }, room: 'stromraum' });
  }
  props.push({ kind: 'schaltschrank', rect: { x0: -21.8, y0: 27.4, x1: -21.1, y1: 28.9 }, room: 'stromraum' });
  props.push({ kind: 'schaltschrank', rect: { x0: -21.8, y0: 29.0, x1: -21.1, y1: 29.9 }, room: 'stromraum' });
  const tankCount = Math.max(1, Math.min(MAX_TANKS, Math.floor(opts.tanks ?? 1)));
  for (let i = 0; i < tankCount; i++) {
    const x0 = -7.4 + i * 1.3;
    props.push({ kind: 'tank', rect: { x0, y0: 17.4, x1: x0 + 1.1, y1: 18.5 }, room: 'wasserwerk' });
  }
  props.push({ kind: 'kasten', rect: { x0: -7.4, y0: 21.2, x1: -5.2, y1: 22.2 }, room: 'wasserwerk', variant: 1 });

  // Büro: Schreibtisch mit Stuhl, Aktenschränke, Tafel
  props.push({ kind: 'tisch', rect: { x0: -22.5, y0: -25.4, x1: -20.2, y1: -24.4 }, room: 'verwaltung' });
  props.push({ kind: 'stuhl', rect: { x0: -21.7, y0: -24.2, x1: -21.2, y1: -23.7 }, room: 'verwaltung', rot: 2 });
  props.push({ kind: 'aktenschrank', rect: { x0: -23.8, y0: -24, x1: -23.2, y1: -21.2 }, room: 'verwaltung', rot: 1 });
  props.push({ kind: 'tafel', rect: { x0: -19.9, y0: -25.9375, x1: -18.3, y1: -25.8125 }, room: 'verwaltung' });
  // Wärterbüro: großzügig mit Spindreihe, Pult, Stuhl, Umkleidebank (keine Flughafensessel), Tafel
  // Wärter-Spinde: größer als die der Häftlinge, darin hängt die ganze Uniform
  props.push({ kind: 'wachspind', rect: { x0: -15.8, y0: -25.9, x1: -10.4, y1: -25.0 }, room: 'wachraum' });
  props.push({ kind: 'schluesselbrett', rect: { x0: -7.4, y0: -25.95, x1: -5.8, y1: -25.9 }, room: 'wachraum' });
  props.push({ kind: 'aktenschrank', rect: { x0: -15.8, y0: -24.6, x1: -15.2, y1: -22.4 }, room: 'wachraum', rot: 1 });
  props.push({ kind: 'tafel', rect: { x0: -9.6, y0: -25.9375, x1: -8.0, y1: -25.8125 }, room: 'wachraum' });
  props.push({ kind: 'tisch', rect: { x0: -7.6, y0: -24.4, x1: -5.2, y1: -23.2 }, room: 'wachraum' });
  props.push({ kind: 'stuhl', rect: { x0: -6.7, y0: -23.0, x1: -6.2, y1: -22.5 }, room: 'wachraum', rot: 2 });
  props.push({ kind: 'umkleidebank', rect: { x0: -11.5, y0: -21.8, x1: -8.5, y1: -21.2 }, room: 'wachraum' });
  // Umkleide: Abgabe-Tresen, Spinde an der Nordwand, Umkleidebank
  props.push({ kind: 'rueckgabetresen', rect: { x0: -9.5, y0: 4.5, x1: -6.9, y1: 5.1 }, room: 'umkleide', variant: 0 });
  props.push({ kind: 'spind', rect: { x0: -6.2, y0: 3.1, x1: -3.6, y1: 3.7 }, room: 'umkleide' });
  props.push({ kind: 'umkleidebank', rect: { x0: -6.0, y0: 6.1, x1: -3.8, y1: 6.7 }, room: 'umkleide' });
  // Krankenstation: Liegen an der Westwand, Medizinschränke an der Nordwand, Waage und Behandlungsliege
  props.push({ kind: 'krankenbett', rect: { x0: -23.7, y0: -17.6, x1: -22.3, y1: -15.6 }, room: 'krankenstation' });
  props.push({ kind: 'krankenbett', rect: { x0: -23.7, y0: -14.8, x1: -22.3, y1: -12.8 }, room: 'krankenstation' });
  props.push({ kind: 'medschrank', rect: { x0: -21.8, y0: -17.9, x1: -19.8, y1: -17.3 }, room: 'krankenstation' });
  props.push({ kind: 'medschrank', rect: { x0: -18.6, y0: -17.9, x1: -16.6, y1: -17.3 }, room: 'krankenstation' });
  props.push({ kind: 'krankenbett', rect: { x0: -20.4, y0: -14.2, x1: -19.0, y1: -12.2 }, room: 'krankenstation', variant: 1 });
  props.push({ kind: 'kasten', rect: { x0: -17.4, y0: -12.6, x1: -16.4, y1: -11.8 }, room: 'krankenstation', variant: 0 });
  // Rückgabe: Tresen (Effekten), Schließfächer nebenan
  props.push({ kind: 'rueckgabetresen', rect: { x0: -6.8, y0: 8.5, x1: -3.6, y1: 9.1 }, room: 'rueckgabe', variant: 1 });
  props.push({ kind: 'spind', rect: { x0: -3.2, y0: 7.1, x1: -2.2, y1: 7.7 }, room: 'rueckgabe' });
  props.push({ kind: 'spind', rect: { x0: -4.4, y0: 10.2, x1: -2.4, y1: 10.8 }, room: 'rueckgabe' });
  // Wäscherei: Waschmaschinen und Trockner an der Nordwand, Wäschewagen, Falttisch
  for (let i = 0; i < 4; i++) props.push({ kind: 'waschmaschine', rect: { x0: -21.6 + i * 1.3, y0: 17.3, x1: -20.6 + i * 1.3, y1: 18.3 }, room: 'waescherei' });
  for (let i = 0; i < 2; i++) props.push({ kind: 'trockner', rect: { x0: -16.3 + i * 1.3, y0: 17.3, x1: -15.3 + i * 1.3, y1: 18.3 }, room: 'waescherei' });
  props.push({ kind: 'waeschewagen', rect: { x0: -21.6, y0: 20.2, x1: -20.4, y1: 21.2 }, room: 'waescherei' });
  props.push({ kind: 'tisch', rect: { x0: -19.6, y0: 20.0, x1: -17.2, y1: 21.0 }, room: 'waescherei' });
  // Kleinteile aus den Polyfork-Modellen (variant = Index in DINGE, props.ts)
  props.push({ kind: 'ding', variant: 0, rect: { x0: -10.2, y0: 18.6, x1: -9.4, y1: 19.8 }, room: 'lager', rot: 1 });
  props.push({ kind: 'ding', variant: 1, rect: { x0: -12.2, y0: 25.4, x1: -11.4, y1: 26.2 }, room: 'stromraum' });
  props.push({ kind: 'ding', variant: 3, rect: { x0: -16.4, y0: 28.6, x1: -14.4, y1: 29.6 }, room: 'stromraum' });
  props.push({ kind: 'ding', variant: 4, rect: { x0: -13.6, y0: 28.8, x1: -13.0, y1: 29.3 }, room: 'stromraum', rot: 1 });
  props.push({ kind: 'ding', variant: 2, rect: { x0: -20.0, y0: -25.3, x1: -19.6, y1: -24.7 }, room: 'verwaltung' });
  props.push({ kind: 'ding', variant: 5, rect: { x0: -18.1, y0: 21.7, x1: -17.7, y1: 22.1 }, room: 'waescherei', rot: 1 });
  // Lager: Regale an der Nordwand, Paletten
  for (let i = 0; i < 2; i++) props.push({ kind: 'lagerregal', rect: { x0: -13.6 + i * 2.8, y0: 17.2, x1: -11.0 + i * 2.8, y1: 18.0 }, room: 'lager' });
  props.push({ kind: 'palette', rect: { x0: -13.4, y0: 20.0, x1: -12.2, y1: 21.2 }, room: 'lager', variant: 0 });
  props.push({ kind: 'palette', rect: { x0: -11.7, y0: 20.0, x1: -10.5, y1: 21.2 }, room: 'lager', variant: 1 });
  props.push({ kind: 'palette', rect: { x0: -9.7, y0: 19.9, x1: -8.5, y1: 21.1 }, room: 'lager', variant: 0 });

  // Schalterwand: die Nordwand der Aufnahme ist offen, die Tresen stehen davor
  for (let gx = -8; gx < -2; gx++) openings.add(edgeKey(gx, -1, 'y'));
  // Eingang der Aufnahme vom Fahrzeughof: Doppeltür (zwei Kacheln) ins Eingangsfoyer für Neuzugänge
  addDoor(GATE_X, 0, 'x', 'eingang');
  addDoor(GATE_X, 1, 'x', 'eingang');

  // Einrichtung: Tresen der Aufnahme
  // (Maße in Vielfachen von 1/16 Kachel, damit alles pixelgenau auf dem Raster sitzt)
  const comp = Math.max(0, Math.floor(opts.computers ?? 0));
  const openCounters = Math.max(1, Math.min(MAX_SCHALTER, Math.floor(opts.counters ?? 1)));
  for (let i = 0; i < MAX_SCHALTER; i++) {
    const cx = SCHALTER_X0 + i * SCHALTER_PITCH;
    props.push({
      kind: 'tresen',
      rect: { x0: cx - 0.6875, y0: -0.8125, x1: cx + 0.6875, y1: -0.1875 },
      room: 'aufnahme',
      variant: comp > 0 && i < openCounters ? 1 : 0,
    });
  }
  // Küche: Dienst-Tür zum Hauptflur (Lieferungen, Personal)
  feuertuer(0, -17, 'x');
  // Wand zwischen Küche und Speisesaal: nur die Durchreiche (Ausgabe) ist offen
  for (let gx = 4; gx < 12; gx++) openings.add(edgeKey(gx, AUSGABE_Y, 'y'));

  // Kantine: Essensausgabe in der Wand zwischen Küche und Speisesaal (die Köche stehen in der Küche dahinter), Tische davor
  // Die Ausgabe besteht aus 5 Stücken à 1,5 Kacheln – ein langes Möbel ließe sich nicht richtig
  // tiefensortieren (die Köche dahinter würden mal davor, mal dahinter gezeichnet)
  for (let i = 0; i < 5; i++) {
    const x0 = 4 + i * 1.5;
    props.push({ kind: 'ausgabe', rect: { x0, y0: AUSGABE_Y - 0.1, x1: x0 + 1.5, y1: AUSGABE_Y + 0.525 }, room: 'kantine' });
  }
  // je Ausgabe-Stück ein Koch, mittig dahinter in der Küche (Reihenfolge: erst die Mitte, dann nach außen)
  const cookSpots = [2, 1, 3, 0, 4].map((i) => ({ x: 4 + i * 1.5 + 0.75, y: AUSGABE_Y - 0.7 }));
  const seats: { x: number; y: number }[] = [];
  // Tische in zwei Spalten × drei Reihen; ausreichend Abstand zur Ausgabeschranke
  const rowY = [-12.5, -10.8, -9.1];
  const colX = [4.5, 9.5];
  for (let t = 0; t < tables; t++) {
    const yc = rowY[Math.floor(t / 2)];
    const x0 = colX[t % 2];
    props.push({ kind: 'tisch', rect: { x0, y0: yc - 0.25, x1: x0 + 3, y1: yc + 0.25 }, room: 'kantine' });
    for (const dy of [-0.625, 0.625]) for (const dx of [0.5, 1.5, 2.5]) seats.push({ x: x0 + dx, y: yc + dy });
  }

  // --- Zellen ---
  const cellGeoms: CellGeom[] = [];
  for (let i = 0; i < cells; i++) {
    const pair = Math.floor(i / 2);
    const side: 'n' | 's' = i % 2 === 0 ? 'n' : 's';
    const wing = Math.floor(pair / PAIRS_PER_WING);
    const col = CELL_X0 + (pair % PAIRS_PER_WING) * CELL_W;
    const wy = wing * WING_PITCH;
    const north = side === 'n';
    const rect: Rect = north
      ? { x0: col, y0: wy - CELL_D, x1: col + CELL_W, y1: wy }
      : { x0: col, y0: wy + 2, x1: col + CELL_W, y1: wy + 2 + CELL_D };
    const id = `zelle-${i}`;
    rooms.push({ id, type: 'zelle', name: `Zelle ${i + 1}`, upgrade: 'zellen', rects: [rect], group: id });

    // Tür zum Gang: mittlere Kachel der Vorderseite
    addDoor(col + 1, north ? wy : wy + 2, 'y', 'zelle');

    // Hochbett (1×2) an der Westwand, Kopfende an der Rückwand. Davor die Türreihe:
    // Mitte = Tür, rechts das Klo. Rechts vom Hochbett bleibt Platz für spätere Upgrades.
    const bedY0 = north ? wy - CELL_D : wy + 2 + CELL_D - 2;
    const bunk: Rect = { x0: col, y0: bedY0, x1: col + 1, y1: bedY0 + 2 };
    // Leiter am Fußende (zur Tür hin): dort steigt man hoch und runter
    const standY = north ? bedY0 + 1.5 : bedY0 + 0.5;
    const beds: [BedSpot, BedSpot] = [
      { x: col + 1.5, y: standY, z: 0, rect: bunk },
      { x: col + 0.5, y: standY, z: BUNK_LIFT, rect: bunk },
    ];
    const freeRow = north ? wy - 1 : wy + 2;
    const toilet: Rect = { x0: col + CELL_W - 1, y0: freeRow, x1: col + CELL_W, y1: freeRow + 1 };
    cellGeoms.push({
      index: i,
      wing,
      side,
      rect,
      col,
      doorX: col + 1.5,
      laneY: wy + 1,
      free: { x: col + 1.5, y: freeRow + 0.5 },
      hub: { x: col + 1.5, y: standY },
      beds,
      toilet,
    });
    const cf = opts.cellUp?.[i] ?? f;
    const cbed = Math.max(0, Math.min(MAX_BED, Math.floor(cf.bed)));
    props.push({ kind: 'hochbett', rect: bunk, room: id, flip: !north, variant: cbed });
    props.push({ kind: 'klo', rect: toilet, room: id });
    // Regal an der Rückwand, mittlere Spalte (dort läuft niemand). Bei Südzellen ist die
    // Rückwand eine vordere Wand – das Regal ist deshalb höher als die Wand und schaut drüber.
    if (cf.shelf) {
      const ry0 = north ? wy - CELL_D : wy + 2 + CELL_D - 0.5;
      props.push({ kind: 'regal', rect: { x0: col + 1, y0: ry0, x1: col + 2, y1: ry0 + 0.5 }, room: id, flip: !north, variant: 0 });
    }
    // Fernseher hängt hoch an einer sichtbaren Wand und zeigt in die Zelle:
    // Nordzellen an der Rückwand, Südzellen an der Westwand (die Rückwand dort zeigt von der Kamera weg)
    if (cf.tv && cf.shelf) {
      if (north) props.push({ kind: 'fernseher', rect: { x0: col + 2.3, y0: wy - CELL_D, x1: col + 3.3, y1: wy - CELL_D + 0.5 }, room: id });
      else props.push({ kind: 'fernseher', rect: { x0: col, y0: wy + 2.2, x1: col + 0.5, y1: wy + 3.2 }, room: id });
    }
  }

  // --- Duschräume: einer je Block, am Ende des Gangs ---
  const showers: { x: number; y: number }[][] = [];
  for (let w = 0; w < wings; w++) {
    const wy = w * WING_PITCH;
    const id = `duschen-${w}`;
    rooms.push({
      id,
      type: 'duschen',
      name: `Duschen Block ${String.fromCharCode(65 + w)}`,
      rects: [{ x0: CELL_X0 + WING_LEN, y0: wy - CELL_D, x1: CELL_X0 + WING_LEN + SHOWER_W, y1: wy + 2 + CELL_D }],
      group: id,
    });
    addDoor(CELL_X0 + WING_LEN, wy, 'x', 'duschen');
    addDoor(CELL_X0 + WING_LEN, wy + 1, 'x', 'duschen');
    // Duschraum: Duschen an der Nordwand, Waschbecken an der Südwand, Klos an der Ostwand. Gebaut ist, was Stufe ≥ 1 hat
    // (ohne `baths`: so viele Duschen wie `showers`, keine Waschbecken/Klos – für Tests und Vorschau).
    const bx = CELL_X0 + WING_LEN;
    const bath = opts.baths?.[w];
    const spots: { x: number; y: number }[] = [];
    const duschenStufe = bath ? bath.dusche : Array.from({ length: 3 }, (_, k) => (k < showerCount ? 1 : 0));
    duschenStufe.forEach((lv, k) => {
      if (lv <= 0) return;
      const x = bx + 0.5 + k;
      const y = wy - CELL_D + 0.5;
      spots.push({ x, y });
      props.push({ kind: 'dusche', rect: { x0: x - 0.5, y0: y - 0.5, x1: x + 0.5, y1: y + 0.5 }, room: id, variant: lv });
    });
    (bath?.waschbecken ?? []).forEach((lv, k) => {
      if (lv <= 0) return;
      const x = bx + 0.5 + k;
      const y = wy + 2 + CELL_D - 0.5;
      props.push({ kind: 'waschbecken', rect: { x0: x - 0.5, y0: y - 0.5, x1: x + 0.5, y1: y + 0.5 }, room: id, flip: true, variant: lv });
    });
    (bath?.klo ?? []).forEach((lv, k) => {
      if (lv <= 0) return;
      const y = [wy - 2.5, wy + 3.5, wy + 4.5][k] ?? wy + 3.5;
      props.push({ kind: 'klo', rect: { x0: bx + SHOWER_W - 1, y0: y - 0.5, x1: bx + SHOWER_W, y1: y + 0.5 }, room: id, variant: lv });
    });
    showers.push(spots);
  }

  // --- Kachel → Raum ---
  const tiles = new Map<string, Room>();
  for (const r of rooms) {
    for (const q of r.rects) {
      for (let gy = q.y0; gy < q.y1; gy++) for (let gx = q.x0; gx < q.x1; gx++) tiles.set(key(gx, gy), r);
    }
  }
  const groupAt = (gx: number, gy: number) => tiles.get(key(gx, gy))?.group;

  // --- Wände: überall, wo zwei verschiedene Gruppen (oder Draußen) aneinanderstoßen ---
  const wallEdges: Layout['wallEdges'] = [];
  const seen = new Set<string>();
  const postSet = new Set<string>();
  const consider = (gx: number, gy: number, axis: Axis) => {
    const k = edgeKey(gx, gy, axis);
    if (seen.has(k)) return;
    seen.add(k);
    // Kachel dahinter (west/nord) und davor (ost/süd) der Kante
    const a = axis === 'x' ? groupAt(gx - 1, gy) : groupAt(gx, gy - 1);
    const b = groupAt(gx, gy);
    if (a === b) return; // gleicher Raum oder beides draußen
    if (openings.has(k)) return;
    const ra = axis === 'x' ? tiles.get(key(gx - 1, gy)) : tiles.get(key(gx, gy - 1));
    const rb = tiles.get(key(gx, gy));
    wallEdges.push({ gx, gy, axis, a: ra?.type, b: rb?.type });
    postSet.add(axis === 'x' ? key(gx, gy) : key(gx, gy));
    postSet.add(axis === 'x' ? key(gx, gy + 1) : key(gx + 1, gy));
  };
  for (const r of rooms) {
    for (const q of r.rects) {
      for (let gy = q.y0; gy < q.y1; gy++) {
        for (let gx = q.x0; gx < q.x1; gx++) {
          consider(gx, gy, 'x');
          consider(gx + 1, gy, 'x');
          consider(gx, gy, 'y');
          consider(gx, gy + 1, 'y');
        }
      }
    }
  }
  for (const d of doorPosts) postSet.add(key(d.gx, d.gy));
  const posts = [...postSet].map((k) => {
    const [gx, gy] = k.split(',').map(Number);
    return { gx, gy };
  });

  // --- Küche: Herde mit Abzug an der Nordwand, Arbeitstische, Kühlung, Regale (Köche stehen vor der Ausgabe) ---
  props.push({ kind: 'ding', variant: 6, rect: { x0: 4.2, y0: -18.8, x1: 5.0, y1: -18.1 }, room: 'kueche' });
  props.push({ kind: 'ding', variant: 6, rect: { x0: 5.2, y0: -18.8, x1: 6.0, y1: -18.1 }, room: 'kueche' });
  props.push({ kind: 'ding', variant: 7, rect: { x0: 4.2, y0: -18.9, x1: 6.0, y1: -18.1 }, room: 'kueche' });
  props.push({ kind: 'ding', variant: 8, rect: { x0: 7.2, y0: -17.9, x1: 8.4, y1: -17.3 }, room: 'kueche' });
  props.push({ kind: 'ding', variant: 8, rect: { x0: 8.8, y0: -17.9, x1: 10.0, y1: -17.3 }, room: 'kueche' });
  props.push({ kind: 'ding', variant: 9, rect: { x0: 11.6, y0: -18.8, x1: 12.4, y1: -18.2 }, room: 'kueche' });
  props.push({ kind: 'ding', variant: 10, rect: { x0: 13.1, y0: -18.8, x1: 13.8, y1: -18.2 }, room: 'kueche' });
  props.push({ kind: 'ding', variant: 11, rect: { x0: 0.4, y0: -18.8, x1: 1.0, y1: -18.2 }, room: 'kueche' });
  props.push({ kind: 'ding', variant: 12, rect: { x0: 2.2, y0: -18.8, x1: 3.0, y1: -18.2 }, room: 'kueche', rot: 0 });
  props.push({ kind: 'ding', variant: 13, rect: { x0: 14.1, y0: -18.4, x1: 14.7, y1: -17.0 }, room: 'kueche', rot: 3 });

  // --- Hof: Asphalt, Maschendraht, Tribünen, Basketball, großzügiges SE-Gym (Ruine: Schutt) ---
  const spots: Layout['spots'] = { sitz: [], platz: [], gym: [], lesen: [] };
  const rubble = (list: Rect[], room: string) => {
    for (const r of list) props.push({ kind: 'schutt', rect: r, room, variant: 0 });
  };
  // Dinge, die zum Hof gehören, auch wenn er noch Ruine ist: Mülleimer & schlanke Eck-Flutlichtmasten
  props.push({ kind: 'ding', variant: 14, rect: { x0: 1.2, y0: -27.5, x1: 2.2, y1: -26.5 }, room: 'hof' });
  props.push({ kind: 'ding', variant: 14, rect: { x0: 34.4, y0: -27.5, x1: 35.4, y1: -26.5 }, room: 'hof' });
  props.push({ kind: 'ding', variant: 14, rect: { x0: 34.4, y0: -22.5, x1: 35.4, y1: -21.5 }, room: 'hof' });
  if (!hofOpt.sitz) {
    rubble(
      [
        { x0: 4, y0: -27, x1: 5, y1: -26 },
        { x0: 7, y0: -24.5, x1: 8, y1: -23.5 },
        { x0: 13, y0: -26, x1: 14, y1: -25 },
        { x0: 17, y0: -24.5, x1: 18, y1: -23.5 },
        { x0: 23, y0: -27, x1: 24, y1: -26 },
        { x0: 29, y0: -25, x1: 30, y1: -24 },
        { x0: 22, y0: -17, x1: 23, y1: -16 },
        { x0: 27, y0: -13, x1: 28, y1: -12 },
        { x0: 31, y0: -17, x1: 32, y1: -16 },
      ],
      'hof',
    );
  } else {
    // 3 Gefängnis-Tribünen (am Basketballfeld & mit Blick aufs Gym im Südosten) + 1 Stehplatz
    props.push({ kind: 'bank', rect: { x0: 3.5, y0: -27.6, x1: 8.5, y1: -25.8 }, room: 'hof' });
    props.push({ kind: 'bank', rect: { x0: 22.5, y0: -27.6, x1: 27.5, y1: -25.8 }, room: 'hof' });
    props.push({ kind: 'bank', rect: { x0: 20.5, y0: -19.8, x1: 25.5, y1: -18.0 }, room: 'hof' });
    spots.sitz.push(
      { x: 4.5, y: -26.1 }, { x: 6.0, y: -26.1 }, { x: 7.5, y: -26.1 },
      { x: 23.5, y: -26.1 }, { x: 25.0, y: -26.1 }, { x: 26.5, y: -26.1 },
      { x: 21.5, y: -18.3 }, { x: 23.0, y: -18.3 }, { x: 24.5, y: -18.3 },
      { x: 9.6, y: -24.5 },
    );
    props.push({ kind: 'ding', variant: 14, rect: { x0: 20.0, y0: -10.0, x1: 21.0, y1: -9.0 }, room: 'hof' });
    props.push({ kind: 'ding', variant: 14, rect: { x0: 34.2, y0: -16.5, x1: 35.2, y1: -15.5 }, room: 'hof' });
    for (const [x, y] of [[29.5, -25.5], [32.0, -24.0], [28.0, -19.0], [21.0, -13.0], [26.0, -10.5]]) spots.platz.push({ x, y });
    if (hofOpt.basket) {
      props.push({ kind: 'korb', rect: { x0: 11, y0: -25, x1: 12, y1: -24 }, room: 'hof' });
      props.push({ kind: 'korb', rect: { x0: 19, y0: -25, x1: 20, y1: -24 }, room: 'hof', rot: 2 });
      for (const [x, y] of [[13, -24.5], [15.5, -26.2], [15.5, -22.8], [18, -25.2], [14, -25.8], [16.8, -24.2]]) spots.platz.push({ x, y });
    }
    if (hofOpt.gym) {
      props.push({ kind: 'hantelbank', rect: { x0: 22.0, y0: -15.6, x1: 24.0, y1: -14.4 }, room: 'hof' });
      props.push({ kind: 'hantelbank', rect: { x0: 25.5, y0: -15.6, x1: 27.5, y1: -14.4 }, room: 'hof' });
      props.push({ kind: 'hantelbank', rect: { x0: 29.0, y0: -15.6, x1: 31.0, y1: -14.4 }, room: 'hof' });
      props.push({ kind: 'klimmzug', rect: { x0: 32.0, y0: -15.6, x1: 34.2, y1: -14.6 }, room: 'hof' });
      props.push({ kind: 'klimmzug', rect: { x0: 32.0, y0: -11.8, x1: 34.2, y1: -10.8 }, room: 'hof' });
      props.push({ kind: 'hantelstaender', rect: { x0: 22.5, y0: -12.0, x1: 24.5, y1: -11.2 }, room: 'hof' });
      props.push({ kind: 'hantelstaender', rect: { x0: 26.5, y0: -12.0, x1: 28.5, y1: -11.2 }, room: 'hof' });
      for (const [x, y] of [[23.0, -13.6], [26.5, -13.6], [30.0, -13.6], [33.1, -13.8], [23.5, -10.3], [33.1, -10.2]]) spots.gym.push({ x, y });
    }
  }
  // --- Bibliothek: Regale an Nord-, West- und Südwand, Lesetische mit Stühlen (Ruine: Schutt) ---
  if (bibLevel === 0) {
    rubble(
      [
        { x0: -12, y0: -14, x1: -11, y1: -13 },
        { x0: -9, y0: -9.5, x1: -8, y1: -8.5 },
        { x0: -6, y0: -13.5, x1: -5, y1: -12.5 },
      ],
      'bibliothek',
    );
  } else {
    // Stufe 1: Regale an der Nordwand, je ein Lesetisch nördlich und südlich der Gasse; Stufe 2: dazu Regale an West- und Südwand und ein zweiter Tisch je Reihe
    for (let i = 0; i < 4; i++) props.push({ kind: 'buecherregal', rect: { x0: -13 + i * 2.1, y0: -15, x1: -11 + i * 2.1, y1: -14.35 }, room: 'bibliothek' });
    const tisch = (x0: number, yc: number) => {
      props.push({ kind: 'tisch', rect: { x0, y0: yc - 0.45, x1: x0 + 2.4, y1: yc + 0.45 }, room: 'bibliothek' });
    };
    const lesePlaetze = (xs: number[]) => {
      for (const x of xs) {
        // Nordtisch (yc = -13.2): Stühle an Nord- und Südseite, Mittelgang (-11.5) bleibt frei
        props.push({ kind: 'stuhl', rect: { x0: x - 0.25, y0: -14.15, x1: x + 0.25, y1: -13.65 }, room: 'bibliothek', rot: 0 });
        props.push({ kind: 'stuhl', rect: { x0: x - 0.25, y0: -12.75, x1: x + 0.25, y1: -12.25 }, room: 'bibliothek', rot: 2 });
        // Südtisch (yc = -9.8): Stühle an Nord- und Südseite, Abstand zur Südwand (-8) gewahrt
        props.push({ kind: 'stuhl', rect: { x0: x - 0.25, y0: -10.75, x1: x + 0.25, y1: -10.25 }, room: 'bibliothek', rot: 0 });
        props.push({ kind: 'stuhl', rect: { x0: x - 0.25, y0: -9.35, x1: x + 0.25, y1: -8.85 }, room: 'bibliothek', rot: 2 });
        spots.lesen.push({ x, y: -13.9 }, { x, y: -12.5 }, { x, y: -10.5 }, { x, y: -9.1 });
      }
    };
    tisch(-11.7, -13.2);
    tisch(-11.7, -9.8);
    lesePlaetze([-11.1, -9.9]);
    spots.lesen.push({ x: -8.5, y: -14.0 }, { x: -12.7, y: -11.2 });
    if (bibLevel >= 2) {
      // West- und Nordostecke: Regale an der Westwand (Buchseite nach Osten) und ein fünftes an der Nordwand
      for (const y0 of [-14.2, -10.4]) props.push({ kind: 'buecherregal', rect: { x0: -13.95, y0, x1: -13.3, y1: y0 + 1.8 }, room: 'bibliothek', rot: 1 });
      props.push({ kind: 'buecherregal', rect: { x0: -4.6, y0: -15, x1: -2.6, y1: -14.35 }, room: 'bibliothek' });
      tisch(-7.3, -13.2);
      tisch(-7.3, -9.8);
      lesePlaetze([-6.7, -5.5]);
    }
  }

  // --- Mauer, Zaun, Wachtürme, Bäume ---
  const southEnd = Math.max(FAHRZEUGHOF.y1, STROMRAUM.y1, wings * WING_PITCH + 2 + CELL_D);
  const mauer: Rect = { x0: MAUER_X0, y0: MAUER_Y0, x1: MAUER_X1, y1: southEnd + 3 };
  // Lampenmasten: glatter Rundmast (nicht kletterbar) in 0,7 Kacheln Abstand innen am Außenzaun, Ausleger zeigt aufs Gelände.
  // rot: 0 = Ausleger nach Süden (Nordseite), 1 = Osten (Westseite), 2 = Norden (Südseite), 3 = Westen (Ostseite).
  // variant 1 = mit echtem Punktlicht (Budget!), variant 0 = nur Leuchtkopf und Lichtkegel am Boden.
  {
    const ax0 = mauer.x0 + 0.7, ax1 = mauer.x1 - 0.7, ay0 = mauer.y0 + 0.7, ay1 = mauer.y1 - 0.7;
    const mast = (x: number, y: number, rot: number, variant: number) =>
      props.push({ kind: 'lampenmast', rect: { x0: x - 0.3, y0: y - 0.3, x1: x + 0.3, y1: y + 0.3 }, room: 'aussen', rot, variant });
    mast(ax0, ay0, 0, 0); mast(2, ay0, 0, 1); mast(14, ay0, 0, 0); mast(26, ay0, 0, 0); mast(ax1, ay0, 3, 0);
    mast(ax1, -9, 3, 1); mast(ax1, 6, 3, 0); mast(ax1, (ay0 + ay1) / 2 + 12, 3, 0); mast(ax1, ay1, 3, 0);
    mast(24, ay1, 2, 0); mast(8, ay1, 2, 0); mast(-9, ay1, 2, 0); mast(ax0, ay1, 1, 0);
    mast(ax0, (ay1 + 8) / 2, 1, 0); mast(ax0, -12, 1, 0);
  }
  const fenceEdges: Layout['fenceEdges'] = [];
  const fencePostSet = new Set<string>();
  for (let gx = mauer.x0; gx < mauer.x1; gx++) {
    fenceEdges.push({ gx, gy: mauer.y0, axis: 'y' }, { gx, gy: mauer.y1, axis: 'y' });
  }
  for (let gy = mauer.y0; gy < mauer.y1; gy++) {
    if (gy < TOR_Y || gy >= TOR_Y + TOR_W) fenceEdges.push({ gx: mauer.x0, gy, axis: 'x' });
    fenceEdges.push({ gx: mauer.x1, gy, axis: 'x' });
  }
  for (const e of fenceEdges) {
    fencePostSet.add(key(e.gx, e.gy));
    fencePostSet.add(e.axis === 'x' ? key(e.gx, e.gy + 1) : key(e.gx + 1, e.gy));
  }
  // das Tor: vier Schiebetor-Flügel in der Westmauer, Pfosten an den Enden
  for (let i = 0; i < TOR_W; i++) doors.push({ gx: mauer.x0, gy: TOR_Y + i, axis: 'x', kind: 'tor', cx: mauer.x0, cy: TOR_Y + i + 0.5 });
  for (let i = 0; i <= TOR_W; i++) fencePostSet.add(key(mauer.x0, TOR_Y + i));
  const fencePosts = [...fencePostSet].map((k) => {
    const [gx, gy] = k.split(',').map(Number);
    return { gx, gy };
  });
  // Wachtürme in den vier Ecken (stehen auf der Mauerlinie)
  for (const [cx, cy] of [[mauer.x0, mauer.y0], [mauer.x1, mauer.y0], [mauer.x0, mauer.y1], [mauer.x1, mauer.y1]]) {
    props.push({ kind: 'wachturm', rect: { x0: cx - 1, y0: cy - 1, x1: cx + 1, y1: cy + 1 }, room: 'aussen' });
  }
  // Bäume draußen vor der Mauer (fest verteilt, wandern nie; die Straße bleibt frei)
  const tree = (x: number, y: number) => props.push({ kind: 'baum', rect: { x0: x, y0: y, x1: x + 1, y1: y + 1 }, room: 'aussen', variant: ((x * 7 + y * 3) & 3) % 2 });
  for (let x = mauer.x0 - 1; x <= mauer.x1 + 6; x += 4) tree(x, mauer.y0 - 3 - (x & 1));
  for (let x = mauer.x0 + 2; x <= mauer.x1 + 6; x += 4) tree(x, mauer.y1 + 3 + (x & 1));
  for (let y = mauer.y0; y <= mauer.y1 + 2; y += 4) tree(mauer.x1 + 3 + (y & 1), y);
  for (let y = mauer.y0 + 2; y <= mauer.y1; y += 4) if (y < -6 || y > 7) tree(mauer.x0 - 3, y);

  // --- Ausdehnung ---
  const bounds: Rect = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const r of rooms) {
    for (const q of r.rects) {
      bounds.x0 = Math.min(bounds.x0, q.x0);
      bounds.y0 = Math.min(bounds.y0, q.y0);
      bounds.x1 = Math.max(bounds.x1, q.x1);
      bounds.y1 = Math.max(bounds.y1, q.y1);
    }
  }

  bounds.x0 = Math.min(bounds.x0, mauer.x0 - 1);
  bounds.y0 = Math.min(bounds.y0, mauer.y0 - 1);
  bounds.x1 = Math.max(bounds.x1, mauer.x1 + 1);
  bounds.y1 = Math.max(bounds.y1, mauer.y1 + 1);
  // ganze Bodenfläche: ein Streifen Gelände um die Mauer herum, dazu die Straße
  const ground: Rect = { x0: STRASSE.x0 - 6, y0: STRASSE.y0, x1: mauer.x1 + 8, y1: mauer.y1 + 8 };

  // Möbel auf das 1/16-Raster einrasten (pixelgenau; die Maße oben sind gerundet notiert)
  const rast = (v: number) => Math.round(v * 16) / 16;
  for (const pr of props) pr.rect = { x0: rast(pr.rect.x0), y0: rast(pr.rect.y0), x1: rast(pr.rect.x1), y1: rast(pr.rect.y1) };

  return {
    cellCount: cells,
    wings,
    rooms,
    cells: cellGeoms,
    props,
    wallEdges,
    posts,
    doors,
    gates,
    fenceEdges,
    fencePosts,
    mauer,
    ground,
    spots,
    bounds,
    seats,
    cookSpots,
    kantineTables: tables,
    showers,
    roomAt: (gx, gy) => tiles.get(key(Math.floor(gx), Math.floor(gy))),
    wingLength: (w) => Math.max(CELL_W, pairsInWing(Math.max(0, Math.min(w, wings - 1))) * CELL_W),
  };
}
