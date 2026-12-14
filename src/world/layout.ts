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
export const PAIRS_PER_WING = 6;
/** Gang-Länge eines fertigen Blocks in Kacheln – dahinter beginnt der Duschraum */
export const WING_LEN = PAIRS_PER_WING * 3;
/** Duschraum: so breit (x) und so viele Duschen passen sichtbar hinein */
export const SHOWER_W = 4;
export const MAX_SHOWERS = 8;
/** Abstand zwischen zwei Zellengängen in Kacheln (Zellen 3 + Gang 2 + Zellen 3) */
export const WING_PITCH = 8;
/**
 * Zelle: 3 × 3 Kacheln (Styleguide-Mindestgröße ist 2×3). Ein Hochbett (1×2) an der Westwand, die Tür
 * in der Mitte der Vorderseite, das Klo rechts neben der Tür. Die Ostseite hinten bleibt frei –
 * dort ist Platz für spätere, sichtbare Zellen-Upgrades.
 */
export const CELL_W = 3;
export const CELL_D = 3;
/**
 * Betten pro gezeichneter Zelle. Folgt aus dem Raumdesign (ein Hochbett = zwei Schlafplätze, unten und oben),
 * ist also kein Balancing-Wert. Die Welt zeichnet Betten ÷ 2 Zellen.
 */
export const BEDS_PER_CELL = 2;

/** Wo Häftlinge von draußen auftauchen / das Tor steht */
export const GATE_X = -8;
export const SPAWN = { x: -15.5, y: 1 };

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
/** Wachraum südlich der Aufnahme: hier starten die Wachen ihre Runde */
export const WACHRAUM: Rect = { x0: -8, y0: 3, x1: -2, y1: 7 };
/** Stromraum südlich des Wachraums (Generatoren) und Wasserwerk daneben (Pumpen und Tanks) */
export const STROMRAUM: Rect = { x0: -8, y0: 7, x1: -2, y1: 11 };
export const WASSERWERK: Rect = { x0: -14, y0: 7, x1: -8, y1: 11 };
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
  | 'hochbett' | 'klo' | 'tisch' | 'schrank' | 'tresen' | 'ausgabe' | 'dusche' | 'regal' | 'generator' | 'tank'
  // Hof, Bibliothek, Außenwelt, Ruinen, Fahrzeuge (Grafik: blocks.ts)
  | 'hantelbank' | 'klimmzug' | 'korb' | 'bank' | 'buecherregal' | 'schutt' | 'wachturm' | 'baum' | 'bus' | 'polizeiauto';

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
  wallEdges: { gx: number; gy: number; axis: Axis }[];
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
  flurRects.push({ x0: -2, y0: -8, x1: 0, y1: 0 });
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
  rooms.push(aufnahme, verwaltung, kantine, wachraum, stromraum, wasserwerk);
  // Wachraum ↔ Stromraum, Stromraum ↔ Wasserwerk (die Pumpen hängen am Strom)
  openings.add(edgeKey(-5, 7, 'y'));
  openings.add(edgeKey(-4, 7, 'y'));
  openings.add(edgeKey(-8, 8, 'x'));
  openings.add(edgeKey(-8, 9, 'x'));
  // Generatoren an der Nordwand des Stromraums, Tanks an der Nordwand des Wasserwerks
  const gens = Math.max(1, Math.min(MAX_GENERATORS, Math.floor(opts.generators ?? 1)));
  for (let i = 0; i < gens; i++) {
    const x0 = -7.5 + i * 1.25;
    props.push({ kind: 'generator', rect: { x0, y0: 7.5, x1: x0 + 1, y1: 9 }, room: 'stromraum' });
  }
  const tankCount = Math.max(1, Math.min(MAX_TANKS, Math.floor(opts.tanks ?? 1)));
  for (let i = 0; i < tankCount; i++) {
    const x0 = -13.5 + i * 1.25;
    props.push({ kind: 'tank', rect: { x0, y0: 7.5, x1: x0 + 1, y1: 8.5 }, room: 'wasserwerk' });
  }
  // Wachraum ↔ Aufnahme (Südwand der Aufnahme)
  openings.add(edgeKey(-5, 3, 'y'));
  openings.add(edgeKey(-4, 3, 'y'));
  // Einrichtung: Spinde an der Westwand, Pult mit Monitoren
  props.push({ kind: 'schrank', rect: { x0: -7.75, y0: 4.25, x1: -7, y1: 6.75 }, room: 'wachraum' });
  props.push({ kind: 'tisch', rect: { x0: -3.5, y0: 5, x1: -2.5, y1: 6.5 }, room: 'wachraum' });
  // Kantine ↔ Nordarm des Flurs (Ostwand der Kantine)
  openings.add(edgeKey(-2, -7, 'x'));
  openings.add(edgeKey(-2, -6, 'x'));
  // Tor (Westseite der Aufnahme), Aufnahme → Flur, Verwaltung → Aufnahme
  openings.add(edgeKey(GATE_X, 0, 'x'));
  openings.add(edgeKey(GATE_X, 1, 'x'));
  openings.add(edgeKey(-2, 0, 'x'));
  openings.add(edgeKey(-2, 1, 'x'));
  openings.add(edgeKey(-5, -1, 'y'));
  openings.add(edgeKey(-4, -1, 'y'));

  // Einrichtung: Tresen der Aufnahme, Schreibtisch + Schrank der Verwaltung
  // (Maße in Vielfachen von 1/16 Kachel, damit alles pixelgenau auf dem Raster sitzt)
  props.push({ kind: 'tresen', rect: { x0: -7, y0: -0.8125, x1: -5.25, y1: -0.1875 }, room: 'aufnahme' });
  props.push({ kind: 'tisch', rect: { x0: -6.5, y0: -3.75, x1: -4.5, y1: -2.625 }, room: 'verwaltung' });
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
    openings.add(edgeKey(col + 1, north ? wy : wy + 2, 'y'));

    // Hochbett (1×2) an der Westwand, Kopfende an der Rückwand. Davor die Türreihe:
    // Mitte = Tür, rechts das Klo. Rechts vom Hochbett bleibt Platz für spätere Upgrades.
    const bedY0 = north ? wy - CELL_D : wy + 2 + 1;
    const bunk: Rect = { x0: col, y0: bedY0, x1: col + 1, y1: bedY0 + 2 };
    // Leiter am Fußende (zur Tür hin): dort steigt man hoch und runter
    const standY = north ? bedY0 + 1.5 : bedY0 + 0.5;
    const beds: [BedSpot, BedSpot] = [
      { x: col + 1.5, y: standY, z: 0, rect: bunk },
      { x: col + 0.5, y: standY, z: BUNK_LIFT, rect: bunk },
    ];
    const freeRow = north ? wy - 1 : wy + 2;
    const toilet: Rect = { x0: col + 2, y0: freeRow, x1: col + 3, y1: freeRow + 1 };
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
      props.push({ kind: 'regal', rect: { x0: col + 1, y0: ry0, x1: col + 2, y1: ry0 + 0.5 }, room: id, flip: !north, variant: f.tv ? 1 : 0 });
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
    openings.add(edgeKey(WING_LEN, wy, 'x'));
    openings.add(edgeKey(WING_LEN, wy + 1, 'x'));
    // Duschen in zwei Reihen (an der Nordwand und vor der Südwand), je 4; die ersten an der Nordwand
    const spots: { x: number; y: number }[] = [];
    for (let i = 0; i < showerCount; i++) {
      const row = i < 4 ? 0 : 1;
      const x = WING_LEN + 0.5 + (i % 4);
      const y = row === 0 ? wy - CELL_D + 0.5 : wy + 2 + CELL_D - 0.5;
      spots.push({ x, y });
      props.push({ kind: 'dusche', rect: { x0: x - 0.5, y0: y - 0.5, x1: x + 0.5, y1: y + 0.5 }, room: id });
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
    wallEdges.push({ gx, gy, axis });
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
  const posts = [...postSet].map((k) => {
    const [gx, gy] = k.split(',').map(Number);
    return { gx, gy };
  });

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

  return {
    cellCount: cells,
    wings,
    rooms,
    cells: cellGeoms,
    props,
    wallEdges,
    posts,
    bounds,
    seats,
    cookSpots,
    kantineTables: tables,
    showers,
    roomAt: (gx, gy) => tiles.get(key(Math.floor(gx), Math.floor(gy))),
    wingLength: (w) => Math.max(CELL_W, pairsInWing(Math.max(0, Math.min(w, wings - 1))) * CELL_W),
  };
}
