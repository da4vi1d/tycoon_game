/**
 * Layout der Pixelwelt – reine Geometrie, keine Grafik.
 *
 * Aus der Zellenzahl (die aus den Betten der Simulation folgt) entsteht der Grundriss:
 * Räume, Wände, Türen, Möbel und die Wege der Häftlinge. Das Layout wächst nur nach hinten
 * (neue Zellen kommen an), bestehende Räume wandern nie.
 *
 * Koordinaten in Kacheln (gx rechts-unten, gy links-unten, siehe iso.ts).
 *
 *            Verwaltung
 *   Tor →  Aufnahme ── Flur ═══ Zellengang (Zellen links & rechts, je 3×3)
 *                        │
 *                        ╞═══ weiterer Zellengang (ab 13. Zellenpaar) …
 */
import type { UpgradeId } from '../game/balance';
import { UNITS } from './iso';

export interface Rect {
  x0: number;
  y0: number;
  /** exklusiv */
  x1: number;
  y1: number;
}

export type RoomType = 'zelle' | 'flur' | 'aufnahme' | 'verwaltung';

export interface Room {
  id: string;
  type: RoomType;
  name: string;
  /** Welches Upgrade ein Klick auf den Raum öffnet (Flure: keins) */
  upgrade?: UpgradeId;
  rects: Rect[];
  /** Räume mit gleicher Gruppe haben keine Wand zwischeneinander */
  group: string;
}

export type Axis = 'x' | 'y';

/** Zellen pro Seite eines Zellengangs */
export const PAIRS_PER_WING = 6;
/** Abstand zwischen zwei Zellengängen in Kacheln (Zellen 3 + Gang 2 + Zellen 3) */
export const WING_PITCH = 8;
/**
 * Zelle: 3 × 3 Kacheln (Styleguide-Mindestgröße ist 2×3). Betten an den Seitenwänden, Mittelgang
 * dazwischen, Tür in der Mitte der Vorderseite, Klo rechts neben der Tür.
 */
export const CELL_W = 3;
export const CELL_D = 3;
/**
 * Betten pro gezeichneter Zelle. Folgt aus dem Raumdesign (zwei 1×2-Betten pro Zelle),
 * ist also kein Balancing-Wert. Die Welt zeichnet Betten ÷ 2 Zellen.
 */
export const BEDS_PER_CELL = 2;

/** Wo Häftlinge von draußen auftauchen / das Tor steht */
export const GATE_X = -8;
export const SPAWN = { x: -15.5, y: 1 };

export interface BedSpot {
  /** Stehpunkt auf dem Bett */
  x: number;
  y: number;
  /** Fläche des Betts in Kacheln (für die Tiefensortierung) */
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
  /** Mittelgang zwischen den Betten (Knotenpunkt für Wege) */
  hub: { x: number; y: number };
  beds: [BedSpot, BedSpot];
  toilet: Rect;
}

export type PropKind = 'bett' | 'klo' | 'tisch' | 'schrank' | 'tresen';

export interface Prop {
  kind: PropKind;
  /** Fläche in Kacheln (auch Bruchteile) */
  rect: Rect;
  room: string;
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
export const propDepth = (r: Rect): number => ((r.x0 + r.x1) / 2 + (r.y0 + r.y1) / 2) * UNITS - PROP_DEPTH_BIAS;

export const edgeKey = (gx: number, gy: number, axis: Axis) => `${axis}:${gx},${gy}`;

/** Wie viele Zellen die Welt für so viele Betten zeichnet */
export function cellsForBeds(beds: number): number {
  return Math.max(1, Math.ceil(beds / BEDS_PER_CELL));
}

export function buildLayout(cellCount: number): Layout {
  const cells = Math.max(1, Math.floor(cellCount));
  const pairs = Math.ceil(cells / 2);
  const wings = Math.ceil(pairs / PAIRS_PER_WING);

  const rooms: Room[] = [];
  const props: Prop[] = [];
  const openings = new Set<string>();

  // --- Flure ---
  const flurRects: Rect[] = [];
  const pairsInWing = (w: number) => Math.min(PAIRS_PER_WING, pairs - w * PAIRS_PER_WING);
  for (let w = 0; w < wings; w++) {
    flurRects.push({ x0: 0, y0: w * WING_PITCH, x1: pairsInWing(w) * CELL_W, y1: w * WING_PITCH + 2 });
  }
  // Querflur zwischen Aufnahme und den Zellengängen
  flurRects.push({ x0: -2, y0: 0, x1: 0, y1: (wings - 1) * WING_PITCH + 2 });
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
  rooms.push(aufnahme, verwaltung);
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

    // Betten (1×2) liegen an der Rückwand ganz links und ganz rechts, dazwischen der Mittelgang.
    // Davor die Türreihe: links frei, Mitte = Tür, rechts das Klo.
    const bedY0 = north ? wy - CELL_D : wy + 2 + 1;
    const bedRect = (c: number): Rect => ({ x0: c, y0: bedY0, x1: c + 1, y1: bedY0 + 2 });
    const standY = north ? bedY0 + 1.5 : bedY0 + 0.5;
    // Man steht auf der Innenhälfte des Betts, damit die Schultern nicht in der Wand verschwinden
    const beds: [BedSpot, BedSpot] = [
      { x: col + 0.75, y: standY, rect: bedRect(col) },
      { x: col + 2.25, y: standY, rect: bedRect(col + 2) },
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
    props.push({ kind: 'bett', rect: beds[0].rect, room: id });
    props.push({ kind: 'bett', rect: beds[1].rect, room: id });
    props.push({ kind: 'klo', rect: toilet, room: id });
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
    roomAt: (gx, gy) => tiles.get(key(Math.floor(gx), Math.floor(gy))),
    wingLength: (w) => pairsInWing(Math.max(0, Math.min(w, wings - 1))) * CELL_W,
  };
}
