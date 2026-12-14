/**
 * Platzhalter-Grafik für die Welt: Bodenkacheln, Wände, Möbel als einfache Iso-Blöcke
 * in Palettenfarben (bis die KI-Grafiken fertig sind, Phase 4).
 *
 * Alles pixelgenau mit 2:1-Kanten, Licht von links oben:
 *   Oberseite = hell · linke Seite = mittel · rechte Seite = dunkel (Styleguide Abschnitt 3).
 * Große Flächen nur aus #2e222f–#7f708a, keine Rollenfarben, keine weißen Wände.
 * Reine Pixeldaten – der Test prüft diese Regeln.
 */
import { UNITS, TILE_H, TILE_W } from './iso';
import { C } from './palette';
import { PixelGrid } from './pixels';
import { BUNK_LIFT, type PropKind, type Rect, type RoomType } from './layout';
import { mulberry32 } from './rng';

export interface Material {
  top: string;
  left: string;
  right: string;
  /** Glanzkante vorn an der Oberseite */
  edge: string;
}

export const MAT = {
  beton: { top: C.b4, left: C.b3, right: C.b2, edge: C.b5 },
  rahmen: { top: C.b2, left: C.b1, right: C.b0, edge: C.b3 },
  metall: { top: C.b3, left: C.b2, right: C.b1, edge: C.b4 },
  matratze: { top: C.b3, left: C.b2, right: C.b1, edge: C.b4 },
  decke: { top: '#966c6c', left: '#694f62', right: '#45293f', edge: '#ab947a' },
  kissen: { top: C.b4, left: C.b3, right: C.b2, edge: C.b5 },
  porzellan: { top: C.b5, left: C.b4, right: C.b3, edge: C.weiss },
  holz: { top: '#ab947a', left: '#966c6c', right: '#694f62', edge: '#c7dcd0' },
  matratzeDick: { top: C.b4, left: C.b3, right: C.b2, edge: C.b5 },
  wolldecke: { top: '#cf657f', left: '#a24b6f', right: '#753c54', edge: '#ed8099' },
  buchRot: { top: '#b33831', left: '#b33831', right: '#6e2727', edge: '#ea4f36' },
  buchGruen: { top: '#239063', left: '#239063', right: '#165a4c', edge: '#1ebc73' },
  buchGelb: { top: '#a2a947', left: '#a2a947', right: '#676633', edge: '#d5e04b' },
  bildschirm: { top: '#0eaf9b', left: '#30e1b9', right: '#0b8a8f', edge: '#8ff8e2' },
  fliese: { top: C.b4, left: C.b3, right: C.b2, edge: C.b5 },
  // Wasser: helles Blau aus dem Styleguide (nicht das Wachen-Blau)
  wasser: { top: '#8fd3ff', left: '#8fd3ff', right: '#8fd3ff', edge: '#8ff8e2' },
  // Tanks: tiefes Blau (nicht das Wachen-Blau #4d9be6)
  tank: { top: '#8fd3ff', left: '#4d65b4', right: '#484a77', edge: '#c7dcd0' },
  gelb: { top: '#f9c22b', left: '#a2a947', right: '#676633', edge: '#d5e04b' },
  holzDunkel: { top: '#966c6c', left: '#694f62', right: '#45293f', edge: '#ab947a' },
} satisfies Record<string, Material>;

export interface Box {
  /** Ecken in Teileinheiten (1 Kachel = 16), z in Pixeln Höhe */
  x0: number;
  y0: number;
  z0: number;
  x1: number;
  y1: number;
  z1: number;
  mat: Material;
}

export interface Art {
  grid: PixelGrid;
  /** Lage des Bezugspunkts (x0=0, y0=0, z=0 der ersten Ecke) im Raster */
  ox: number;
  oy: number;
}

const sx = (x: number, y: number) => (x - y) * 2;
const sy = (x: number, y: number, z: number) => x + y - z;

/**
 * Muss Quader a VOR b gezeichnet werden? Ja, wenn a auf mindestens einer Achse ganz auf der
 * hinteren Seite liegt (kleineres x, kleineres y oder darunter) und b auf keiner Achse ganz hinter a.
 * Liegen beide je auf einer Achse hinter dem anderen, überdecken sie sich auf dem Bildschirm nicht –
 * dann ist die Reihenfolge egal.
 */
function behind(a: Box, b: Box): boolean {
  const aFirst = a.x1 <= b.x0 || a.y1 <= b.y0 || a.z1 <= b.z0;
  const bFirst = b.x1 <= a.x0 || b.y1 <= a.y0 || b.z1 <= a.z0;
  return aFirst && !bFirst;
}

/**
 * Zeichenreihenfolge: hinten/unten zuerst. Früher nur nach der Mitte der Grundfläche sortiert –
 * das ging schief, sobald ein Möbel gespiegelt wurde (Hochbett der Südzellen: die Matratze
 * landete über der Decke). Jetzt: echte Abhängigkeiten zuerst, bei Gleichstand wie bisher nach der Mitte.
 */
export function sortBoxes(boxes: Box[]): Box[] {
  const key = (b: Box) => b.x0 + b.x1 + b.y0 + b.y1;
  const rest = [...boxes].sort((a, b) => key(a) - key(b) || a.z0 - b.z0);
  const out: Box[] = [];
  while (rest.length) {
    // erster Quader (in der alten Reihenfolge), vor dem kein anderer verbleibender gezeichnet werden muss
    let i = rest.findIndex((b) => !rest.some((o) => o !== b && behind(o, b)));
    if (i < 0) i = 0; // Zyklus (kommt bei unseren Möbeln nicht vor) → alte Reihenfolge
    out.push(rest.splice(i, 1)[0]);
  }
  return out;
}

/** Zeichnet beliebig viele Quader zu einem Sprite (Tiefenreihenfolge: hinten zuerst). Mit Outline. */
export function renderBoxes(boxes: Box[]): Art {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const b of boxes) {
    for (const x of [b.x0, b.x1]) {
      for (const y of [b.y0, b.y1]) {
        for (const z of [b.z0, b.z1]) {
          minX = Math.min(minX, sx(x, y));
          maxX = Math.max(maxX, sx(x, y));
          minY = Math.min(minY, sy(x, y, z));
          maxY = Math.max(maxY, sy(x, y, z));
        }
      }
    }
  }
  const margin = 1;
  const ox = -minX + margin;
  const oy = -minY + margin;
  const g = new PixelGrid(maxX - minX + 2 * margin, maxY - minY + 2 * margin);
  const P = (x: number, y: number, z: number): [number, number] => [ox + sx(x, y), oy + sy(x, y, z)];

  for (const b of sortBoxes(boxes)) {
    // rechte Seite (Fläche bei x1), linke Seite (Fläche bei y1), Oberseite
    g.poly([P(b.x1, b.y0, b.z1), P(b.x1, b.y1, b.z1), P(b.x1, b.y1, b.z0), P(b.x1, b.y0, b.z0)], b.mat.right);
    g.poly([P(b.x0, b.y1, b.z1), P(b.x1, b.y1, b.z1), P(b.x1, b.y1, b.z0), P(b.x0, b.y1, b.z0)], b.mat.left);
    // Oberseite: erst ganz in Kantenfarbe, dann 1 px höher in Flächenfarbe (zugeschnitten auf die
    // echte Oberseite) → vorn bleibt ein heller Streifen als Glanzkante
    const top = [P(b.x0, b.y0, b.z1), P(b.x1, b.y0, b.z1), P(b.x1, b.y1, b.z1), P(b.x0, b.y1, b.z1)];
    const mask = new PixelGrid(g.w, g.h);
    mask.poly(top, b.mat.edge);
    g.poly(top, b.mat.edge);
    g.poly(
      top.map(([x, y]) => [x, y - 1] as [number, number]),
      b.mat.top,
      mask,
    );
  }
  g.outline();
  return { grid: g, ox, oy };
}

// ---------- Boden ----------

export type FloorKind = 'draussen' | RoomType;

interface FloorStyle {
  base: string;
  /** Kante oben (Lichtseite) */
  light: string;
  /** Kante unten (Schattenseite) */
  dark: string;
  speck: string;
  /** Aufhellung beim Überfahren mit der Maus */
  hover: string;
}

const FLOORS: Record<FloorKind, FloorStyle> = {
  draussen: { base: C.b0, light: C.b1, dark: C.b0, speck: C.b1, hover: C.b0 },
  flur: { base: C.b1, light: C.b2, dark: C.b0, speck: C.b2, hover: C.b1 },
  zelle: { base: C.b2, light: C.b3, dark: C.b1, speck: C.b1, hover: C.b3 },
  aufnahme: { base: '#694f62', light: '#966c6c', dark: '#45293f', speck: '#45293f', hover: '#966c6c' },
  verwaltung: { base: '#694f62', light: '#966c6c', dark: '#45293f', speck: '#45293f', hover: '#966c6c' },
  // Kantine: Beton wie die Zellen, aber mit hellen Krümeln (Fliesen-Eindruck) – Farbe ist noch offen (F9)
  kantine: { base: C.b2, light: C.b3, dark: C.b1, speck: C.b3, hover: C.b3 },
  wachraum: { base: '#694f62', light: '#966c6c', dark: '#45293f', speck: '#45293f', hover: '#966c6c' },
  // Duschen: Beton mit dunkel-türkisen Flecken (Nässe)
  duschen: { base: C.b2, light: C.b3, dark: C.b1, speck: '#0b5e65', hover: C.b3 },
  // Stromraum: Beton mit gelblichen Flecken (Öl), Wasserwerk: Beton mit blauen Flecken
  strom: { base: C.b2, light: C.b3, dark: C.b1, speck: '#a2a947', hover: C.b3 },
  wasser: { base: C.b2, light: C.b3, dark: C.b1, speck: '#4d65b4', hover: C.b3 },
};

/** Alle Bodensorten (die Welt baut daraus ihre Kacheln – so fehlt keine) */
export const FLOOR_KINDS = Object.keys(FLOORS) as FloorKind[];

export const FLOOR_VARIANTS = 4;

/** Eine Bodenkachel 64×32: Raute mit Lichtkante oben, Schattenkante unten und ein paar Krümeln. */
export function floorTile(kind: FloorKind, variant: number, hover = false): PixelGrid {
  const st = FLOORS[kind];
  const w = TILE_W;
  const h = TILE_H;
  const g = new PixelGrid(w, h);
  const hw = w / 2;
  const hh = h / 2;
  g.poly(
    [
      [hw, 0],
      [w, hh],
      [hw, h],
      [0, hh],
    ],
    hover ? st.hover : st.base,
  );
  // Kanten (nur oben/unten sichtbar, jeweils 1 px)
  const inside = (x: number, y: number) => g.get(x, y) !== 0;
  const edges: [number, number, string][] = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!inside(x, y)) continue;
      if (!inside(x, y - 1)) edges.push([x, y, x < hw ? st.light : st.light]);
      else if (!inside(x, y + 1)) edges.push([x, y, st.dark]);
    }
  }
  if (!hover || st.hover !== st.base) for (const [x, y, c] of edges) g.set(x, y, c);
  // Krümel (Variante bestimmt die Lage)
  const rnd = mulberry32(variant * 31 + kind.length * 7 + 3);
  for (let i = 0; i < 3; i++) {
    const x = 14 + Math.floor(rnd() * 36);
    const y = 8 + Math.floor(rnd() * 16);
    // nur im Inneren, nicht auf Kanten
    if (inside(x, y) && inside(x - 2, y) && inside(x + 2, y) && inside(x, y - 2) && inside(x, y + 2)) {
      g.set(x, y, st.speck);
    }
  }
  return g;
}

// ---------- Wände ----------

/** Wandhöhe in Pixeln: Cutaway, ≈ halbe Figurhöhe (Styleguide Abschnitt 1) */
export const WALL_H = 20;
/** Wanddicke in Teileinheiten: 4 Einheiten = 8 px Breite im Bild */
export const WALL_T = 4;

/** Wandstück entlang der gx-Achse (liegt auf einer y-Linie): 12 lang, zwischen zwei Pfosten */
export function wallAlongX(): Art {
  return renderBoxes([{ x0: 0, y0: 0, z0: 0, x1: UNITS - WALL_T, y1: WALL_T, z1: WALL_H, mat: MAT.beton }]);
}

/** Wandstück entlang der gy-Achse */
export function wallAlongY(): Art {
  return renderBoxes([{ x0: 0, y0: 0, z0: 0, x1: WALL_T, y1: UNITS - WALL_T, z1: WALL_H, mat: MAT.beton }]);
}

/** Pfosten an jeder Wandecke bzw. neben jeder Tür */
export function post(): Art {
  return renderBoxes([{ x0: 0, y0: 0, z0: 0, x1: WALL_T, y1: WALL_T, z1: WALL_H, mat: MAT.beton }]);
}

// ---------- Möbel ----------

const u = (tiles: number) => Math.round(tiles * UNITS);

/**
 * Quader eines Möbelstücks (Einheiten relativ zur oberen Ecke seiner Grundfläche).
 * Wände ragen 2 Einheiten in den Raum (halbe Wanddicke) – Möbel halten deshalb mindestens
 * 3 Einheiten Abstand zur Raumkante, sonst "gehen sie durch die Wand" (der Test prüft das).
 */
/**
 * @param flip nur Hochbett: Kopfende (und damit die Leiter) am anderen y-Ende
 */
/**
 * @param variant Ausbaustufe, wo es eine gibt: Hochbett 0 = blankes Metall, 1 = dicke Matratze, 2 = + Wolldecke;
 *   Regal 0 = mit Büchern, 1 = + Fernseher obendrauf
 */
export function propBoxes(kind: PropKind, rect: Rect, flip = false, variant = 0): Box[] {
  const w = u(rect.x1 - rect.x0);
  const d = u(rect.y1 - rect.y0);
  const m = WALL_T / 2 + 1; // Abstand zur Raumkante
  switch (kind) {
    case 'hochbett': {
      // Kopfende bei kleinem y, Leiter an der Ostseite am Fußende (großes y). `flip` spiegelt das.
      const L = BUNK_LIFT;
      // Ausbau: dickere Matratze (Stufe 1), dazu Wolldecke in warmem Rot (Stufe 2)
      const mt = variant >= 1 ? 2 : 0; // Matratze so viel dicker
      const decke = variant >= 2 ? MAT.wolldecke : MAT.decke;
      const matratze = variant >= 1 ? MAT.matratzeDick : MAT.matratze;
      const x1 = w - m;
      const ly = d - m - 7; // Mitte der Leiter
      const boxes: Box[] = [
        // vier Pfosten
        { x0: m, y0: m, z0: 0, x1: m + 2, y1: m + 2, z1: L + 8, mat: MAT.metall },
        { x0: x1 - 2, y0: m, z0: 0, x1, y1: m + 2, z1: L + 8, mat: MAT.metall },
        { x0: m, y0: d - m - 2, z0: 0, x1: m + 2, y1: d - m, z1: L + 8, mat: MAT.metall },
        { x0: x1 - 2, y0: d - m - 2, z0: 0, x1, y1: d - m, z1: L + 8, mat: MAT.metall },
        // Kopfwand
        { x0: m, y0: m, z0: 3, x1, y1: m + 2, z1: L + 6, mat: MAT.metall },
        // untere Liege
        { x0: m, y0: m, z0: 3, x1, y1: d - m, z1: 5, mat: MAT.metall },
        { x0: m + 1, y0: m + 2, z0: 5, x1: x1 - 1, y1: d - m - 1, z1: 8 + mt, mat: matratze },
        { x0: m + 1, y0: m + 11, z0: 8 + mt, x1: x1 - 1, y1: d - m - 1, z1: 9 + mt, mat: decke },
        { x0: m + 2, y0: m + 3, z0: 8 + mt, x1: x1 - 2, y1: m + 9, z1: 10 + mt, mat: MAT.kissen },
        // obere Liege (hier steht der zweite Häftling, Füße auf BUNK_LIFT)
        { x0: m, y0: m, z0: L - 5, x1, y1: d - m, z1: L - 3, mat: MAT.metall },
        { x0: m + 1, y0: m + 2, z0: L - 3, x1: x1 - 1, y1: d - m - 1, z1: L, mat: matratze },
        { x0: m + 1, y0: m + 11, z0: L, x1: x1 - 1, y1: d - m - 1, z1: L + 1, mat: decke },
        { x0: m + 2, y0: m + 3, z0: L, x1: x1 - 2, y1: m + 9, z1: L + 2, mat: MAT.kissen },
        // Leiter an der Ostseite: zwei Holme und Sprossen
        { x0: x1, y0: ly - 5, z0: 0, x1: x1 + 1, y1: ly - 4, z1: L - 1, mat: MAT.holzDunkel },
        { x0: x1, y0: ly + 4, z0: 0, x1: x1 + 1, y1: ly + 5, z1: L - 1, mat: MAT.holzDunkel },
      ];
      for (const z of [4, 9, 14, 19]) boxes.push({ x0: x1, y0: ly - 4, z0: z, x1: x1 + 1, y1: ly + 4, z1: z + 1, mat: MAT.holz });
      return flip ? boxes.map((b) => ({ ...b, y0: d - b.y1, y1: d - b.y0 })) : boxes;
    }
    case 'klo':
      return [
        { x0: m + 1, y0: m, z0: 0, x1: w - m - 1, y1: m + 4, z1: 12, mat: MAT.porzellan },
        { x0: m + 1, y0: m + 4, z0: 0, x1: w - m - 1, y1: m + 10, z1: 7, mat: MAT.porzellan },
      ];
    case 'tisch':
      return [
        { x0: 1, y0: 1, z0: 0, x1: w - 1, y1: d - 1, z1: 8, mat: MAT.holzDunkel },
        { x0: 0, y0: 0, z0: 8, x1: w, y1: d, z1: 10, mat: MAT.holz },
      ];
    case 'schrank':
      return [{ x0: 0, y0: 0, z0: 0, x1: w, y1: d, z1: 26, mat: MAT.holz }];
    case 'ausgabe':
      // Essensausgabe (ein Stück): Beton-Tresen mit Metallplatte und einem Wärmebehälter
      return [
        { x0: 0, y0: 0, z0: 0, x1: w, y1: d, z1: 12, mat: MAT.beton },
        { x0: 0, y0: 0, z0: 12, x1: w, y1: d, z1: 14, mat: MAT.metall },
        { x0: w / 2 - 6, y0: 2, z0: 14, x1: w / 2 + 6, y1: d - 2, z1: 17, mat: MAT.metall },
      ];
    case 'dusche': {
      // Duschwanne mit Pfütze, Stange an der Rückseite (kleines y), Brausekopf obendrauf
      const cx = w / 2;
      return [
        { x0: m, y0: m, z0: 0, x1: w - m, y1: d - m, z1: 2, mat: MAT.fliese },
        { x0: m + 3, y0: m + 4, z0: 2, x1: w - m - 3, y1: d - m - 2, z1: 3, mat: MAT.wasser },
        { x0: cx - 1, y0: m, z0: 2, x1: cx + 1, y1: m + 2, z1: 36, mat: MAT.metall },
        { x0: cx - 3, y0: m, z0: 34, x1: cx + 3, y1: m + 6, z1: 36, mat: MAT.metall },
      ];
    }
    case 'regal': {
      // Wandregal mit Büchern (Wand bei kleinem y, Bücher vorn), Stufe 1: kleiner Fernseher obendrauf.
      // Es ist höher als die Cutaway-Wand (20 px), damit es auch vor einer vorderen Wand zu sehen ist.
      const boxes: Box[] = [
        { x0: 1, y0: m, z0: 0, x1: w - 1, y1: d, z1: 24, mat: MAT.holzDunkel },
        { x0: 3, y0: d - 1, z0: 14, x1: 7, y1: d, z1: 21, mat: MAT.buchRot },
        { x0: 8, y0: d - 1, z0: 14, x1: 11, y1: d, z1: 20, mat: MAT.buchGruen },
        { x0: 12, y0: d - 1, z0: 5, x1: 15, y1: d, z1: 11, mat: MAT.buchGelb },
      ];
      if (variant >= 1) {
        boxes.push(
          { x0: 3, y0: m, z0: 24, x1: w - 3, y1: d - 1, z1: 34, mat: MAT.rahmen },
          { x0: 4, y0: d - 1, z0: 25, x1: w - 4, y1: d, z1: 33, mat: MAT.bildschirm },
        );
      }
      return flip ? boxes.map((b) => ({ ...b, y0: d - b.y1, y1: d - b.y0 })) : boxes;
    }
    case 'generator': {
      // Stromaggregat: Metallsockel, Gehäuse, Auspuff obendrauf, gelbe Warnkante
      const cx = w / 2;
      return [
        { x0: m, y0: m, z0: 0, x1: w - m, y1: d - m, z1: 3, mat: MAT.rahmen },
        { x0: m + 1, y0: m + 1, z0: 3, x1: w - m - 1, y1: d - m - 1, z1: 20, mat: MAT.metall },
        { x0: m + 1, y0: d - m - 4, z0: 3, x1: w - m - 1, y1: d - m - 1, z1: 6, mat: MAT.gelb },
        { x0: cx - 2, y0: m + 3, z0: 20, x1: cx + 2, y1: m + 7, z1: 28, mat: MAT.rahmen },
      ];
    }
    case 'tank':
      // Wassertank: Standfuß, blauer Körper mit Metallband, Rohr zur Wand
      return [
        { x0: m, y0: m, z0: 0, x1: w - m, y1: d - m, z1: 3, mat: MAT.rahmen },
        { x0: m + 1, y0: m + 1, z0: 3, x1: w - m - 1, y1: d - m - 1, z1: 24, mat: MAT.tank },
        { x0: m, y0: m, z0: 12, x1: w - m, y1: d - m, z1: 14, mat: MAT.metall },
        { x0: w / 2 - 1, y0: 0, z0: 18, x1: w / 2 + 1, y1: m + 1, z1: 21, mat: MAT.metall },
      ];
    case 'tresen':
      return [
        { x0: 0, y0: 0, z0: 0, x1: w, y1: d, z1: 12, mat: MAT.beton },
        { x0: 0, y0: 0, z0: 12, x1: w, y1: d, z1: 14, mat: MAT.rahmen },
      ];
  }
}

/** Möbelstück passend zu seiner Grundfläche (Kacheln). Bezugspunkt = obere Ecke der Grundfläche. */
export function prop(kind: PropKind, rect: Rect, flip = false, variant = 0): Art {
  return renderBoxes(propBoxes(kind, rect, flip, variant));
}
