/**
 * Layout der Pixelwelt – reine Geometrie, keine Grafik.
 *
 * Aus der Zellenzahl (die aus den Betten der Simulation folgt) entsteht der Grundriss:
 * Räume, Wände, Türen, Möbel und die Wege der Häftlinge. Das Layout wächst nur nach hinten
 * (neue Zellen kommen an), bestehende Räume wandern nie.
 *
 * Koordinaten in Kacheln (gx rechts-unten, gy links-unten, siehe iso.ts).
 *
 *            Kantine ── Flur (Nordarm)
 *            Verwaltung   │
 *   Tor →  Aufnahme ── Flur ═══ Zellengang (Zellen links & rechts, je 3×3)
 *                        │
 *                        ╞═══ weiterer Zellengang (ab 13. Zellenpaar) …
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

export type RoomType = 'zelle' | 'flur' | 'aufnahme' | 'verwaltung' | 'kantine' | 'duschen' | 'wachraum' | 'strom' | 'wasser' | 'hof' | 'bibliothek' | 'schleuse';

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
export const PAIRS_PER_WING = 6;
/** Gang-Länge eines fertigen Blocks in Kacheln – dahinter beginnt der Duschraum */
export const WING_LEN = PAIRS_PER_WING * CELL_W;
/** Duschraum: so breit (x) und so viele Duschen passen sichtbar hinein */
export const SHOWER_W = 4;
export const MAX_SHOWERS = 8;
/** Abstand zwischen zwei Zellengängen in Kacheln (Zelle + Gang 2 + Zelle) */
export const WING_PITCH = 2 + 2 * CELL_D;
/**
 * Betten pro gezeichneter Zelle. Folgt aus dem Raumdesign (ein Hochbett = zwei Schlafplätze, unten und oben),
 * ist also kein Balancing-Wert. Die Welt zeichnet Betten ÷ 2 Zellen.
 */
export const BEDS_PER_CELL = 2;

/** Wo Häftlinge von draußen auftauchen / das Tor steht */
export const GATE_X = -8;
/** Hier steigen Neuzugänge aus dem Fahrzeug (draußen auf der Straße, vor dem Tor in der Mauer) */
/** Hierhin laufen Entlassene (draußen vor dem eigenen Ausgang), dort verschwinden sie */
export const EXIT_SPOT = { x: -12.5, y: 2.5 };
export const SPAWN = { x: -12.5, y: 2.6 };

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

/** Mauer um das Gelände: Westseite mit Tor (zwei Kacheln breit), Rest rundherum */
export const MAUER_X0 = -26;
export const MAUER_Y0 = -18;
export const MAUER_X1 = 32;
/** Einfahrtstor in der Westmauer (vier Kacheln breit: y 0 bis 3, ein Bus passt mit Platz zum Wenden durch) */
export const TOR_Y = 0;
export const TOR_W = 4;
/** Fahrzeughof zwischen Tor und Aufnahme (Boden, kein Raum): hier hält und wendet der Bus */
export const FAHRZEUGHOF: Rect = { x0: -26, y0: -3, x1: -8, y1: 15 };
/** Straße vor dem Tor: läuft von Norden nach Süden (gy-Achse), Fahrbahn 3 Kacheln breit */
export const STRASSE: Rect = { x0: -32, y0: -40, x1: -29, y1: 40 };
/** Die Fahrzeuge fahren auf dieser x-Linie (Mitte der rechten Spur, Front zeigt nach +y) */
export const STRASSE_SPUR_X = -30.5;

/** Hof (Freigelände, innerhalb der Mauer) – zwei kleine Zipfel am Flur, Hauptfläche dahinter */
export const HOF_RECTS: Rect[] = [
  { x0: 0, y0: -14, x1: 2, y1: -12 },
  { x0: 0, y0: -10, x1: 2, y1: -8 },
  { x0: 2, y0: -14, x1: 18, y1: -8 },
];
/** Schleuse zwischen Flur und Hof: zwei Gittertüren hintereinander */
export const SCHLEUSE: Rect = { x0: 0, y0: -12, x1: 2, y1: -10 };
/** Weg zum Hof: Querlinie y der Schleuse */
export const SCHLEUSE_Y = -11;
export const BIBLIOTHEK: Rect = { x0: 0, y0: -8, x1: 7, y1: -4 };
/** y-Linie des Eingangs der Bibliothek (Westwand, zwei Kacheln hoch) */
export const BIB_DOOR_Y = -5;
/** Wege im Hof und in der Bibliothek laufen auf diesen freien Linien (zwischen den Möbeln) */
export const HOF_LANE_Y = -11.75;
export const BIB_LANE_Y = -5.9;
/** Basketballplatz im Hof (Boden mit Linien) */
export const PLATZ: Rect = { x0: 7, y0: -13, x1: 14, y1: -9 };

/** Höhe der oberen Matratze in Bildschirmpixeln: so weit steht eine Figur oben über dem Boden */
export const BUNK_LIFT = 22;

/** Kantine: Tische kommen mit dem Ausbau dazu (Stufe 0 = 1 Tisch), mehr passen nicht in den Raum */
export const MAX_TABLES = 6;
export const SEATS_PER_TABLE = 6;
export const KANTINE: Rect = { x0: -12, y0: -13, x1: -2, y1: -5 };
/** Türkachse der Kantine: hier kommt man aus dem Nordarm des Flurs herein */
export const KANTINE_DOOR_Y = -6.5;
/** Gang in der Kantine zwischen Tischen und Ostwand */
export const KANTINE_AISLE_X = -3.25;
/** Wachraum südlich der Aufnahme (Verwaltungsflügel): hier starten die Wachen ihre Runde */
export const WACHRAUM: Rect = { x0: -8, y0: 3, x1: -2, y1: 7 };
/** Versorgungsflügel im Nordwesten: Stromraum (Generatoren) und Wasserwerk (Pumpen, Tanks) hinter der Kantine */
export const STROMRAUM: Rect = { x0: -8, y0: -17, x1: -2, y1: -13 };
export const WASSERWERK: Rect = { x0: -14, y0: -17, x1: -8, y1: -13 };
/** So viele Generatoren/Tanks passen sichtbar in die Räume (der Ausbau darüber hinaus zählt trotzdem) */
export const MAX_GENERATORS = 4;
export const MAX_TANKS = 4;
export const WACHRAUM_SPOT = { x: -4.5, y: 5 };
/** Querflur-Linie, auf der alle zwischen Zellen, Tor und Kantine laufen */
export const SPINE_X = -1;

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
  | 'hochbett' | 'klo' | 'tisch' | 'schrank' | 'tresen' | 'ausgabe' | 'dusche' | 'regal' | 'fernseher' | 'generator' | 'tank'
  // Hof, Bibliothek, Außenwelt, Ruinen, Fahrzeuge (Grafik: blocks.ts)
  | 'hantelbank' | 'klimmzug' | 'korb' | 'bank' | 'buecherregal' | 'schutt' | 'wachturm' | 'baum' | 'bus' | 'polizeiauto';

/** Wer gehört zu welcher Tür (steuert, wann sie offen ist) */
export type DoorKind = 'zelle' | 'kantine' | 'duschen' | 'hof' | 'bibliothek' | 'tor' | 'schleuse';

/** Eine Gittertür in einer Wandkante (gleiche Kante wie die Wand: axis wie bei wallEdges) */
export interface Door {
  gx: number;
  gy: number;
  axis: Axis;
  kind: DoorKind;
  /** Mitte der Tür in Kacheln (für „ist jemand in der Nähe?“) */
  cx: number;
  cy: number;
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
  /** Ausstattung der Zellen */
  furnish?: Furnish;
  /** Sichtbare Generatoren im Stromraum (mindestens 1, höchstens MAX_GENERATORS) */
  generators?: number;
  /** Sichtbare Tanks im Wasserwerk (mindestens 1, höchstens MAX_TANKS) */
  tanks?: number;
  /** Hof: false = Ruine; sitz = Hof renoviert (Bänke), basket = Basketballplatz, gym = Hanteln */
  hof?: { sitz: boolean; basket: boolean; gym: boolean };
  /** Bibliothek: 0 = Ruine, 1 = renoviert, 2 = mehr Bücher und Tische */
  bibliothek?: number;
}

export function buildLayout(cellCount: number, kantineTables = 1, opts: LayoutOptions = {}): Layout {
  const tables = Math.max(1, Math.min(MAX_TABLES, Math.floor(kantineTables)));
  const cells = Math.max(1, Math.floor(cellCount));
  const pairs = Math.ceil(cells / 2);
  const wings = Math.max(Math.ceil(pairs / PAIRS_PER_WING), Math.floor(opts.blocks ?? 1));
  const showerCount = Math.max(1, Math.min(MAX_SHOWERS, Math.floor(opts.showers ?? 2)));
  const f = opts.furnish ?? NO_FURNISH;
  const bed = Math.max(0, Math.min(MAX_BED, Math.floor(f.bed)));

  const rooms: Room[] = [];
  const props: Prop[] = [];
  const openings = new Set<string>();

  // --- Flure ---
  const flurRects: Rect[] = [];
  const pairsInWing = (w: number) => Math.max(0, Math.min(PAIRS_PER_WING, pairs - w * PAIRS_PER_WING));
  // Jeder gebaute Block hat seinen ganzen Gang (auch wo noch keine Zellen stehen) und am Ende die Duschen
  for (let w = 0; w < wings; w++) {
    flurRects.push({ x0: 0, y0: w * WING_PITCH, x1: WING_LEN, y1: w * WING_PITCH + 2 });
  }
  // Querflur zwischen Aufnahme und den Zellengängen, mit Nordarm zur Kantine
  flurRects.push({ x0: -2, y0: 0, x1: 0, y1: (wings - 1) * WING_PITCH + 2 });
  flurRects.push({ x0: -2, y0: -14, x1: 0, y1: 0 });
  rooms.push({ id: 'flur', type: 'flur', name: 'Flur', rects: flurRects, group: 'flur' });

  // --- Aufnahme & Verwaltung ---
  const aufnahme: Room = {
    id: 'aufnahme',
    type: 'aufnahme',
    name: 'Aufnahme',
    upgrade: 'aufnahme',
    rects: [{ x0: -8, y0: -1, x1: -2, y1: 3 }],
    group: 'aufnahme',
  };
  const verwaltung: Room = {
    id: 'verwaltung',
    type: 'verwaltung',
    name: 'Verwaltung',
    upgrade: 'vertrag',
    rects: [{ x0: -8, y0: -5, x1: -2, y1: -1 }],
    group: 'verwaltung',
  };
  const kantine: Room = {
    id: 'kantine',
    type: 'kantine',
    name: 'Kantine',
    upgrade: 'kantine',
    staff: 'koch',
    rects: [KANTINE],
    group: 'kantine',
  };
  const wachraum: Room = {
    id: 'wachraum',
    type: 'wachraum',
    name: 'Wachraum',
    staff: 'wache',
    rects: [WACHRAUM],
    group: 'wachraum',
  };
  const stromraum: Room = {
    id: 'stromraum',
    type: 'strom',
    name: 'Stromraum',
    upgrade: 'generator',
    rects: [STROMRAUM],
    group: 'stromraum',
  };
  const wasserwerk: Room = {
    id: 'wasserwerk',
    type: 'wasser',
    name: 'Wasserwerk',
    upgrade: 'pumpe',
    rects: [WASSERWERK],
    group: 'wasserwerk',
  };
  const hofOpt = opts.hof ?? { sitz: false, basket: false, gym: false };
  const bibLevel = Math.max(0, Math.min(2, Math.floor(opts.bibliothek ?? 0)));
  const hof: Room = { id: 'hof', type: 'hof', name: 'Hof', upgrade: 'hof', rects: HOF_RECTS, group: 'hof' };
  const bibliothek: Room = { id: 'bibliothek', type: 'bibliothek', name: 'Bibliothek', upgrade: 'bibliothek', rects: [BIBLIOTHEK], group: 'bibliothek' };
  const schleuse: Room = { id: 'schleuse', type: 'schleuse', name: 'Schleuse', rects: [SCHLEUSE], group: 'schleuse' };
  rooms.push(aufnahme, verwaltung, kantine, wachraum, stromraum, wasserwerk, hof, bibliothek, schleuse);
  const doors: Door[] = [];
  const doorPosts: { gx: number; gy: number }[] = [];
  const addDoor = (gx: number, gy: number, axis: Axis, kind: DoorKind) => {
    openings.add(edgeKey(gx, gy, axis));
    doors.push({ gx, gy, axis, kind, cx: axis === 'x' ? gx : gx + 0.5, cy: axis === 'x' ? gy + 0.5 : gy });
    doorPosts.push(axis === 'x' ? { gx, gy } : { gx, gy }, axis === 'x' ? { gx, gy: gy + 1 } : { gx: gx + 1, gy });
  };
  // Bibliothek: Tür in der Westwand (vom Nordarm des Flurs)
  addDoor(0, BIB_DOOR_Y - 1, 'x', 'bibliothek');
  addDoor(0, BIB_DOOR_Y, 'x', 'bibliothek');
  // Schleuse: zwei Gittertüren hintereinander (Flur → Schleuse → Hof)
  for (const x of [0, 2]) {
    addDoor(x, SCHLEUSE_Y - 1, 'x', 'hof');
    addDoor(x, SCHLEUSE_Y, 'x', 'hof');
  }
  // Wachraum ↔ Stromraum, Stromraum ↔ Wasserwerk (die Pumpen hängen am Strom)
  // Versorgungsflügel: Kantine ↔ Stromraum, Kantine ↔ Wasserwerk, Stromraum ↔ Wasserwerk
  openings.add(edgeKey(-5, -13, 'y'));
  openings.add(edgeKey(-4, -13, 'y'));
  openings.add(edgeKey(-11, -13, 'y'));
  openings.add(edgeKey(-10, -13, 'y'));
  openings.add(edgeKey(-8, -16, 'x'));
  openings.add(edgeKey(-8, -15, 'x'));
  // Generatoren an der Nordwand des Stromraums, Tanks an der Nordwand des Wasserwerks
  const gens = Math.max(1, Math.min(MAX_GENERATORS, Math.floor(opts.generators ?? 1)));
  for (let i = 0; i < gens; i++) {
    const x0 = -7.5 + i * 1.25;
    props.push({ kind: 'generator', rect: { x0, y0: -16.5, x1: x0 + 1, y1: -15 }, room: 'stromraum' });
  }
  const tankCount = Math.max(1, Math.min(MAX_TANKS, Math.floor(opts.tanks ?? 1)));
  for (let i = 0; i < tankCount; i++) {
    const x0 = -13.5 + i * 1.25;
    props.push({ kind: 'tank', rect: { x0, y0: -16.5, x1: x0 + 1, y1: -15.5 }, room: 'wasserwerk' });
  }
  // Wachraum ↔ Aufnahme (Südwand der Aufnahme)
  openings.add(edgeKey(-5, 3, 'y'));
  openings.add(edgeKey(-4, 3, 'y'));
  // Einrichtung: Spinde an der Westwand, Pult mit Monitoren
  props.push({ kind: 'schrank', rect: { x0: -7.75, y0: 4.25, x1: -7, y1: 6.75 }, room: 'wachraum' });
  props.push({ kind: 'tisch', rect: { x0: -3.5, y0: 5, x1: -2.5, y1: 6.5 }, room: 'wachraum' });
  // Kantine ↔ Nordarm des Flurs (Ostwand der Kantine)
  addDoor(-2, -7, 'x', 'kantine');
  addDoor(-2, -6, 'x', 'kantine');
  // Tor (Westseite der Aufnahme), Aufnahme → Flur, Verwaltung → Aufnahme
  openings.add(edgeKey(GATE_X, 0, 'x'));
  openings.add(edgeKey(GATE_X, 1, 'x'));
  // eigener Ausgang für Entlassene: eine Kachel südlich vom Einlass, damit sich Ein- und Ausgang nicht begegnen
  openings.add(edgeKey(GATE_X, 2, 'x'));
  // Sicherheitsschleuse zwischen Verwaltungsflügel und Zellengang: zwei Gittertüren hintereinander (x = -2 und x = 0)
  for (const x of [-2, 0]) {
    addDoor(x, 0, 'x', 'schleuse');
    addDoor(x, 1, 'x', 'schleuse');
  }
  // Schalterwand: die Nordwand der Aufnahme ist offen, die Tresen stehen davor
  for (let gx = -8; gx < -2; gx++) openings.add(edgeKey(gx, -1, 'y'));

  // Einrichtung: Tresen der Aufnahme, Schreibtisch + Schrank der Verwaltung
  // (Maße in Vielfachen von 1/16 Kachel, damit alles pixelgenau auf dem Raster sitzt)
  for (let i = 0; i < MAX_SCHALTER; i++) {
    const cx = SCHALTER_X0 + i * SCHALTER_PITCH;
    props.push({ kind: 'tresen', rect: { x0: cx - 0.6875, y0: -0.8125, x1: cx + 0.6875, y1: -0.1875 }, room: 'aufnahme' });
  }
  props.push({ kind: 'tisch', rect: { x0: -6.5, y0: -4.875, x1: -4.5, y1: -3.75 }, room: 'verwaltung' });
  props.push({ kind: 'schrank', rect: { x0: -3.625, y0: -4.875, x1: -2.375, y1: -3.625 }, room: 'verwaltung' });

  // Kantine: Essensausgabe an der Nordwand (die Köche stehen dahinter), Tische davor
  // Die Ausgabe besteht aus 5 Stücken à 1,5 Kacheln – ein langes Möbel ließe sich nicht richtig
  // tiefensortieren (die Köche dahinter würden mal davor, mal dahinter gezeichnet)
  for (let i = 0; i < 5; i++) {
    const x0 = -11.5 + i * 1.5;
    props.push({ kind: 'ausgabe', rect: { x0, y0: -12, x1: x0 + 1.5, y1: -11.375 }, room: 'kantine' });
  }
  // je Ausgabe-Stück ein Koch, mittig dahinter (Reihenfolge: erst die Mitte, dann nach außen)
  const cookSpots = [2, 1, 3, 0, 4].map((i) => ({ x: -11.5 + i * 1.5 + 0.75, y: -12.5 }));
  const seats: { x: number; y: number }[] = [];
  // Tische in zwei Spalten × drei Reihen; neue Tische kommen erst nah an der Ausgabe dazu
  const rowY = [-10, -8.25, -6.5];
  const colX = [-7.5, -11.5];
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
    const col = (pair % PAIRS_PER_WING) * CELL_W;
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
    props.push({ kind: 'hochbett', rect: bunk, room: id, flip: !north, variant: bed });
    props.push({ kind: 'klo', rect: toilet, room: id });
    // Regal an der Rückwand, mittlere Spalte (dort läuft niemand). Bei Südzellen ist die
    // Rückwand eine vordere Wand – das Regal ist deshalb höher als die Wand und schaut drüber.
    if (f.shelf) {
      const ry0 = north ? wy - CELL_D : wy + 2 + CELL_D - 0.5;
      props.push({ kind: 'regal', rect: { x0: col + 1, y0: ry0, x1: col + 2, y1: ry0 + 0.5 }, room: id, flip: !north, variant: 0 });
    }
    // Fernseher hängt hoch an einer sichtbaren Wand und zeigt in die Zelle:
    // Nordzellen an der Rückwand, Südzellen an der Westwand (die Rückwand dort zeigt von der Kamera weg)
    if (f.tv) {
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
      upgrade: 'duschen',
      rects: [{ x0: WING_LEN, y0: wy - CELL_D, x1: WING_LEN + SHOWER_W, y1: wy + 2 + CELL_D }],
      group: id,
    });
    addDoor(WING_LEN, wy, 'x', 'duschen');
    addDoor(WING_LEN, wy + 1, 'x', 'duschen');
    // Duschen in zwei Reihen (an der Nordwand und vor der Südwand), je 4; die ersten an der Nordwand
    const spots: { x: number; y: number }[] = [];
    for (let i = 0; i < showerCount; i++) {
      const row = i < 4 ? 0 : 1;
      const x = WING_LEN + 0.5 + (i % 4);
      const y = row === 0 ? wy - CELL_D + 0.5 : wy + 2 + CELL_D - 0.5;
      spots.push({ x, y });
      props.push({ kind: 'dusche', rect: { x0: x - 0.5, y0: y - 0.5, x1: x + 0.5, y1: y + 0.5 }, room: id, flip: row === 1 });
    }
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

  // --- Hof, Bibliothek: Einrichtung oder Ruine ---
  const spots: Layout['spots'] = { sitz: [], platz: [], gym: [], lesen: [] };
  const rubble = (list: Rect[], room: string) => {
    for (const r of list) props.push({ kind: 'schutt', rect: r, room, variant: 0 });
  };
  if (!hofOpt.sitz) {
    rubble(
      [
        { x0: 4, y0: -13, x1: 5, y1: -12 },
        { x0: 6, y0: -10, x1: 7, y1: -9 },
        { x0: 9, y0: -12, x1: 10, y1: -11 },
        { x0: 12, y0: -10, x1: 13, y1: -9 },
        { x0: 15, y0: -13, x1: 16, y1: -12 },
        { x0: 16, y0: -10, x1: 17, y1: -9 },
      ],
      'hof',
    );
  } else {
    // Sitzbereich: zwei Bänke im Westen des Hofs, davor/dazwischen stehen sie herum
    props.push({ kind: 'bank', rect: { x0: 3, y0: -13, x1: 5, y1: -12 }, room: 'hof' });
    props.push({ kind: 'bank', rect: { x0: 3, y0: -9.5, x1: 5, y1: -8.5 }, room: 'hof' });
    spots.sitz.push({ x: 3.5, y: -11.4 }, { x: 4.5, y: -11.4 }, { x: 3.5, y: -10.1 }, { x: 4.5, y: -10.1 }, { x: 5.8, y: -10.6 });
    if (hofOpt.basket) {
      props.push({ kind: 'korb', rect: { x0: 7, y0: -11.5, x1: 8, y1: -10.5 }, room: 'hof' });
      props.push({ kind: 'korb', rect: { x0: 13, y0: -11.5, x1: 14, y1: -10.5 }, room: 'hof' });
      for (const [x, y] of [[9, -11], [10.5, -12.2], [10.5, -9.8], [12, -11.4], [11.5, -10.2], [9.2, -12.4]]) spots.platz.push({ x, y });
    }
    if (hofOpt.gym) {
      props.push({ kind: 'hantelbank', rect: { x0: 15, y0: -13, x1: 17, y1: -12 }, room: 'hof' });
      props.push({ kind: 'hantelbank', rect: { x0: 15, y0: -11, x1: 17, y1: -10 }, room: 'hof' });
      props.push({ kind: 'klimmzug', rect: { x0: 15, y0: -9.5, x1: 17, y1: -8.5 }, room: 'hof' });
      for (const [x, y] of [[16, -11.5], [14.6, -12.5], [14.6, -9.9], [14.6, -11.5], [17.5, -11.5]]) spots.gym.push({ x, y });
    }
  }
  if (bibLevel === 0) {
    rubble(
      [
        { x0: 2, y0: -6.5, x1: 3, y1: -5.5 },
        { x0: 4, y0: -7.5, x1: 5, y1: -6.5 },
        { x0: 5.5, y0: -5, x1: 6.5, y1: -4 },
      ],
      'bibliothek',
    );
  } else {
    // Regale an der Nordwand und ein Lesetisch; Stufe 2: zwei Regale an der Südwand dazu
    props.push({ kind: 'buecherregal', rect: { x0: 1, y0: -7.5, x1: 3, y1: -6.5 }, room: 'bibliothek' });
    props.push({ kind: 'buecherregal', rect: { x0: 4, y0: -7.5, x1: 6, y1: -6.5 }, room: 'bibliothek' });
    props.push({ kind: 'tisch', rect: { x0: 3, y0: -5.5, x1: 5, y1: -4.5 }, room: 'bibliothek' });
    spots.lesen.push({ x: 3.5, y: -6 }, { x: 4.5, y: -6 }, { x: 2, y: -5 }, { x: 6, y: -5.9 }, { x: 5.5, y: -5.9 });
    if (bibLevel >= 2) {
      props.push({ kind: 'buecherregal', rect: { x0: 1, y0: -4.8, x1: 3, y1: -4 }, room: 'bibliothek' });
      props.push({ kind: 'buecherregal', rect: { x0: 5, y0: -4.8, x1: 7, y1: -4 }, room: 'bibliothek' });
      spots.lesen.push({ x: 2, y: -6 }, { x: 6.4, y: -6 });
    }
  }

  // --- Mauer, Zaun, Wachtürme, Bäume ---
  const southEnd = Math.max(FAHRZEUGHOF.y1 - 3, (wings - 1) * WING_PITCH + 2 + CELL_D);
  const mauer: Rect = { x0: MAUER_X0, y0: MAUER_Y0, x1: MAUER_X1, y1: southEnd + 3 };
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

  return {
    cellCount: cells,
    wings,
    rooms,
    cells: cellGeoms,
    props,
    wallEdges,
    posts,
    doors,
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
